import { bedrijfSleutel, bedrijfsnaamVoor, faseRegel, sellbirdMagNaar, type Contact, type Fase, type Lead } from "./acquisitie";
import { beschermdDoor, maakBescherming, type BeschermdRij, type Treffer } from "./beschermd";
import { emailHash, handtekeningGeldig, leesEvent, planVoor, sellbirdToelichting, type SellbirdEvent } from "./sellbird";

/**
 * De verwerking van één Sellbird-webhook, los van Next en Supabase: de route
 * (app/api/sellbird/webhook) geeft de ruwe body, de header en een `Repo` mee,
 * de tests een nep-repo in het geheugen.
 *
 * Volgorde, en waarom:
 * 1. Geen geheim ingesteld: 503. Zonder geheim is niets te controleren, en dan
 *    nemen we niets aan.
 * 2. Handtekening ongeldig of te oud: 401, en er wordt niets opgeslagen.
 * 3. Het event-id vastleggen (`claim`). Bestaat het al en is het verwerkt, dan
 *    is dit een herhaalde levering: 200 zonder iets te doen. Bestaat het maar
 *    liep de verwerking mis, dan gewoon opnieuw (een tijdlijnregel komt er
 *    per event en soort maar één keer in: unieke index in 0068).
 * 4. Beschermd (0069, bellijst eruit in 0070: staat op het klantenbord, in een offerte,
 *    enz.): geen bedrijf, contact of lead aanmaken, de inhoud niet bewaren, en
 *    het team één keer per adres waarschuwen. Uitzondering: een lead die via
 *    koude acquisitie zelf een offerte kreeg, loopt gewoon door.
 * 5. Verwerken, en dan pas `verwerkt_at`. Gaat er iets mis: 500, zodat
 *    Sellbird het later opnieuw probeert.
 */

export interface Repo {
  /** Legt het event vast. "dubbel" als het id al bestond én verwerkt is. */
  claim(e: { id: string; type: string; payload: unknown }): Promise<"nieuw" | "dubbel">;
  markeer(id: string, fout: string | null): Promise<void>;
  geblokkeerd(hash: string): Promise<boolean>;
  zoekContact(sellbirdId: string, email: string | null): Promise<Contact | null>;
  zoekBedrijf(sleutel: string): Promise<{ id: string } | null>;
  maakBedrijf(b: { naam: string; sleutel: string; bron: "sellbird" }): Promise<{ id: string }>;
  maakContact(c: Pick<Contact, "bedrijf_id" | "naam" | "functie" | "email" | "sellbird_id">): Promise<Contact>;
  werkContactBij(id: string, patch: Partial<Contact>): Promise<void>;
  zoekLead(sellbirdPersonId: string, contactId: string | null): Promise<Lead | null>;
  maakLead(l: Pick<Lead, "bedrijf_id" | "contact_id" | "sellbird_person_id" | "bron" | "fase"> & { campagne: string | null }): Promise<Lead>;
  werkLeadBij(id: string, patch: Partial<Lead>): Promise<void>;
  /** Een regel in de tijdlijn. Een tweede regel met hetzelfde event-id en dezelfde soort wordt stil genegeerd. */
  voegActiviteitToe(a: { lead_id: string; soort: string; inhoud: string; op: string; sellbird_event_id: string }): Promise<void>;
  /** Wie nooit benaderd mag worden (acquisitie_beschermd(), 0069). */
  beschermdeLijst(): Promise<BeschermdRij[]>;
  /** Legt vast dat Sellbird een beschermd contact noemde. True als dit adres nog niet eerder gezien was. */
  zagBeschermd(r: { email: string; naam: string | null; bedrijf: string | null; bron: string; event_type: string }): Promise<boolean>;
}

/** Waarschuwing als Sellbird iets stuurt over iemand die al bij React2u bekend is. */
export type BeschermdMelding = { email: string; naam: string | null; bedrijf: string | null; treffer: Treffer; eventType: string };

/** Wat het team te horen krijgt bij een positieve reactie op een lead zonder eigenaar. */
export type Melding = { leadId: string; bedrijf: string; contact: string | null; antwoord: string | null };

export type Uitkomst =
  | { status: "verwerkt"; leadId: string; gemeld: boolean }
  | { status: "beschermd"; gemeld: boolean }
  | { status: "dubbel" | "test" | "genegeerd" | "geblokkeerd" };

export type WebhookAntwoord = { status: number; body: Record<string, unknown> };

/** Eén event verwerken, na de controle van de handtekening. */
export async function verwerkEvent(
  repo: Repo,
  e: SellbirdEvent,
  melden: (m: Melding) => Promise<void>,
  beschermdMelden: (m: BeschermdMelding) => Promise<void> = async () => {}
): Promise<Uitkomst> {
  const p = e.persoon;
  const blok = p?.email ? await repo.geblokkeerd(emailHash(p.email)) : false;
  const soortBekend = Boolean(p) && ["lead.created", "reply.received", "meeting.booked", "stage.changed"].includes(e.type);

  // Beschermd? Alleen nodig voor een event dat we zouden verwerken.
  let contact = !blok && soortBekend && p ? await repo.zoekContact(p.id, p.email) : null;
  let treffer: Treffer | null = null;
  if (!blok && soortBekend && p) {
    const bestaand = contact ? await repo.zoekLead(p.id, contact.id) : await repo.zoekLead(p.id, null);
    // Een lead die via koude acquisitie een offerte kreeg, staat daardoor ook in de offertes: die loopt door.
    if (!bestaand?.offerte_id) treffer = beschermdDoor(maakBescherming(await repo.beschermdeLijst()), { email: p.email, bedrijf: p.bedrijf });
  }

  // Een gewist, geblokkeerd of beschermd adres: het id wel vastleggen (idempotentie), de inhoud niet.
  const zonderInhoud = blok || Boolean(treffer);
  const claim = await repo.claim({ id: e.id, type: e.type, payload: zonderInhoud ? null : { id: e.id, type: e.type, created_at: e.created_at, data: e.data } });
  if (claim === "dubbel") return { status: "dubbel" };
  if (blok) {
    await repo.markeer(e.id, null);
    return { status: "geblokkeerd" };
  }
  if (!p || !soortBekend) {
    await repo.markeer(e.id, p ? `Onbekend soort event: ${e.type}` : "Event zonder persoon");
    return { status: "genegeerd" };
  }
  if (treffer) {
    let gemeld = false;
    const email = p.email?.trim().toLowerCase() || `sellbird:${p.id}`;
    if (await repo.zagBeschermd({ email: email.slice(0, 254), naam: p.naam, bedrijf: p.bedrijf, bron: treffer.bron, event_type: e.type })) {
      try {
        await beschermdMelden({ email, naam: p.naam, bedrijf: p.bedrijf, treffer, eventType: e.type });
        gemeld = true;
      } catch (err) {
        console.error("[sellbird] waarschuwing beschermd contact mislukt:", err);
      }
    }
    await repo.markeer(e.id, null);
    return { status: "beschermd", gemeld };
  }

  const plan = planVoor(e);

  // Contact en bedrijf: op het Sellbird-id, anders op het e-mailadres (al opgezocht); anders nieuw.
  if (contact?.gewist_at) {
    await repo.markeer(e.id, null);
    return { status: "geblokkeerd" };
  }
  const bedrijfsnaam = bedrijfsnaamVoor(p.bedrijf, p.email);
  if (!contact) {
    const sleutel = bedrijfSleutel(bedrijfsnaam);
    const bedrijf = (sleutel && (await repo.zoekBedrijf(sleutel))) || (await repo.maakBedrijf({ naam: bedrijfsnaam, sleutel, bron: "sellbird" }));
    contact = await repo.maakContact({ bedrijf_id: bedrijf.id, naam: p.naam, functie: p.functie, email: p.email, sellbird_id: p.id });
  } else {
    // Wat Sellbird nu weet en hier nog leeg is, vullen we aan; wat het team invulde blijft staan.
    const patch: Partial<Contact> = {};
    if (!contact.sellbird_id) patch.sellbird_id = p.id;
    if (!contact.naam && p.naam) patch.naam = p.naam;
    if (!contact.functie && p.functie) patch.functie = p.functie;
    if (!contact.email && p.email) patch.email = p.email;
    if (Object.keys(patch).length) await repo.werkContactBij(contact.id, patch);
  }
  if (plan.optOut && !contact.opt_out) await repo.werkContactBij(contact.id, { opt_out: true, opt_out_at: e.created_at });

  let lead = await repo.zoekLead(p.id, contact.id);
  if (!lead) {
    lead = await repo.maakLead({
      bedrijf_id: contact.bedrijf_id, contact_id: contact.id, sellbird_person_id: p.id, bron: p.bron, fase: "benaderd", campagne: plan.campagne,
    });
  }

  for (const a of plan.activiteiten) {
    await repo.voegActiviteitToe({ lead_id: lead.id, soort: a.soort, inhoud: a.inhoud, op: e.created_at, sellbird_event_id: e.id });
  }

  const patch: Partial<Lead> = {};
  if (!lead.sellbird_person_id) patch.sellbird_person_id = p.id;
  if (plan.campagne && !lead.campagne) patch.campagne = plan.campagne;
  if (plan.volgendeOpvolging) patch.volgende_opvolging = plan.volgendeOpvolging;
  let fase: Fase = lead.fase;
  if (plan.naarFase && sellbirdMagNaar(lead.fase, plan.naarFase)) {
    fase = plan.naarFase;
    patch.fase = fase;
    await repo.voegActiviteitToe({
      lead_id: lead.id, soort: "fasewijziging", inhoud: faseRegel(lead.fase, fase, sellbirdToelichting(e)), op: e.created_at, sellbird_event_id: e.id,
    });
  }
  const eersteKeerPositief = plan.positief && !lead.positief_at;
  if (eersteKeerPositief) patch.positief_at = e.created_at;
  if (Object.keys(patch).length) await repo.werkLeadBij(lead.id, patch);

  // De melding pas als alles staat, en nooit twee keer voor dezelfde lead.
  let gemeld = false;
  if (eersteKeerPositief && !lead.eigenaar && fase !== "afgewezen") {
    try {
      await melden({ leadId: lead.id, bedrijf: bedrijfsnaam, contact: contact.naam ?? p.naam, antwoord: typeof e.data.text === "string" ? e.data.text.slice(0, 1000) : null });
      gemeld = true;
    } catch (err) {
      // Een mislukte mail mag het event niet laten mislukken: de lead staat er, het dashboard en het menu tonen hem.
      console.error("[sellbird] melding mislukt:", err);
    }
  }

  await repo.markeer(e.id, null);
  return { status: "verwerkt", leadId: lead.id, gemeld };
}

/** De hele webhook: handtekening, event lezen, verwerken. Geeft status en body voor het antwoord. */
export async function sellbirdWebhook(
  verzoek: { body: string; handtekening: string | null },
  deps: { geheim: string | undefined; repo: () => Repo; melden: (m: Melding) => Promise<void>; beschermdMelden?: (m: BeschermdMelding) => Promise<void>; nu?: number }
): Promise<WebhookAntwoord> {
  if (!deps.geheim) return { status: 503, body: { ok: false, reden: "SELLBIRD_WEBHOOK_SECRET ontbreekt" } };
  if (!handtekeningGeldig(deps.geheim, verzoek.body, verzoek.handtekening, deps.nu)) {
    return { status: 401, body: { ok: false, reden: "Ongeldige of verlopen handtekening" } };
  }
  const e = leesEvent(verzoek.body);
  if (!e) return { status: 400, body: { ok: false, reden: "Geen geldig event" } };
  if (e.type === "test.ping") return { status: 200, body: { ok: true, uitkomst: "test" } };

  const repo = deps.repo();
  try {
    const uitkomst = await verwerkEvent(repo, e, deps.melden, deps.beschermdMelden);
    return { status: 200, body: { ok: true, uitkomst: uitkomst.status } };
  } catch (err) {
    const fout = err instanceof Error ? err.message : String(err);
    console.error("[sellbird] verwerken mislukt:", fout);
    await repo.markeer(e.id, fout.slice(0, 500)).catch(() => {});
    // 500: Sellbird probeert het later opnieuw, en dan pakt claim() het weer op.
    return { status: 500, body: { ok: false, reden: "Verwerken mislukt" } };
  }
}
