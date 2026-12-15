"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  LuArrowLeft, LuCheck, LuChevronRight, LuCircleCheck, LuCircleAlert, LuExternalLink, LuKanban, LuListPlus, LuMail, LuPhone, LuPhoneCall, LuPhoneOff, LuSunrise, LuThumbsDown, LuUserRound,
} from "react-icons/lu";
import { KLANT_STATUS, relatief, type Gesprek, type Klant, type KlantStatus } from "@/lib/klanten";
import { morgen, type WerkRij } from "@/lib/werkrij";
import { leadNaam, plusDagen, PORTIE, type BelOverzicht, type BelRij, type LeadRij } from "@/lib/belrij";
import { LEAD_STATUS } from "@/lib/leads";
import { datumLang } from "@/lib/offertes";
import InteresseChips from "@/components/admin/InteresseChips";
import { noteerBel } from "@/lib/belAfloop";
import { voegGesprekToe, wijzigKlant } from "@/app/admin/klantenActions";
import { belUitkomst, leadNaarBord } from "@/app/admin/belrijActions";
import { StatusPill } from "./bits";
import BelAfloop from "./BelAfloop";

/**
 * De werkrij: één klant tegelijk, van boven naar beneden. Elke rij heeft vier
 * uitkomsten (gesproken, niet bereikt, morgen, klaar) en je kunt er met het
 * toetsenbord doorheen: pijltjes of J/K, Enter of G voor gesproken, N voor
 * niet bereikt, M voor morgen, D voor klaar, S om over te slaan. Een
 * afgehandelde rij verdwijnt; wat je overslaat blijft staan.
 *
 * Onder de klanten staat de bellijst (lib/belrij.ts): wie beloofde terug te
 * bellen en een portie uit de voorraad, met dezelfde toetsen plus X voor geen
 * interesse en B om de lead als kaart op het bord te zetten.
 */

const TOON: Record<string, string> = {
  warm: "bg-[#fdeef4] text-[#e0356b]",
  "let-op": "bg-[#fff4e5] text-[#b86e00]",
  info: "bg-[#eef0ff] text-[#312e82]",
};

const kbd = (t: string) => <kbd className="akbd ml-1 hidden sm:inline-flex">{t}</kbd>;

type Item = { soort: "klant"; id: string; rij: WerkRij } | { soort: "lead"; id: string; rij: BelRij<LeadRij> };
type KlantItem = Extract<Item, { soort: "klant" }>;
type LeadItem = Extract<Item, { soort: "lead" }>;

type Uitkomst = { ok: boolean; fout?: string };

/** "morgen", "over 3 dagen", anders "op 8 december 2026": voor in de melding. */
function wanneer(datum: string, vandaag: string): string {
  const r = relatief(datum, vandaag);
  return r === "morgen" || r.startsWith("over ") ? r : `op ${datumLang(datum)}`;
}

export default function Werkrij({ rijen: begin, bellijst, portie, vandaag, tabel }: { rijen: WerkRij[]; bellijst: BelOverzicht<LeadRij>; portie: number; vandaag: string; tabel: boolean }) {
  const router = useRouter();
  const [bezig, start] = useTransition();
  const [items, setItems] = useState<Item[]>(() => [
    ...begin.map((r): Item => ({ soort: "klant", id: r.klant.id, rij: r })),
    ...bellijst.tonen.map((r): Item => ({ soort: "lead", id: r.lead.id, rij: r })),
  ]);
  const [cursor, setCursor] = useState(0);
  const [gedaan, setGedaan] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [tekst, setTekst] = useState("");
  const [vervolg, setVervolg] = useState("");
  const [vervolgOp, setVervolgOp] = useState("");
  const [naar, setNaar] = useState<KlantStatus | "">("");
  const [melding, setMelding] = useState<{ ok: boolean; tekst: string; n: number } | null>(null);
  const lijst = useRef<HTMLDivElement>(null);
  // De stand van het begin. Na een actie of de bel-afloop ververst de pagina (router.refresh, revalidatePath) en komen
  // er nieuwe props met wat er dán nog ligt; de rij en de tellers blijven rekenen met wat er bij het laden stond.
  const [beginStand] = useState(() => ({
    klanten: begin.length,
    leads: bellijst.tonen.length,
    beloofd: bellijst.beloofd,
    voorraad: bellijst.voorraad,
    /** Wat er in de voorraad ligt maar nu niet getoond wordt. */
    rest: Math.max(0, bellijst.voorraad - bellijst.tonen.filter((r) => r.groep !== "beloofd").length),
  }));
  const klantenBegin = beginStand.klanten;
  const leadsBegin = beginStand.leads;
  const restVoorraad = beginStand.rest;
  const totaal = klantenBegin + leadsBegin;
  const huidig = items[cursor] || null;
  const genummerd = items.map((it, i) => [it, i] as const);
  const klantItems = genummerd.filter((x): x is readonly [KlantItem, number] => x[0].soort === "klant");
  const leadItems = genummerd.filter((x): x is readonly [LeadItem, number] => x[0].soort === "lead");
  const meerHref = `/admin/klantenbord/vandaag?bellijst=${portie + PORTIE}#bellijst`;

  const meld = (ok: boolean, t: string) => setMelding((m) => ({ ok, tekst: t, n: (m?.n ?? 0) + 1 }));
  useEffect(() => {
    if (!melding) return;
    const t = setTimeout(() => setMelding(null), 3200);
    return () => clearTimeout(t);
  }, [melding]);

  useEffect(() => {
    lijst.current?.querySelector<HTMLElement>(`[data-rij="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor, items.length]);

  const leegmaken = () => {
    setOpen(null);
    setTekst("");
    setVervolg("");
    setVervolgOp("");
    setNaar("");
  };
  const weg = (id: string) => {
    setItems((l) => {
      const nieuw = l.filter((it) => it.id !== id);
      setCursor((c) => Math.min(c, Math.max(0, nieuw.length - 1)));
      return nieuw;
    });
    setGedaan((g) => g + 1);
    leegmaken();
  };
  const openen = (id: string) => {
    setOpen((o) => (o === id ? null : id));
    setVervolgOp((v) => v || plusDagen(vandaag, 7));
  };

  /* ---------- klanten ---------- */

  const doe = (k: Klant, fn: () => Promise<Uitkomst & { gesprek?: Gesprek | null }>, tekstOk: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return meld(false, r.fout || "Er ging iets mis.");
      weg(k.id);
      meld(true, tekstOk);
    });

  const nietBereikt = (k: Klant) =>
    doe(k, () => voegGesprekToe(k.id, { soort: "gesprek", tekst: "Niet bereikt", volgende_actie: k.volgende_actie || "Opnieuw bellen", volgende_actie_op: morgen(vandaag) }), `${k.bedrijf}: niet bereikt, morgen opnieuw.`);
  const naarMorgen = (k: Klant) =>
    doe(k, () => wijzigKlant(k.id, { volgende_actie: k.volgende_actie || "Bellen", volgende_actie_op: morgen(vandaag) }), `${k.bedrijf}: morgen.`);
  const klaar = (k: Klant, rij: WerkRij) => {
    if (!rij.redenen.some((r) => r.soort === "te_laat" || r.soort === "vandaag")) {
      weg(k.id);
      return meld(true, `${k.bedrijf} overgeslagen voor vandaag.`);
    }
    doe(k, () => wijzigKlant(k.id, { volgende_actie: null, volgende_actie_op: null }), `${k.bedrijf}: gedaan.`);
  };
  const gesproken = (k: Klant) =>
    doe(
      k,
      () => voegGesprekToe(k.id, { soort: "gesprek", tekst, volgende_actie: vervolg || null, volgende_actie_op: vervolgOp || null, ...(naar ? { status: naar } : {}) }),
      `${k.bedrijf}: vastgelegd.`,
    );

  /* ---------- leads van de bellijst ---------- */

  type LeadAntwoord = Uitkomst & { lead?: { follow_up_on: string | null } };
  const leadDoe = (l: LeadRij, fn: () => Promise<LeadAntwoord>, tekstOk: (r: LeadAntwoord) => string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return meld(false, r.fout || "Er ging iets mis.");
      weg(l.id);
      meld(true, tekstOk(r));
    });

  const leadNietBereikt = (l: LeadRij) =>
    leadDoe(l, () => belUitkomst(l.id, { uitkomst: "niet_bereikt" }), (r) => `${leadNaam(l)}: niet bereikt, opnieuw ${r.lead?.follow_up_on ? wanneer(r.lead.follow_up_on, vandaag) : "later"}.`);
  const leadMorgen = (l: LeadRij) => leadDoe(l, () => belUitkomst(l.id, { uitkomst: "morgen" }), () => `${leadNaam(l)}: morgen.`);
  const leadGeenInteresse = (l: LeadRij) => leadDoe(l, () => belUitkomst(l.id, { uitkomst: "geen_interesse", tekst }), () => `${leadNaam(l)}: geen interesse.`);
  const leadGesproken = (l: LeadRij) =>
    leadDoe(l, () => belUitkomst(l.id, { uitkomst: "gesproken", tekst, terugbellenOp: vervolgOp || null }), () => `${leadNaam(l)}: vastgelegd${vervolgOp ? `, terugbellen ${wanneer(vervolgOp, vandaag)}` : ""}.`);
  const leadBord = (l: LeadRij) => leadDoe(l, () => leadNaarBord(l.id, { tekst, terugbellenOp: vervolgOp || null }), () => `${leadNaam(l)}: op het bord gezet, in gesprek.`);

  const overslaan = () => setCursor((c) => (items.length ? (c + 1) % items.length : 0));

  useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) {
        if (e.key === "Escape") setOpen(null);
        return;
      }
      if (!huidig || bezig) return;
      const k = e.key.toLowerCase();
      if (k === "arrowdown" || k === "j") { e.preventDefault(); setCursor((c) => Math.min(c + 1, items.length - 1)); return; }
      if (k === "arrowup" || k === "k") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); return; }
      if (k === "s" || k === "escape") { e.preventDefault(); overslaan(); return; }
      if (huidig.soort === "klant") {
        const kl = huidig.rij.klant;
        if (k === "enter" || k === "g") { e.preventDefault(); openen(kl.id); }
        else if (k === "n") { e.preventDefault(); nietBereikt(kl); }
        else if (k === "m") { e.preventDefault(); naarMorgen(kl); }
        else if (k === "d") { e.preventDefault(); klaar(kl, huidig.rij); }
      } else {
        const l = huidig.rij.lead;
        if (k === "enter" || k === "g") { e.preventDefault(); openen(l.id); }
        else if (k === "n") { e.preventDefault(); leadNietBereikt(l); }
        else if (k === "m") { e.preventDefault(); leadMorgen(l); }
        else if (k === "x") { e.preventDefault(); leadGeenInteresse(l); }
        else if (k === "b") { e.preventDefault(); leadBord(l); }
        else if (k === "d") { e.preventDefault(); overslaan(); }
      }
    };
    window.addEventListener("keydown", toets);
    return () => window.removeEventListener("keydown", toets);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [huidig, items.length, bezig, tekst, vervolg, vervolgOp, naar]);

  const knop = "!px-3 !py-1.5 !text-[13px]";
  const nummer = "rounded-full bg-black/[0.05] px-2 py-px text-[11.5px] font-bold tabular-nums text-black/45";
  const rijKlasse = (aan: boolean) => `acard p-5 transition ${aan ? "!border-[#312e82] ring-1 ring-[#312e82]" : "opacity-90 hover:opacity-100"}`;

  return (
    <div className="space-y-6" ref={lijst}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin/klantenbord" className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-black/50 hover:text-[#312e82]"><LuArrowLeft className="text-[13px]" /> Klantenbord</Link>
          <h1 className="font-heading text-[26px] font-bold text-[#312e82]">Vandaag</h1>
          <p className="text-[14.5px] text-black/50">Wie bel ik nu? Warmste eerst: wat klanten net deden, dan wat te laat is, dan wat vandaag moet. Daaronder de bellijst. Werk de rij af met het toetsenbord.</p>
        </div>
        <div className="acard flex items-center gap-4 px-5 py-3">
          <div>
            <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-black/45">Afgehandeld</p>
            <p className="font-heading text-[22px] font-bold leading-none text-[#1c1a4e]">{gedaan} <span className="text-[14px] font-semibold text-black/40">van {totaal}</span></p>
          </div>
          <span className="h-1.5 w-28 overflow-hidden rounded-full bg-black/[0.06]"><span className="block h-full rounded-full bg-[#0a7a4b] transition-all" style={{ width: `${totaal ? (gedaan / totaal) * 100 : 0}%` }} /></span>
        </div>
      </div>

      {!tabel && (
        <div className="acard p-6 text-[14px] text-black/55">Het klantenbord staat nog niet aan: voer eerst de migraties 0040 en 0041 uit in Supabase.</div>
      )}

      {klantItems.length === 0 ? (
        klantenBegin === 0 && leadsBegin > 0 ? (
          <div className="acard flex items-center gap-3 px-5 py-4 text-[13.5px] text-black/55">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e3f6ed] text-[17px] text-[#0a7a4b]"><LuCircleCheck /></span>
            Geen klanten in de rij: niets te laat, niets voor vandaag en geen signalen uit de modules. De bellijst staat hieronder.
          </div>
        ) : (
          <div className={`acard flex flex-col items-center gap-3 px-6 text-center ${leadItems.length ? "py-10" : "py-16"}`}>
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e3f6ed] text-[26px] text-[#0a7a4b]">{klantenBegin ? <LuCircleCheck /> : <LuSunrise />}</span>
            <p className="text-[17px] font-bold text-[#1c1a4e]">{klantenBegin ? "De rij is leeg. Mooi werk." : "Niets te doen vandaag"}</p>
            <p className="max-w-[460px] text-[13.5px] text-black/50">
              {klantenBegin
                ? leadItems.length ? "Alle klanten van vandaag zijn afgehandeld. Nog tijd? De bellijst staat hieronder." : "Alles van vandaag is afgehandeld. Morgen staat er weer een verse rij klaar."
                : "Geen signalen uit de modules, niets te laat en niets voor vandaag. Zet op het bord een volgende stap bij wie je wilt spreken."}
            </p>
            <div className="mt-2 flex gap-2">
              <Link href="/admin/klantenbord" className="abtn-ghost">Naar het bord</Link>
              {klantenBegin > 0 && <button type="button" className="abtn-ghost" onClick={() => router.refresh()}>Opnieuw laden</button>}
            </div>
          </div>
        )
      ) : (
        <ol className="space-y-3" aria-label="Werkrij">
          {klantItems.map(([it, i]) => {
            const r = it.rij;
            const k = r.klant;
            const aan = i === cursor;
            const vorm = open === k.id;
            return (
              <li key={k.id} data-rij={i} onClick={() => setCursor(i)} className={rijKlasse(aan)}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={nummer}>{i + 1}</span>
                      <Link href={`/admin/klantenbord#klant-${k.id}`} className="text-[16px] font-bold text-[#1c1a4e] hover:text-[#312e82]">{k.bedrijf}</Link>
                      <StatusPill status={k.status} klein />
                      {r.redenen.map((x, n) => (
                        <span key={n} className={`apill !py-0.5 text-[11.5px] ${TOON[x.toon]}`} title={x.details || undefined}>{x.tekst}</span>
                      ))}
                      {r.interesse?.length ? <InteresseChips signalen={r.interesse} maat="s" /> : null}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-black/60">
                      {k.contactpersoon && <span className="inline-flex items-center gap-1"><LuUserRound className="text-[12px] text-black/35" />{k.contactpersoon}</span>}
                      {k.telefoon && (
                        <a href={`tel:${k.telefoon.replace(/\s/g, "")}`} onClick={(e) => { e.stopPropagation(); noteerBel({ id: k.id, bedrijf: k.bedrijf, naam: k.contactpersoon }); }} className="inline-flex items-center gap-1 font-semibold text-[#e75387] hover:underline">
                          <LuPhone className="text-[12px]" />{k.telefoon}
                        </a>
                      )}
                      {k.email && <a href={`mailto:${k.email}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-[#e75387] hover:underline"><LuMail className="text-[12px]" />{k.email}</a>}
                      {r.redenen.filter((x) => x.details).map((x, n) => <span key={n} className="text-black/45">{x.details}</span>)}
                    </div>
                    {(k.laatste_contact || k.stand) && (
                      <p className="mt-1.5 truncate text-[13px] text-black/50" title={k.laatste_contact || k.stand || undefined}>
                        {k.laatste_contact_op ? <span className="font-semibold text-black/40">{relatief(k.laatste_contact_op, vandaag)}: </span> : null}{k.laatste_contact || k.stand}
                      </p>
                    )}
                    {r.signaal && (
                      <Link href={r.signaal.href} className="mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#312e82] hover:underline">
                        Open {r.signaal.soort === "offerte" ? "de offerte" : r.signaal.soort === "brochure" ? "de brochure" : r.signaal.soort === "contract" ? "het contract" : "de onboarding"} <LuExternalLink className="text-[11px]" />
                      </Link>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" disabled={bezig} onClick={(e) => { e.stopPropagation(); setCursor(i); openen(k.id); }} className={`abtn ${knop}`}><LuPhone /> Gesproken{kbd("G")}</button>
                    <button type="button" disabled={bezig} onClick={(e) => { e.stopPropagation(); setCursor(i); nietBereikt(k); }} className={`abtn-ghost ${knop}`}><LuPhoneOff /> Niet bereikt{kbd("N")}</button>
                    <button type="button" disabled={bezig} onClick={(e) => { e.stopPropagation(); setCursor(i); naarMorgen(k); }} className={`abtn-ghost ${knop}`}>Morgen{kbd("M")}</button>
                    <button type="button" disabled={bezig} onClick={(e) => { e.stopPropagation(); setCursor(i); klaar(k, r); }} className={`abtn-ghost ${knop}`}><LuCheck /> Klaar{kbd("D")}</button>
                  </div>
                </div>

                {vorm && (
                  <form
                    className="mt-4 space-y-3 border-t border-black/[0.06] pt-4"
                    onClick={(e) => e.stopPropagation()}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (tekst.trim() || vervolg || naar) gesproken(k);
                    }}
                  >
                    <textarea
                      className="ainput !py-2 font-sans !text-[14px]"
                      rows={2}
                      value={tekst}
                      onChange={(e) => setTekst(e.target.value)}
                      placeholder="Wat is er afgesproken?"
                      autoFocus
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && tekst.trim()) gesproken(k);
                      }}
                    />
                    <div className="grid gap-2 sm:grid-cols-[1fr_160px_200px_auto]">
                      <input className="ainput !py-2 !text-[14px]" value={vervolg} onChange={(e) => setVervolg(e.target.value)} placeholder="Volgende stap (bijvoorbeeld: offerte maken)" aria-label="Volgende stap" />
                      <input className="ainput !py-2 !text-[14px]" type="date" value={vervolgOp} onChange={(e) => setVervolgOp(e.target.value)} aria-label="Datum van de volgende stap" />
                      <select value={naar} onChange={(e) => setNaar(e.target.value as KlantStatus | "")} className="ainput !py-2 !text-[13.5px]" aria-label="Kaart verplaatsen naar">
                        <option value="">Blijft in {KLANT_STATUS.find((s) => s.key === k.status)?.label.toLowerCase()}</option>
                        {KLANT_STATUS.filter((s) => s.key !== k.status).map((s) => <option key={s.key} value={s.key}>Naar {s.label}</option>)}
                      </select>
                      <button className="abtn !py-2 !text-[13.5px] disabled:opacity-40" disabled={bezig || (!tekst.trim() && !vervolg && !naar)}>Vastleggen <LuChevronRight /></button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {(leadsBegin > 0 || beginStand.beloofd > 0 || beginStand.voorraad > 0) && (
        <section id="bellijst" aria-labelledby="bellijst-kop" className="scroll-mt-24 space-y-3 border-t border-black/[0.06] pt-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="bellijst-kop" className="inline-flex items-center gap-2 font-heading text-[20px] font-bold text-[#312e82]"><LuPhoneCall className="text-[18px]" /> Bellijst</h2>
              <p className="max-w-[720px] text-[13.5px] text-black/50">Wie beloofde terug te bellen staat er altijd; daaronder een portie uit de voorraad: eerst de afspraken van het afgelopen kwartaal, dan nieuwe adressen, dan oudere afspraken en wie niet opnam. Wat je afhandelt verdwijnt; morgen staat de volgende klaar.</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`apill ${TOON.warm}`}>{beginStand.beloofd} beloofd</span>
              <span className="apill bg-black/[0.05] text-black/55">{beginStand.voorraad} in de voorraad</span>
              <Link href="/admin/bellijst" className="apill border border-black/10 bg-white text-[#312e82] hover:border-[#312e82]">Hele bellijst</Link>
            </div>
          </div>

          {leadItems.length === 0 ? (
            <div className="acard flex flex-col items-center gap-2 px-6 py-8 text-center">
              <p className="text-[15px] font-bold text-[#1c1a4e]">{leadsBegin ? "De bellijst is bij voor nu." : "Niets op de bellijst dat vandaag aan de beurt is."}</p>
              {restVoorraad > 0 ? (
                <Link href={meerHref} className="abtn-ghost mt-1"><LuListPlus /> Nog {Math.min(PORTIE, restVoorraad)} uit de voorraad <span className="text-black/40">({restVoorraad} over)</span></Link>
              ) : (
                <p className="text-[13px] text-black/50">De voorraad is leeg. Nieuwe leads komen uit het Postvak IN of met de hand op de bellijst.</p>
              )}
            </div>
          ) : (
            <ol className="space-y-3" aria-label="Bellijst">
              {leadItems.map(([it, i]) => {
                const r = it.rij;
                const l = r.lead;
                const aan = i === cursor;
                const vorm = open === l.id;
                const st = LEAD_STATUS[l.status] || LEAD_STATUS.te_bellen;
                return (
                  <li key={l.id} data-rij={i} onClick={() => setCursor(i)} className={rijKlasse(aan)}>
                    {/* Vijf knoppen naast de tekst drukken de notitie in een smalle kolom; bij een lead staan ze eronder. */}
                    <div className="flex flex-col gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={nummer}>{i + 1}</span>
                          <Link href={`/admin/bellijst?filter=alles&q=${encodeURIComponent(leadNaam(l))}#lead-${l.id}`} className="text-[16px] font-bold text-[#1c1a4e] hover:text-[#312e82]">{leadNaam(l)}</Link>
                          <span className={`apill !px-2 !py-0.5 !text-[11.5px] ${st.cls}`}>{st.label}</span>
                          <span className={`apill !py-0.5 text-[11.5px] ${TOON[r.toon]}`} title={r.details || undefined}>{r.tekst}</span>
                          {r.interesse?.length ? <InteresseChips signalen={r.interesse} maat="s" /> : null}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-black/60">
                          {l.company && l.name && <span className="inline-flex items-center gap-1"><LuUserRound className="text-[12px] text-black/35" />{l.name}</span>}
                          {l.phone && (
                            <a href={`tel:${l.phone.replace(/\s/g, "")}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-semibold text-[#e75387] hover:underline">
                              <LuPhone className="text-[12px]" />{l.phone}
                            </a>
                          )}
                          {l.email && <a href={`mailto:${l.email}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-[#e75387] hover:underline"><LuMail className="text-[12px]" />{l.email}</a>}
                          {r.details && <span className="text-black/45">{r.details}</span>}
                        </div>
                        {l.notes && <p className="mt-1.5 max-w-[860px] text-[13px] leading-snug text-black/50">{l.notes}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button type="button" disabled={bezig} onClick={(e) => { e.stopPropagation(); setCursor(i); openen(l.id); }} className={`abtn ${knop}`}><LuPhone /> Gesproken{kbd("G")}</button>
                        <button type="button" disabled={bezig} onClick={(e) => { e.stopPropagation(); setCursor(i); leadNietBereikt(l); }} className={`abtn-ghost ${knop}`}><LuPhoneOff /> Niet bereikt{kbd("N")}</button>
                        <button type="button" disabled={bezig} onClick={(e) => { e.stopPropagation(); setCursor(i); leadMorgen(l); }} className={`abtn-ghost ${knop}`}>Morgen{kbd("M")}</button>
                        <button type="button" disabled={bezig} onClick={(e) => { e.stopPropagation(); setCursor(i); leadGeenInteresse(l); }} className={`abtn-ghost ${knop}`}><LuThumbsDown /> Geen interesse{kbd("X")}</button>
                        <button type="button" disabled={bezig} onClick={(e) => { e.stopPropagation(); setCursor(i); leadBord(l); }} className={`abtn-ghost ${knop}`}><LuKanban /> Naar het bord{kbd("B")}</button>
                      </div>
                    </div>

                    {vorm && (
                      <form
                        className="mt-4 space-y-3 border-t border-black/[0.06] pt-4"
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (tekst.trim() || vervolgOp) leadGesproken(l);
                        }}
                      >
                        <textarea
                          className="ainput !py-2 font-sans !text-[14px]"
                          rows={2}
                          value={tekst}
                          onChange={(e) => setTekst(e.target.value)}
                          placeholder="Wat is er afgesproken?"
                          autoFocus
                          onKeyDown={(e) => {
                            if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && (tekst.trim() || vervolgOp)) leadGesproken(l);
                          }}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-2 text-[13px] text-black/55">
                            Terugbellen op
                            <input className="ainput !w-auto !py-2 !text-[14px]" type="date" value={vervolgOp} onChange={(e) => setVervolgOp(e.target.value)} aria-label="Terugbellen op" />
                          </label>
                          <button className="abtn !py-2 !text-[13.5px] disabled:opacity-40" disabled={bezig || (!tekst.trim() && !vervolgOp)}>Vastleggen <LuChevronRight /></button>
                          <button type="button" className="abtn-ghost !py-2 !text-[13.5px]" disabled={bezig} onClick={() => leadBord(l)}><LuKanban /> Naar het bord</button>
                        </div>
                        <p className="text-[12.5px] text-black/40">Met een datum komt de lead op die dag terug in de rij; zonder datum is hij afgehandeld. <em>Naar het bord</em> maakt een kaart in <em>In gesprek</em> met dit gesprek erbij.</p>
                      </form>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {leadItems.length > 0 && restVoorraad > 0 && (
            <div className="flex justify-center pt-1">
              <Link href={meerHref} className="abtn-ghost"><LuListPlus /> Nog {Math.min(PORTIE, restVoorraad)} uit de voorraad <span className="text-black/40">({restVoorraad} over)</span></Link>
            </div>
          )}
        </section>
      )}

      {items.length > 0 && (
        <p className="hidden text-[12.5px] text-black/40 sm:block">
          Toetsen: <kbd className="akbd">↓</kbd> <kbd className="akbd">↑</kbd> of <kbd className="akbd">J</kbd> <kbd className="akbd">K</kbd> door de rij · <kbd className="akbd">Enter</kbd> gesproken · <kbd className="akbd">N</kbd> niet bereikt · <kbd className="akbd">M</kbd> morgen · <kbd className="akbd">D</kbd> klaar · <kbd className="akbd">S</kbd> overslaan
          {leadItems.length > 0 && <> · op de bellijst ook <kbd className="akbd">X</kbd> geen interesse · <kbd className="akbd">B</kbd> naar het bord</>}
        </p>
      )}

      <BelAfloop vandaag={vandaag} onKlant={() => router.refresh()} />

      {melding && (
        <div key={melding.n} role="status" className="pointer-events-none fixed bottom-6 right-6 z-[100] animate-[fadeIn_0.2s_ease-out]">
          <div className={`flex items-center gap-3 rounded-2xl px-5 py-3.5 text-[14.5px] font-semibold text-white shadow-xl ${melding.ok ? "bg-[#0e9f8a]" : "bg-[#e0356b]"}`}>
            {melding.ok ? <LuCircleCheck className="text-lg" /> : <LuCircleAlert className="text-lg" />}
            {melding.tekst}
          </div>
        </div>
      )}
    </div>
  );
}
