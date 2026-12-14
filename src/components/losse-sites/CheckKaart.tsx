"use client";
import { useEffect, useId, useRef, useState } from "react";
import { LuArrowLeft, LuArrowUpRight, LuCheck, LuX } from "react-icons/lu";
import { CHECK_VRAGEN, RISICO_TEKST, type Antwoord, type CheckVraag, type Risico, uitkomst } from "@/lib/loonsanctieCheck";
import { STUK } from "@/lib/siteUitkomst";
import { useSiteStaat } from "./SiteStaat";

/*
 * Het instrument van loonsanctiecheck.nl: links de vraag, rechts het dossier
 * zoals UWV het bij de WIA-aanvraag doorloopt, twaalf stukken op volgorde van
 * de week waarin ze spelen. Elk antwoord zet een stuk op orde, op ontbreekt of
 * op onzeker, en de meter erboven schuift mee. Na de laatste vraag staat links
 * wat ontbreekt, zwaarste eerst. De rekensom is dezelfde als op
 * react2u.nl/kennis (lib/loonsanctieCheck.ts); alleen de volgorde is hier die
 * van het dossier.
 */

/** De vragen op volgorde van het dossier: de week waarin een stuk gaat spelen. */
const DOSSIER: CheckVraag[] = [...CHECK_VRAGEN].sort((a, b) => a.vanafWeek - b.vanafWeek);

const OPTIES: { waarde: Antwoord; label: string; toets: string }[] = [
  { waarde: "ja", label: "Ja", toets: "J" },
  { waarde: "nee", label: "Nee", toets: "N" },
  { waarde: "onbekend", label: "Weet ik niet", toets: "W" },
];

const RISICO_KLEUR: Record<Risico, string> = { laag: "var(--ls-ok)", verhoogd: "var(--ls-twijfel)", hoog: "var(--ls-mis)" };

/** Waar de naald staat: drie gelijke delen, laag tot 3 punten, verhoogd tot 9, hoog daarboven. */
function stand(score: number, max: number): number {
  if (score <= 3) return (score / 3) / 3;
  if (score <= 9) return 1 / 3 + ((score - 3) / 6) / 3;
  return 2 / 3 + Math.min(1, (score - 9) / Math.max(1, max - 9)) / 3;
}

function Meter({ score, max, risico, leeg }: { score: number; max: number; risico: Risico; leeg: boolean }) {
  const delen: Risico[] = ["laag", "verhoogd", "hoog"];
  return (
    <div aria-hidden className="flex flex-col gap-2.5">
      <div className="relative">
        <div className="grid grid-cols-3 gap-1.5">
          {delen.map((d) => (
            <span key={d} className="h-[10px] rounded-full transition-colors duration-500"
              style={{ background: !leeg && d === risico ? RISICO_KLEUR[d] : "var(--ls-wit-15)" }} />
          ))}
        </div>
        {!leeg && (
          <span className="absolute -top-[7px] h-[24px] w-[4px] -translate-x-1/2 rounded-full bg-[var(--ls-inkt)] shadow-[0_0_0_3px_var(--ls-vlak)] transition-[left] duration-500 ease-out"
            style={{ left: `${Math.max(1.2, Math.min(98.8, stand(score, max) * 100))}%` }} />
        )}
      </div>
      <div className="hidden grid-cols-3 gap-1.5 text-[12.5px] font-semibold md:grid">
        {delen.map((d) => <span key={d} style={{ color: !leeg && d === risico ? "var(--ls-inkt)" : "var(--ls-wit-50)" }}>{d}</span>)}
      </div>
    </div>
  );
}

function Status({ a, huidig, nogNiet }: { a?: Antwoord; huidig?: boolean; nogNiet?: boolean }) {
  const maat = "grid h-[24px] w-[24px] shrink-0 place-items-center rounded-full";
  if (nogNiet) return <span className="block h-[2px] w-3 rounded-full" style={{ background: "var(--ls-wit-50)" }} />;
  if (a === "ja") return <span className={`${maat} ls-op`} style={{ background: "var(--ls-ok)", color: "var(--ls-donker)" }}><LuCheck size={14} strokeWidth={3.2} /></span>;
  if (a === "nee") return <span className={`${maat} ls-op`} style={{ background: "var(--ls-mis)", color: "var(--ls-donker)" }}><LuX size={14} strokeWidth={3.2} /></span>;
  if (a === "onbekend") return <span className={`${maat} ls-op text-[14px] font-extrabold`} style={{ background: "var(--ls-twijfel)", color: "var(--ls-donker)" }}>?</span>;
  if (huidig) return <span className={maat} style={{ boxShadow: "inset 0 0 0 2px var(--ls-licht)" }}><span className="h-2 w-2 rounded-full" style={{ background: "var(--ls-licht)" }} /></span>;
  return <span className={maat} style={{ boxShadow: "inset 0 0 0 1.5px var(--ls-wit-15)" }} />;
}

const ANTWOORD_TEKST: Record<Antwoord, string> = { ja: "op orde", nee: "ontbreekt", onbekend: "onzeker" };

export default function CheckKaart({ gids }: { gids: string }) {
  const { checkAntwoorden: antwoorden, setCheckAntwoorden, week, setWeek } = useSiteStaat();
  const [stap, setStap] = useState(0);
  // Telt de stappen die de bezoeker zelf zette; 0 bij het laden, dan blijft de focus waar hij is.
  const [verzet, setVerzet] = useState(0);
  const [weekOpen, setWeekOpen] = useState(false);
  const [alles, setAlles] = useState(false);
  const kopRef = useRef<HTMLHeadingElement>(null);
  const vlakRef = useRef<HTMLDivElement>(null);
  const wacht = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();

  const weekGetal = /^\d{1,3}$/.test(week) && Number(week) > 0 ? Number(week) : null;
  const u = uitkomst(antwoorden, weekGetal);
  const vragen = DOSSIER.filter((v) => !u.nogNiet.includes(v));
  const n = Math.min(stap, vragen.length);
  const klaar = n >= vragen.length;
  const vraag = klaar ? null : vragen[n];
  const beantwoord = vragen.filter((v) => antwoorden[v.id]);
  // Onderweg telt alleen wat al beantwoord is; aan het eind telt een open vraag als onzeker (zoals UWV het ziet).
  const tussen = uitkomst(Object.fromEntries(vragen.map((v) => [v.id, antwoorden[v.id] ?? "ja"])), weekGetal);
  const getoond = klaar ? u : tussen;
  const ontbreekt = getoond.zwak.length;

  const naar = (i: number) => { setVerzet((v) => v + 1); setStap(Math.max(0, Math.min(vragen.length, i))); };
  const kies = (a: Antwoord) => {
    if (!vraag) return;
    setCheckAntwoorden({ ...antwoorden, [vraag.id]: a });
    if (wacht.current) clearTimeout(wacht.current);
    // Even de keuze laten zien, dan door.
    wacht.current = setTimeout(() => naar(n + 1), 260);
  };
  const opnieuw = () => { setCheckAntwoorden({}); setAlles(false); naar(0); };

  // Na een keuze gaat de focus naar de nieuwe vraag (of de uitkomst), zodat een schermlezer hem voorleest.
  useEffect(() => {
    if (verzet) kopRef.current?.focus({ preventScroll: true });
  }, [verzet]);
  useEffect(() => () => { if (wacht.current) clearTimeout(wacht.current); }, []);

  // Sneltoetsen J, N en W, alleen als het instrument in beeld is en de bezoeker niet in een veld typt.
  const kiesRef = useRef(kies);
  useEffect(() => { kiesRef.current = kies; });
  useEffect(() => {
    let zichtbaar = false;
    const io = new IntersectionObserver(([e]) => { zichtbaar = e.intersectionRatio > 0.4; }, { threshold: [0, 0.4, 1] });
    if (vlakRef.current) io.observe(vlakRef.current);
    const toets = (e: KeyboardEvent) => {
      if (!zichtbaar || e.metaKey || e.ctrlKey || e.altKey) return;
      const doel = e.target as HTMLElement | null;
      if (doel && (doel.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(doel.tagName))) return;
      const o = OPTIES.find((x) => x.toets.toLowerCase() === e.key.toLowerCase());
      if (o) { e.preventDefault(); kiesRef.current(o.waarde); }
    };
    window.addEventListener("keydown", toets);
    return () => { io.disconnect(); window.removeEventListener("keydown", toets); };
  }, []);

  const weekVeld = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <label htmlFor={`${id}-week`} className="text-[15px] font-semibold" style={{ color: "var(--ls-inkt)" }}>Week van het verzuim</label>
      <input id={`${id}-week`} inputMode="numeric" autoComplete="off" value={week} onChange={(e) => setWeek(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="30"
        className="ls-veld ls-tab !h-[44px] !w-[80px] text-center !text-[17px] font-semibold" />
      <span className="text-[14px] leading-[1.45]" style={{ color: "var(--ls-grijs)" }}>
        {weekGetal ? (u.nogNiet.length ? `${u.nogNiet.length} ${u.nogNiet.length === 1 ? "stuk speelt" : "stukken spelen"} nog niet en ${u.nogNiet.length === 1 ? "valt" : "vallen"} weg.` : "Alle twaalf stukken spelen.") : "Wat nog niet speelt, valt dan weg."}
      </span>
    </div>
  );

  /* ---------- Het zijvlak: het dossier ---------- */
  const dossier = (
    <div className="ls-zij order-first flex flex-col gap-4 p-5 md:gap-6 md:p-8 lg:order-none lg:gap-7 lg:p-10">
      <div className="flex items-baseline justify-between gap-4">
        <span className="ls-kop text-[20px] lg:text-[22px]">Je dossier</span>
        <span className="ls-tab text-[14px] font-semibold" style={{ color: "var(--ls-wit-70)" }}>
          {beantwoord.length} van {vragen.length} beantwoord
        </span>
      </div>

      <div className="flex flex-col gap-4 md:gap-5" aria-live="polite">
        {beantwoord.length === 0 && !klaar ? (
          <div className="flex flex-col gap-1.5">
            <span className="ls-kop text-[26px] leading-[1.05] md:text-[34px] lg:text-[44px]">Twaalf stukken</span>
            <span className="text-[14.5px] leading-[1.5] md:text-[15px]" style={{ color: "var(--ls-wit-70)" }}>Die legt UWV naast elkaar bij de WIA-aanvraag. Elk antwoord zet er één op orde of op ontbreekt.</span>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {!klaar && <span className="text-[13px] font-semibold md:text-[13.5px]" style={{ color: "var(--ls-wit-70)" }}>Tot nu toe</span>}
            <span key={getoond.risico} className="ls-kop ls-in text-[28px] leading-[1.05] md:text-[34px] lg:text-[48px]">{RISICO_TEKST[getoond.risico].kop}</span>
            <span className="text-[14.5px] leading-[1.5] md:text-[15px]" style={{ color: "var(--ls-wit-70)" }}>
              {ontbreekt === 0 ? "Niets ontbreekt" : `${ontbreekt} van ${vragen.length} ${ontbreekt === 1 ? "punt ontbreekt" : "punten ontbreken"} of ${ontbreekt === 1 ? "is" : "zijn"} onzeker`}
            </span>
          </div>
        )}
        <Meter score={getoond.score} max={getoond.max} risico={getoond.risico} leeg={beantwoord.length === 0 && !klaar} />
      </div>

      {/* Telefoon en tablet: het dossier als strook van twaalf. */}
      <ol aria-label="Het dossier" className="m-0 grid list-none gap-[4px] p-0 lg:hidden" style={{ gridTemplateColumns: `repeat(${DOSSIER.length}, minmax(0, 1fr))` }}>
        {DOSSIER.map((v) => {
          const a = antwoorden[v.id];
          const weg = u.nogNiet.includes(v);
          const huidig = vraag?.id === v.id;
          return (
            <li key={v.id} className="h-[8px] rounded-full transition-colors duration-300" title={STUK[v.id]}
              style={{ background: weg ? "transparent" : a === "ja" ? "var(--ls-ok)" : a === "nee" ? "var(--ls-mis)" : a === "onbekend" ? "var(--ls-twijfel)" : huidig ? "var(--ls-inkt)" : "var(--ls-wit-15)", boxShadow: weg ? "inset 0 0 0 1px var(--ls-wit-15)" : undefined }}>
              <span className="sr-only">{STUK[v.id]}: {weg ? "speelt nog niet" : a ? ANTWOORD_TEKST[a] : "nog open"}</span>
            </li>
          );
        })}
      </ol>

      {/* Vanaf 1024: de inhoudsopgave van het dossier, elk stuk klikbaar. */}
      <ol aria-label="Het dossier" className="m-0 hidden list-none flex-col p-0 lg:flex" style={{ borderTop: "1px solid var(--ls-wit-15)" }}>
        {DOSSIER.map((v) => {
          const a = antwoorden[v.id];
          const weg = u.nogNiet.includes(v);
          const huidig = !klaar && vraag?.id === v.id;
          const i = vragen.indexOf(v);
          return (
            <li key={v.id} style={{ borderBottom: "1px solid var(--ls-wit-08)" }}>
              <button type="button" disabled={weg} onClick={() => naar(i)}
                aria-label={`${STUK[v.id]}, week ${v.vanafWeek}: ${weg ? "speelt nog niet" : a ? ANTWOORD_TEKST[a] : "nog open"}${weg ? "" : ". Naar deze vraag"}`}
                className="group grid min-h-[36px] w-full grid-cols-[52px_minmax(0,1fr)_24px] items-center gap-3 rounded-[8px] px-2 text-left transition-colors hover:bg-[var(--ls-wit-08)] disabled:cursor-default disabled:hover:bg-transparent"
                style={huidig ? { background: "var(--ls-wit-08)" } : undefined}>
                <span className="ls-tab text-[12.5px] font-semibold" style={{ color: "var(--ls-wit-50)" }}>wk {v.vanafWeek}</span>
                <span className="truncate text-[15px] leading-[1.3]" style={{ color: weg ? "var(--ls-wit-50)" : "var(--ls-inkt)", fontWeight: huidig ? 700 : 500 }}>
                  {STUK[v.id]}{weg && <span className="font-normal"> (speelt nog niet)</span>}
                </span>
                <span className="grid place-items-center"><Status a={a} huidig={huidig} nogNiet={weg} /></span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );

  /* ---------- Het lichte vlak: de vraag, of wat ontbreekt ---------- */
  const zwakToon = u.zwak.slice(0, alles ? undefined : 3);
  const vlak = klaar ? (
    <section aria-label="Uitkomst" className="ls-in flex flex-col gap-7 p-6 md:p-8 lg:p-12">
      <h2 ref={kopRef} tabIndex={-1} className="sr-only">Uitkomst</h2>
      <div className="flex flex-col gap-3">
        <span className="text-[15px] font-semibold" style={{ color: "var(--ls-kleur)" }}>
          {u.zwak.length === 0 ? "Niets ontbreekt" : `${u.zwak.length} van ${vragen.length} ${u.zwak.length === 1 ? "punt ontbreekt" : "punten ontbreken"} of ${u.zwak.length === 1 ? "is" : "zijn"} onzeker`}
        </span>
        <p className="m-0 max-w-[560px] text-[19px] leading-[1.5] md:text-[21px]" style={{ color: "var(--ls-inkt)" }}>{RISICO_TEKST[u.risico].tekst}</p>
      </div>
      {u.zwak.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="ls-kop m-0 text-[22px] leading-[1.2] md:text-[24px]" style={{ color: "var(--ls-inkt)" }}>Wat ontbreekt, zwaarste eerst</h3>
          <ol className="m-0 mt-3 flex list-none flex-col p-0">
            {zwakToon.map((v, i) => (
              <li key={v.id} className="grid grid-cols-[32px_minmax(0,1fr)] gap-x-3 border-t py-4" style={{ borderColor: "var(--ls-lijn)" }}>
                <span className="ls-getal pt-[3px] text-[22px]" style={{ color: v.gewicht === 3 ? "var(--ls-kleur)" : "var(--ls-grijs)" }}>{i + 1}</span>
                <span className="flex flex-col gap-1">
                  <span className="text-[16.5px] font-semibold leading-[1.4]" style={{ color: "var(--ls-inkt)" }}>
                    {STUK[v.id]}
                    <span className="ml-2 text-[13px] font-semibold" style={{ color: v.antwoord === "nee" ? "var(--ls-kleur)" : "#8A5A00" }}>{ANTWOORD_TEKST[v.antwoord]}{v.gewicht === 3 ? ", weegt zwaar" : ""}</span>
                  </span>
                  <span className="text-[15.5px] leading-[1.55]" style={{ color: "var(--ls-tekst)" }}>{v.herstel}</span>
                </span>
              </li>
            ))}
          </ol>
          {u.zwak.length > 3 && (
            <button type="button" onClick={() => setAlles(!alles)} className="mt-1 self-start text-[15px] font-semibold underline underline-offset-4" style={{ color: "var(--ls-kleur)" }}>
              {alles ? "Toon alleen de zwaarste drie" : `Toon alle ${u.zwak.length} punten`}
            </button>
          )}
        </div>
      )}
      <div className="mt-auto flex flex-col gap-4">
        <div className="flex flex-wrap gap-2.5">
          <a href="#vraag" className="ls-knop">Laat een casemanager meekijken</a>
          <a href={gids} className="ls-knop-rand">Lees de gids<LuArrowUpRight size={17} aria-hidden /></a>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[14.5px] font-semibold" style={{ color: "var(--ls-grijs)" }}>
          <button type="button" onClick={() => naar(vragen.length - 1)} className="min-h-[44px] underline-offset-4 hover:underline">Terug naar de vragen</button>
          <button type="button" onClick={opnieuw} className="min-h-[44px] underline-offset-4 hover:underline">Opnieuw beginnen</button>
        </div>
        <p className="m-0 text-[13px] leading-[1.5]" style={{ color: "var(--ls-grijs)" }}>Een eerste indruk op basis van de punten waar UWV op let, geen oordeel van UWV. Je antwoorden blijven in je browser.</p>
      </div>
    </section>
  ) : (
    <div className="flex flex-col p-6 md:p-8 lg:p-12">
      <div className="flex items-baseline justify-between gap-4 text-[14.5px] font-semibold" style={{ color: "var(--ls-grijs)" }}>
        <span aria-live="polite" className="ls-tab" style={{ color: "var(--ls-inkt)" }}>Vraag {n + 1} van {vragen.length}</span>
        <span className="hidden text-right md:inline">{STUK[vraag!.id]}, vanaf week {vraag!.vanafWeek}</span>
      </div>
      <fieldset key={vraag!.id} className="ls-in m-0 mt-6 flex min-w-0 flex-col border-0 p-0 lg:mt-9" aria-describedby={`${id}-waarom`}>
        <legend className="contents">
          <h2 ref={kopRef} tabIndex={-1} className="ls-kop m-0 max-w-[620px] text-[26px] leading-[1.18] outline-none md:text-[34px] lg:text-[38px] lg:leading-[1.13] xl:text-[40px]" style={{ color: "var(--ls-inkt)" }}>{vraag!.vraag}</h2>
        </legend>
        <p id={`${id}-waarom`} className="m-0 mt-4 max-w-[560px] text-[16.5px] leading-[1.55] md:text-[17.5px]" style={{ color: "var(--ls-grijs)" }}>{vraag!.waarom}</p>
        <div className="mt-7 grid grid-cols-[1fr_1fr_1.5fr] gap-2 md:mt-8 md:grid-cols-[1fr_1fr_1.35fr] md:gap-3 lg:mt-10">
          {OPTIES.map((o) => (
            <button key={o.waarde} type="button" aria-pressed={antwoorden[vraag!.id] === o.waarde} aria-keyshortcuts={o.toets} onClick={() => kies(o.waarde)} className="ls-toets">
              {o.label}
              <span aria-hidden className="ls-kbd hidden md:inline-grid">{o.toets}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-8 flex flex-col gap-4 lg:mt-auto lg:pt-10">
        {/* Vanaf 1024 staat de week altijd in beeld; daaronder op verzoek. */}
        <div className={weekOpen || week ? "" : "hidden lg:block"}>{weekVeld}</div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t pt-3 text-[14.5px] font-semibold" style={{ borderColor: "var(--ls-lijn)", color: "var(--ls-grijs)" }}>
          {n > 0 ? (
            <button type="button" onClick={() => naar(n - 1)} className="-ml-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 underline-offset-4 hover:underline">
              <LuArrowLeft size={16} aria-hidden /><span>Vorige<span className="hidden sm:inline"> vraag</span></span>
            </button>
          ) : <span aria-hidden />}
          <span className="flex flex-wrap items-center gap-x-4">
            {!weekOpen && !week && (
              <button type="button" onClick={() => setWeekOpen(true)} className="inline-flex min-h-[44px] items-center rounded-lg px-2 underline-offset-4 hover:underline lg:hidden">Ik weet de week</button>
            )}
            <button type="button" onClick={() => kies("onbekend")} className="-mr-2 inline-flex min-h-[44px] items-center rounded-lg px-2 underline-offset-4 hover:underline">Sla over</button>
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={vlakRef} className="ls-werkblad lg:min-h-[640px] lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,500px)]">
      {vlak}
      {dossier}
    </div>
  );
}
