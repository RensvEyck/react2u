"use client";
import { useId } from "react";
import { LuCheck, LuX } from "react-icons/lu";
import { VERGELIJK_KORT as KORT } from "@/lib/siteUitkomst";
import { gemist, telAntwoorden, VERGELIJK_VRAGEN, type Antwoord } from "@/lib/vergelijker";
import { useSiteStaat } from "./SiteStaat";
import { Getal, LABEL, LIJST_LIJN, RUIMTE, RUIMTE_X, Uitkomst, Werkblad, Zij, ZijVoet } from "./Werkblad";

/*
 * arbodienstvergelijken.nl: in de kop de negen vragen over je huidige
 * arbodienst, één tegelijk; eronder de scorerijen met elke arbodienst die je
 * invult (en React2u, als je die kolom aan laat). De antwoorden zijn
 * dezelfde als in de vergelijker verderop: kolom 1 is je huidige arbodienst.
 */

const OPTIES: { waarde: Antwoord; label: string }[] = [
  { waarde: "ja", label: "Ja" },
  { waarde: "nee", label: "Nee" },
  { waarde: "onbekend", label: "Weet ik niet" },
];

function naamVan(namen: string[], i: number): string {
  return namen[i]?.trim() || (i === 0 ? "Je huidige arbodienst" : `Arbodienst ${i + 1}`);
}

/** Een antwoord als teken op het donkere vlak. */
function Teken({ a, label }: { a: Antwoord | undefined; label: string }) {
  const basis = "grid h-[24px] w-[24px] shrink-0 place-items-center rounded-full";
  if (a === "ja") return <span role="img" aria-label={`${label}: ja`} className={basis} style={{ background: "var(--ls-ok)", color: "var(--ls-donker)" }}><LuCheck size={14} strokeWidth={3.2} aria-hidden /></span>;
  if (a === "nee") return <span role="img" aria-label={`${label}: nee`} className={basis} style={{ background: "var(--ls-mis)", color: "var(--ls-donker)" }}><LuX size={13} strokeWidth={3.2} aria-hidden /></span>;
  if (a === "onbekend") return <span role="img" aria-label={`${label}: weet ik niet`} className={`${basis} text-[13px] font-bold`} style={{ background: "var(--ls-twijfel)", color: "var(--ls-donker)" }}>?</span>;
  return <span role="img" aria-label={`${label}: nog niet ingevuld`} className={basis} style={{ boxShadow: "inset 0 0 0 1.5px var(--ls-wit-15)" }} />;
}

/**
 * Het instrument van arbodienstvergelijken.nl: links de negen vragen over je
 * huidige arbodienst, elk met ja, nee of weet ik niet; rechts het scorebord,
 * dat per vraag je arbodienst naast de eigen antwoorden van React2u zet. De
 * antwoorden zijn dezelfde als in de vergelijker verderop (kolom 1).
 */
export function VergelijkKaart() {
  const { vergelijk, setVergelijk, namen, setNamen } = useSiteStaat();
  const id = useId();
  const antwoorden = Object.fromEntries(VERGELIJK_VRAGEN.map((v) => [v.id, vergelijk[`${v.id}|0`]]).filter(([, a]) => a)) as Record<string, Antwoord>;
  const naam = naamVan(namen, 0);
  const ingevuld = Object.keys(antwoorden).length;
  const t = telAntwoorden(antwoorden);
  const m = gemist(antwoorden);
  const mist = m.nee.length ? m.nee : [];
  const kies = (vraag: string, a: Antwoord) => {
    const sleutel = `${vraag}|0`;
    const nieuw = { ...vergelijk };
    if (nieuw[sleutel] === a) delete nieuw[sleutel];
    else nieuw[sleutel] = a;
    setVergelijk(nieuw);
  };
  const opnieuw = () => setVergelijk(Object.fromEntries(Object.entries(vergelijk).filter(([k]) => !k.endsWith("|0"))));

  return (
    <Werkblad>
      {/* Het lichte vlak: de negen vragen */}
      <div className="flex min-w-0 flex-col">
        <div className={`flex flex-col gap-2.5 ${RUIMTE} !pb-6`}>
          <label htmlFor={`${id}-naam`} className={LABEL} style={{ color: "var(--ls-inkt)" }}>Welke arbodienst heb je nu?</label>
          <input id={`${id}-naam`} value={namen[0]} maxLength={60} autoComplete="organization" onChange={(e) => setNamen(namen.map((n, j) => (j === 0 ? e.target.value : n)))}
            placeholder="Naam van je arbodienst" className="ls-veld ls-veld-groot" />
          <span className="text-[14px] leading-[1.5]" style={{ color: "var(--ls-grijs)" }}>De naam mag leeg blijven. Geef per vraag ja, nee, of <span className="hidden lg:inline">?</span><span className="lg:hidden">weet ik niet</span> als je het niet zeker weet.</span>
        </div>
        <ol className="m-0 list-none border-t p-0" style={{ borderColor: "var(--ls-lijn)" }} aria-label="Negen vragen">
          {VERGELIJK_VRAGEN.map((v, i) => {
            const a = antwoorden[v.id];
            return (
              <li key={v.id} className={`grid grid-cols-[30px_minmax(0,1fr)] gap-x-3 gap-y-3 border-b py-4 lg:grid-cols-[30px_minmax(0,1fr)_auto] lg:items-center lg:gap-x-5 lg:py-3.5 ${RUIMTE_X}`} style={{ borderColor: "var(--ls-lijn)" }}>
                <span className="ls-tab grid h-[28px] w-[28px] place-items-center self-start rounded-[8px] text-[13px] font-bold lg:self-center"
                  style={a ? { background: "var(--ls-donker)", color: "#fff" } : { background: "var(--ls-vlak)", color: "var(--ls-grijs)" }}>{i + 1}</span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span id={`${id}-v${i}`} className="text-[16px] font-semibold leading-[1.4]" style={{ color: "var(--ls-inkt)" }}>{v.vraag}</span>
                  <span className="text-[14px] leading-[1.45]" style={{ color: "var(--ls-grijs)" }}>{v.waarom}</span>
                </span>
                <span role="group" aria-labelledby={`${id}-v${i}`} className="ls-segment col-span-2 !flex w-full lg:col-span-1 lg:!inline-flex lg:w-auto">
                  {OPTIES.map((o) => (
                    <button key={o.waarde} type="button" aria-pressed={a === o.waarde} onClick={() => kies(v.id, o.waarde)}
                      title={o.waarde === "onbekend" ? "Weet ik niet" : undefined} className="flex-1 whitespace-nowrap !min-h-[42px] !px-2 !text-[14.5px] lg:flex-none lg:!min-w-[44px] lg:!px-2.5">
                      {o.waarde === "onbekend" ? <><span aria-hidden className="lg:hidden">Weet ik niet</span><span aria-hidden className="hidden lg:inline">?</span><span className="sr-only">Weet ik niet</span></> : o.label}
                    </button>
                  ))}
                </span>
              </li>
            );
          })}
        </ol>
        <div className={`mt-auto flex flex-wrap items-center justify-between gap-3 py-3 text-[14.5px] ${RUIMTE_X}`} style={{ color: "var(--ls-grijs)" }}>
          <span className="inline-flex min-h-[44px] items-center">Je antwoorden blijven in je browser.</span>
          {ingevuld > 0 && <button type="button" onClick={opnieuw} className="-mx-2 inline-flex min-h-[44px] items-center rounded-lg px-2 font-semibold underline-offset-4 hover:underline">Opnieuw beginnen</button>}
        </div>
      </div>

      {/* Het zijvlak: het scorebord */}
      <Zij titel="Scorebord" stand={`${ingevuld} van 9 ingevuld`} plak
        voet={
          <ZijVoet noot="De kolom React2u zijn onze eigen antwoorden. Over andere arbodiensten zeggen we niets; die vul je zelf in.">
            <a href="#vergelijker" className="ls-knop">Zet er andere naast</a>
            <a href="#vraag" className="ls-knop-rand">Vraag een offerte</a>
          </ZijVoet>
        }>
        <Uitkomst label={naam}
          zin={!ingevuld ? "Beantwoord de vragen; het bord vult zich mee." : t.nee + t.open === 0 && ingevuld === 9 ? "Op alles een ja. Vergelijk dan vooral de kosten." : `${t.nee} keer nee${t.open ? `, ${t.open} nog open of onzeker` : ""}.`}>
          <span key={t.ja} className={ingevuld ? "ls-in" : undefined}><Getal getal={ingevuld ? t.ja : 0} eenheid="van 9 ja" leeg={!ingevuld} /></span>
        </Uitkomst>

        <table className="w-full border-collapse text-left" style={LIJST_LIJN}>
          <caption className="sr-only">Per vraag: {naam} naast de eigen antwoorden van React2u</caption>
          <thead>
            <tr className="text-[12.5px] font-semibold" style={{ color: "var(--ls-wit-50)" }}>
              <th scope="col" className="pb-1.5 pt-3 font-semibold">Vraag</th>
              <th scope="col" className="w-[56px] pb-1.5 pt-3 text-center font-semibold">Nu</th>
              <th scope="col" className="w-[68px] pb-1.5 pt-3 text-center font-semibold">React2u</th>
            </tr>
          </thead>
          <tbody>
            {VERGELIJK_VRAGEN.map((v, i) => (
              <tr key={v.id} style={{ borderTop: "1px solid var(--ls-wit-08)" }}>
                <th scope="row" className="h-[38px] py-1.5 pr-2 text-[14.5px] font-medium leading-[1.3]">
                  <span className="flex gap-2.5"><span className="ls-tab w-[14px] shrink-0 pt-px text-[12.5px]" style={{ color: "var(--ls-wit-50)" }}>{i + 1}</span>{KORT[v.id]}</span>
                </th>
                <td className="py-1.5"><span className="grid place-items-center"><Teken a={antwoorden[v.id]} label={naam} /></span></td>
                <td className="py-1.5"><span className="grid place-items-center"><Teken a="ja" label="React2u" /></span></td>
              </tr>
            ))}
          </tbody>
        </table>

        {mist.length > 0 && (
          <div className="flex flex-col gap-2.5">
            <span className="text-[14px] font-semibold" style={{ color: "var(--ls-wit-70)" }}>Waar React2u wel ja op zegt</span>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {mist.slice(0, 3).map((v) => (
                <li key={v.id} className="text-[14.5px] leading-[1.45]"><span className="font-semibold">{KORT[v.id]}:</span> <span style={{ color: "var(--ls-wit-70)" }}>{v.react2u}.</span></li>
              ))}
            </ul>
          </div>
        )}

      </Zij>
    </Werkblad>
  );
}
