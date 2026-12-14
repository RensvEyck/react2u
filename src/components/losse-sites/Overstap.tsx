"use client";
import { useId, useSyncExternalStore } from "react";
import { LuBellRing, LuCalendarPlus } from "react-icons/lu";
import { isoDatum, isoWeek, parseDatum, plusDagen } from "@/lib/poortwachter";
import { datumKortNl, opzegdatum, overstap, overstapIcs, type Overstap } from "@/lib/overstap";
import DatumVeld from "./DatumVeld";
import { geenAbonnement, useSiteStaat, vandaagLokaal } from "./SiteStaat";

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

const TERMIJNEN = [
  { waarde: "1", label: "1" },
  { waarde: "2", label: "2" },
  { waarde: "3", label: "3" },
  { waarde: "6", label: "6" },
  { waarde: "anders", label: "Anders" },
];

/**
 * Het instrument van arbodienstoverstappen.nl: links de einddatum en de
 * opzegtermijn, rechts het scheurblad van de kalender met de uiterste
 * opzegdatum, en de zeven stappen op datum.
 */
export function OverstapKaart({ site, hulp }: { site: string; hulp: string }) {
  const { einde, setEinde, termijn, setTermijn, anders, setAnders, plan, maanden, vandaag } = useOverstap();
  const id = useId();
  const eerste = vandaag && maanden >= 1 ? volgendeJaareinde(vandaag, maanden) : null;
  const snel = eerste ? [eerste, new Date(Date.UTC(eerste.getUTCFullYear() + 1, 11, 31, 12))] : [];
  const voorbij = plan ? plan.dagenOver < 0 : false;

  return (
    <div className="ls-werkblad lg:min-h-[600px] lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
      {/* Het lichte vlak: wat in het contract staat */}
      <div className="flex flex-col gap-8 p-5 md:p-8 lg:p-11">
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
          <legend className="mb-2.5 p-0 text-[15px] font-semibold" style={{ color: "var(--ls-inkt)" }}>Opzegtermijn, in maanden</legend>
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
              <label className="flex items-center gap-2.5 text-[15px] font-semibold" style={{ color: "var(--ls-inkt)" }}>
                <input id={`${id}-anders`} inputMode="numeric" value={anders} autoFocus onChange={(e) => setAnders(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="4"
                  className="ls-veld ls-tab !h-[52px] !w-[76px] !text-center !text-[18px] !font-bold" />
                maanden
              </label>
            )}
          </div>
          <span className="text-[14px] leading-[1.5]" style={{ color: "var(--ls-grijs)" }}>Meestal drie maanden. Ook die staat in je basiscontract.</span>
        </fieldset>

        {/* De som, zodat je ziet hoe de datum tot stand komt */}
        <dl className="m-0 mt-auto grid grid-cols-[auto_minmax(0,1fr)] border-t text-[15.5px]" style={{ borderColor: "var(--ls-lijn)" }}>
          <dt className="py-3 pr-6" style={{ color: "var(--ls-grijs)" }}>Einddatum contract</dt>
          <dd className="ls-tab m-0 py-3 text-right font-semibold" style={{ color: "var(--ls-inkt)" }}>{plan ? kortst(plan.einde) : "–"}</dd>
          <dt className="border-t py-3 pr-6" style={{ color: "var(--ls-grijs)", borderColor: "var(--ls-lijn)" }}>Min de opzegtermijn</dt>
          <dd className="ls-tab m-0 border-t py-3 text-right font-semibold" style={{ color: "var(--ls-inkt)", borderColor: "var(--ls-lijn)" }}>{maanden >= 1 ? `${maanden} ${maanden === 1 ? "maand" : "maanden"}` : "–"}</dd>
          <dt className="border-t-2 py-3 pr-6 font-semibold" style={{ color: "var(--ls-inkt)", borderColor: "var(--ls-inkt)" }}>Uiterlijk opzeggen</dt>
          <dd className="ls-tab m-0 border-t-2 py-3 text-right font-bold" style={{ color: plan ? "var(--ls-kleur)" : "var(--ls-inkt)", borderColor: "var(--ls-inkt)" }}>{plan ? kortst(plan.opzeggen) : "–"}</dd>
        </dl>
        <p className="-mt-4 m-0 text-[14px] leading-[1.55]" style={{ color: "var(--ls-grijs)" }}>
          Valt die dag in een weekend, dan rekenen we met de vrijdag ervoor. Zo ligt de brief zeker op tijd.
        </p>
      </div>

      {/* Het zijvlak: het scheurblad en de stappen */}
      <div className="ls-zij flex flex-col gap-7 p-5 md:p-8 lg:p-11" aria-live="polite">
        <div className="grid items-center gap-6 sm:grid-cols-[minmax(0,210px)_minmax(0,1fr)] sm:gap-8">
          {/* Het blad */}
          {plan ? (
            <div className="ls-in relative mx-auto w-full max-w-[210px] sm:mx-0" key={isoDatum(plan.opzeggen)}>
              <span aria-hidden className="absolute -top-[7px] left-[30%] h-[16px] w-[8px] rounded-full" style={{ background: "var(--ls-inkt)", boxShadow: "0 0 0 3px var(--ls-vlak)" }} />
              <span aria-hidden className="absolute -top-[7px] right-[30%] h-[16px] w-[8px] rounded-full" style={{ background: "var(--ls-inkt)", boxShadow: "0 0 0 3px var(--ls-vlak)" }} />
              <div className="overflow-hidden rounded-[16px] bg-white text-center" style={{ boxShadow: "0 0 0 1px rgba(50,46,131,.08), 0 24px 40px -26px rgba(50,46,131,.5)" }}>
                <div className="py-2.5 text-[15px] font-bold capitalize text-white" style={{ background: voorbij ? "#9F1B1B" : "var(--ls-kleur)" }}>
                  {plan.opzeggen.toLocaleDateString("nl-NL", { month: "long", year: "numeric", timeZone: "UTC" })}
                </div>
                <div className="ls-getal pb-1 pt-3 text-[104px] leading-none md:text-[120px]" style={{ color: "var(--ls-inkt)" }}>{plan.opzeggen.getUTCDate()}</div>
                <div className="pb-4 text-[16px] font-semibold capitalize" style={{ color: "var(--ls-grijs)" }}>
                  {plan.opzeggen.toLocaleDateString("nl-NL", { weekday: "long", timeZone: "UTC" })}
                </div>
              </div>
            </div>
          ) : (
            <div aria-hidden className="relative mx-auto grid aspect-[210/196] w-full max-w-[210px] place-items-center rounded-[16px] sm:mx-0" style={{ boxShadow: "inset 0 0 0 1.5px var(--ls-wit-15)", backgroundImage: "repeating-linear-gradient(135deg, var(--ls-wit-08) 0 1px, transparent 1px 11px)" }}>
              <span className="ls-getal text-[104px] leading-none md:text-[120px]" style={{ color: "var(--ls-wit-15)" }}>?</span>
            </div>
          )}
          <div className="flex flex-col gap-2 text-center sm:text-left">
            <span className="text-[15px] font-semibold" style={{ color: plan && voorbij ? "#9F1B1B" : "var(--ls-licht)" }}>Uiterlijk opzeggen op</span>
            {plan ? (
              <>
                <span className="ls-kop text-[30px] leading-[1.1] md:text-[36px]">{dagenTekst(plan)}</span>
                <span className="text-[15.5px] leading-[1.55]" style={{ color: "var(--ls-wit-70)" }}>
                  {plan.dagenOver >= 0 ? `Week ${isoWeek(plan.opzeggen).week}. ` : ""}{maanden === 1 ? "Eén maand" : `${maanden} maanden`} vóór <span className="whitespace-nowrap">{datumKortNl(plan.einde)}</span>.
                  {voorbij && " Vraag je arbodienst wat de eerstvolgende einddatum is."}
                </span>
              </>
            ) : (
              <>
                <span className="ls-kop text-[30px] leading-[1.1] md:text-[34px]" style={{ color: "var(--ls-wit-50)" }}>Nog geen datum</span>
                <span className="text-[15.5px] leading-[1.55]" style={{ color: "var(--ls-wit-70)" }}>Vul de einddatum van je contract in. Dan scheurt hier de dag af waarop je brief er moet liggen.</span>
              </>
            )}
          </div>
        </div>

        {plan && (
          <div className="-mt-1 flex flex-wrap gap-2.5">
            <button type="button" onClick={() => download(`overstap-arbodienst-${isoDatum(plan.einde)}.ics`, "text/calendar;charset=utf-8", overstapIcs(plan, site, hulp))} className="ls-knop">
              <LuCalendarPlus size={18} aria-hidden />Zet in je agenda
            </button>
            <a href="#brief" className="ls-knop-rand">Naar de opzegbrief</a>
            <a href="#herinnering" className="inline-flex basis-full items-center gap-2 pt-1 text-[14.5px] font-semibold underline decoration-[var(--ls-wit-15)] underline-offset-4 hover:decoration-current" style={{ color: "var(--ls-wit-70)" }}>
              <LuBellRing size={16} aria-hidden />Of krijg een mail een maand vooraf
            </a>
          </div>
        )}
        <ol className="m-0 list-none p-0" style={{ borderTop: "1px solid var(--ls-wit-15)" }} aria-label="De zeven stappen">
          {(plan ? plan.stappen : Object.keys(KORT).map((k) => ({ sleutel: k, wanneer: "", hard: k === "opzeggen" }))).map((s, i) => (
            <li key={s.sleutel} className="grid min-h-[40px] grid-cols-[24px_minmax(0,1fr)] items-center gap-x-3 py-1.5 sm:grid-cols-[24px_minmax(0,1fr)_auto]" style={{ borderBottom: "1px solid var(--ls-wit-08)" }}>
              <span className="ls-tab grid h-[22px] w-[22px] place-items-center rounded-[6px] text-[11.5px] font-bold" style={s.hard ? { background: "var(--ls-licht)", color: "#ffffff" } : { boxShadow: "inset 0 0 0 1px var(--ls-wit-15)", color: "var(--ls-wit-70)" }}>{i + 1}</span>
              <span className="truncate text-[14.5px]" style={{ fontWeight: s.hard ? 700 : 500 }}>{KORT[s.sleutel] ?? s.sleutel}</span>
              {s.wanneer && <span className="ls-tab col-start-2 text-[13px] font-semibold sm:col-start-auto" style={{ color: s.hard ? "var(--ls-licht)" : "var(--ls-wit-70)" }}>{s.wanneer}</span>}
            </li>
          ))}
        </ol>
        <a href="#stappen" className="-mt-3 self-start text-[14.5px] font-semibold underline decoration-[var(--ls-wit-50)] underline-offset-4 hover:decoration-[var(--ls-inkt)]">Elke stap uitgelegd</a>
      </div>
    </div>
  );
}
