"use client";
import { useId, useMemo, useState } from "react";
import { useSiteStaat } from "./SiteStaat";
import { LuEye, LuEyeOff, LuPrinter, LuRotateCcw } from "react-icons/lu";
import {
  bedrag, euro, GEBRUIK_LABEL, gemist, jaarkosten, PRIJSREGELS, react2uTarieven, telAntwoorden,
  VERGELIJK_VRAGEN, VOORBEELD_GEBRUIK, type Antwoord, type Gebruik, type PrijsSoort,
} from "@/lib/vergelijker";

/*
 * De arbodienst-vergelijker (lib/vergelijker.ts). Drie kolommen die de
 * bezoeker zelf invult, en een kolom React2u met onze eigen antwoorden en de
 * prijslijst, die hij met één klik verbergt. Op de telefoon staat per vraag
 * eerst de vraag en daaronder de kolommen; vanaf 1024 px één tabel
 * (lg:contents haalt de tussenlaag weg). Niets wordt opgeslagen.
 */

const KOLOMMEN = [0, 1, 2] as const;
const ANTWOORD: Record<Antwoord, { label: string; kleur: string; bg: string; rand: string }> = {
  ja: { label: "Ja", kleur: "#0B5F5A", bg: "#EAF6F4", rand: "#0B6E69" },
  nee: { label: "Nee", kleur: "#9F1B1B", bg: "#FDEEEE", rand: "#B42318" },
  onbekend: { label: "Weet niet", kleur: "#66647C", bg: "#ffffff", rand: "#DDD9E0" },
};
const VELD = "ls-veld !h-[48px] !rounded-[12px] !px-3.5";
const STAP = "ls-kop m-0 flex items-center gap-3.5 text-[22px] md:text-[26px]";

function Nummer({ n }: { n: number }) {
  return <span className="ls-getal grid h-10 w-10 shrink-0 place-items-center rounded-[11px] text-[20px]" style={{ background: "var(--ls-vlak)", color: "var(--ls-inkt)" }}>{n}</span>;
}

export default function Vergelijker() {
  const id = useId();
  const r2uTarief = useMemo(() => react2uTarieven(), []);
  // Namen, antwoorden en de kolom React2u deelt de vergelijker met de kaart in de kop en de scorerijen (SiteStaat).
  const { namen, setNamen, vergelijk: ant, setVergelijk: setAnt, react2u: r2u, setReact2u: setR2u, setWerknemers } = useSiteStaat();
  const [prijs, setPrijs] = useState<Record<string, string>>({});
  const [gebruik, setGebruik] = useState<Record<keyof Gebruik, string>>({
    werknemers: String(VOORBEELD_GEBRUIK.werknemers), cm: String(VOORBEELD_GEBRUIK.cm), ba: String(VOORBEELD_GEBRUIK.ba), pa: String(VOORBEELD_GEBRUIK.pa),
  });

  const naam = (i: number) => namen[i].trim() || `Arbodienst ${i + 1}`;
  const antwoordenVan = (i: number) => Object.fromEntries(VERGELIJK_VRAGEN.map((v) => [v.id, ant[`${v.id}|${i}`] || "onbekend"])) as Record<string, Antwoord>;
  const g: Gebruik = {
    werknemers: bedrag(gebruik.werknemers) ?? 0, cm: bedrag(gebruik.cm) ?? 0, ba: bedrag(gebruik.ba) ?? 0, pa: bedrag(gebruik.pa) ?? 0,
  };
  const tarievenVan = (i: number) => Object.fromEntries(PRIJSREGELS.map((p) => [p.id, bedrag(prijs[`${p.id}|${i}`])])) as Record<PrijsSoort, number | null>;
  const kolommen = r2u ? "lg:grid-cols-[minmax(0,1.45fr)_repeat(4,minmax(0,1fr))]" : "lg:grid-cols-[minmax(0,1.45fr)_repeat(3,minmax(0,1fr))]";
  const iets = Object.keys(ant).length > 0 || Object.values(prijs).some(Boolean) || namen.some(Boolean);

  const opnieuw = () => { setNamen(["", "", ""]); setAnt({}); setPrijs({}); };

  return (
    <div className="flex flex-col gap-10">
      {/* 1. De arbodiensten */}
      <section aria-labelledby={`${id}-s1`} className="flex flex-col gap-5">
        <h3 id={`${id}-s1`} className={STAP} style={{ color: "var(--ls-inkt)" }}><Nummer n={1} />Welke arbodiensten zet je naast elkaar?</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          {KOLOMMEN.map((i) => (
            <label key={i} className="flex flex-col gap-2">
              <span className="text-[14.5px] font-semibold" style={{ color: "var(--ls-inkt)" }}>Arbodienst {i + 1}{i === 0 ? " (bijvoorbeeld je huidige)" : ""}</span>
              <input value={namen[i]} maxLength={60} onChange={(e) => setNamen(namen.map((n, j) => (j === i ? e.target.value : n)))} placeholder="Naam" className={VELD} style={{ borderColor: "#DDD9E0", color: "var(--ls-inkt)" }} />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 ls-niet-printen">
          <button type="button" aria-pressed={r2u} onClick={() => setR2u(!r2u)} className="ls-knop-rand !h-[44px] !px-4 !text-[14.5px]">
            {r2u ? <LuEyeOff size={17} aria-hidden /> : <LuEye size={17} aria-hidden />}{r2u ? "Verberg de kolom React2u" : "Toon de kolom React2u"}
          </button>
          <span className="text-[13.5px]" style={{ color: "var(--ls-grijs)" }}>React2u heeft deze vergelijker gemaakt; die kolom bevat onze eigen antwoorden en prijslijst.</span>
        </div>
      </section>

      {/* 2. De negen vragen */}
      <section aria-labelledby={`${id}-s2`} className="flex flex-col gap-5">
        <h3 id={`${id}-s2`} className={STAP} style={{ color: "var(--ls-inkt)" }}><Nummer n={2} />Wat zeggen ze op de negen vragen?</h3>
        <div className="overflow-hidden rounded-[20px] bg-white" style={{ boxShadow: "inset 0 0 0 1px var(--ls-lijn), 0 24px 48px -36px rgba(50,46,131,.3)" }}>
          <div className={`hidden gap-4 px-6 py-4 text-[13px] font-semibold lg:grid ${kolommen}`} style={{ background: "var(--ls-vlak)", color: "var(--ls-grijs)" }}>
            <span>Vraag</span>
            {KOLOMMEN.map((i) => <span key={i} className="truncate text-[14px] text-[color:var(--ls-inkt)]">{naam(i)}</span>)}
            {r2u && <span className="text-[14px] text-[color:var(--ls-inkt)]">React2u</span>}
          </div>
          {VERGELIJK_VRAGEN.map((v, r) => (
            <div key={v.id} className={`grid gap-4 border-t px-5 py-5 first:border-t-0 lg:items-center lg:px-6 lg:first:border-t ${kolommen}`} style={{ borderColor: "var(--ls-lijn)" }}>
              <div className="flex flex-col gap-1">
                <span className="text-[16px] font-semibold leading-[1.35]" style={{ color: "var(--ls-inkt)" }}>{r + 1}. {v.vraag}</span>
                <span className="text-[14px] leading-[1.5]" style={{ color: "var(--ls-grijs)" }}>{v.waarom}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 lg:contents">
                {KOLOMMEN.map((i) => {
                  const sleutel = `${v.id}|${i}`;
                  const a = ant[sleutel] || "onbekend";
                  const k = ANTWOORD[a];
                  return (
                    <div key={i} className="flex min-w-0 flex-col gap-1">
                      <span aria-hidden className="truncate text-[12.5px] font-semibold lg:hidden" style={{ color: "var(--ls-grijs)" }}>{naam(i)}</span>
                      <span role="group" aria-label={`${v.vraag} ${naam(i)}`} className="ls-segment !flex w-full !gap-[2px] !rounded-[12px] !p-[3px]">
                        {(["ja", "nee", "onbekend"] as Antwoord[]).map((w) => (
                          <button key={w} type="button" aria-pressed={a === w && !!ant[sleutel]} onClick={() => setAnt({ ...ant, [sleutel]: w })}
                            className="flex-1 !min-h-[38px] !rounded-[9px] !px-0 !text-[13.5px]"
                            style={a === w && ant[sleutel] ? { color: k.kleur } : undefined}>
                            {w === "onbekend" ? <><span aria-hidden>?</span><span className="sr-only">Weet ik niet</span></> : ANTWOORD[w].label}
                          </button>
                        ))}
                      </span>
                    </div>
                  );
                })}
              </div>
              {r2u && (
                <div className="flex items-start gap-2 rounded-[12px] px-3.5 py-2.5 text-[13.5px] leading-[1.45]" style={{ background: "var(--ls-vlak)", color: "var(--ls-inkt)" }}>
                  <span className="font-semibold lg:sr-only">React2u:</span><span>{v.react2u}</span>
                </div>
              )}
            </div>
          ))}
          <div className={`grid gap-4 border-t px-5 py-5 lg:items-center lg:px-6 ${kolommen}`} style={{ borderColor: "var(--ls-lijn)", background: "var(--ls-vlak)" }}>
            <span className="text-[15px] font-semibold" style={{ color: "var(--ls-inkt)" }}>Ja op</span>
            <div className="grid grid-cols-3 gap-2 lg:contents">
              {KOLOMMEN.map((i) => {
                const t = telAntwoorden(antwoordenVan(i));
                return (
                  <div key={i} className="flex min-w-0 flex-col gap-1.5">
                    <span className="truncate text-[12.5px] font-semibold lg:sr-only" style={{ color: "var(--ls-grijs)" }}>{naam(i)}</span>
                    <span className="ls-getal text-[26px]" style={{ color: "var(--ls-inkt)" }}>{t.ja} <span className="text-[14px] font-semibold" style={{ color: "var(--ls-grijs)" }}>van 9</span></span>
                    <span aria-hidden className="h-1.5 overflow-hidden rounded-full" style={{ background: "var(--ls-lijn)" }}>
                      <span className="block h-full rounded-full transition-[width] duration-300" style={{ width: `${(t.ja / 9) * 100}%`, background: "var(--ls-kleur)" }} />
                    </span>
                  </div>
                );
              })}
            </div>
            {r2u && <span className="text-[13.5px] font-semibold" style={{ color: "var(--ls-grijs)" }}><span className="lg:sr-only">React2u: </span>onze eigen antwoorden</span>}
          </div>
        </div>
      </section>

      {/* 3. De kosten */}
      <section aria-labelledby={`${id}-s3`} className="flex flex-col gap-5">
        <h3 id={`${id}-s3`} className={STAP} style={{ color: "var(--ls-inkt)" }}><Nummer n={3} />Wat kost een jaar bij jouw bedrijf?</h3>
        <div className="grid gap-4 rounded-[20px] p-5 sm:grid-cols-2 lg:grid-cols-4 lg:p-6" style={{ background: "var(--ls-vlak)" }}>
          {(Object.keys(GEBRUIK_LABEL) as (keyof Gebruik)[]).map((k) => (
            <label key={k} className="flex flex-col gap-2">
              <span className="text-[14px] font-semibold" style={{ color: "var(--ls-inkt)" }}>{GEBRUIK_LABEL[k]}</span>
              <input inputMode="numeric" value={gebruik[k]} onChange={(e) => {
                  const w = e.target.value.replace(/[^\d.,]/g, "").slice(0, 6);
                  setGebruik({ ...gebruik, [k]: w });
                  // Het formulier onderaan kan het aantal werknemers meesturen, maar alleen wat de bezoeker zelf invulde.
                  if (k === "werknemers") setWerknemers(w);
                }}
                className={VELD} style={{ borderColor: "#DDD9E0", color: "var(--ls-inkt)" }} />
            </label>
          ))}
          <p className="m-0 text-[13.5px] leading-[1.5] sm:col-span-2 lg:col-span-4" style={{ color: "var(--ls-tekst)" }}>
            Een voorbeeld om mee te beginnen. Neem de cijfers van vorig jaar als je ze hebt: ze staan op de facturen van je huidige arbodienst.
          </p>
        </div>
        <div className="overflow-hidden rounded-[20px] bg-white" style={{ boxShadow: "inset 0 0 0 1px var(--ls-lijn), 0 24px 48px -36px rgba(50,46,131,.3)" }}>
          {PRIJSREGELS.map((p) => (
            <div key={p.id} className={`grid gap-4 border-t px-5 py-4 first:border-t-0 lg:items-center lg:px-6 ${kolommen}`} style={{ borderColor: "var(--ls-lijn)" }}>
              <span className="flex flex-col">
                <span className="text-[16px] font-semibold" style={{ color: "var(--ls-inkt)" }}>{p.naam}</span>
                <span className="text-[14px]" style={{ color: "var(--ls-grijs)" }}>{p.eenheid}</span>
              </span>
              <div className="grid grid-cols-3 gap-2 lg:contents">
                {KOLOMMEN.map((i) => {
                  const sleutel = `${p.id}|${i}`;
                  return (
                    <label key={i} className="flex min-w-0 flex-col gap-1">
                      <span aria-hidden className="truncate text-[12.5px] font-semibold lg:hidden" style={{ color: "var(--ls-grijs)" }}>{naam(i)}</span>
                      <span className="sr-only">{p.naam} {p.eenheid}, {naam(i)}</span>
                      <span className="relative block">
                        <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] font-semibold" style={{ color: "var(--ls-grijs)" }}>€</span>
                        <input inputMode="decimal" value={prijs[sleutel] || ""} placeholder="0,00" onChange={(e) => setPrijs({ ...prijs, [sleutel]: e.target.value.replace(/[^\d.,]/g, "").slice(0, 9) })}
                          className={`${VELD} pl-7`} style={{ borderColor: "#DDD9E0", color: "var(--ls-inkt)" }} />
                      </span>
                    </label>
                  );
                })}
              </div>
              {r2u && (
                <span className="ls-tab flex items-baseline gap-2 rounded-[12px] px-3.5 py-2.5 text-[15px] font-semibold" style={{ background: "var(--ls-vlak)", color: "var(--ls-inkt)" }}>
                  <span className="text-[13.5px] lg:sr-only">React2u:</span>{r2uTarief[p.id] !== null ? euro(r2uTarief[p.id] as number, (r2uTarief[p.id] as number) % 1 !== 0) : "—"}
                </span>
              )}
            </div>
          ))}
          <div className={`grid gap-4 border-t px-5 py-5 lg:items-center lg:px-6 ${kolommen}`} style={{ borderColor: "var(--ls-lijn)", background: "var(--ls-vlak)" }}>
            <span className="text-[15px] font-semibold text-[color:var(--ls-inkt)]">Per jaar, bij {g.werknemers || 0} medewerkers</span>
            <div className="grid grid-cols-3 gap-2 lg:contents">
              {KOLOMMEN.map((i) => {
                const k = jaarkosten(tarievenVan(i), g);
                const mist = k?.ontbreekt.map((s) => PRIJSREGELS.find((p) => p.id === s)!.naam.toLowerCase()) || [];
                return (
                  <div key={i} className="flex min-w-0 flex-col gap-0.5" aria-live="polite">
                    <span className="truncate text-[12.5px] font-semibold text-[color:var(--ls-grijs)] lg:sr-only">{naam(i)}</span>
                    <span className="ls-kop text-[20px] tabular-nums text-[color:var(--ls-inkt)] md:text-[22px]">{k ? euro(k.totaal) : "—"}</span>
                    <span className="text-[12.5px] leading-[1.35] text-[color:var(--ls-grijs)]">{!k ? "vul de tarieven in" : mist.length ? `zonder ${mist.join(", ")}` : "alle onderdelen"}</span>
                  </div>
                );
              })}
            </div>
            {r2u && (() => {
              const k = jaarkosten(r2uTarief, g);
              return (
                <div className="flex flex-col gap-0.5 rounded-[14px] px-3.5 py-2.5" style={{ background: "#ffffff", boxShadow: "inset 0 0 0 1px var(--ls-lijn)" }}>
                  <span className="text-[12.5px] font-semibold text-[color:var(--ls-grijs)] lg:sr-only">React2u</span>
                  <span className="ls-kop text-[20px] tabular-nums text-[color:var(--ls-inkt)] md:text-[22px]">{k ? euro(k.totaal) : "—"}</span>
                  <span className="text-[12.5px] leading-[1.35] text-[color:var(--ls-grijs)]">Verrichtingenbasis, prijslijst</span>
                </div>
              );
            })()}
          </div>
        </div>
        <p className="m-0 max-w-[820px] text-[14px] leading-[1.6]" style={{ color: "var(--ls-grijs)" }}>
          De som is tarief maal aantal, exclusief btw. Andere verrichtingen, zoals een ziek- of herstelmelding, arbeidsdeskundig onderzoek of het tweede spoor, staan er niet in; vraag ze na bij elke arbodienst. De tarieven van React2u komen uit de openbare prijslijst op react2u.nl.
        </p>
      </section>

      {/* 4. Wat je mist */}
      <section aria-labelledby={`${id}-s4`} className="flex flex-col gap-5">
        <h3 id={`${id}-s4`} className={STAP} style={{ color: "var(--ls-inkt)" }}><Nummer n={4} />Wat je mist</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {KOLOMMEN.map((i) => {
            const m = gemist(antwoordenVan(i));
            const leeg = m.open.length === VERGELIJK_VRAGEN.length;
            return (
              <div key={i} className="flex flex-col gap-3 rounded-[18px] bg-white p-5" style={{ boxShadow: "inset 0 0 0 1px var(--ls-lijn)" }}>
                <span className="ls-kop truncate text-[18px]" style={{ color: "var(--ls-inkt)" }}>{naam(i)}</span>
                {leeg ? (
                  <span className="text-[14.5px]" style={{ color: "var(--ls-grijs)" }}>Nog niets ingevuld.</span>
                ) : (
                  <>
                    {m.nee.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <span className="text-[13.5px] font-semibold" style={{ color: "#9F1B1B" }}>Nee op</span>
                        <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[14.5px] leading-[1.45]">{m.nee.map((v) => <li key={v.id}>{v.vraag.replace(/\?$/, "")}</li>)}</ul>
                      </div>
                    )}
                    {m.open.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <span className="text-[13.5px] font-semibold" style={{ color: "#8A4300" }}>Nog te vragen</span>
                        <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[14.5px] leading-[1.45]">{m.open.map((v) => <li key={v.id}>{v.vraag.replace(/\?$/, "")}</li>)}</ul>
                      </div>
                    )}
                    {m.nee.length === 0 && m.open.length === 0 && <span className="text-[14.5px] font-semibold" style={{ color: "#0B5F5A" }}>Niets: op alle negen vragen een ja.</span>}
                  </>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2.5 ls-niet-printen">
          <button type="button" onClick={() => window.print()} className="ls-knop">
            <LuPrinter size={18} aria-hidden />Afdrukken of als pdf bewaren
          </button>
          {iets && (
            <button type="button" onClick={opnieuw} className="ls-knop-rand">
              <LuRotateCcw size={17} aria-hidden />Opnieuw beginnen
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
