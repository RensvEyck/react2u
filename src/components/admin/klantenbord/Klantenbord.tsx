"use client";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LuBuilding2, LuChevronDown, LuChevronRight, LuCircleAlert, LuCircleCheck, LuIdCard, LuLayoutGrid, LuLink2, LuList, LuPhoneCall, LuPlus, LuSearch, LuUpload, LuX } from "react-icons/lu";
import {
  KLANT_STATUS, sorteerKaarten, telling, zoekKlanten, actieStand, type Bezoek, type Gesprek, type Klant, type KlantStatus, type Koppeling,
} from "@/lib/klanten";
import { koppelKlant, zetKlantStatus, type ImportResultaat } from "@/app/admin/klantenActions";
import { aantalWerkgevers, concerns, inklappen, kiesHoofd, koppelVoorstellen, paarSleutel, werkgeverId, werkgeversTekst, werkgeverTelling } from "@/lib/concern";
import type { DekkingPil } from "@/lib/waarneming";
import KlantKaart from "./KlantKaart";
import KlantPaneel from "./KlantPaneel";
import KlantImport from "./KlantImport";
import KlantLijst from "./KlantLijst";
import BelAfloop from "./BelAfloop";
import type { PartnerKort } from "./bits";

/**
 * Het klantenbord: één scherm met alle leads en klanten. Kolommen per status,
 * per kaart het laatste gesprek en de volgende stap; slepen tussen kolommen,
 * zoeken en filteren, een lijstweergave, een zijpaneel per kaart en de import
 * van de klantlijst. De pagina (app/admin/(panel)/klantenbord) haalt de rijen
 * op; dit houdt ze bij zonder te herladen en vraagt de server alleen om de
 * wijziging.
 */

import type { InteresseSignaal } from "@/lib/interesse";

type Weergave = "bord" | "lijst";
type Filter = "alles" | "actie" | "zonder";

export default function Klantenbord({
  klanten: begin, gesprekken: beginGesprekken, koppelingen, bezoek, interesse, vandaag, weergave: beginWeergave, mailAan, ik, teDoen, partners, waarnemingen,
}: {
  klanten: Klant[];
  gesprekken: Gesprek[];
  koppelingen: Record<string, Koppeling[]>;
  /** Sitebezoek per kaart (recht `bezoek`); leeg zonder dat recht. */
  bezoek: Record<string, Bezoek>;
  /** Interesse per kaart (lib/interesse.ts): bekeek de lead het contactformulier, de prijzen, overstappen. */
  interesse: Record<string, InteresseSignaal[]>;
  vandaag: string;
  weergave: Weergave;
  mailAan: boolean;
  ik: string;
  /** Hoeveel rijen de werkrij van vandaag heeft (signalen, te laat, vandaag), voor de knop. */
  teDoen: number;
  /** De partners en resellers (0022), voor de koppeling op een kaart (0052). */
  partners: PartnerKort[];
  /** Waarneming (0060): per klant wie er nu of straks voor de klant is, als de casemanager er niet is. */
  waarnemingen: Record<string, DekkingPil>;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const [klanten, setKlanten] = useState(begin);
  const [gesprekken, setGesprekken] = useState(beginGesprekken);
  // Een nieuwe serverrender (na router.refresh of een revalidate) is de waarheid. Afgeleid tijdens
  // het renderen, niet in een effect: dat scheelt een render (zie ook Toast.tsx).
  const [vorige, setVorige] = useState({ begin, beginGesprekken });
  if (vorige.begin !== begin || vorige.beginGesprekken !== beginGesprekken) {
    setVorige({ begin, beginGesprekken });
    if (vorige.begin !== begin) setKlanten(begin);
    if (vorige.beginGesprekken !== beginGesprekken) setGesprekken(beginGesprekken);
  }

  const [weergave, setWeergave] = useState<Weergave>(beginWeergave);
  const [q, setQ] = useState("");
  const [eigenaar, setEigenaar] = useState("");
  const [partnerFilter, setPartnerFilter] = useState("");
  /** Alleen dit concern tonen (het id van het hoofdbedrijf), na een klik op de chip van een kaart. */
  const [concernFilter, setConcernFilter] = useState("");
  /** Welke concerns zijn uitgeklapt (het id van het hoofdbedrijf); standaard zie je alleen het hoofdbedrijf. */
  const [uitgeklapt, setUitgeklapt] = useState<Set<string>>(new Set());
  const wisselUitgeklapt = (w: string) => setUitgeklapt((oud) => {
    const nieuw = new Set(oud);
    if (!nieuw.delete(w)) nieuw.add(w);
    return nieuw;
  });
  /** Voorstellen om te koppelen die zijn weggeklikt ("idA|idB"), per browser onthouden. */
  const [nietKoppelen, setNietKoppelen] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const w = JSON.parse(localStorage.getItem("kb-niet-koppelen") || "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(w) && w.length) setNietKoppelen(new Set(w.filter((x) => typeof x === "string")));
    } catch {
      // geen opslag: dan komen weggeklikte voorstellen terug
    }
  }, []);
  const [filter, setFilter] = useState<Filter>("alles");
  const [toonInactief, setToonInactief] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [sleept, setSleept] = useState<string | null>(null);
  const [over, setOver] = useState<KlantStatus | null>(null);
  const [melding, setMelding] = useState<{ ok: boolean; tekst: string; n: number } | null>(null);

  const meld = useCallback((ok: boolean, tekst: string) => setMelding((m) => ({ ok, tekst, n: (m?.n ?? 0) + 1 })), []);
  useEffect(() => {
    if (!melding) return;
    const t = setTimeout(() => setMelding(null), 3800);
    return () => clearTimeout(t);
  }, [melding]);

  // De weergave in de URL, zodat een link naar de lijst ook de lijst opent; `null` als state, anders ziet Next hem niet (zie Toast.tsx).
  const kiesWeergave = (w: Weergave) => {
    setWeergave(w);
    const url = new URL(window.location.href);
    if (w === "lijst") url.searchParams.set("weergave", "lijst");
    else url.searchParams.delete("weergave");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  // #nieuw (uit het commandopalet) opent het formulier; #klant-<id> de kaart.
  useEffect(() => {
    const check = () => {
      const h = window.location.hash;
      if (h === "#nieuw") setOpen("nieuw");
      else if (h.startsWith("#klant-")) setOpen(h.slice(7));
      else if (h === "#import") setImportOpen(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);

  const eigenaren = useMemo(() => [...new Set(klanten.map((k) => k.eigenaar).filter((e): e is string => Boolean(e)))].sort((a, b) => a.localeCompare(b)), [klanten]);
  const perKlant = useMemo(() => {
    const m = new Map<string, Gesprek[]>();
    for (const g of gesprekken) {
      const l = m.get(g.klant_id) || [];
      l.push(g);
      m.set(g.klant_id, l);
    }
    for (const l of m.values()) l.sort((a, b) => b.op.localeCompare(a.op) || b.created_at.localeCompare(a.created_at));
    return m;
  }, [gesprekken]);

  const tel = telling(klanten, vandaag);
  // Werkgevers tellen, geen kaarten (0066): een concern met drie bv's is één klant.
  const wt = useMemo(() => werkgeverTelling(klanten), [klanten]);
  const concernVan = useMemo(() => concerns(klanten), [klanten]);
  const voorstellen = useMemo(() => koppelVoorstellen(klanten, nietKoppelen), [klanten, nietKoppelen]);
  const gefilterd = useMemo(() => {
    let lijst = zoekKlanten(klanten, q);
    if (q.trim()) {
      // Wie het hoofdbedrijf zoekt, vindt de bv's erbij.
      const gevonden = new Set(lijst.map((k) => k.id));
      lijst = klanten.filter((k) => gevonden.has(k.id) || (k.hoofd_id && gevonden.has(k.hoofd_id)));
    }
    if (concernFilter) lijst = lijst.filter((k) => werkgeverId(k) === concernFilter);
    if (eigenaar) lijst = lijst.filter((k) => (k.eigenaar || "") === eigenaar);
    if (partnerFilter) lijst = lijst.filter((k) => (k.partner_id || "") === partnerFilter);
    if (filter === "actie") lijst = lijst.filter((k) => ["te_laat", "vandaag"].includes(actieStand(k, vandaag)));
    if (filter === "zonder") lijst = lijst.filter((k) => k.status !== "inactief" && k.status !== "klant" && actieStand(k, vandaag) === "geen");
    return lijst;
  }, [klanten, q, eigenaar, partnerFilter, concernFilter, filter, vandaag]);
  const actiefFilter = Boolean(q.trim() || eigenaar || partnerFilter || concernFilter || filter !== "alles");
  const concernNaam = concernFilter ? concernVan.get(concernFilter)?.hoofd?.bedrijf || klanten.find((k) => k.id === concernFilter)?.bedrijf || "" : "";
  // Het concern is ontkoppeld terwijl het filter aan stond: dan valt er niets meer te filteren.
  if (concernFilter && !concernVan.has(concernFilter)) setConcernFilter("");
  const partnerVan = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
  // Alleen partners die op een kaart staan, in het filter.
  const partnersOpBord = useMemo(() => partners.filter((p) => klanten.some((k) => k.partner_id === p.id)), [partners, klanten]);

  /* ---------- wijzigingen uit het paneel en de kaarten ---------- */

  const zetKlant = useCallback((k: Klant, gesprek?: Gesprek | null) => {
    setKlanten((lijst) => (lijst.some((x) => x.id === k.id) ? lijst.map((x) => (x.id === k.id ? k : x)) : [k, ...lijst]));
    if (gesprek) setGesprekken((g) => (g.some((x) => x.id === gesprek.id) ? g : [gesprek, ...g]));
  }, []);

  /** Na koppelen of loskoppelen: alle kaarten van het concern in één keer, met hun tijdlijnregels. */
  const zetConcern = useCallback((bij: Klant[], nieuweGesprekken: Gesprek[]) => {
    const per = new Map(bij.map((k) => [k.id, k]));
    setKlanten((lijst) => lijst.map((x) => per.get(x.id) || x));
    if (nieuweGesprekken.length) setGesprekken((g) => [...nieuweGesprekken.filter((n) => !g.some((x) => x.id === n.id)), ...g]);
  }, []);

  const negeerVoorstel = (a: string, b: string) => {
    const volgende = new Set(nietKoppelen).add(paarSleutel(a, b));
    setNietKoppelen(volgende);
    try {
      localStorage.setItem("kb-niet-koppelen", JSON.stringify([...volgende].slice(-500)));
    } catch {
      // geen opslag
    }
  };

  /**
   * Een voorstel aannemen. Staat een van de twee al in een concern, dan komt de andere daarbij; staan ze
   * allebei los, dan kiest `kiesHoofd` het hoofdbedrijf (wisselen kan in het paneel).
   */
  const neemVoorstel = (a: Klant, b: Klant) => {
    const inConcern = (k: Klant) => Boolean(k.hoofd_id) || concernVan.has(k.id);
    const hoofd = inConcern(a) ? a : inConcern(b) ? b : kiesHoofd(a, b);
    const kind = hoofd === a ? b : a;
    start(async () => {
      const r = await koppelKlant(kind.id, hoofd.id);
      if (!r.ok) return meld(false, r.fout);
      zetConcern(r.klanten, r.gesprekken);
      const boven = r.klanten.find((x) => x.id === r.klanten.find((y) => y.id === kind.id)?.hoofd_id);
      meld(true, `${kind.bedrijf} hoort nu bij ${boven?.bedrijf || hoofd.bedrijf}.`);
    });
  };

  const verplaats = (id: string, status: KlantStatus) => {
    const k = klanten.find((x) => x.id === id);
    if (!k || k.status === status) return;
    const oud = k;
    setKlanten((lijst) => lijst.map((x) => (x.id === id ? { ...x, status, updated_at: new Date().toISOString() } : x)));
    start(async () => {
      const r = await zetKlantStatus(id, status);
      if (!r.ok) {
        setKlanten((lijst) => lijst.map((x) => (x.id === id ? oud : x)));
        meld(false, r.fout);
        return;
      }
      zetKlant(r.klant, r.gesprek ?? null);
    });
  };

  const naImport = (r: ImportResultaat) => {
    setImportOpen(false);
    if (!r.ok) return meld(false, r.fout);
    const delen = [
      r.nieuw ? `${r.nieuw} nieuw` : "",
      r.bijgewerkt ? `${r.bijgewerkt} bijgewerkt` : "",
      r.ongewijzigd ? `${r.ongewijzigd} ongewijzigd` : "",
      r.overgeslagen ? `${r.overgeslagen} overgeslagen` : "",
      r.stamkaarten ? `${r.stamkaarten} ${r.stamkaarten === 1 ? "stamkaart" : "stamkaarten"} aangevuld` : "",
    ].filter(Boolean);
    meld(true, `Klantlijst geïmporteerd: ${delen.join(", ") || "niets te doen"}.`);
    router.refresh();
  };

  const openKlant = open && open !== "nieuw" ? klanten.find((k) => k.id === open) || null : null;

  /* ---------- weergave ---------- */

  // De scrollende rijen (kolommen, cijfers) zijn `relative`: alles wat erin absoluut gepositioneerd is blijft dan
  // binnen de rij en maakt de pagina op een telefoon niet breder dan het scherm.
  const kolommen = KLANT_STATUS.filter((s) => s.key !== "inactief");
  const inactief = KLANT_STATUS[KLANT_STATUS.length - 1];
  const inactiefOpen = toonInactief || Boolean(sleept) || filter === "actie" || Boolean(q.trim());

  const concernChip = (k: Klant) => {
    const c = concernVan.get(werkgeverId(k));
    return c ? { hoofd: !k.hoofd_id, naam: c.hoofd?.bedrijf || k.bedrijf, aantal: c.leden.length, onKies: () => setConcernFilter(concernFilter === c.hoofdId ? "" : c.hoofdId) } : null;
  };

  const kolom = (s: (typeof KLANT_STATUS)[number], smal?: boolean) => {
    // Per werkgever één kaart (het hoofdbedrijf), op de plek van de dringendste kaart; de bv's klap je uit.
    // Wie zoekt of op één concern filtert, ziet alles.
    const kaarten = sorteerKaarten(gefilterd.filter((k) => k.status === s.key), vandaag);
    const allesOpen = Boolean(q.trim() || concernFilter);
    const rijen = inklappen(kaarten, uitgeklapt, allesOpen);
    const werkgevers = aantalWerkgevers(kaarten);
    const isOver = over === s.key && sleept;
    if (smal) {
      return (
        <button
          key={s.key}
          type="button"
          onClick={() => setToonInactief(true)}
          onDragOver={(e) => { e.preventDefault(); setOver(s.key); }}
          className={`flex w-[52px] shrink-0 flex-col items-center gap-3 rounded-[16px] border border-dashed py-4 text-[12px] font-bold ${isOver ? "border-[#312e82] bg-[#eef0ff]" : "border-black/15 text-black/45 hover:border-black/30"}`}
          title={`${s.label}: ${wt.inactief}. Klik om te tonen.`}
        >
          <span className="rounded-full bg-black/[0.06] px-2 py-0.5 tabular-nums">{wt.inactief}</span>
          <span className="[writing-mode:vertical-rl] rotate-180">{s.label}</span>
        </button>
      );
    }
    return (
      <section
        key={s.key}
        aria-label={`${s.label}, ${werkgeversTekst(werkgevers, kaarten.length)}`}
        data-kolom={s.key}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (over !== s.key) setOver(s.key);
        }}
        onDragLeave={(e) => {
          if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          const id = e.dataTransfer.getData("text/plain") || sleept;
          setOver(null);
          setSleept(null);
          if (id) verplaats(id, s.key);
        }}
        className={`flex w-[82vw] shrink-0 flex-col rounded-[16px] border transition-colors sm:w-[290px] ${isOver ? "border-[#312e82] bg-[#eef0ff]/60" : "border-transparent bg-black/[0.035]"}`}
      >
        <header className="flex items-start justify-between gap-2 px-3.5 pb-2 pt-3.5">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[13.5px] font-bold text-[#1c1a4e]">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.kleur }} />
              {s.label}
              <span data-kolom-aantal className="rounded-full bg-white px-2 py-px text-[11.5px] font-bold tabular-nums text-black/50 shadow-[0_1px_2px_rgba(18,16,60,0.06)]" title={werkgeversTekst(werkgevers, kaarten.length)}>{werkgevers}</span>
              {kaarten.length > werkgevers && <span className="text-[11.5px] font-semibold text-black/40">{kaarten.length} bv&apos;s</span>}
            </h2>
            <p className="mt-0.5 text-[11.5px] text-black/45">{s.uitleg}</p>
          </div>
          {s.key === "inactief" && (
            <button type="button" onClick={() => setToonInactief(false)} className="rounded-md p-1 text-black/35 hover:bg-white hover:text-[#1c1a4e]" aria-label="Inactief inklappen"><LuX className="text-[13px]" /></button>
          )}
        </header>
        <div className="flex min-h-[120px] flex-1 flex-col gap-2 px-2 pb-2">
          {rijen.map(({ kaart: k, bvs, kind }) => {
            const w = werkgeverId(k);
            const isOpen = uitgeklapt.has(w);
            const teLaat = bvs.filter((x) => actieStand(x, vandaag) === "te_laat").length;
            return (
              <div key={k.id} className={kind ? "ml-3 border-l-2 border-[#0b6477]/25 pl-2" : ""}>
                <KlantKaart
                  k={k}
                  koppelingen={koppelingen[k.id] || []}
                  bezoek={bezoek[k.id] || null}
                  interesse={interesse[k.id] || []}
                  partner={(k.partner_id && partnerVan.get(k.partner_id)) || null}
                  concern={concernChip(k)}
                  waarneming={waarnemingen[k.id] || null}
                  vandaag={vandaag}
                  open={open === k.id}
                  onOpen={() => setOpen(k.id)}
                  onStatus={(st) => verplaats(k.id, st)}
                  sleept={sleept === k.id}
                  onSleep={setSleept}
                />
                {bvs.length > 0 && !allesOpen && (
                  <button
                    type="button"
                    data-bvs-toggle={w}
                    aria-expanded={isOpen}
                    onClick={() => wisselUitgeklapt(w)}
                    className="mt-1 flex w-full items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-left text-[12px] font-semibold text-[#0b6477] hover:bg-[#e0f4f7]"
                  >
                    {isOpen ? <LuChevronDown className="text-[13px]" /> : <LuChevronRight className="text-[13px]" />}
                    {isOpen ? `Verberg ${bvs.length === 1 ? "de bv" : `de ${bvs.length} bv's`}` : `${bvs.length} ${bvs.length === 1 ? "bv" : "bv's"} in deze kolom`}
                    {!isOpen && teLaat > 0 && <span className="rounded-full bg-[#fdeef4] px-1.5 py-px text-[11px] font-bold text-[#e0356b]">{teLaat} te laat</span>}
                  </button>
                )}
              </div>
            );
          })}
          {kaarten.length === 0 && (
            <p className={`m-1 rounded-[12px] border border-dashed px-3 py-6 text-center text-[12.5px] ${isOver ? "border-[#312e82] text-[#312e82]" : "border-black/10 text-black/35"}`}>
              {isOver ? "Laat hier los" : s.key === "lead" && klanten.length === 0 ? "Zet je eerste lead op het bord" : "Niets hier"}
            </p>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-[26px] font-bold text-[#312e82]">Klantenbord</h1>
          <p className="text-[14.5px] text-black/50">Alle leads en klanten op één bord: waar ze staan, wat het laatste gesprek was en wat de volgende stap is. Sleep een kaart naar een andere kolom als het verder is.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[12px] bg-black/[0.05] p-1" role="tablist" aria-label="Weergave">
            {([["bord", "Bord", LuLayoutGrid], ["lijst", "Lijst", LuList]] as const).map(([w, label, Icoon]) => (
              <button
                key={w}
                type="button"
                role="tab"
                aria-selected={weergave === w}
                onClick={() => kiesWeergave(w)}
                className={`inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[13px] font-semibold transition ${weergave === w ? "bg-white text-[#312e82] shadow-[0_1px_3px_rgba(18,16,60,0.12)]" : "text-black/55 hover:text-[#1c1a4e]"}`}
              >
                <Icoon className="text-[14px]" /> {label}
              </button>
            ))}
          </div>
          {/* De klantenlijst met stamkaart (0048): alle klanten onder elkaar, per klant bedrijfsgegevens, documenten en tariefafspraken. */}
          <Link href="/admin/klanten" className="abtn-ghost"><LuIdCard /> Alle klanten</Link>
          <Link href="/admin/klantenbord/vandaag" className={`abtn-ghost ${teDoen ? "!border-[#e75387]/40 !text-[#e0356b]" : ""}`}>
            <LuPhoneCall /> Vandaag{teDoen ? <span className="rounded-full bg-[#e75387] px-1.5 py-px text-[11px] font-bold text-white">{teDoen}</span> : null}
          </Link>
          <button type="button" onClick={() => setImportOpen(true)} className="abtn-ghost"><LuUpload /> Klantlijst importeren</button>
          <button type="button" onClick={() => setOpen("nieuw")} className="abtn"><LuPlus /> Nieuwe lead of klant</button>
        </div>
      </div>

      <div className="kb-kpis relative -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-5">
        <Kpi label="Te doen" waarde={String(tel.teLaat + tel.vandaag)} sub={tel.teLaat ? `${tel.teLaat} te laat · ${tel.vandaag} vandaag` : tel.vandaag ? `${tel.vandaag} vandaag` : "niets te laat"} accent={tel.teLaat ? "roze" : tel.vandaag ? "oranje" : undefined} onClick={() => setFilter(filter === "actie" ? "alles" : "actie")} actief={filter === "actie"} />
        <Kpi label="Leads en gesprekken" waarde={String(wt.lead + wt.gesprek)} sub={`${wt.lead} lead · ${wt.gesprek} in gesprek`} />
        <Kpi label="Offertes" waarde={String(wt.offerte + wt.akkoord)} sub={`${wt.offerte} uit · ${wt.akkoord} akkoord`} />
        <Kpi label="Inrichten" waarde={String(wt.inrichten)} sub="contract retour, React2u aan zet" accent={wt.inrichten ? "oranje" : undefined} />
        <Kpi label="Klanten" waarde={String(wt.klant)} sub={[tel.klant > wt.klant ? `${tel.klant} bv's` : "", wt.inactief ? `${wt.inactief} inactief` : ""].filter(Boolean).join(" · ") || "ingericht en live"} accent="groen" />
      </div>

      {voorstellen.length > 0 && (
        <section className="acard border-l-[3px] border-l-[#0b6477] p-4 sm:p-5" aria-labelledby="kb-voorstellen" data-koppel-voorstellen>
          <h2 id="kb-voorstellen" className="flex items-center gap-2 text-[14px] font-bold text-[#1c1a4e]"><LuLink2 className="text-[#0b6477]" /> Dezelfde werkgever?</h2>
          <p className="mt-0.5 text-[13px] text-black/50">Deze kaarten delen een domein, telefoonnummer of adres. Koppel ze als het bv&apos;s van één werkgever zijn: dan telt hij één keer.</p>
          <ul className="mt-3 grid gap-2 lg:grid-cols-2">
            {voorstellen.slice(0, 4).map(({ a, b, reden }) => (
              <li key={paarSleutel(a.id, b.id)} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-black/[0.07] bg-white px-3 py-2.5">
                <span className="min-w-0 flex-1 text-[13.5px]">
                  <button type="button" onClick={() => setOpen(a.id)} className="font-semibold text-[#312e82] hover:underline">{a.bedrijf}</button>
                  <span className="text-black/40"> en </span>
                  <button type="button" onClick={() => setOpen(b.id)} className="font-semibold text-[#312e82] hover:underline">{b.bedrijf}</button>
                  <span className="block text-[12px] text-[#0b6477]">{reden}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <button type="button" onClick={() => negeerVoorstel(a.id, b.id)} className="abtn-ghost !px-3 !py-1 !text-[12.5px]">Nee, los</button>
                  <button type="button" onClick={() => neemVoorstel(a, b)} className="abtn !px-3 !py-1 !text-[12.5px]"><LuLink2 /> Koppelen</button>
                </span>
              </li>
            ))}
          </ul>
          {voorstellen.length > 4 && <p className="mt-2 text-[12.5px] text-black/45">En nog {voorstellen.length - 4}; ze komen hier zodra je deze hebt beoordeeld.</p>}
        </section>
      )}

      <section className="acard overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] px-4 py-3 sm:px-6">
          <label className="relative min-w-[200px] flex-1 sm:max-w-[320px]">
            <LuSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] text-black/35" />
            <input
              className="ainput !py-2 !pl-9 !text-[14px]"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Zoek op bedrijf, naam, telefoon of wat besproken is"
              aria-label="Zoek op het klantenbord"
            />
          </label>
          {eigenaren.length > 0 && (
            <select value={eigenaar} onChange={(e) => setEigenaar(e.target.value)} className="ainput !w-auto !py-2 !text-[13.5px]" aria-label="Eigenaar">
              <option value="">Iedereen</option>
              {eigenaren.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          )}
          {partnersOpBord.length > 0 && (
            <select value={partnerFilter} onChange={(e) => setPartnerFilter(e.target.value)} className="ainput !w-auto !py-2 !text-[13.5px]" aria-label="Reseller of partner">
              <option value="">Alle partners</option>
              {partnersOpBord.map((p) => <option key={p.id} value={p.id}>via {p.kantoor}</option>)}
            </select>
          )}
          {concernFilter && (
            <button type="button" onClick={() => setConcernFilter("")} className="apill !py-1.5 bg-[#e0f4f7] text-[13px] text-[#0b6477] hover:brightness-95" title="Toon weer alle werkgevers" data-concern-filter>
              <LuBuilding2 className="text-[13px]" /> {concernNaam} en bv&apos;s <LuX className="text-[12px]" />
            </button>
          )}
          <nav className="flex flex-wrap gap-1.5" aria-label="Filter">
            {([["alles", "Alles"], ["actie", "Actie vandaag of te laat"], ["zonder", "Zonder volgende stap"]] as const).map(([f, label]) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={`apill !py-1.5 text-[13px] ${filter === f ? "bg-[#312e82] text-white" : "bg-black/[0.04] text-black/60 hover:bg-black/[0.07]"}`} aria-pressed={filter === f}>
                {label}
              </button>
            ))}
          </nav>
          <span className="ml-auto text-[12.5px] text-black/45" data-bord-aantal title="Een werkgever met meerdere bv's telt één keer">{actiefFilter ? `${aantalWerkgevers(gefilterd)} van ${werkgeversTekst(wt.werkgevers, wt.kaarten)}` : werkgeversTekst(wt.werkgevers, wt.kaarten)}</span>
        </div>

        {weergave === "lijst" ? (
          gefilterd.length === 0 ? <Leeg klanten={klanten.length} actiefFilter={actiefFilter} onNieuw={() => setOpen("nieuw")} onImport={() => setImportOpen(true)} /> : (
            <KlantLijst klanten={gefilterd} koppelingen={koppelingen} partnerVan={partnerVan} concernVan={concernVan} onConcern={(id) => setConcernFilter(concernFilter === id ? "" : id)} vandaag={vandaag} open={open} onOpen={setOpen} />
          )
        ) : klanten.length === 0 ? (
          <Leeg klanten={0} actiefFilter={false} onNieuw={() => setOpen("nieuw")} onImport={() => setImportOpen(true)} />
        ) : (
          <div className="kb-bord relative flex gap-3 overflow-x-auto px-3 py-3 sm:px-4 sm:py-4" onDragEnd={() => { setSleept(null); setOver(null); }}>
            {kolommen.map((s) => kolom(s))}
            {inactiefOpen ? kolom(inactief) : kolom(inactief, true)}
          </div>
        )}
      </section>

      {open && (
        <KlantPaneel
          key={open}
          klant={openKlant}
          gesprekken={openKlant ? perKlant.get(openKlant.id) || [] : []}
          koppelingen={openKlant ? koppelingen[openKlant.id] || [] : []}
          bezoek={openKlant ? bezoek[openKlant.id] || null : null}
          interesse={openKlant ? interesse[openKlant.id] || [] : []}
          vandaag={vandaag}
          eigenaren={eigenaren}
          mailAan={mailAan}
          ik={ik}
          partners={partners}
          alle={klanten}
          onConcern={zetConcern}
          onOpen={setOpen}
          onClose={() => setOpen(null)}
          onKlant={(k, g) => {
            const nieuw = !klanten.some((x) => x.id === k.id);
            zetKlant(k, g);
            if (nieuw) {
              setOpen(k.id);
              router.refresh();
            }
          }}
          onGesprekWeg={(k, id) => {
            setGesprekken((g) => g.filter((x) => x.id !== id));
            zetKlant(k);
          }}
          onVerwijderd={(id) => {
            setKlanten((lijst) => lijst.filter((x) => x.id !== id));
            setOpen(null);
          }}
          meld={meld}
        />
      )}
      {importOpen && <KlantImport bestaande={klanten} vandaag={vandaag} onClose={() => setImportOpen(false)} onKlaar={naImport} />}

      <BelAfloop vandaag={vandaag} onKlant={(k, g) => { zetKlant(k, g); meld(true, `${k.bedrijf}: vastgelegd.`); }} />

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

function Kpi({ label, waarde, sub, accent, onClick, actief }: { label: string; waarde: string; sub: string; accent?: "groen" | "oranje" | "roze"; onClick?: () => void; actief?: boolean }) {
  const kleur = accent === "groen" ? "text-[#0a7a4b]" : accent === "oranje" ? "text-[#b86e00]" : accent === "roze" ? "text-[#e0356b]" : "text-[#1c1a4e]";
  const inhoud = (
    <>
      <p className="whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.08em] text-black/45 sm:text-[11.5px]">{label}</p>
      <p className={`mt-1.5 font-heading text-[24px] font-bold leading-none sm:mt-2 sm:text-[28px] ${kleur}`}>{waarde}</p>
      <p className="mt-1.5 whitespace-nowrap text-[12px] text-black/45 sm:mt-2 sm:whitespace-normal sm:text-[12.5px]">{sub}</p>
    </>
  );
  const vorm = "acard min-w-[160px] shrink-0 p-4 text-left sm:min-w-0 sm:p-5";
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={actief} className={`${vorm} transition hover:border-[#312e82]/40 ${actief ? "!border-[#312e82] ring-1 ring-[#312e82]" : ""}`}>
        {inhoud}
      </button>
    );
  }
  return <div className={vorm}>{inhoud}</div>;
}

function Leeg({ klanten, actiefFilter, onNieuw, onImport }: { klanten: number; actiefFilter: boolean; onNieuw: () => void; onImport: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef0ff] text-[22px] text-[#312e82]"><LuLayoutGrid /></span>
      <p className="text-[15px] font-semibold text-[#1c1a4e]">{klanten === 0 ? "Het bord is nog leeg" : actiefFilter ? "Niets gevonden met deze zoekvraag of dit filter" : "Niets in deze weergave"}</p>
      {klanten === 0 && (
        <>
          <p className="max-w-[460px] text-[13.5px] text-black/50">Importeer je klantlijst uit Excel, of zet je eerste lead erop. Per kaart houd je het laatste gesprek en de volgende stap bij.</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={onImport} className="abtn-ghost"><LuUpload /> Klantlijst importeren</button>
            <button type="button" onClick={onNieuw} className="abtn"><LuPlus /> Nieuwe lead of klant</button>
          </div>
        </>
      )}
    </div>
  );
}
