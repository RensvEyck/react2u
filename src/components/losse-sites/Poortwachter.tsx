"use client";
import { useEffect, useSyncExternalStore } from "react";
import { LuArrowUpRight, LuBellRing, LuCalendarPlus } from "react-icons/lu";
import {
  datumKortNl, datumLangNl, EVALUATIE_INTERVAL, isoDatum, isoWeek, MIJLPALEN, parseDatum, plusDagen, termijnen, type Termijn,
} from "@/lib/poortwachter";
import DatumVeld from "./DatumVeld";
import Herinnering from "./Herinnering";
import { geenAbonnement, useSiteStaat, useZiektedag, vandaagLokaal } from "./SiteStaat";

/*
 * poortwachterwijzer.nl in drie delen die dezelfde datum delen: de kaart in
 * de kop (eerste ziektedag en de eerstvolgende termijn), de liniaal van 104
 * weken eronder, en de lijst met alle termijnen. De termijnen komen uit
 * lib/poortwachter.ts, dezelfde als op react2u.nl/kennis.
 */

const KORT: Record<string, string> = {
  ziekmelding: "Ziekmelding",
  probleemanalyse: "Probleemanalyse",
  "plan-van-aanpak": "Plan van aanpak",
  "42-weken": "Melding bij UWV",
  eerstejaarsevaluatie: "Eerstejaarsevaluatie",
  "tweede-spoor": "Tweede spoor",
  "wia-brief": "Brief van UWV",
  eindevaluatie: "Eindevaluatie",
  "wia-aanvraag": "WIA-aanvraag",
  "einde-loondoorbetaling": "Einde loondoorbetaling",
};

function useDatums() {
  const [waarde, setWaarde] = useZiektedag();
  const vandaagIso = useSyncExternalStore(geenAbonnement, vandaagLokaal, () => null);
  const vandaag = vandaagIso ? parseDatum(vandaagIso) : null;
  const datum = parseDatum(waarde);
  const lijst = datum ? termijnen(datum) : [];
  const vast = lijst.filter((t) => t.aard !== "herhalend");
  const eerstvolgende = vandaagIso ? vast.find((t) => t.iso >= vandaagIso) ?? null : null;
  const weekNu = datum && vandaag ? Math.floor((vandaag.getTime() - datum.getTime()) / (7 * 86400000)) + 1 : null;
  return { waarde, setWaarde, vandaag, vandaagIso, datum, lijst, vast, eerstvolgende, weekNu };
}

/** Hoe lang nog, als getal met eenheid: "10 dagen", "6 weken", "vandaag". */
function aftellen(van: Date, tot: Date): { getal: string; eenheid: string } {
  const dagen = Math.round((tot.getTime() - van.getTime()) / 86400000);
  if (dagen <= 0) return { getal: "", eenheid: "Vandaag" };
  if (dagen === 1) return { getal: "", eenheid: "Morgen" };
  if (dagen < 14) return { getal: String(dagen), eenheid: "dagen" };
  const weken = Math.round(dagen / 7);
  return { getal: String(weken), eenheid: "weken" };
}

const KOLOMMEN = 13; // een kwartaal per rij, acht rijen: twee jaar

/**
 * Het instrument van poortwachterwijzer.nl: links de eerste ziektedag en de
 * eerstvolgende termijn, groot; rechts de twee jaar als 104 vakjes, een
 * kwartaal per rij, met elke termijn op zijn week en, met een datum, waar je
 * nu staat.
 */
export function PoortwachterKaart() {
  const { waarde, setWaarde, vandaag, vandaagIso, datum, vast, eerstvolgende, weekNu } = useDatums();

  // De datum in de adresbalk, zodat de planning te delen is. `null` als state: Next ziet history.state anders als de zijne.
  // Pas als de bezoeker zelf iets invult: bij het laden is de datum uit het adres nog niet gelezen en zou hij wegvallen.
  const { ziektedag } = useSiteStaat();
  useEffect(() => {
    if (ziektedag === null) return;
    const url = new URL(window.location.href);
    if (datum) url.searchParams.set("datum", isoDatum(datum));
    else url.searchParams.delete("datum");
    window.history.replaceState(null, "", url.toString());
  }, [datum, ziektedag]);

  const termijnen = datum ? vast : MIJLPALEN.filter((m) => m.aard !== "herhalend").map((m) => ({ ...m, datum: null as Date | null }));
  const weekVan = (m: { week: number | null; dag: number }) => m.week ?? Math.ceil(m.dag / 7);
  const opWeek = new Map(termijnen.map((m, i) => [weekVan(m), { m, i }]));
  const evaluaties = new Set(Array.from({ length: 13 }, (_, i) => Math.ceil((98 + i * EVALUATIE_INTERVAL) / 7)).filter((w) => w < 91));
  const nu = weekNu && weekNu > 0 && weekNu <= 104 ? weekNu : null;
  const volgendeWeek = eerstvolgende ? weekVan(eerstvolgende) : null;
  const tel = eerstvolgende && vandaag ? aftellen(vandaag, eerstvolgende.datum) : null;
  const voorbeeld = vandaag ? isoDatum(plusDagen(vandaag, -20 * 7 - 3)) : null;

  return (
    <div className="ls-werkblad lg:min-h-[620px] lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,450px)_minmax(0,1fr)]">
      {/* Het lichte vlak: de datum en wat er als eerste komt */}
      <div className="flex flex-col gap-8 p-6 md:p-8 lg:p-11">
        <DatumVeld label="Eerste ziektedag" waarde={waarde} onChange={setWaarde}
          hint={!waarde && vandaagIso ? (
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>De dag waarop je medewerker zich ziek meldde.</span>
              <button type="button" onClick={() => setWaarde(vandaagIso)} className="font-semibold underline underline-offset-4" style={{ color: "var(--ls-kleur)" }}>Vandaag</button>
            </span>
          ) : "De dag waarop je medewerker zich ziek meldde. Daarvan tellen alle weken."} />

        {datum && vandaag ? (
          <div className="ls-in flex flex-col border-t pt-7" style={{ borderColor: "var(--ls-lijn)" }} aria-live="polite">
            {eerstvolgende && tel ? (
              <>
                <span className="text-[15px] font-semibold" style={{ color: "var(--ls-kleur)" }}>
                  Eerstvolgende termijn{weekNu && weekNu > 0 ? `, je medewerker is ${weekNu === 1 ? "één week" : `${weekNu} weken`} ziek` : ""}
                </span>
                <span className="mt-3 flex items-baseline gap-3" style={{ color: "var(--ls-inkt)" }}>
                  {tel.getal && <span className="ls-getal text-[76px] md:text-[96px]">{tel.getal}</span>}
                  <span className={tel.getal ? "text-[22px] font-semibold md:text-[26px]" : "ls-getal text-[64px] md:text-[80px]"}>{tel.eenheid}</span>
                </span>
                <h2 className="ls-kop m-0 mt-4 text-[24px] leading-[1.18] md:text-[28px]" style={{ color: "var(--ls-inkt)" }}>{eerstvolgende.titel}</h2>
                <p className="m-0 mt-2 text-[16px] leading-[1.55]" style={{ color: "var(--ls-tekst)" }}>
                  {eerstvolgende.aard === "rond" ? "Rond" : "Uiterlijk"} {datumLangNl(eerstvolgende.datum)}, week {isoWeek(eerstvolgende.datum).week}. {eerstvolgende.wie}.
                </p>
              </>
            ) : (
              <>
                <h2 className="ls-kop m-0 text-[26px] leading-[1.2]" style={{ color: "var(--ls-inkt)" }}>Alle termijnen liggen achter je</h2>
                <p className="m-0 mt-2 text-[16px] leading-[1.55]">De twee jaar zijn voorbij. Hieronder staan ze nog op datum, voor het re-integratieverslag.</p>
              </>
            )}
            <div className="mt-7 flex flex-wrap gap-2.5">
              <a href={`/agenda.ics?datum=${isoDatum(datum)}`} className="ls-knop"><LuCalendarPlus size={18} aria-hidden />Alles in je agenda</a>
              <a href="#termijnen" className="ls-knop-rand">Alle termijnen</a>
            </div>
            <a href="#herinnering" className="mt-4 inline-flex items-center gap-2 self-start text-[14.5px] font-semibold underline decoration-[var(--ls-lijn)] underline-offset-4 hover:decoration-current" style={{ color: "var(--ls-inkt)" }}>
              <LuBellRing size={16} aria-hidden />Of krijg een mail een week vooraf
            </a>
          </div>
        ) : (
          <div className="flex flex-col border-t pt-7" style={{ borderColor: "var(--ls-lijn)" }}>
            <span className="text-[15px] font-semibold" style={{ color: "var(--ls-grijs)" }}>Eerstvolgende termijn</span>
            <span aria-hidden className="mt-3 flex items-baseline gap-3" style={{ color: "#D6D5CF" }}>
              <span className="ls-getal text-[76px] md:text-[96px]">–</span><span className="text-[22px] font-semibold md:text-[26px]">dagen</span>
            </span>
            <p className="m-0 mt-5 text-[17px] leading-[1.55]" style={{ color: "var(--ls-tekst)" }}>
              Met de eerste ziektedag krijgt elk vakje een datum en zie je welke termijn als eerste komt, en hoe lang je nog hebt.
            </p>
            {voorbeeld && (
              <button type="button" onClick={() => setWaarde(voorbeeld)} className="ls-knop-rand mt-6 self-start">Bekijk een voorbeeld</button>
            )}
          </div>
        )}
      </div>

      {/* Het zijvlak: twee jaar in weken */}
      <div className="ls-zij flex flex-col gap-6 p-6 md:p-8 lg:p-11">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
          <span className="ls-kop text-[20px] lg:text-[22px]">Twee jaar in 104 weken</span>
          <span className="ls-tab text-[14px] font-semibold" style={{ color: "var(--ls-wit-70)" }}>{nu ? `week ${nu} van 104` : "een rij is een kwartaal"}</span>
        </div>
        <figure className="m-0 flex flex-col gap-6">
          <div aria-hidden className="grid grid-cols-[minmax(0,1fr)] gap-y-[5px] md:grid-cols-[64px_minmax(0,1fr)] md:gap-x-3">
            {Array.from({ length: 104 / KOLOMMEN }, (_, r) => {
              const eerste = r * KOLOMMEN + 1;
              const rijDatum = datum ? plusDagen(datum, (eerste - 1) * 7) : null;
              return (
                <div key={r} className="contents">
                  <span className="ls-tab hidden self-center text-[12.5px] font-semibold md:block" style={{ color: "var(--ls-wit-50)" }}>
                    {rijDatum ? rijDatum.toLocaleDateString("nl-NL", { month: "short", year: "numeric", timeZone: "UTC" }).replace(".", "") : `wk ${eerste}`}
                  </span>
                  <span className="grid gap-[4px] md:gap-[5px]" style={{ gridTemplateColumns: `repeat(${KOLOMMEN}, minmax(0, 1fr))` }}>
                    {Array.from({ length: KOLOMMEN }, (_, k) => {
                      const w = eerste + k;
                      const t = opWeek.get(w);
                      const voorbij = nu !== null && w < nu;
                      const isNu = w === nu;
                      const volgende = w === volgendeWeek;
                      return (
                        <span key={w} title={t ? `Week ${w}: ${KORT[t.m.sleutel]}` : `Week ${w}`}
                          className={`relative grid aspect-square place-items-center rounded-[4px] text-[11px] font-bold md:rounded-[6px] md:text-[12.5px] ${t || isNu ? "ls-op" : ""}`}
                          style={{
                            ["--i" as string]: w,
                            background: t ? "var(--ls-licht)" : isNu ? "var(--ls-inkt)" : voorbij ? "var(--ls-wit-15)" : "#ffffff",
                            boxShadow: volgende && (t || isNu || voorbij) ? "0 0 0 2px var(--ls-vlak), 0 0 0 4px var(--ls-inkt)" : undefined,
                            opacity: t && voorbij && !volgende ? 0.45 : 1,
                            color: "#ffffff",
                          }}>
                          {t ? <span className="hidden sm:inline">{t.i + 1}</span> : isNu ? null : evaluaties.has(w) ? <span className="h-[4px] w-[4px] rounded-full" style={{ background: "var(--ls-wit-50)" }} /> : null}
                        </span>
                      );
                    })}
                  </span>
                </div>
              );
            })}
          </div>
          <figcaption className="sr-only">Twee jaar ziekte in 104 weken, met de termijnen van de Wet verbetering poortwachter op hun week.</figcaption>
          <ol className="m-0 grid list-none gap-x-6 p-0 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" style={{ borderTop: "1px solid var(--ls-wit-15)" }}>
            {termijnen.map((m, i) => {
              const voorbij = m.datum && vandaagIso ? isoDatum(m.datum) < vandaagIso : false;
              const volgende = eerstvolgende?.sleutel === m.sleutel;
              return (
                <li key={m.sleutel} className="grid min-h-[38px] grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2.5 py-1.5" style={{ borderBottom: "1px solid var(--ls-wit-08)", opacity: voorbij ? 0.5 : 1 }}>
                  <span className="ls-tab grid h-[22px] w-[22px] place-items-center rounded-[5px] text-[11.5px] font-bold" style={{ background: "var(--ls-licht)", color: "#ffffff" }}>{i + 1}</span>
                  <span className="text-[14.5px] leading-[1.25]" style={{ fontWeight: volgende ? 700 : 500 }}>{KORT[m.sleutel]}</span>
                  <span className="ls-tab text-[13px] font-semibold" style={{ color: volgende ? "var(--ls-licht)" : "var(--ls-wit-70)" }}>
                    {m.datum ? datumKortNl(m.datum) : `${m.aard === "rond" ? "rond " : ""}week ${weekVan(m)}`}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="m-0 flex items-center gap-2.5 text-[13px]" style={{ color: "var(--ls-wit-70)" }}>
            <span aria-hidden className="grid h-[16px] w-[16px] place-items-center rounded-[4px] bg-white"><span className="h-[4px] w-[4px] rounded-full" style={{ background: "var(--ls-wit-50)" }} /></span>
            Evaluatie van het plan van aanpak, minstens elke zes weken
          </p>
        </figure>
      </div>
    </div>
  );
}

function volgendeEvaluatie(eerste: Date, vandaagIso: string | null): Date {
  let d = eerste;
  while (vandaagIso && isoDatum(d) < vandaagIso) d = plusDagen(d, EVALUATIE_INTERVAL);
  return d;
}

/** Alle termijnen op een rij, met wie wat doet; met een datum ook wanneer, en welke voorbij is. */
export function TermijnLijst({ gids }: { gids: string }) {
  const { datum, lijst, vandaagIso, eerstvolgende } = useDatums();
  const rijen: (Termijn | (typeof MIJLPALEN)[number])[] = datum ? lijst : MIJLPALEN;
  return (
    <div className="flex flex-col gap-8">
      <ol className="m-0 flex list-none flex-col border-t p-0" style={{ borderColor: "var(--ls-inkt)" }}>
        {rijen.map((m) => {
          const t = "datum" in m ? (m as Termijn) : null;
          const voorbij = t && vandaagIso ? t.iso < vandaagIso && m.aard !== "herhalend" : false;
          const volgende = eerstvolgende?.sleutel === m.sleutel;
          const datumTekst = t ? (m.aard === "herhalend" ? `Volgende: ${datumKortNl(volgendeEvaluatie(t.datum, vandaagIso))}` : datumKortNl(t.datum)) : null;
          return (
            <li key={m.sleutel} className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-5 gap-y-2 border-b py-6 md:grid-cols-[96px_minmax(0,1fr)_220px] md:gap-x-8"
              style={{ borderColor: "var(--ls-lijn)", opacity: voorbij ? 0.55 : 1 }}>
              <span className="flex flex-col">
                <span className="ls-getal text-[36px] leading-none md:text-[46px]" style={{ color: volgende ? "var(--ls-kleur)" : "var(--ls-inkt)" }}>{m.week ?? Math.ceil(m.dag / 7)}</span>
                <span className="mt-1 text-[12.5px] font-semibold leading-[1.3]" style={{ color: "var(--ls-grijs)" }}>{m.aard === "herhalend" ? "en dan elke 6 weken" : m.aard === "rond" ? "rond week" : "week"}</span>
              </span>
              <span className="flex flex-col gap-1.5">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="ls-kop m-0 text-[20px] leading-[1.25] md:text-[22px]" style={{ color: "var(--ls-inkt)" }}>{m.titel}</h3>
                  {volgende && <span className="rounded-[7px] px-2 py-0.5 text-[12.5px] font-semibold text-white" style={{ background: "var(--ls-kleur)" }}>Eerstvolgende</span>}
                  {voorbij && <span className="text-[12.5px] font-semibold" style={{ color: "var(--ls-grijs)" }}>Voorbij</span>}
                </span>
                <span className="text-[15.5px] leading-[1.6]">{m.tekst}</span>
                <span className="text-[14px] font-semibold md:hidden" style={{ color: "var(--ls-inkt)" }}>{m.wie}{datumTekst ? `, ${datumTekst}` : ""}</span>
              </span>
              <span className="hidden flex-col gap-1 text-right md:flex">
                {datumTekst && <span className="text-[15px] font-semibold" style={{ color: volgende ? "var(--ls-kleur)" : "var(--ls-inkt)" }}>{datumTekst}</span>}
                <span className={datumTekst ? "text-[14px]" : "text-[14.5px] font-semibold"} style={{ color: datumTekst ? "var(--ls-grijs)" : "var(--ls-inkt)" }}>{m.wie}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <p className="m-0 max-w-[620px] text-[14px] leading-[1.6]" style={{ color: "var(--ls-grijs)" }}>
          De datums zijn de laatste dag van de week uit de wet; eerder mag altijd. De melding bij UWV valt op de eerste werkdag na 42 weken. Wordt je medewerker binnen vier weken na herstel opnieuw ziek, dan tellen de periodes bij elkaar op en kloppen deze datums niet meer. Niets wordt opgeslagen, tenzij je hieronder de herinnering per mail aanzet.
        </p>
        <div className="flex flex-wrap gap-2.5 ls-niet-printen">
          {datum && (
            <a href={`/agenda.ics?datum=${isoDatum(datum)}`} className="ls-knop">
              <LuCalendarPlus size={18} aria-hidden />Alles in je agenda
            </a>
          )}
          <a href={gids} className="ls-knop-rand">Eerst de stappen lezen<LuArrowUpRight size={16} aria-hidden /></a>
        </div>
      </div>
      <Herinnering site="poortwachterwijzer" datum={datum ? isoDatum(datum) : ""} />
    </div>
  );
}
