import Link from "next/link";
import { LuCheck, LuMinus } from "react-icons/lu";
import { outfit } from "./HomeVerhaal";
import { NAVY, PINK, TEAL, ORANGE, SKY, BODY, MUTE, LINE, SOFT, LAV, kop, BREED, Eyebrow, Kruimels, Pijl, Vink, Strook } from "./Gedeeld";
import Beeld from "@/components/site/Beeld";
import BedrijfsartsFormulier from "./BedrijfsartsFormulier";
import WachttijdTool from "./collectief/WachttijdTool";
import WeekPlanner from "./collectief/WeekPlanner";
import { Zegel } from "./collectief/Zegel";
import { conceptenActief } from "@/lib/concept";
import { BELOFTE_WERKDAGEN, binnenBelofte, heeftMeting, metingReeks, periodeKort, wachttijdGetal, type BelofteSettings } from "@/lib/collectief";
import { metJaar, type TarievenSettings } from "@/lib/tarieven";
import { pad, telefoonInTaal, type Taal } from "@/lib/taal";
import { woordenboek } from "@/lib/woordenboek";

/* eslint-disable @typescript-eslint/no-explicit-any */

/*
 * De blokken van het bedrijfsartsencollectief (lib/collectief.ts), in de taal
 * van het startscherm en de homepage (HomeVerhaal.tsx): grote koppen in drie
 * kleuren, mensen in ronde foto's tussen gekleurde stippen, zand en wit om en
 * om, indigo voor het slot, roze alleen voor de hoofdactie.
 *
 * /zelfstandig-bedrijfsarts (voor artsen)
 * - bcManifest:    de kop als manifest, met de constellatie van foto's;
 * - bcVerdeling:   wat jij houdt, wat wij doen;
 * - bcWeek:        de weekplanner (collectief/WeekPlanner.tsx);
 * - bcVergelijk:   loondienst, detachering of het collectief, naast elkaar;
 * - bcTransparant: wat de werkgever betaalt staat open, jouw aandeel is afgesproken;
 * - bcPunten:      korte punten met een gekleurde streep;
 * - bcWoord:       een citaat, pas live met `goedgekeurd: true`;
 * - bcAanmelden:   het kennismaakformulier.
 *
 * /snel-een-bedrijfsarts (voor werkgevers)
 * - bcBelofte:     de kop met het zegel en de meter (gemeten wachttijd uit
 *                  Instellingen, met de maanden ervoor);
 * - bcDagen:       van melding tot spreekuur, dag voor dag;
 * - bcWachttijd:   de rekenhulp (collectief/WachttijdTool.tsx);
 * - bcGezichten:   de vaste bedrijfsartsen als constellatie; een arts staat
 *                  pas live met `bevestigd: true`, tot die tijd de regio's;
 * - bcVergelijk, bcPunten, bcStrook zoals hierboven.
 */

type Crumb = { label: string; href: string };
type Ctx = { lang?: Taal; crumbs?: Crumb[]; belofte?: BelofteSettings; tarieven?: TarievenSettings };

const ROOD = "#CA152A";

function anker(d: any) {
  return d.anchor ? { id: d.anchor, className: "scroll-mt-28" } : {};
}

function Knop({ href, children, stijl = "roze" }: { href: string; children: React.ReactNode; stijl?: "roze" | "rand" | "wit" | "witrand" }) {
  const kleur = {
    roze: "hv-btn hv-btn-roze",
    rand: "hv-btn hv-btn-rand",
    wit: "hv-btn bg-white text-[#322E83] border-[1.5px] border-white hover:bg-[#ECEBF5]",
    witrand: "hv-btn border-[1.5px] border-white/50 text-white hover:bg-white/10",
  }[stijl];
  const cls = `${kleur} inline-flex h-[54px] items-center gap-2.5 whitespace-nowrap rounded-full px-6 text-[15px] font-bold`;
  const extern = /^(tel:|mailto:|#|https?:)/.test(href);
  return extern ? <a href={href} className={cls}>{children}<Pijl /></a> : <Link href={href} className={cls}>{children}<Pijl /></Link>;
}

function Knoppen({ list }: { list: any[] }) {
  if (!list?.length) return null;
  return (
    <div className="flex flex-wrap gap-2.5 pt-1">
      {list.map((k, i) => <Knop key={i} href={k.href} stijl={i ? "rand" : "roze"}>{k.label}</Knop>)}
    </div>
  );
}

/** Eyebrow en kop links, de toelichting rechts: dezelfde sectiekop als op /werkgevers. */
function Sectiekop({ d, size = 46, kleur = PINK }: { d: any; size?: number; kleur?: string }) {
  return (
    <div className="grid gap-5 lg:grid-cols-12 lg:items-end lg:gap-6">
      <div className="flex flex-col gap-4 lg:col-span-7">
        {d.eyebrow && <Eyebrow kleur={kleur}>{d.eyebrow}</Eyebrow>}
        <h2 className={`${kop} m-0 whitespace-pre-line text-balance leading-[1.08] tracking-[-0.9px]`} style={{ color: NAVY, fontSize: `clamp(32px, 4vw, ${size}px)` }}>{d.heading}</h2>
      </div>
      {d.text && <p className="m-0 text-[16.5px] leading-[1.7] md:text-[17.5px] lg:col-span-4 lg:col-start-9" style={{ color: BODY }}>{d.text}</p>}
    </div>
  );
}

/** Het label Concept op iets dat alleen staging toont. */
function ConceptLabel({ tekst, className = "absolute right-5 top-5 z-10" }: { tekst?: string; className?: string }) {
  return (
    <span className={`${className} rounded-full px-3 py-1 text-[12px] font-bold uppercase tracking-[1px]`} style={{ background: "#FFF4D6", color: "#8A5A00" }}>
      {tekst || "Concept"}
    </span>
  );
}

function initialen(naam: string): string {
  return naam.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

/** Home › … › deze pagina, uit het kruimelpad dat de pagina meegeeft. */
function kruimels(ctx: Ctx | undefined, taal: Taal) {
  const t = woordenboek(taal);
  const crumbs = ctx?.crumbs ?? [];
  return [{ label: t.algemeen.home, href: pad(taal, "home") }, ...crumbs.map((c, i) => (i === crumbs.length - 1 ? { label: c.label } : c))];
}

/* ---------- De constellatie: ronde foto's tussen gekleurde stippen ---------- */

// Op een vlak van 640×620, in procenten zodat hij meeschaalt (zoals op de homepage).
const CW = 640, CH = 620;
const pct = (v: number, of: number) => `${(v / of) * 100}%`;
const STIPPEN: [number, number, number, string, number][] = [
  [250, 10, 46, TEAL, 2], [318, 36, 34, TEAL, 1], [560, 60, 40, NAVY, 3], [140, 96, 30, SKY, 1],
  [40, 410, 54, ORANGE, 2], [96, 478, 30, ORANGE, 1],
  [470, 320, 62, PINK, 3], [480, 420, 38, ROOD, 1], [550, 390, 30, ROOD, 2], [596, 340, 44, ROOD, 3],
  [200, 560, 34, PINK, 1], [450, 540, 26, PINK, 2],
];
const PLEKKEN: [number, number, number, number][] = [[330, 70, 200, 1], [70, 160, 220, 3], [320, 380, 170, 2]];
const CIRKEL_TINT = [LAV, "#E5F5F4", "#FDECF4"];
const CIRKEL_KLEUR = [NAVY, TEAL, PINK];

type Cirkel = { image?: string; alt?: string; focus?: string; naam?: string; sub?: string; concept?: string };

/**
 * Drie cirkels: een foto, of zonder foto een tint met de initialen (of een
 * stip) en daaronder een naam en een regel. Decoratie als er niets te zeggen
 * is; met namen een lijst, want dan staan er mensen op.
 */
function Constellatie({ cirkels, decoratie }: { cirkels: Cirkel[]; decoratie?: boolean }) {
  const drie = cirkels.slice(0, 3);
  return (
    <div aria-hidden={decoratie || undefined} className="relative mx-auto w-full max-w-[600px] lg:ml-auto" style={{ aspectRatio: `${CW} / ${CH}` }}>
      {STIPPEN.map(([x, y, s, c, f], i) => (
        <span key={`s${i}`} aria-hidden className={`hv-f${f} absolute rounded-full`} style={{ left: pct(x, CW), top: pct(y, CH), width: pct(s, CW), aspectRatio: "1", background: c }} />
      ))}
      {drie.map((c, i) => {
        const [x, y, s, f] = PLEKKEN[i];
        return (
          <div key={`c${i}`} className={`hv-f${f} absolute flex flex-col items-center gap-2`} style={{ left: pct(x, CW), top: pct(y, CH), width: pct(s, CW) }}>
            <span className="relative block w-full overflow-hidden rounded-full" style={{ aspectRatio: "1", containerType: "inline-size", background: CIRKEL_TINT[i], boxShadow: "0 0 0 6px #ffffff, 0 30px 60px -30px rgba(50,46,131,.5)" }}>
              {c.image ? (
                <Beeld src={c.image} alt={c.alt || c.naam || ""} fill sizes={`(min-width: 1440px) ${s}px, (min-width: 768px) ${Math.round((s / CW) * 50)}vw, ${Math.round((s / CW) * 100)}vw`} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: c.focus || "50% 40%" }} />
              ) : c.naam ? (
                <span className={`${kop} absolute inset-0 grid place-items-center text-[clamp(22px,22cqw,44px)] tracking-[-1px]`} style={{ color: CIRKEL_KLEUR[i] }}>{initialen(c.naam)}</span>
              ) : (
                <span className="absolute inset-0 grid place-items-center px-[12%] text-center text-[clamp(12px,8cqw,17px)] font-bold leading-[1.25]" style={{ color: CIRKEL_KLEUR[i] }}>
                  <span className="flex flex-col items-center gap-2">
                    <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: CIRKEL_KLEUR[i] }} />{c.sub}
                  </span>
                </span>
              )}
            </span>
            {(c.naam || c.concept) && (
              <span className="flex flex-col items-center gap-0.5 text-center">
                {c.naam && <span className="rounded-full bg-white px-3 py-1 text-[13.5px] font-bold leading-tight md:text-[15px]" style={{ color: NAVY, boxShadow: "0 6px 16px -8px rgba(50,46,131,.35)" }}>{c.naam}</span>}
                {c.naam && c.sub && <span className="text-[12.5px] font-bold md:text-[13.5px]" style={{ color: MUTE }}>{c.sub}</span>}
                {c.concept && <ConceptLabel tekst={c.concept} className="mt-1" />}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Manifest: de kop van /zelfstandig-bedrijfsarts ---------- */

const KOP_KLEUREN = [NAVY, TEAL, PINK];

export function BcManifest({ d, asH1, ctx }: { d: any; asH1?: boolean; ctx?: Ctx }) {
  const H = asH1 ? "h1" : "h2";
  const taal: Taal = ctx?.lang ?? "nl";
  const lines: string[] = (d.lines || []).filter(Boolean);
  const kern: string[] = d.kern || [];
  const fotos: Cirkel[] = (d.photos || []).filter((p: any) => p?.image);
  return (
    <section aria-label={d.eyebrow || lines[0] || d.heading} className={`hv ${outfit.variable}`} style={{ background: SOFT }}>
      <div className={`${BREED} grid items-center gap-10 pb-14 pt-6 md:grid-cols-12 md:gap-6 md:pb-24 md:pt-10 lg:pb-[104px] lg:pt-14`}>
        <div className="flex flex-col gap-6 md:col-span-6 lg:col-span-5">
          <Kruimels items={kruimels(ctx, taal)} taal={taal} />
          {d.eyebrow && <Eyebrow kleur={TEAL}>{d.eyebrow}</Eyebrow>}
          <H className={`${kop} m-0 text-balance text-[40px] leading-[1.02] tracking-[-1.2px] md:text-[46px] lg:text-[58px] lg:tracking-[-1.8px]`}>
            {lines.map((l, i) => <span key={i} className="block" style={{ color: KOP_KLEUREN[i % 3] }}>{l}</span>)}
          </H>
          {d.text && <p className="m-0 max-w-[560px] text-[17px] leading-[1.7] md:text-[19px]" style={{ color: BODY }}>{d.text}</p>}
          <Knoppen list={d.buttons} />
          {kern.length > 0 && (
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0 pt-2">
              {kern.map((k, i) => (
                <li key={i} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[14px] font-bold" style={{ color: NAVY }}>
                  <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: KOP_KLEUREN[i % 3] }} />{k}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="md:col-span-6 lg:col-span-7 lg:col-start-6">
          <Constellatie cirkels={fotos} decoratie={fotos.every((f) => !f.alt)} />
        </div>
      </div>
    </section>
  );
}

/* ---------- De belofte: kop met zegel en meter (/snel-een-bedrijfsarts) ---------- */

function vul(s: unknown, w: Record<string, string>): string {
  return String(s ?? "").replace(/\{(\w+)\}/g, (_, k) => w[k] ?? "");
}

/** De schaal onder de meter: nul tot zeven werkdagen, groen tot de belofte, roze erna, een stip op de meting. */
function Schaal({ n }: { n: number | null }) {
  const max = 7;
  const grens = (BELOFTE_WERKDAGEN / max) * 100;
  const pos = n === null ? null : (Math.min(Math.max(n, 0.15), max) / max) * 100;
  const binnen = n !== null && n <= BELOFTE_WERKDAGEN;
  return (
    <div role={n === null ? undefined : "img"} aria-hidden={n === null ? true : undefined}
      aria-label={n === null ? undefined : `Gemeten ${String(n).replace(".", ",")} werkdagen; de belofte is binnen ${BELOFTE_WERKDAGEN} werkdagen`} className="flex flex-col gap-2">
      <div className="relative flex h-3 w-full">
        <span className="h-full rounded-l-full" style={{ width: `${grens}%`, background: "#CDEBE9" }} />
        <span className="h-full flex-1 rounded-r-full" style={{ background: "#F9D7E6" }} />
        <span aria-hidden className="absolute top-[-4px] h-5 w-px" style={{ left: `${grens}%`, background: NAVY, opacity: 0.35 }} />
        {pos !== null && (
          <span className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white" style={{ left: `${pos}%`, background: binnen ? TEAL : PINK, boxShadow: "0 2px 8px rgba(50,46,131,0.25)" }} />
        )}
      </div>
      <div className="relative h-4 text-[12px] font-bold" style={{ color: MUTE }}>
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${grens}%` }}>{BELOFTE_WERKDAGEN} werkdagen</span>
        <span className="absolute right-0">{max}+</span>
      </div>
    </div>
  );
}

/** De maanden ervoor als staafjes: hoe hoger, hoe langer de wachttijd; groen binnen de belofte, roze erbuiten. */
function Maanden({ b, m }: { b: BelofteSettings; m: any }) {
  const reeks = metingReeks(b, 6);
  if (reeks.length < 2) return null;
  const max = 7;
  return (
    <div className="flex flex-col gap-2 border-t pt-4" style={{ borderColor: LINE }}>
      <span className="text-[12.5px] font-bold uppercase tracking-[1.2px]" style={{ color: MUTE }}>{m.maandenKop || "De maanden ervoor"}</span>
      <ol className="m-0 flex list-none items-end gap-2 p-0" aria-label={m.maandenKop || "De maanden ervoor"}>
        {reeks.map((x) => {
          const n = wachttijdGetal(x) ?? 0;
          const h = Math.max(8, Math.min(n / max, 1) * 56);
          const binnen = n <= BELOFTE_WERKDAGEN;
          return (
            <li key={x.periode} className="flex flex-1 flex-col items-center gap-1" aria-label={`${x.periode}: ${x.wachttijd} werkdagen`}>
              <span className="text-[12px] font-bold" style={{ color: binnen ? TEAL : PINK }}>{x.wachttijd}</span>
              <span className="w-full rounded-t-[6px]" style={{ height: h, background: binnen ? TEAL : PINK, opacity: 0.85 }} />
              <span className="text-[11.5px] font-bold uppercase" style={{ color: MUTE }}>{periodeKort(x.periode)}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Meter({ m, b }: { m: any; b: BelofteSettings | undefined }) {
  const meting = b && heeftMeting(b) ? b : null;
  const n = meting ? wachttijdGetal(meting) : null;
  const ok = meting ? binnenBelofte(meting) : null;
  const w = { periode: meting?.periode ?? "", wachttijd: meting?.wachttijd ?? "", aantal: meting?.aantal ?? "" };
  return (
    <div className="relative z-10 mx-3 -mt-10 flex flex-col gap-5 rounded-[24px] bg-white p-6 shadow-[0_30px_60px_-30px_rgba(50,46,131,0.35)] md:mx-8 md:-mt-14 md:p-7">
      <span className="flex items-center gap-2.5 text-[13px] font-bold uppercase tracking-[1.6px]" style={{ color: NAVY }}>
        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: TEAL }} />{m.kop}
      </span>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <span className="text-[13.5px] font-bold" style={{ color: MUTE }}>{m.belofteLabel}</span>
          <span className={`${kop} text-[26px] leading-[1.05] tracking-[-0.7px] md:text-[28px]`} style={{ color: NAVY }}>{m.belofteWaarde}</span>
        </div>
        <div className="flex flex-col gap-1">
          {meting ? (
            <>
              <span className="text-[13.5px] font-bold" style={{ color: MUTE }}>{vul(m.gemetenLabel, w)}</span>
              <span className={`${kop} text-[26px] leading-[1.05] tracking-[-0.7px] md:text-[28px]`} style={{ color: ok ? TEAL : PINK }}>{vul(m.gemetenWaarde, w)}</span>
              {meting.aantal && <span className="text-[13.5px]" style={{ color: MUTE }}>{vul(m.gemetenSub, w)}</span>}
            </>
          ) : (
            <span className="text-[14.5px] leading-[1.55]" style={{ color: BODY }}>{m.leeg}</span>
          )}
        </div>
      </div>
      <Schaal n={n} />
      {b && <Maanden b={b} m={m} />}
      {m.uitleg && <p className="m-0 text-[13px] leading-[1.55]" style={{ color: MUTE }}>{m.uitleg}</p>}
    </div>
  );
}

const FEIT_KLEUREN = [PINK, ORANGE, TEAL];

function Feiten({ feiten }: { feiten: any[] }) {
  if (!feiten.length) return null;
  return (
    <div className="grid gap-8 md:grid-cols-3 md:gap-10">
      {feiten.map((f, i) => (
        <div key={i} className="flex flex-col gap-3 border-t-[3px] pt-6" style={{ borderColor: FEIT_KLEUREN[i % FEIT_KLEUREN.length] }}>
          <span className={`${kop} flex items-baseline gap-2.5 leading-none`} style={{ color: NAVY }}>
            <span className="text-[52px] tracking-[-2px] md:text-[64px]">{f.getal}</span>
            <span className="text-[18px] font-bold tracking-[-0.3px] md:text-[20px]">{f.eenheid}</span>
          </span>
          <span className="text-[16px] leading-[1.65] md:text-[16.5px]" style={{ color: BODY }}>{f.tekst}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * De meter als eigen strook onder de kop (de kop zelf is een dgKop, zoals op
 * /werkgevers): het zegel, de belofte, de meting en de schaal naast elkaar in
 * één kaart, daaronder de uitleg en de drie feiten. Niets overlapt de foto.
 */
export function BcMeter({ d, ctx }: { d: any; ctx?: Ctx }) {
  const m = d.meter || {};
  const b = ctx?.belofte;
  const meting = b && heeftMeting(b) ? b : null;
  const n = meting ? wachttijdGetal(meting) : null;
  const ok = meting ? binnenBelofte(meting) : null;
  const w = { periode: meting?.periode ?? "", wachttijd: meting?.wachttijd ?? "", aantal: meting?.aantal ?? "" };
  const feiten: any[] = d.feiten || [];
  return (
    <section aria-label={m.kop || d.heading} {...anker(d)} className={`hv ${outfit.variable} bg-white`}>
      <div className={`${BREED} flex flex-col gap-10 py-10 md:gap-14 md:py-16`}>
        <div className="grid items-center gap-8 rounded-[28px] border bg-white px-6 py-8 md:grid-cols-12 md:gap-6 md:px-10 md:py-10" style={{ borderColor: LINE, boxShadow: "0 30px 60px -40px rgba(50,46,131,0.3)" }}>
          <div className="flex justify-center md:col-span-2 md:justify-start">
            <Zegel size={150} />
          </div>
          <div className="flex flex-col gap-1 md:col-span-3">
            <span className="flex items-center gap-2.5 text-[13px] font-bold uppercase tracking-[1.6px]" style={{ color: NAVY }}>
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: TEAL }} />{m.belofteLabel}
            </span>
            <span className={`${kop} text-[30px] leading-[1.05] tracking-[-0.9px] md:text-[34px]`} style={{ color: NAVY }}>{m.belofteWaarde}</span>
            {m.belofteSub && <span className="text-[14.5px] leading-[1.5]" style={{ color: BODY }}>{m.belofteSub}</span>}
          </div>
          <div className="flex flex-col gap-1 md:col-span-3">
            <span className="flex items-center gap-2.5 text-[13px] font-bold uppercase tracking-[1.6px]" style={{ color: NAVY }}>
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: meting ? (ok ? TEAL : PINK) : "#D9D8E6" }} />{meting ? vul(m.gemetenLabel, w) : m.kop}
            </span>
            {meting ? (
              <>
                <span className={`${kop} text-[30px] leading-[1.05] tracking-[-0.9px] md:text-[34px]`} style={{ color: ok ? TEAL : PINK }}>{vul(m.gemetenWaarde, w)}</span>
                {meting.aantal && <span className="text-[14.5px] leading-[1.5]" style={{ color: BODY }}>{vul(m.gemetenSub, w)}</span>}
              </>
            ) : (
              <span className="text-[15px] leading-[1.55]" style={{ color: BODY }}>{m.leeg}</span>
            )}
          </div>
          <div className="flex flex-col gap-5 md:col-span-4">
            <Schaal n={n} />
            {b && <Maanden b={b} m={m} />}
          </div>
        </div>
        {m.uitleg && <p className="m-0 -mt-4 max-w-[820px] text-[14px] leading-[1.6] md:-mt-8" style={{ color: MUTE }}>{m.uitleg}</p>}
        <Feiten feiten={feiten} />
      </div>
    </section>
  );
}

export function BcBelofte({ d, asH1, ctx }: { d: any; asH1?: boolean; ctx?: Ctx }) {
  const H = asH1 ? "h1" : "h2";
  const taal: Taal = ctx?.lang ?? "nl";
  const lines: string[] = (d.lines || (d.heading ? String(d.heading).split("\n") : [])).filter(Boolean);
  const feiten: any[] = d.feiten || [];
  return (
    <section aria-label={d.eyebrow || lines.join(" ")} className={`hv ${outfit.variable} bg-white px-[6px] pt-4 md:px-10 md:pt-8 lg:px-16 xl:mx-auto xl:max-w-[1440px] xl:px-[120px]`} style={{ color: NAVY }}>
      <div className="relative overflow-hidden rounded-[28px] md:rounded-[36px]" style={{ background: LAV }}>
        <span aria-hidden className="absolute right-[-160px] top-[-220px] h-[640px] w-[640px] rounded-full" style={{ background: NAVY, opacity: 0.07 }} />
        <span aria-hidden className="absolute bottom-[-260px] left-[-120px] h-[420px] w-[420px] rounded-full" style={{ background: TEAL, opacity: 0.08 }} />
        <div className="relative grid gap-10 px-5 pb-6 pt-9 md:gap-12 md:px-14 md:pb-10 md:pt-14 lg:grid-cols-12 lg:items-center lg:gap-8 lg:px-16 lg:py-16">
          <div className="flex flex-col gap-6 lg:col-span-6">
            <Kruimels items={kruimels(ctx, taal)} taal={taal} />
            {d.eyebrow && <Eyebrow kleur={TEAL}>{d.eyebrow}</Eyebrow>}
            <H className={`${kop} m-0 text-balance text-[42px] leading-[0.98] tracking-[-1.4px] md:text-[60px] md:tracking-[-2.2px] xl:text-[68px] xl:tracking-[-2.6px]`}>
              {lines.map((l, i) => <span key={i} className="block" style={{ color: KOP_KLEUREN[i % 3] }}>{l}</span>)}
            </H>
            {d.text && <p className="m-0 max-w-[560px] text-[17px] leading-[1.65] md:text-[19px]" style={{ color: BODY }}>{d.text}</p>}
            <Knoppen list={d.buttons} />
          </div>
          <div className="relative flex flex-col pt-10 lg:col-span-6 lg:pt-12">
            <div className="relative h-[260px] overflow-hidden rounded-[24px] md:h-[400px] lg:h-[440px]">
              <Beeld src={d.image} alt={d.alt || ""} fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: d.focus || "50% 35%" }} />
            </div>
            <div className="absolute left-2 top-0 z-20 md:left-4 md:top-0">
              <Zegel size={128} className="md:hidden" />
              <Zegel size={176} className="hidden md:block" />
            </div>
            {d.meter && <Meter m={d.meter} b={ctx?.belofte} />}
          </div>
        </div>
      </div>
      {feiten.length > 0 && (
        <div className="grid gap-8 px-2 pb-14 pt-12 md:grid-cols-3 md:gap-10 md:px-4 md:pb-[104px] md:pt-16">
          {feiten.map((f, i) => (
            <div key={i} className="flex flex-col gap-3 border-t-[3px] pt-6" style={{ borderColor: FEIT_KLEUREN[i % FEIT_KLEUREN.length] }}>
              <span className={`${kop} flex items-baseline gap-2.5 leading-none`}>
                <span className="text-[52px] tracking-[-2px] md:text-[64px]">{f.getal}</span>
                <span className="text-[18px] font-bold tracking-[-0.3px] md:text-[20px]">{f.eenheid}</span>
              </span>
              <span className="text-[16px] leading-[1.65] md:text-[16.5px]" style={{ color: BODY }}>{f.tekst}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- Van melding tot spreekuur, dag voor dag ---------- */

const DAG_KLEUR: Record<string, string> = { jij: NAVY, casemanager: TEAL, bedrijfsarts: PINK };

export function BcDagen({ d }: { d: any }) {
  const items: any[] = d.items || [];
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable} bg-white`}>
      <div className={`${BREED} flex flex-col gap-9 py-14 md:gap-12 md:py-[104px]`}>
        <Sectiekop d={d} kleur={TEAL} />
        <div className="relative pt-5">
          <Strook n={items.length} label={d.heading} className={`grid gap-4 sm:grid-cols-2 ${items.length === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4"} lg:gap-5`}>
            {items.map((it, i) => {
              const kleur = DAG_KLEUR[String(it.wie || "").toLowerCase()] || NAVY;
              return (
                <div key={i} className="relative flex flex-col gap-3 rounded-[24px] px-5 pb-5 pt-7" style={{ background: SOFT }}>
                  {/* Het nummer hangt half over de bovenrand van de kaart. */}
                  <span aria-hidden className="absolute -top-5 left-5 grid h-11 w-11 place-items-center rounded-full border-[5px] border-white text-[13px] font-bold text-white" style={{ background: kleur, boxShadow: `0 10px 24px -12px ${kleur}` }}>{i + 1}</span>
                  <span className="self-start rounded-full px-3 py-1 text-[12.5px] font-bold uppercase tracking-[1px]" style={{ background: "#ffffff", color: kleur, border: `1.5px solid ${LINE}` }}>{it.dag}</span>
                  <span className={`${kop} text-[19px] leading-[1.25] md:text-[20px]`} style={{ color: NAVY }}>{it.titel}</span>
                  <span className="text-[15px] leading-[1.6]" style={{ color: BODY }}>{it.tekst}</span>
                  {it.wie && <span className="mt-auto text-[13px] font-bold uppercase tracking-[1.1px]" style={{ color: kleur }}>{it.wieLabel || it.wie}</span>}
                </div>
              );
            })}
          </Strook>
        </div>
        {d.slot && <p className="m-0 max-w-[720px] text-[16.5px] leading-[1.7]" style={{ color: BODY }}>{d.slot}</p>}
      </div>
    </section>
  );
}

/* ---------- De rekenhulp ---------- */

export function BcWachttijd({ d }: { d: any }) {
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable}`} style={{ background: d.bg || "#ffffff" }}>
      <div className={`${BREED} flex flex-col gap-9 py-14 md:gap-12 md:py-[104px]`}>
        <Sectiekop d={d} />
        <WachttijdTool t={d.tool || {}} />
      </div>
    </section>
  );
}

/* ---------- Gezichten: de vaste bedrijfsartsen ---------- */

export function BcGezichten({ d }: { d: any }) {
  const alle: any[] = d.artsen || [];
  // Een arts staat pas live met `bevestigd: true`; staging toont de rest als concept.
  const artsen = alle.filter((a) => a && (a.bevestigd || conceptenActief));
  const punten: string[] = d.punten || [];
  const regios: any[] = d.regios || [];
  // Zonder naam alleen de regio en het conceptlabel: geen initialen van een plaatsvervangende tekst.
  const cirkels: Cirkel[] = artsen.length > 0
    ? artsen.map((a) => ({ image: a.foto || undefined, alt: a.naam ? `${a.naam}, ${d.rol || "bedrijfsarts"}` : "", focus: a.focus, naam: a.naam || undefined, sub: a.regio, concept: a.bevestigd ? undefined : d.conceptLabel || "Concept" }))
    : regios.map((r) => ({ sub: typeof r === "string" ? r : r?.label }));
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable}`} style={{ background: SOFT }}>
      <div className={`${BREED} grid items-center gap-10 py-14 md:grid-cols-12 md:gap-6 md:py-[104px]`}>
        <div className="flex flex-col gap-6 md:col-span-6 lg:col-span-5">
          {d.eyebrow && <Eyebrow>{d.eyebrow}</Eyebrow>}
          <h2 className={`${kop} m-0 text-balance text-[36px] leading-[1.06] tracking-[-1px] md:text-[44px] lg:text-[50px] lg:tracking-[-1.4px]`} style={{ color: NAVY }}>{d.heading}</h2>
          {d.text && <p className="m-0 text-[17px] leading-[1.7] md:text-[18px]" style={{ color: BODY }}>{d.text}</p>}
          {artsen.length === 0 && d.leegKop && (
            <div className="flex flex-col gap-1.5 rounded-[20px] bg-white p-5">
              <span className="text-[16px] font-bold" style={{ color: NAVY }}>{d.leegKop}</span>
              {d.leegTekst && <span className="text-[15px] leading-[1.6]" style={{ color: BODY }}>{d.leegTekst}</span>}
            </div>
          )}
          {punten.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-3 p-0 pt-1">
              {punten.map((p, i) => (
                <li key={i} className="flex items-start gap-3 text-[16px] leading-[1.5]" style={{ color: NAVY }}>
                  <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full text-white" style={{ background: TEAL }}><Vink size={11} /></span>{p}
                </li>
              ))}
            </ul>
          )}
          {d.toelichting && <p className="m-0 text-[14.5px] leading-[1.6]" style={{ color: MUTE }}>{d.toelichting}</p>}
        </div>
        <div className="md:col-span-6 lg:col-span-7 lg:col-start-6">
          <Constellatie cirkels={cirkels} decoratie={artsen.length === 0 && regios.length === 0} />
        </div>
      </div>
    </section>
  );
}

/* ---------- Vergelijking: kolommen naast elkaar ---------- */

function Waarde({ v }: { v: string }) {
  if (v === "ja") return <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-white" style={{ background: TEAL }}><LuCheck size={14} strokeWidth={3} aria-label="ja" /></span>;
  if (v === "deels") return <span className="block h-6 w-6 shrink-0 rounded-full" style={{ background: `linear-gradient(90deg, ${ORANGE} 50%, #FDE2BE 50%)` }} role="img" aria-label="deels" />;
  if (v === "nee") return <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full" style={{ background: "#E6E5EF", color: MUTE }}><LuMinus size={14} strokeWidth={3} aria-label="nee" /></span>;
  return null;
}

export function BcVergelijk({ d }: { d: any }) {
  const kolommen: string[] = d.kolommen || [];
  const rijen: any[] = d.rijen || [];
  const uit: number = typeof d.uitgelicht === "number" ? d.uitgelicht : kolommen.length - 1;
  // Letterlijke klassen: Tailwind leest ze uit de bron, dus geen samengestelde string.
  const raster = kolommen.length === 2 ? "md:grid-cols-[1.15fr_repeat(2,minmax(0,1fr))]" : "md:grid-cols-[1.15fr_repeat(3,minmax(0,1fr))]";
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable}`} style={{ background: d.bg || "#ffffff" }}>
      <div className={`${BREED} flex flex-col gap-9 py-14 md:gap-12 md:py-[104px]`}>
        <Sectiekop d={d} />
        <div className="overflow-hidden rounded-[28px] border bg-white" style={{ borderColor: LINE }}>
          <div className={`hidden gap-4 px-6 py-4 md:grid ${raster}`} style={{ background: SOFT }}>
            <span className="text-[12.5px] font-bold uppercase tracking-[1.2px]" style={{ color: MUTE }}>{d.rijLabel || ""}</span>
            {kolommen.map((k, i) => (
              <span key={k} className={`text-[13px] font-bold leading-[1.3] ${i === uit ? "rounded-[12px] px-3 py-2 text-white" : ""}`} style={i === uit ? { background: NAVY } : { color: NAVY }}>{k}</span>
            ))}
          </div>
          {rijen.map((r, ri) => (
            <div key={ri} className={`grid gap-3 border-t px-5 py-5 md:gap-4 md:px-6 ${raster}`} style={{ borderColor: LINE }}>
              <span className="text-[16px] font-bold leading-[1.35]" style={{ color: NAVY }}>{r.label}</span>
              {(r.cellen || []).map((c: any, ci: number) => (
                <span key={ci} className={`flex items-start gap-2.5 text-[15px] leading-[1.5] ${ci === uit ? "rounded-[14px] px-3 py-2 md:-mx-3 md:-my-2" : ""}`} style={ci === uit ? { background: "#E5F5F4", color: NAVY } : { color: BODY }}>
                  <span className="mt-0.5 md:hidden"><Waarde v={c.waarde} /></span>
                  <span className="hidden md:block"><Waarde v={c.waarde} /></span>
                  <span className="flex flex-col">
                    <span className="text-[12px] font-bold uppercase tracking-[1px] md:hidden" style={{ color: MUTE }}>{kolommen[ci]}</span>
                    <span className={ci === uit ? "font-bold" : ""}>{c.tekst}</span>
                  </span>
                </span>
              ))}
            </div>
          ))}
        </div>
        {d.noot && <p className="m-0 text-[13.5px] leading-[1.6]" style={{ color: MUTE }}>{d.noot}</p>}
      </div>
    </section>
  );
}

/* ---------- Wat jij houdt, wat wij doen ---------- */

function Kolom({ titel, items, donker }: { titel?: string; items?: string[]; donker?: boolean }) {
  const tekst = donker ? "#ffffff" : NAVY;
  return (
    <div className="flex flex-col gap-6 rounded-[28px] p-7 md:p-10" style={{ background: donker ? NAVY : LAV }}>
      <span className={`${kop} text-[28px] leading-[1.1] tracking-[-0.6px] md:text-[32px]`} style={{ color: tekst }}>{titel}</span>
      <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
        {(items || []).map((p, i) => (
          <li key={i} className="flex items-start gap-3 text-[16px] leading-[1.55] md:text-[16.5px]" style={{ color: donker ? "rgba(255,255,255,0.9)" : NAVY }}>
            <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full" style={{ background: donker ? "#F7A8CB" : TEAL, color: donker ? NAVY : "#ffffff" }}><Vink size={11} /></span>{p}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BcVerdeling({ d }: { d: any }) {
  const jij = d.jij || {};
  const wij = d.wij || {};
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable} bg-white`}>
      <div className={`${BREED} flex flex-col gap-9 py-14 md:gap-12 md:py-[104px]`}>
        <Sectiekop d={d} />
        <div className="relative grid gap-4 lg:grid-cols-2 lg:gap-6">
          <Kolom titel={jij.titel} items={jij.items} />
          <Kolom titel={wij.titel} items={wij.items} donker />
          <span aria-hidden className={`${kop} absolute left-1/2 top-1/2 hidden h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[28px] leading-none shadow-[0_10px_30px_-10px_rgba(50,46,131,0.4)] lg:grid`} style={{ color: NAVY }}>+</span>
        </div>
        {d.slot && (
          <p className="m-0 rounded-[20px] border px-6 py-5 text-[16.5px] font-bold leading-[1.5]" style={{ background: "#FDECF4", borderColor: "#F6C6DC", color: NAVY }}>{d.slot}</p>
        )}
      </div>
    </section>
  );
}

/* ---------- De weekplanner ---------- */

export function BcWeek({ d }: { d: any }) {
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable}`} style={{ background: SOFT }}>
      <div className={`${BREED} flex flex-col gap-9 py-14 md:gap-12 md:py-[104px]`}>
        <Sectiekop d={d} kleur={TEAL} />
        <WeekPlanner t={d.planner || {}} />
      </div>
    </section>
  );
}

/* ---------- Transparant: wat de werkgever betaalt, wat jij krijgt ---------- */

export function BcTransparant({ d, ctx }: { d: any; ctx?: Ctx }) {
  const bedragen: any[] = d.bedragen || [];
  const aandeel = d.aandeel || {};
  const jaar = ctx?.tarieven?.jaar ?? String(new Date().getFullYear());
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable} bg-white`}>
      <div className={`${BREED} flex flex-col gap-9 py-14 md:gap-12 md:py-[104px]`}>
        <Sectiekop d={{ ...d, text: metJaar(d.text, jaar) }} />
        <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
          <div className="flex flex-col gap-6 rounded-[28px] p-7 md:p-10 lg:col-span-7" style={{ background: LAV }}>
            <div className="grid gap-6 sm:grid-cols-2">
              {bedragen.map((b, i) => (
                <div key={i} className="flex flex-col gap-1 border-l-[3px] pl-5" style={{ borderColor: i ? SKY : TEAL }}>
                  <span className="text-[14px] font-bold" style={{ color: MUTE }}>{b.label}</span>
                  <span className={`${kop} text-[44px] leading-none tracking-[-1.4px] md:text-[52px]`} style={{ color: NAVY }}>{b.prijs}</span>
                  <span className="text-[14.5px]" style={{ color: BODY }}>{b.per}</span>
                </div>
              ))}
            </div>
            {d.noot && <p className="m-0 text-[14px] leading-[1.6]" style={{ color: MUTE }}>{metJaar(d.noot, jaar)}</p>}
            {d.link?.href && (
              <Link href={d.link.href} className="inline-flex items-center gap-2 self-start text-[16px] font-bold underline underline-offset-[5px]" style={{ color: NAVY, textDecorationColor: "rgba(50,46,131,0.35)" }}>
                {d.link.label}<Pijl />
              </Link>
            )}
          </div>
          <div className="relative flex flex-col gap-5 overflow-hidden rounded-[28px] p-7 md:p-10 lg:col-span-5" style={{ background: NAVY }}>
            <span aria-hidden className="absolute bottom-[-160px] right-[-120px] h-[360px] w-[360px] rounded-full" style={{ background: "#B4ADF2", opacity: 0.12 }} />
            <span className="relative text-[13px] font-bold uppercase tracking-[1.6px]" style={{ color: "#F7A8CB" }}>{aandeel.eyebrow || "Jouw aandeel"}</span>
            <span className={`${kop} relative text-[26px] leading-[1.15] tracking-[-0.5px] md:text-[30px]`} style={{ color: "#ffffff" }}>{aandeel.titel}</span>
            {aandeel.tekst && <p className="relative m-0 text-[16px] leading-[1.7]" style={{ color: "rgba(255,255,255,0.78)" }}>{aandeel.tekst}</p>}
            {Array.isArray(aandeel.punten) && aandeel.punten.length > 0 && (
              <ul className="relative m-0 flex list-none flex-col gap-3 p-0">
                {aandeel.punten.map((p: string, i: number) => (
                  <li key={i} className="flex items-start gap-3 text-[15.5px] leading-[1.5]" style={{ color: "#ffffff" }}>
                    <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full" style={{ background: "#F7A8CB", color: NAVY }}><Vink size={11} /></span>{p}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Korte punten met een gekleurde streep ---------- */

const PUNT_KLEUREN = [PINK, TEAL, ORANGE, SKY, NAVY, ROOD];

export function BcPunten({ d }: { d: any }) {
  const items: any[] = d.items || [];
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable}`} style={{ background: d.bg || "#ffffff" }}>
      <div className={`${BREED} flex flex-col gap-9 py-14 md:gap-12 md:py-[104px]`}>
        <Sectiekop d={d} />
        <ol className="m-0 grid list-none gap-8 p-0 sm:grid-cols-2 md:gap-10 lg:grid-cols-3">
          {items.map((it, i) => (
            <li key={i} className="flex flex-col gap-3 border-t-[3px] pt-6" style={{ borderColor: it.kleur || PUNT_KLEUREN[i % PUNT_KLEUREN.length] }}>
              <span className="text-[13px] font-bold uppercase tracking-[1.4px]" style={{ color: MUTE }}>{String(i + 1).padStart(2, "0")}</span>
              <span className={`${kop} text-[21px] leading-[1.2] tracking-[-0.3px] md:text-[22px]`} style={{ color: NAVY }}>{it.titel}</span>
              <span className="text-[15.5px] leading-[1.65] md:text-[16px]" style={{ color: BODY }}>{it.tekst}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------- Een woord van ---------- */

export function BcWoord({ d }: { d: any }) {
  // Een citaat staat alleen live met `goedgekeurd: true`; staging toont het met het label Concept.
  if (!d?.tekst || (!d.goedgekeurd && !conceptenActief)) return null;
  return (
    <section aria-label={d.eyebrow || d.naam} className={`hv ${outfit.variable} bg-white`}>
      <div className={`${BREED} py-14 md:py-[104px]`}>
        <figure className="relative m-0 grid gap-8 overflow-hidden rounded-[28px] px-6 py-10 md:gap-12 md:rounded-[36px] md:p-14 lg:grid-cols-12 lg:items-center" style={{ background: LAV }}>
          {!d.goedgekeurd && <ConceptLabel tekst={d.conceptLabel} />}
          <span aria-hidden className="absolute bottom-[-200px] right-[-120px] h-[460px] w-[460px] rounded-full" style={{ background: NAVY, opacity: 0.07 }} />
          <div className="relative flex flex-col gap-5 lg:col-span-8">
            {d.eyebrow && <Eyebrow>{d.eyebrow}</Eyebrow>}
            <blockquote className="m-0 flex flex-col gap-3">
              <span aria-hidden className={`${kop} text-[72px] leading-[0.5]`} style={{ color: PINK }}>“</span>
              <p className={`${kop} m-0 text-[24px] leading-[1.35] tracking-[-0.4px] md:text-[30px] md:leading-[1.3] md:tracking-[-0.6px]`} style={{ color: NAVY, fontWeight: 500 }}>{d.tekst}</p>
            </blockquote>
          </div>
          <figcaption className="relative flex items-center gap-4 lg:col-span-4 lg:col-start-9 lg:flex-col lg:items-start lg:border-l lg:pl-8" style={{ borderColor: "rgba(50,46,131,0.15)" }}>
            {d.foto ? (
              <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full">
                <Beeld src={d.foto} alt="" fill sizes="64px" className="absolute inset-0 h-full w-full object-cover" />
              </span>
            ) : (
              <span aria-hidden className={`${kop} grid h-16 w-16 shrink-0 place-items-center rounded-full bg-white text-[22px]`} style={{ color: NAVY }}>{initialen(d.naam || "")}</span>
            )}
            <span className="flex flex-col gap-0.5">
              <span className="text-[17px] font-bold" style={{ color: NAVY }}>{d.naam}</span>
              {d.rol && <span className="text-[14.5px]" style={{ color: MUTE }}>{d.rol}</span>}
            </span>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

/* ---------- Strook met één knop ---------- */

export function BcStrook({ d }: { d: any }) {
  return (
    <section aria-label={d.heading} className={`hv ${outfit.variable} bg-white`}>
      <div className={`${BREED} pb-14 md:pb-[104px]`}>
        <div className="flex flex-col gap-5 rounded-[24px] px-6 py-7 md:flex-row md:items-center md:justify-between md:gap-8 md:px-9 md:py-8" style={{ background: NAVY }}>
          <span className={`${kop} text-[24px] leading-[1.15] md:max-w-[320px] md:text-[26px]`} style={{ color: "#ffffff" }}>{d.heading}</span>
          {d.text && <span className="text-[16px] leading-[1.6] md:max-w-[460px]" style={{ color: "rgba(255,255,255,0.8)" }}>{d.text}</span>}
          {d.href && <Knop href={d.href} stijl="wit">{d.label}</Knop>}
        </div>
      </div>
    </section>
  );
}

/* ---------- Kennismaken als bedrijfsarts ---------- */

/** "Bel {telefoon} of mail naar {email}." met beide als link. */
function Direct({ tekst, telefoon, email, taal }: { tekst: string; telefoon: string; email: string; taal: Taal }) {
  const link = "font-bold underline underline-offset-4";
  return (
    <>
      {tekst.split(/(\{telefoon\}|\{email\})/).map((deel, i) =>
        deel === "{telefoon}" ? <a key={i} href={`tel:+31${telefoon.replace(/\D/g, "").replace(/^0/, "")}`} className={link} style={{ color: NAVY }}>{telefoonInTaal(telefoon, taal)}</a>
        : deel === "{email}" ? <a key={i} href={`mailto:${email}`} className={link} style={{ color: NAVY }}>{email}</a>
        : deel
      )}
    </>
  );
}

export function BcAanmelden({ d, ctx }: { d: any; ctx?: Ctx }) {
  const ontvang: string[] = d.ontvang || [];
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable} scroll-mt-28 px-[6px] pb-14 pt-4 md:px-10 md:pb-24 md:pt-8 lg:px-16 xl:mx-auto xl:max-w-[1440px] xl:px-[120px]`}>
      <div className="relative grid gap-8 overflow-hidden rounded-[28px] px-5 py-9 md:gap-10 md:rounded-[36px] md:p-14 lg:grid-cols-12 lg:gap-6 lg:p-12 xl:p-[72px]" style={{ background: LAV }}>
        <span aria-hidden className="absolute right-[-120px] top-[-150px] h-[520px] w-[520px] rounded-full" style={{ background: NAVY, opacity: 0.07 }} />
        <div className="relative flex flex-col gap-6 lg:col-span-5">
          {d.eyebrow && <Eyebrow>{d.eyebrow}</Eyebrow>}
          <h2 className={`${kop} m-0 whitespace-pre-line text-[40px] leading-[1.04] tracking-[-1.2px] md:text-[48px] md:tracking-[-1.5px] xl:text-[52px]`} style={{ color: NAVY }}>{d.heading}</h2>
          {d.text && <p className="m-0 text-[17px] leading-[1.65] md:text-[18px]" style={{ color: BODY }}>{d.text}</p>}
          {ontvang.length > 0 && (
            <div className="flex flex-col gap-4 pt-2">
              {d.ontvangKop && <span className="text-[16px] font-bold" style={{ color: NAVY }}>{d.ontvangKop}</span>}
              <ol className="m-0 flex list-none flex-col gap-4 p-0">
                {ontvang.map((o, i) => (
                  <li key={i} className="flex gap-4">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[15px] font-bold" style={{ color: NAVY }}>{i + 1}</span>
                    <span className="pt-1.5 text-[16px] leading-[1.55]" style={{ color: BODY }}>{o}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {d.direct && (
            <p className="m-0 pt-2 text-[16px] leading-[1.6]" style={{ color: BODY }}>
              <Direct tekst={d.direct} telefoon={d.telefoon || "085 620 58 00"} email={d.email || "info@react2u.nl"} taal={ctx?.lang ?? "nl"} />
            </p>
          )}
        </div>
        <div className="relative rounded-[24px] bg-white p-5 shadow-[0_30px_60px_-30px_rgba(50,46,131,0.35)] sm:p-6 md:p-10 lg:col-span-6 lg:col-start-7">
          <BedrijfsartsFormulier f={d.form || {}} />
        </div>
      </div>
    </section>
  );
}
