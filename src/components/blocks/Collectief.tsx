import Link from "next/link";
import { outfit } from "./HomeVerhaal";
import { NAVY, PINK, TEAL, ORANGE, SKY, BODY, MUTE, LINE, SOFT, LAV, kop, BREED, Eyebrow, Kruimels, Pijl, Vink, Strook } from "./Gedeeld";
import Beeld from "@/components/site/Beeld";
import BedrijfsartsFormulier from "./BedrijfsartsFormulier";
import { conceptenActief } from "@/lib/concept";
import { BELOFTE_WERKDAGEN, binnenBelofte, heeftMeting, wachttijdGetal, type BelofteSettings } from "@/lib/collectief";
import { pad, telefoonInTaal, type Taal } from "@/lib/taal";
import { woordenboek } from "@/lib/woordenboek";

/* eslint-disable @typescript-eslint/no-explicit-any */

/*
 * De blokken van het bedrijfsartsencollectief (lib/collectief.ts), in de taal
 * van de doelgroeppagina's (Doelgroep.tsx): koppen in Outfit, tekst in DM Sans,
 * vlakken in lavendel, zand en indigo, roze alleen voor de hoofdactie.
 *
 * - bcBelofte:   de kop van /snel-een-bedrijfsarts, met de meter die de
 *                gemeten wachttijd uit Instellingen naast de belofte zet;
 * - bcGezichten: de vaste bedrijfsartsen met naam en regio; een arts staat pas
 *                live met `bevestigd: true`, staging toont de rest als concept;
 * - bcVerdeling: wat jij houdt, wat wij doen (twee kolommen);
 * - bcPunten:    een raster van korte punten met een gekleurde streep;
 * - bcWoord:     een citaat, pas live met `goedgekeurd: true` (zoals ptQuotes);
 * - bcStrook:    een indigo band met één knop;
 * - bcAanmelden: het kennismaakformulier voor bedrijfsartsen, zoals ptAanmelden.
 */

type Crumb = { label: string; href: string };
type Ctx = { lang?: Taal; crumbs?: Crumb[]; belofte?: BelofteSettings };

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
  const cls = `${kleur} inline-flex h-[52px] items-center gap-2.5 whitespace-nowrap rounded-full px-6 text-[15px] font-bold`;
  const extern = /^(tel:|mailto:|#|https?:)/.test(href);
  return extern ? <a href={href} className={cls}>{children}<Pijl /></a> : <Link href={href} className={cls}>{children}<Pijl /></Link>;
}

/** Eyebrow en kop links, de toelichting rechts: dezelfde sectiekop als op /werkgevers. */
function Sectiekop({ d, size = 44 }: { d: any; size?: number }) {
  return (
    <div className="grid gap-5 lg:grid-cols-12 lg:items-end lg:gap-6">
      <div className="flex flex-col gap-4 lg:col-span-7">
        {d.eyebrow && <Eyebrow>{d.eyebrow}</Eyebrow>}
        <h2 className={`${kop} m-0 whitespace-pre-line leading-[1.1] tracking-[-0.9px]`} style={{ color: NAVY, fontSize: `clamp(32px, 4vw, ${size}px)` }}>{d.heading}</h2>
      </div>
      {d.text && <p className="m-0 text-[16px] leading-[1.7] md:text-[17px] lg:col-span-4 lg:col-start-9" style={{ color: BODY }}>{d.text}</p>}
    </div>
  );
}

/** Het label Concept op iets dat alleen staging toont. */
function ConceptLabel({ tekst }: { tekst?: string }) {
  return (
    <span className="absolute right-5 top-5 z-10 rounded-full px-3 py-1 text-[12px] font-bold uppercase tracking-[1px]" style={{ background: "#FFF4D6", color: "#8A5A00" }}>
      {tekst || "Concept"}
    </span>
  );
}

/* ---------- De belofte, met de meter ---------- */

/** Vult {periode}, {wachttijd} en {aantal} in een tekst uit de blokdata. */
function vul(s: unknown, b: BelofteSettings | null): string {
  return String(s ?? "").replace("{periode}", b?.periode ?? "").replace("{wachttijd}", b?.wachttijd ?? "").replace("{aantal}", b?.aantal ?? "");
}

/**
 * De schaal onder de meter: nul tot zeven werkdagen, groen tot aan de belofte,
 * roze erna, met een stip op de gemeten waarde. Zonder meting alleen de schaal.
 */
function Schaal({ n }: { n: number | null }) {
  const max = 7;
  const grens = (BELOFTE_WERKDAGEN / max) * 100;
  const pos = n === null ? null : (Math.min(Math.max(n, 0.15), max) / max) * 100;
  const binnen = n !== null && n <= BELOFTE_WERKDAGEN;
  return (
    <div
      role={n === null ? undefined : "img"}
      aria-hidden={n === null ? true : undefined}
      aria-label={n === null ? undefined : `Gemeten ${String(n).replace(".", ",")} werkdagen; de belofte is binnen ${BELOFTE_WERKDAGEN} werkdagen`}
      className="flex flex-col gap-2"
    >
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

function Meter({ m, b }: { m: any; b: BelofteSettings | null }) {
  const n = b ? wachttijdGetal(b) : null;
  const ok = b ? binnenBelofte(b) : null;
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
          {b ? (
            <>
              <span className="text-[13.5px] font-bold" style={{ color: MUTE }}>{vul(m.gemetenLabel, b)}</span>
              <span className={`${kop} text-[26px] leading-[1.05] tracking-[-0.7px] md:text-[28px]`} style={{ color: ok ? TEAL : PINK }}>{vul(m.gemetenWaarde, b)}</span>
              {b.aantal && <span className="text-[13.5px]" style={{ color: MUTE }}>{vul(m.gemetenSub, b)}</span>}
            </>
          ) : (
            <span className="text-[14.5px] leading-[1.55]" style={{ color: BODY }}>{m.leeg}</span>
          )}
        </div>
      </div>
      <Schaal n={n} />
      {m.uitleg && <p className="m-0 text-[13px] leading-[1.55]" style={{ color: MUTE }}>{m.uitleg}</p>}
    </div>
  );
}

/** De kleuren van de drie feiten onder de kop, in deze volgorde. */
const FEIT_KLEUREN = [PINK, ORANGE, TEAL];

export function BcBelofte({ d, asH1, ctx }: { d: any; asH1?: boolean; ctx?: Ctx }) {
  const H = asH1 ? "h1" : "h2";
  const taal: Taal = ctx?.lang ?? "nl";
  const t = woordenboek(taal);
  const crumbs = ctx?.crumbs ?? [];
  const kruimels = [
    { label: t.algemeen.home, href: pad(taal, "home") },
    ...crumbs.map((c, i) => (i === crumbs.length - 1 ? { label: c.label } : c)),
  ];
  const knoppen: any[] = d.buttons || [];
  const feiten: any[] = d.feiten || [];
  const meting = ctx?.belofte && heeftMeting(ctx.belofte) ? ctx.belofte : null;
  return (
    <section aria-label={d.eyebrow || d.heading} className={`hv ${outfit.variable} bg-white px-[6px] pt-4 md:px-10 md:pt-8 lg:px-16 xl:mx-auto xl:max-w-[1440px] xl:px-[120px]`} style={{ color: NAVY }}>
      <div className="relative overflow-hidden rounded-[28px] md:rounded-[36px]" style={{ background: LAV }}>
        <span aria-hidden className="absolute right-[-160px] top-[-220px] h-[640px] w-[640px] rounded-full" style={{ background: NAVY, opacity: 0.07 }} />
        <span aria-hidden className="absolute bottom-[-260px] left-[-120px] h-[420px] w-[420px] rounded-full" style={{ background: TEAL, opacity: 0.08 }} />
        <div className="relative grid gap-10 px-5 pb-6 pt-9 md:gap-12 md:px-14 md:pb-10 md:pt-14 lg:grid-cols-12 lg:items-center lg:gap-8 lg:px-16 lg:py-16">
          <div className="flex flex-col gap-6 lg:col-span-6">
            <Kruimels items={kruimels} taal={taal} />
            {d.eyebrow && <Eyebrow>{d.eyebrow}</Eyebrow>}
            <H className={`${kop} m-0 whitespace-pre-line text-[42px] leading-[0.98] tracking-[-1.4px] md:text-[64px] md:tracking-[-2.2px] xl:text-[72px] xl:tracking-[-2.6px]`}>{d.heading}</H>
            {d.text && <p className="m-0 max-w-[560px] text-[17px] leading-[1.65] md:text-[19px]" style={{ color: BODY }}>{d.text}</p>}
            {knoppen.length > 0 && (
              <div className="flex flex-wrap gap-2.5 pt-1">
                {knoppen.map((k, i) => <Knop key={i} href={k.href} stijl={i ? "rand" : "roze"}>{k.label}</Knop>)}
              </div>
            )}
          </div>
          <div className="relative flex flex-col lg:col-span-6">
            <div className="relative h-[260px] overflow-hidden rounded-[24px] md:h-[400px] lg:h-[460px]">
              <Beeld src={d.image} alt={d.alt || ""} fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: d.focus || "50% 35%" }} />
            </div>
            {d.meter && <Meter m={d.meter} b={meting} />}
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

/* ---------- Gezichten: de vaste bedrijfsartsen ---------- */

/** De initialen voor de plek van een foto die er nog niet is. */
function initialen(naam: string): string {
  return naam.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

function ArtsKaart({ a, d }: { a: any; d: any }) {
  const naam: string = a.naam || "";
  return (
    <div className="relative flex flex-col gap-4 rounded-[26px] bg-white p-5 md:p-6">
      {!a.bevestigd && <ConceptLabel tekst={d.conceptLabel} />}
      <div className="relative h-[200px] overflow-hidden rounded-[18px]" style={{ background: LAV }}>
        {a.foto ? (
          <Beeld src={a.foto} alt={naam ? `${naam}, ${d.rol || "bedrijfsarts"}` : ""} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: a.focus || "50% 30%" }} />
        ) : (
          <span aria-hidden className={`${kop} absolute left-1/2 top-1/2 grid h-24 w-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[30px] tracking-[-1px]`} style={{ color: NAVY }}>
            {naam ? initialen(naam) : <span className="h-3 w-3 rounded-full" style={{ background: PINK }} />}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <span className={`${kop} text-[22px] leading-[1.15]`} style={{ color: NAVY }}>{naam || d.conceptLabel || "Naam volgt"}</span>
        {d.rol && <span className="text-[14.5px]" style={{ color: MUTE }}>{d.rol}</span>}
      </div>
      <dl className="m-0 flex flex-col gap-2 border-t pt-4 text-[14.5px]" style={{ borderColor: LINE }}>
        {a.regio && (
          <div className="flex items-center justify-between gap-4">
            <dt className="font-bold" style={{ color: MUTE }}>{d.regioLabel || "Regio"}</dt>
            <dd className="m-0 rounded-full px-3 py-1 font-bold" style={{ background: SOFT, color: NAVY }}>{a.regio}</dd>
          </div>
        )}
        {a.sinds && (
          <div className="flex items-center justify-between gap-4">
            <dt className="font-bold" style={{ color: MUTE }}>{d.sindsLabel || "Sinds"}</dt>
            <dd className="m-0 font-bold" style={{ color: NAVY }}>{a.sinds}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export function BcGezichten({ d }: { d: any }) {
  const alle: any[] = d.artsen || [];
  // Een arts staat pas live met `bevestigd: true`; staging toont de rest als concept.
  const artsen = alle.filter((a) => a && (a.bevestigd || conceptenActief));
  const punten: string[] = d.punten || [];
  return (
    <section aria-label={d.heading} {...anker(d)} className={`hv ${outfit.variable}`} style={{ background: SOFT }}>
      <div className={`${BREED} flex flex-col gap-8 py-14 md:gap-10 md:py-[104px]`}>
        <Sectiekop d={d} />
        {artsen.length > 0 ? (
          <Strook n={artsen.length} label={d.heading} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {artsen.map((a, i) => <ArtsKaart key={i} a={a} d={d} />)}
          </Strook>
        ) : (
          <div className="grid gap-6 rounded-[28px] bg-white p-7 md:grid-cols-[auto_minmax(0,1fr)] md:items-center md:gap-10 md:p-10">
            <span aria-hidden className="flex -space-x-5">
              {[LAV, "#E5F5F4", "#FDECF4"].map((kleur, i) => (
                <span key={i} className="grid h-20 w-20 place-items-center rounded-full border-[3px] border-white" style={{ background: kleur }}>
                  <span className="h-3 w-3 rounded-full" style={{ background: [NAVY, TEAL, PINK][i] }} />
                </span>
              ))}
            </span>
            <div className="flex flex-col gap-3">
              <span className={`${kop} text-[24px] leading-[1.2] md:text-[28px]`} style={{ color: NAVY }}>{d.leegKop}</span>
              {d.leegTekst && <p className="m-0 text-[16.5px] leading-[1.65]" style={{ color: BODY }}>{d.leegTekst}</p>}
            </div>
          </div>
        )}
        {(d.toelichting || punten.length > 0) && (
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-6">
            {d.toelichting && <p className="m-0 text-[16px] leading-[1.7] lg:col-span-5" style={{ color: BODY }}>{d.toelichting}</p>}
            {punten.length > 0 && (
              <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:col-span-6 lg:col-start-7">
                {punten.map((p, i) => (
                  <li key={i} className="flex items-start gap-3 text-[15.5px] leading-[1.5]" style={{ color: NAVY }}>
                    <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full text-white" style={{ background: TEAL }}><Vink size={11} /></span>{p}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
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
      <div className={`${BREED} flex flex-col gap-8 py-14 md:gap-10 md:py-[104px]`}>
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

/* ---------- Korte punten met een gekleurde streep ---------- */

const PUNT_KLEUREN = [PINK, TEAL, ORANGE, SKY, NAVY, "#CA152A"];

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
      <div className={`${BREED} pb-14 md:pb-[104px]`}>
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
