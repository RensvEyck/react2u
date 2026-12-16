"use client";
import { useId, useSyncExternalStore } from "react";
import { LuBellRing, LuCalendarPlus } from "react-icons/lu";
import { isoDatum, isoWeek, parseDatum, plusDagen } from "@/lib/poortwachter";
import { datumKortNl, opzegdatum, overstap, overstapIcs, type Overstap } from "@/lib/overstap";
import DatumVeld from "./DatumVeld";
import { geenAbonnement, useSiteStaat, vandaagLokaal } from "./SiteStaat";
import { GROOT, LABEL, LIJST_LIJN, NUMMER, RIJ, RIJ_LIJN, RUIMTE, Uitkomst, WAARDE, Werkblad, Zij, ZijVoet } from "./Werkblad";

/*
 * arbodienstoverstappen.nl: de kaart in de kop (einddatum en opzegtermijn,
 * en meteen de uiterste opzegdatum), de maandliniaal eronder met de zeven
 * stappen, en verderop de stappen en de opzegbrief (OverstapPlanner). De
 * rekensom staat in lib/overstap.ts.
 */

export function download(naam: string, type: string, inhoud: string) {
  const url = URL.createObjectURL(new Blob([inhoud], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = naam;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** De planning uit wat de bezoeker invulde; null zolang er geen einddatum is (of op de server). */
export function useOverstap() {
  const s = useSiteStaat();
  const vandaagIso = useSyncExternalStore(geenAbonnement, vandaagLokaal, () => null);
  const vandaag = vandaagIso ? parseDatum(vandaagIso) : null;
  const maanden = s.termijn === "anders" ? Math.min(12, Math.max(1, Number(s.anders) || 0)) : Number(s.termijn);
  const eindeDatum = parseDatum(s.einde);
  const startDatum = parseDatum(s.start) || (eindeDatum ? plusDagen(eindeDatum, 1) : null);
  const plan = eindeDatum && startDatum && vandaag && maanden >= 1 ? overstap(eindeDatum, maanden, startDatum, vandaag) : null;
  return { ...s, vandaag, vandaagIso, maanden, eindeDatum, startDatum, plan };
}

export function dagenTekst(plan: Overstap): string {
  if (plan.dagenOver > 1) return `Nog ${plan.dagenOver} dagen`;
  if (plan.dagenOver === 1) return "Dat is morgen";
  if (plan.dagenOver === 0) return "Dat is vandaag";
  return "Die datum is al voorbij";
}

/** Het eerstvolgende 31 december waarvoor opzeggen nog kan: het voorbeeld in de lege kaart. */
export function volgendeJaareinde(vandaag: Date, maanden: number): Date {
  for (let jaar = vandaag.getUTCFullYear(); ; jaar++) {
    const einde = new Date(Date.UTC(jaar, 11, 31));
    if (opzegdatum(einde, maanden) >= vandaag) return einde;
  }
}

/** De zeven stappen kort, voor de lijst op het donkere vlak. */
const KORT: Record<string, string> = {
  behoefte: "Weet wat je nodig hebt",
  vergelijk: "Vergelijk arbodiensten",
  opzeggen: "Zeg op, aangetekend",
  contract: "Teken het nieuwe contract",
  dossiers: "Draag de dossiers over",
  informeren: "Informeer je medewerkers",
  evaluatie: "Evalueer na drie maanden",
};

/** "31 dec 2027": past op een telefoon naast een label. */
function kortst(d: Date): string {
  return d.toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(".", "");
}

/** "Uiterlijk 30 september 2027" wordt "Uiterlijk 30 sep 2027": past naast de stap in het zijvlak. Voorgelezen wordt de hele maand. */
const MAAND_KORT: Record<string, string> = {
  januari: "jan", februari: "feb", maart: "mrt", april: "apr", juni: "jun", juli: "jul",
  augustus: "aug", september: "sep", oktober: "okt", november: "nov", december: "dec",
};
function maandKort(tekst: string): string {
  return tekst.replace(/\p{L}+/gu, (w) => {
    const kort = MAAND_KORT[w.toLowerCase()];
    return kort ? (w[0] === w[0].toUpperCase() ? kort[0].toUpperCase() + kort.slice(1) : kort) : w;
  });
}

const TERMIJNEN = [
  { waarde: "1", label: "1" },
  { waarde: "2", label: "2" },
  { waarde: "3", label: "3" },
  { waarde: "6", label: "6" },
  { waarde: "anders", label: "Anders" },
];

/**
 * Het instrument van arbodienstoverstappen.nl, in het stramien van
 * Werkblad.tsx: links de einddatum en de opzegtermijn met de som, rechts de
 * uiterste opzegdatum als scheurblad van de kalender, de zeven stappen op
 * datum en de knoppen.
 */
export function OverstapKaart({ site, hulp }: { site: string; hulp: string }) {
  const { einde, setEinde, termijn, setTermijn, anders, setAnders, plan, maanden, vandaag } = useOverstap();
  const id = useId();
  const eerste = vandaag && maanden >= 1 ? volgendeJaareinde(vandaag, maanden) : null;
  const snel = eerste ? [eerste, new Date(Date.UTC(eerste.getUTCFullYear() + 1, 11, 31, 12))] : [];
  const voorbij = plan ? plan.dagenOver < 0 : false;

  return (
    <Werkblad>
      {/* Het lichte vlak: wat in het contract staat */}
      <div className={`flex min-w-0 flex-col gap-8 ${RUIMTE}`}>
        <DatumVeld label="Einddatum van je contract" waarde={einde} onChange={setEinde}
          hint={snel.length ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className="mr-1 basis-full sm:basis-auto">Vaak 31 december:</span>
              {snel.map((d) => {
                const iso = isoDatum(d);
                return (
                  <button key={iso} type="button" aria-pressed={einde === iso} onClick={() => setEinde(iso)}
                    className="inline-flex min-h-[36px] items-center rounded-[10px] px-3 text-[14px] font-semibold transition-colors"
                    style={einde === iso ? { background: "var(--ls-inkt)", color: "#fff" } : { background: "var(--ls-vlak)", color: "var(--ls-inkt)" }}>
                    {kortst(d)}
                  </button>
                );
              })}
            </span>
          ) : "Staat in je basiscontract."} />

        <fieldset className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
          <legend className={`mb-2.5 p-0 ${LABEL}`} style={{ color: "var(--ls-inkt)" }}>Opzegtermijn, in maanden</legend>
          <div className="flex flex-wrap items-center gap-3">
            <span className="ls-segment !flex w-full sm:!inline-flex sm:w-auto">
              {TERMIJNEN.map((t) => (
                <button key={t.waarde} type="button" aria-pressed={termijn === t.waarde} onClick={() => setTermijn(t.waarde)}
                  className={`flex-1 !min-h-[52px] !text-[17px] sm:flex-none ${t.waarde === "anders" ? "" : "ls-tab sm:!w-[60px]"}`}
                  aria-label={t.waarde === "anders" ? "Andere termijn" : `${t.label} ${t.label === "1" ? "maand" : "maanden"}`}>
                  {t.label}
                </button>
              ))}
            </span>
            {termijn === "anders" && (
              <label className={`flex items-center gap-2.5 ${LABEL}`} style={{ color: "var(--ls-inkt)" }}>
                <input id={`${id}-anders`} inputMode="numeric" value={anders} autoFocus onChange={(e) => setAnders(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="4"
                  className="ls-veld ls-tab !h-[52px] !w-[76px] !text-center !text-[18px] !font-bold" />
                maanden
              </label>
            )}
          </div>
          <span className="text-[14px] leading-[1.5]" style={{ color: "var(--ls-grijs)" }}>Meestal drie maanden. Ook die staat in je basiscontract.</span>
        </fieldset>

        {/* De som, zodat je ziet hoe de datum tot stand komt */}
        <div className="mt-auto flex flex-col gap-3">
          <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] border-t text-[15.5px]" style={{ borderColor: "var(--ls-lijn)" }}>
            <dt className="py-3 pr-6" style={{ color: "var(--ls-grijs)" }}>Einddatum contract</dt>
            <dd className="ls-tab m-0 py-3 text-right font-semibold" style={{ color: "var(--ls-inkt)" }}>{plan ? kortst(plan.einde) : "–"}</dd>
            <dt className="border-t py-3 pr-6" style={{ color: "var(--ls-grijs)", borderColor: "var(--ls-lijn)" }}>Min de opzegtermijn</dt>
            <dd className="ls-tab m-0 border-t py-3 text-right font-semibold" style={{ color: "var(--ls-inkt)", borderColor: "var(--ls-lijn)" }}>{maanden >= 1 ? `${maanden} ${maanden === 1 ? "maand" : "maanden"}` : "–"}</dd>
            <dt className="border-t-2 py-3 pr-6 font-semibold" style={{ color: "var(--ls-inkt)", borderColor: "var(--ls-inkt)" }}>Uiterlijk opzeggen</dt>
            <dd className="ls-tab m-0 border-t-2 py-3 text-right font-bold" style={{ color: plan ? "var(--ls-kleur)" : "var(--ls-inkt)", borderColor: "var(--ls-inkt)" }}>{plan ? kortst(plan.opzeggen) : "–"}</dd>
          </dl>
          <p className="m-0 text-[13.5px] leading-[1.5]" style={{ color: "var(--ls-grijs)" }}>
            Valt die dag in een weekend, dan rekenen we met de vrijdag ervoor. Zo ligt de brief zeker op tijd.
          </p>
        </div>
      </div>

      {/* Het zijvlak: de uiterste opzegdatum als scheurblad, de zeven stappen en de knoppen */}
      <Zij titel="Je overstap" stand="zeven stappen"
        voet={plan ? (
          <ZijVoet noot={
            <span className="flex flex-wrap gap-x-5 gap-y-1">
              <a href="#herinnering" className="inline-flex min-h-[32px] items-center gap-2 font-semibold underline decoration-[var(--ls-wit-15)] underline-offset-4 hover:decoration-current">
                <LuBellRing size={16} aria-hidden />Of krijg een mail een maand vooraf
              </a>
              <a href="#stappen" className="inline-flex min-h-[32px] items-center font-semibold underline decoration-[var(--ls-wit-15)] underline-offset-4 hover:decoration-current">Elke stap uitgelegd</a>
            </span>
          }>
            <button type="button" onClick={() => download(`overstap-arbodienst-${isoDatum(plan.einde)}.ics`, "text/calendar;charset=utf-8", overstapIcs(plan, site, hulp))} className="ls-knop">
              <LuCalendarPlus size={18} aria-hidden />Zet in je agenda
            </button>
            <a href="#brief" className="ls-knop-rand">Naar de opzegbrief</a>
          </ZijVoet>
        ) : (
          <ZijVoet>
            <a href="#brief" className="ls-knop-rand">Naar de opzegbrief</a>
          </ZijVoet>
        )}>
        <Uitkomst label="Uiterlijk opzeggen op" toon={plan && voorbij ? "#9F1B1B" : undefined}
          zin={plan ? (
            <>
              {plan.dagenOver >= 0 ? `Week ${isoWeek(plan.opzeggen).week}. ` : ""}{maanden === 1 ? "Eén maand" : `${maanden} maanden`} vóór <span className="whitespace-nowrap">{datumKortNl(plan.einde)}</span>.
              {voorbij && " Vraag je arbodienst wat de eerstvolgende einddatum is."}
            </>
          ) : "Vul de einddatum van je contract in. Dan scheurt hier de dag af waarop je brief er moet liggen."}>
          <div className="flex items-center gap-5 pb-1.5 pt-3">
            {/* Het blad */}
            {plan ? (
              <div className="ls-in relative w-[124px] shrink-0 xl:w-[136px]" key={isoDatum(plan.opzeggen)}>
                <span aria-hidden className="absolute -top-[6px] left-[28%] h-[14px] w-[7px] rounded-full" style={{ background: "var(--ls-inkt)", boxShadow: "0 0 0 3px var(--ls-vlak)" }} />
                <span aria-hidden className="absolute -top-[6px] right-[28%] h-[14px] w-[7px] rounded-full" style={{ background: "var(--ls-inkt)", boxShadow: "0 0 0 3px var(--ls-vlak)" }} />
                <div className="overflow-hidden rounded-[14px] bg-white text-center" style={{ boxShadow: "0 0 0 1px rgba(50,46,131,.08), 0 20px 34px -24px rgba(50,46,131,.5)" }}>
                  <div className="py-2 text-[12.5px] font-bold capitalize text-white" style={{ background: voorbij ? "#9F1B1B" : "var(--ls-kleur)" }}>
                    {plan.opzeggen.toLocaleDateString("nl-NL", { month: "long", year: "numeric", timeZone: "UTC" })}
                  </div>
                  <div className="ls-getal pb-0.5 pt-2.5 text-[64px] leading-none xl:text-[72px]" style={{ color: "var(--ls-inkt)" }}>{plan.opzeggen.getUTCDate()}</div>
                  <div className="pb-3 text-[13.5px] font-semibold capitalize" style={{ color: "var(--ls-grijs)" }}>
                    {plan.opzeggen.toLocaleDateString("nl-NL", { weekday: "long", timeZone: "UTC" })}
                  </div>
                </div>
              </div>
            ) : (
              <div aria-hidden className="grid aspect-[124/118] w-[124px] shrink-0 place-items-center rounded-[14px] xl:w-[136px]" style={{ boxShadow: "inset 0 0 0 1.5px var(--ls-wit-15)", backgroundImage: "repeating-linear-gradient(135deg, var(--ls-wit-08) 0 1px, transparent 1px 11px)" }}>
                <span className="ls-getal text-[64px] leading-none xl:text-[72px]" style={{ color: "var(--ls-wit-15)" }}>?</span>
              </div>
            )}
            <span className={GROOT} style={plan ? undefined : { color: "var(--ls-wit-50)" }}>{plan ? dagenTekst(plan) : "Nog geen datum"}</span>
          </div>
        </Uitkomst>

        <ol className="m-0 list-none p-0" style={LIJST_LIJN} aria-label="De zeven stappen">
          {(plan ? plan.stappen : Object.keys(KORT).map((k) => ({ sleutel: k, wanneer: "", hard: k === "opzeggen" }))).map((s, i) => (
            <li key={s.sleutel} className={`${RIJ} grid-cols-[22px_minmax(0,1fr)] sm:grid-cols-[22px_minmax(0,1fr)_auto] lg:grid-cols-[22px_minmax(0,1fr)] xl:grid-cols-[22px_minmax(0,1fr)_auto]`} style={RIJ_LIJN}>
              <span className={NUMMER} style={s.hard ? { background: "var(--ls-licht)", color: "#ffffff" } : { boxShadow: "inset 0 0 0 1px var(--ls-wit-15)", color: "var(--ls-wit-70)" }}>{i + 1}</span>
              <span className="truncate" style={{ fontWeight: s.hard ? 700 : 500 }}>{KORT[s.sleutel] ?? s.sleutel}</span>
              {s.wanneer && (
                <span className={`${WAARDE} col-start-2 sm:col-start-auto lg:col-start-2 xl:col-start-auto`} style={{ color: s.hard ? "var(--ls-licht)" : "var(--ls-wit-70)" }}>
                  <span className="sr-only">{s.wanneer}</span><span aria-hidden>{maandKort(s.wanneer)}</span>
                </span>
              )}
            </li>
          ))}
        </ol>

      </Zij>
    </Werkblad>
  );
}
