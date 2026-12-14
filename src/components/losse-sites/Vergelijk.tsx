"use client";
import { useId } from "react";
import { LuCheck, LuX } from "react-icons/lu";
import { VERGELIJK_KORT as KORT } from "@/lib/siteUitkomst";
import { gemist, telAntwoorden, VERGELIJK_VRAGEN, type Antwoord } from "@/lib/vergelijker";
import { useSiteStaat } from "./SiteStaat";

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
    <div className="ls-werkblad lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,430px)]">
      {/* Het lichte vlak: de negen vragen */}
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-col gap-3 p-5 pb-5 md:p-8 md:pb-6 lg:px-10 lg:pt-10">
          <label htmlFor={`${id}-naam`} className="text-[15px] font-semibold" style={{ color: "var(--ls-inkt)" }}>Welke arbodienst heb je nu?</label>
          <input id={`${id}-naam`} value={namen[0]} maxLength={60} autoComplete="organization" onChange={(e) => setNamen(namen.map((n, j) => (j === 0 ? e.target.value : n)))}
            placeholder="Naam van je arbodienst" className="ls-veld !h-[56px] !text-[17px]" />
          <span className="text-[14px] leading-[1.5]" style={{ color: "var(--ls-grijs)" }}>De naam mag leeg blijven. Geef per vraag ja, nee, of <span className="hidden lg:inline">?</span><span className="lg:hidden">weet ik niet</span> als je het niet zeker weet.</span>
        </div>
        <ol className="m-0 list-none border-t p-0" style={{ borderColor: "var(--ls-lijn)" }} aria-label="Negen vragen">
          {VERGELIJK_VRAGEN.map((v, i) => {
            const a = antwoorden[v.id];
            return (
              <li key={v.id} className="grid grid-cols-[30px_minmax(0,1fr)] gap-x-3 gap-y-3 border-b px-5 py-4 md:px-8 lg:py-3.5 lg:grid-cols-[30px_minmax(0,1fr)_auto] lg:items-center lg:gap-x-5 lg:px-10" style={{ borderColor: "var(--ls-lijn)" }}>
                <span className="ls-tab grid h-[28px] w-[28px] place-items-center self-start rounded-[8px] text-[13px] font-bold lg:self-center"
                  style={a ? { background: "var(--ls-donker)", color: "#fff" } : { background: "var(--ls-vlak)", color: "var(--ls-grijs)" }}>{i + 1}</span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span id={`${id}-v${i}`} className="text-[16px] font-semibold leading-[1.4]" style={{ color: "var(--ls-inkt)" }}>{v.vraag}</span>
                  <span className="text-[14px] leading-[1.45]" style={{ color: "var(--ls-grijs)" }}>{v.waarom}</span>
                </span>
                <span role="group" aria-labelledby={`${id}-v${i}`} className="ls-segment col-span-2 !flex w-full lg:col-span-1 lg:!inline-flex lg:w-auto">
                  {OPTIES.map((o) => (
                    <button key={o.waarde} type="button" aria-pressed={a === o.waarde} onClick={() => kies(v.id, o.waarde)}
                      title={o.waarde === "onbekend" ? "Weet ik niet" : undefined} className="flex-1 whitespace-nowrap !min-h-[42px] !px-2 !text-[14.5px] lg:flex-none lg:!min-w-[48px] lg:!px-3">
                      {o.waarde === "onbekend" ? <><span aria-hidden className="lg:hidden">Weet ik niet</span><span aria-hidden className="hidden lg:inline">?</span><span className="sr-only">Weet ik niet</span></> : o.label}
                    </button>
                  ))}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-[14.5px] md:px-8 lg:px-10" style={{ color: "var(--ls-grijs)" }}>
          <span>Je antwoorden blijven in je browser.</span>
          {ingevuld > 0 && <button type="button" onClick={opnieuw} className="min-h-[44px] font-semibold underline-offset-4 hover:underline">Opnieuw beginnen</button>}
        </div>
      </div>

      {/* Het zijvlak: het scorebord */}
      <div className="ls-zij flex flex-col gap-6 p-5 md:p-8 lg:p-10">
        <div className="flex items-baseline justify-between gap-4">
          <span className="ls-kop text-[20px] lg:text-[22px]">Scorebord</span>
          <span className="ls-tab text-[14px] font-semibold" style={{ color: "var(--ls-wit-70)" }}>{ingevuld} van 9 ingevuld</span>
        </div>
        <div className="flex flex-col gap-1" aria-live="polite">
          <span className="truncate text-[15px] font-semibold" style={{ color: "var(--ls-licht)" }}>{naam}</span>
          <span className="flex items-baseline gap-3">
            <span key={t.ja} className={`ls-getal text-[88px] md:text-[104px] ${ingevuld ? "ls-in" : ""}`} style={{ color: ingevuld ? "var(--ls-inkt)" : "var(--ls-wit-15)" }}>{ingevuld ? t.ja : 0}</span>
            <span className="text-[22px] font-semibold" style={{ color: "var(--ls-wit-70)" }}>van 9 ja</span>
          </span>
          <span className="text-[15px] leading-[1.5]" style={{ color: "var(--ls-wit-70)" }}>
            {!ingevuld ? "Beantwoord de vragen; het bord vult zich mee." : t.nee + t.open === 0 && ingevuld === 9 ? "Op alles een ja. Vergelijk dan vooral de kosten." : `${t.nee} keer nee${t.open ? `, ${t.open} nog open of onzeker` : ""}.`}
          </span>
        </div>

        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Per vraag: {naam} naast de eigen antwoorden van React2u</caption>
          <thead>
            <tr className="text-[12.5px] font-semibold" style={{ color: "var(--ls-wit-50)" }}>
              <th scope="col" className="pb-2 font-semibold">Vraag</th>
              <th scope="col" className="w-[64px] pb-2 text-center font-semibold">Nu</th>
              <th scope="col" className="w-[72px] pb-2 text-center font-semibold">React2u</th>
            </tr>
          </thead>
          <tbody>
            {VERGELIJK_VRAGEN.map((v, i) => (
              <tr key={v.id} style={{ borderTop: "1px solid var(--ls-wit-08)" }}>
                <th scope="row" className="py-[7px] pr-2 text-[14.5px] font-medium">
                  <span className="flex gap-2.5"><span className="ls-tab w-[14px] shrink-0 pt-px text-[12.5px]" style={{ color: "var(--ls-wit-50)" }}>{i + 1}</span>{KORT[v.id]}</span>
                </th>
                <td className="py-[7px]"><span className="grid place-items-center"><Teken a={antwoorden[v.id]} label={naam} /></span></td>
                <td className="py-[7px]"><span className="grid place-items-center"><Teken a="ja" label="React2u" /></span></td>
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

        <div className="mt-auto grid gap-2.5 pt-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <a href="#vergelijker" className="ls-knop !px-4">Zet er andere naast</a>
          <a href="#vraag" className="ls-knop-rand !px-4">Vraag een offerte</a>
        </div>
        <p className="m-0 text-[13px] leading-[1.5]" style={{ color: "var(--ls-wit-50)" }}>De kolom React2u zijn onze eigen antwoorden. Over andere arbodiensten zeggen we niets; die vul je zelf in.</p>
      </div>
    </div>
  );
}
