"use server";
import { headers } from "next/headers";
import { geldigEmail } from "@/lib/formulier";
import { siteUrl, siteVoorHost, siteVoorSlug, type LosseSite } from "@/lib/losseSites";
import { mailReady, sendSiteHerinnering } from "@/lib/mail";
import { offerteHuisstijl } from "@/lib/offerteHuisstijl";
import { isoDatum, parseDatum } from "@/lib/poortwachter";
import { withinLimit } from "@/lib/rateLimit";
import { bevestigTekst, controleer } from "@/lib/siteHerinnering";
import { bevestig, meldAan, stop } from "@/lib/siteHerinneringDb";
import { woordenboek } from "@/lib/woordenboek";

/*
 * De herinnering per mail op poortwachterwijzer.nl en arbodienstoverstappen.nl
 * (migratie 0074, lib/siteHerinnering.ts). Drie acties: aanzetten vanaf de
 * site (er gaat eerst een mail uit om te bevestigen), en op de pagina achter
 * de link uit die mail bevestigen en stoppen.
 */

export type HerinneringState = { ok: true } | { ok: false; error: string } | null;

const NIET_NU = "De herinnering per mail werkt nu even niet. Zet de termijnen in je agenda, dan mis je niets.";

/** Vandaag in Nederland, als UTC-middag zoals de rest van de datums. */
function vandaagNl(): Date {
  return parseDatum(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" }))!;
}

/**
 * Het adres van de site voor de link in de mail: waar de bezoeker nu is, als
 * dat een van de vijf sites is (dan werkt de link ook lokaal en op een
 * testadres), anders het echte domein.
 */
async function basisVan(site: LosseSite): Promise<string> {
  const h = await headers();
  const host = h.get("host");
  if (host && siteVoorHost(host)?.site.slug === site.slug) {
    const lokaal = /(^|\.)localhost(:\d+)?$/i.test(host);
    return `${lokaal ? "http" : "https"}://${host.toLowerCase().replace(/^www\./, "")}`;
  }
  return siteUrl(site);
}

/**
 * Het formulier "Mail me een week voor elke termijn". Slaat alleen het adres,
 * de datum en (bij de overstap) de opzegtermijn op, en stuurt één mail met de
 * knop om te bevestigen. Het antwoord is hetzelfde of het adres deze
 * herinnering al had of niet: zo is hier niet na te gaan wie zich aanmeldde.
 * Alleen bij de grens van vijf per adres komt er een melding, omdat de
 * bezoeker anders tevergeefs op een mail wacht.
 */
export async function zetHerinneringAan(_prev: HerinneringState, fd: FormData): Promise<HerinneringState> {
  const fout = woordenboek("nl").formulier.fouten;
  const veld = (naam: string) => String(fd.get(naam) || "").trim();
  if (veld("website")) return { ok: true };
  const site = siteVoorSlug(veld("site"));
  if (!site) return { ok: false, error: fout.algemeen };
  if (!(await withinLimit("herinnering"))) return { ok: false, error: fout.limiet };

  const email = veld("email").slice(0, 200);
  if (!email) return { ok: false, error: "Vul je e-mailadres in." };
  if (!geldigEmail(email)) return { ok: false, error: fout.emailOngeldig };
  const c = controleer(site.slug, veld("datum"), veld("maanden"), vandaagNl());
  if (!c.ok) return { ok: false, error: c.fout };
  if (!mailReady()) return { ok: false, error: NIET_NU };

  const u = await meldAan(c.h, email, isoDatum(c.eindigt));
  if (!u.ok) {
    if (u.reden === "vol") return { ok: false, error: "Op dit adres lopen al vijf herinneringen. Stop er eerst een via de link in een van de mails." };
    return { ok: false, error: u.reden === "uit" ? NIET_NU : fout.algemeen };
  }
  if (u.token) {
    const [{ contact, certificaten }, basis] = await Promise.all([offerteHuisstijl(), basisVan(site)]);
    const res = await sendSiteHerinnering({
      to: email, tekst: bevestigTekst(c.h, site.host), link: `${basis}/herinnering/${u.token}`, stopLink: null,
      kleur: site.kleur, contact, certificaten,
    });
    // De aanmelding blijft staan: een tweede poging stuurt dezelfde link opnieuw.
    if (!res.ok) return { ok: false, error: "De mail kon niet weg. Probeer het over een paar minuten opnieuw." };
  }
  return { ok: true };
}

export type BeheerState = { stand: "aan" | "uit" | "weg" } | null;

/** De klik op de pagina achter de link uit de mail: aanzetten of stoppen. */
export async function beheerHerinnering(_prev: BeheerState, fd: FormData): Promise<BeheerState> {
  const token = String(fd.get("token") || "");
  if (fd.get("actie") === "stop") {
    await stop(token);
    return { stand: "uit" };
  }
  return { stand: (await bevestig(token)) ? "aan" : "weg" };
}
