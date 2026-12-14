"use client";
import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { LuArrowRight, LuArrowUpRight, LuSearch, LuX } from "react-icons/lu";
import { VRAAG_ONDERWERPEN, zoekVragen, type Verzuimvraag } from "@/lib/verzuimvragen";
import { useSiteStaat } from "./SiteStaat";

/*
 * verzuimvragen.nl in drie delen die hetzelfde zoekwoord en onderwerp delen
 * (SiteStaat): het zoekvak in de kop met de eerste antwoorden, de index van
 * vier onderwerpen eronder, en de hele lijst. Alle vragen staan in de HTML
 * (details/summary), ook die achter "Toon alle", zodat ze zonder JavaScript
 * en voor zoekmachines te lezen zijn. Niets gaat naar de server.
 */

const EERST = 12;
/** Zoveel vragen staan op de telefoon in het instrument; de rest staat in de lijst eronder. */
const TELEFOON = 6;
const SUGGESTIES = ["loonsanctie", "tweede spoor", "vakantie", "bedrijfsarts", "ziekmelding", "RI&E"];

function Zoekvak({ id }: { id: string }) {
  const { zoek, setZoek } = useSiteStaat();
  return (
    <div className="relative">
      <LuSearch aria-hidden size={20} className="pointer-events-none absolute left-[17px] top-1/2 -translate-y-1/2" style={{ color: "var(--ls-grijs)" }} />
      <input id={id} type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} autoComplete="off" enterKeyHint="search" placeholder="Typ een woord of je vraag"
        className="ls-veld !pl-[48px] !pr-12" />
      {zoek && (
        <button type="button" onClick={() => setZoek("")} aria-label="Zoekwoord wissen" className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-[10px] hover:bg-[var(--ls-vlak)]" style={{ color: "var(--ls-grijs)" }}>
          <LuX size={19} />
        </button>
      )}
    </div>
  );
}

/** "Verzuim, uit de gids Ziekmelding", of alleen de gids als die zo heet als het onderwerp. */
function herkomst(v: Verzuimvraag): string {
  const onderwerp = VRAAG_ONDERWERPEN.find((o) => o.slug === v.onderwerp)?.naam;
  return onderwerp && onderwerp !== v.gids.naam ? `${onderwerp}, ${v.gids.naam}` : v.gids.naam;
}

/** Het antwoord in het leesvlak (en op de telefoon onder de gekozen vraag). */
function Antwoord({ v, groot = false }: { v: Verzuimvraag; groot?: boolean }) {
  return (
    <article key={v.id} className="ls-in flex flex-col gap-4" aria-label="Antwoord">
      <span className="text-[14px] font-semibold" style={{ color: "var(--ls-licht)" }}>Uit de gids {v.gids.naam}</span>
      <h2 className={`ls-kop m-0 ${groot ? "text-[30px] leading-[1.16] xl:text-[34px]" : "text-[22px] leading-[1.2]"}`} style={{ color: "var(--ls-inkt)" }}>{v.vraag}</h2>
      <p className={`m-0 max-w-[62ch] ${groot ? "text-[18px] leading-[1.65]" : "text-[16px] leading-[1.6]"}`} style={{ color: "var(--ls-tekst)" }}>{v.antwoord}</p>
      <a href={v.gids.href} className="inline-flex items-center gap-1.5 self-start text-[15.5px] font-semibold underline decoration-[var(--ls-wit-50)] underline-offset-4 hover:decoration-[var(--ls-inkt)]" style={{ color: "var(--ls-inkt)" }}>
        Lees verder in de gids {v.gids.naam}<LuArrowUpRight size={17} aria-hidden />
      </a>
    </article>
  );
}

/**
 * Het instrument van verzuimvragen.nl: links zoeken en het register van alle
 * vragen, rechts het antwoord op de gekozen vraag, als een naslagwerk dat je
 * opslaat. Pijltjes omhoog en omlaag in het zoekvak lopen door de vragen. Op
 * de telefoon klapt het antwoord open onder de gekozen vraag.
 */
export function ZoekKaart({ vragen }: { vragen: Verzuimvraag[] }) {
  const { zoek, setZoek, onderwerp, setOnderwerp } = useSiteStaat();
  const uitgesteld = useDeferredValue(zoek);
  const id = useId();
  const lijst = useMemo(() => zoekVragen(vragen, uitgesteld, onderwerp), [vragen, uitgesteld, onderwerp]);
  const aantalPer = useMemo(() => Object.fromEntries(VRAAG_ONDERWERPEN.map((o) => [o.slug, vragen.filter((v) => v.onderwerp === o.slug).length])), [vragen]);
  const suggesties = useMemo(() => SUGGESTIES.filter((s) => zoekVragen(vragen, s, null).length > 0).slice(0, 4), [vragen]);
  const [gekozen, setGekozen] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const huidig = vragen.find((v) => v.id === gekozen) ?? lijst[0] ?? null;
  const verwant = huidig ? vragen.filter((v) => v.gids.slug === huidig.gids.slug && v.id !== huidig.id).slice(0, 2) : [];
  const lijstRef = useRef<HTMLUListElement>(null);

  const kies = (v: Verzuimvraag, telefoon = false) => {
    setGekozen(v.id);
    setOpen(telefoon ? !(open && huidig?.id === v.id) : true);
  };
  const loop = (stap: number) => {
    if (!lijst.length) return;
    const i = Math.max(0, Math.min(lijst.length - 1, (huidig ? lijst.indexOf(huidig) : -1) + stap));
    setGekozen(lijst[i].id);
    lijstRef.current?.querySelector<HTMLElement>(`[data-vraag="${lijst[i].id}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="ls-werkblad lg:h-[700px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]">
      {/* Het lichte vlak: zoeken en het register */}
      <div className="flex min-h-0 flex-col">
        <div className="flex flex-col gap-4 p-5 pb-4 md:p-8 md:pb-5 lg:px-10 lg:pt-10">
          <label htmlFor={`${id}-zoek`} className="text-[15px] font-semibold" style={{ color: "var(--ls-inkt)" }}>Zoek in {vragen.length} vragen</label>
          <div className="relative -mt-1">
            <LuSearch aria-hidden size={22} className="pointer-events-none absolute left-[18px] top-1/2 -translate-y-1/2" style={{ color: "var(--ls-grijs)" }} />
            <input id={`${id}-zoek`} type="search" value={zoek} autoComplete="off" enterKeyHint="search" placeholder="Typ een woord of je vraag"
              onChange={(e) => { setZoek(e.target.value); setGekozen(null); }}
              onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); loop(1); } if (e.key === "ArrowUp") { e.preventDefault(); loop(-1); } }}
              aria-controls={`${id}-lijst`}
              className={`ls-veld !h-[64px] !rounded-[16px] !pl-[52px] !text-[18px] md:!text-[19px] ${zoek ? "!pr-14" : "!pr-4"}`} />
            {zoek && (
              <button type="button" onClick={() => setZoek("")} aria-label="Zoekwoord wissen" className="absolute right-2.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-[12px] hover:bg-[var(--ls-vlak)]" style={{ color: "var(--ls-grijs)" }}>
                <LuX size={20} />
              </button>
            )}
          </div>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Onderwerp">
            <Chip actief={onderwerp === null} onClick={() => { setOnderwerp(null); setGekozen(null); }}>Alles <span className="ls-tab opacity-60">{vragen.length}</span></Chip>
            {VRAAG_ONDERWERPEN.map((o) => (
              <Chip key={o.slug} actief={onderwerp === o.slug} onClick={() => { setOnderwerp(onderwerp === o.slug ? null : o.slug); setGekozen(null); }}>
                {o.naam} <span className="ls-tab opacity-60">{aantalPer[o.slug]}</span>
              </Chip>
            ))}
          </div>
          <p aria-live="polite" className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]" style={{ color: "var(--ls-grijs)" }}>
            {zoek.trim() || onderwerp ? `${lijst.length} ${lijst.length === 1 ? "vraag" : "vragen"} gevonden` : (
              <>
                <span>Bijvoorbeeld</span>
                {suggesties.map((s) => (
                  <button key={s} type="button" onClick={() => { setOnderwerp(null); setZoek(s); setGekozen(null); }} className="font-semibold underline decoration-[var(--ls-lijn)] underline-offset-4 hover:decoration-current" style={{ color: "var(--ls-inkt)" }}>{s}</button>
                ))}
              </>
            )}
          </p>
        </div>
        {lijst.length === 0 ? (
          <div className="flex flex-col items-start gap-3 border-t px-5 py-7 md:px-8 lg:px-10" style={{ borderColor: "var(--ls-lijn)" }}>
            <span className="ls-kop text-[22px]" style={{ color: "var(--ls-inkt)" }}>Deze vraag staat er nog niet bij</span>
            <p className="m-0 max-w-[440px] text-[16px] leading-[1.6]">Stel hem aan een casemanager; je krijgt binnen één werkdag antwoord, per mail.</p>
            <a href="#vraag" className="ls-knop">Stel je vraag</a>
          </div>
        ) : (
          <ul id={`${id}-lijst`} ref={lijstRef} aria-label="Vragen" className="m-0 min-h-0 flex-1 list-none border-t p-0 lg:overflow-y-auto lg:overscroll-contain lg:pb-2" style={{ borderColor: "var(--ls-lijn)" }}>
            {lijst.map((v, i) => {
              const actief = huidig?.id === v.id;
              return (
                <li key={v.id} data-vraag={v.id} className={i >= TELEFOON ? "hidden lg:block" : undefined}>
                  <button type="button" aria-current={actief ? "true" : undefined} aria-expanded={undefined}
                    onClick={() => kies(v, window.matchMedia("(max-width: 1023px)").matches)}
                    className="relative flex w-full flex-col gap-0.5 border-b px-5 py-3.5 text-left transition-colors hover:bg-[var(--ls-vlak)] md:px-8 lg:px-10"
                    style={{ borderColor: "var(--ls-lijn)", background: actief ? "var(--ls-vlak)" : undefined }}>
                    {actief && <span aria-hidden className="absolute bottom-0 left-0 top-0 w-[3px]" style={{ background: "var(--ls-kleur)" }} />}
                    <span className="text-[16px] font-semibold leading-[1.4]" style={{ color: "var(--ls-inkt)" }}>{v.vraag}</span>
                    <span className="text-[13px] font-semibold" style={{ color: "var(--ls-grijs)" }}>{herkomst(v)}</span>
                  </button>
                  {actief && open && (
                    <div className="ls-zij flex flex-col gap-5 px-5 py-6 md:px-8 lg:hidden">
                      <Antwoord v={v} />
                    </div>
                  )}
                </li>
              );
            })}
            {lijst.length > TELEFOON && (
              <li className="lg:hidden">
                <a href="#vragen" className="flex min-h-[56px] items-center px-5 text-[15.5px] font-semibold underline underline-offset-4 md:px-8" style={{ color: "var(--ls-kleur)" }}>Alle {lijst.length} vragen bekijken</a>
              </li>
            )}
          </ul>
        )}
      </div>

      {/* Het zijvlak: het antwoord */}
      <div className="ls-zij hidden min-h-0 flex-col justify-between gap-6 overflow-y-auto p-10 lg:flex xl:px-12">
        <div className="flex flex-col gap-9">
          {huidig ? <Antwoord v={huidig} groot /> : <span className="ls-kop text-[30px]" style={{ color: "var(--ls-wit-50)" }}>Geen vraag gevonden</span>}
          {verwant.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="mb-1.5 text-[14px] font-semibold" style={{ color: "var(--ls-wit-70)" }}>Ook uit deze gids</span>
              {verwant.map((v) => (
                <button key={v.id} type="button" onClick={() => {
                  setOnderwerp(null); setZoek(""); setGekozen(v.id);
                  requestAnimationFrame(() => lijstRef.current?.querySelector<HTMLElement>(`[data-vraag="${v.id}"]`)?.scrollIntoView({ block: "nearest" }));
                }}
                  className="flex items-start gap-3 rounded-[10px] py-2 text-left text-[15.5px] font-semibold leading-[1.4] transition-colors hover:text-[var(--ls-licht)]">
                  <LuArrowRight aria-hidden size={17} className="mt-[3px] shrink-0" style={{ color: "var(--ls-licht)" }} />{v.vraag}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-6 border-t pt-6" style={{ borderColor: "var(--ls-wit-15)" }}>
          <p className="m-0 max-w-[340px] text-[15px] leading-[1.5]" style={{ color: "var(--ls-wit-70)" }}>Past het antwoord niet op jouw situatie? Een casemanager antwoordt binnen één werkdag.</p>
          <a href="#vraag" className="ls-knop-rand shrink-0">Stel je vraag</a>
        </div>
      </div>
    </div>
  );
}

/** De hele lijst, gefilterd op het zoekwoord en het onderwerp. */
export default function Vragenlijst({ vragen }: { vragen: Verzuimvraag[] }) {
  const { zoek, setZoek, onderwerp, setOnderwerp } = useSiteStaat();
  const [alles, setAlles] = useState(false);
  const uitgesteld = useDeferredValue(zoek);
  const id = useId();
  const lijst = useMemo(() => zoekVragen(vragen, uitgesteld, onderwerp), [vragen, uitgesteld, onderwerp]);
  const aantalPer = useMemo(() => Object.fromEntries(VRAAG_ONDERWERPEN.map((o) => [o.slug, vragen.filter((v) => v.onderwerp === o.slug).length])), [vragen]);
  const ingeklapt = !alles && !zoek && !onderwerp;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="max-w-[520px]">
          <label htmlFor={`${id}-zoek`} className="sr-only">Zoek in de vragen</label>
          <Zoekvak id={`${id}-zoek`} />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Onderwerp">
          <Chip actief={onderwerp === null} onClick={() => setOnderwerp(null)}>Alles <span className="opacity-70">{vragen.length}</span></Chip>
          {VRAAG_ONDERWERPEN.map((o) => (
            <Chip key={o.slug} actief={onderwerp === o.slug} onClick={() => setOnderwerp(onderwerp === o.slug ? null : o.slug)}>
              {o.naam} <span className="opacity-70">{aantalPer[o.slug]}</span>
            </Chip>
          ))}
        </div>
      </div>

      <p aria-live="polite" className="m-0 text-[14.5px]" style={{ color: "var(--ls-grijs)" }}>
        {zoek || onderwerp ? `${lijst.length} ${lijst.length === 1 ? "vraag" : "vragen"} gevonden` : `${vragen.length} vragen uit de gidsen van React2u`}
        {(zoek || onderwerp) && (
          <button type="button" onClick={() => { setZoek(""); setOnderwerp(null); }} className="ml-3 font-semibold underline underline-offset-4" style={{ color: "var(--ls-kleur)" }}>Alles tonen</button>
        )}
      </p>

      {lijst.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-[20px] bg-white p-7" style={{ boxShadow: "inset 0 0 0 1px var(--ls-lijn)" }}>
          <span className="ls-kop text-[22px]" style={{ color: "var(--ls-inkt)" }}>Deze vraag staat er nog niet bij</span>
          <p className="m-0 max-w-[560px] text-[16px] leading-[1.6]">Stel hem hieronder. Een casemanager antwoordt binnen één werkdag, per mail.</p>
          <a href="#vraag" className="ls-knop">Stel je vraag</a>
        </div>
      ) : (
        <ul className="m-0 flex list-none flex-col border-t p-0" style={{ borderColor: "var(--ls-inkt)" }}>
          {lijst.map((v, i) => (
            <li key={v.id} className={ingeklapt && i >= EERST ? "hidden" : undefined}>
              <details id={`vv-${v.id}`} className="ls-faq group scroll-mt-24 border-b" style={{ borderColor: "var(--ls-lijn)" }}>
                <summary className="flex cursor-pointer items-start justify-between gap-6 py-5">
                  <span className="flex flex-col gap-1">
                    <span className="text-[17px] font-semibold leading-[1.4]" style={{ color: "var(--ls-inkt)" }}>{v.vraag}</span>
                    <span className="text-[13px] font-semibold" style={{ color: "var(--ls-grijs)" }}>{herkomst(v)}</span>
                  </span>
                  <span aria-hidden className="ls-faq-plus mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-[20px] leading-none" style={{ background: "var(--ls-vlak)", color: "var(--ls-inkt)" }}>+</span>
                </summary>
                <div className="flex flex-col gap-3 pb-6 pr-12">
                  <p className="m-0 max-w-[760px] text-[16px] leading-[1.7]">{v.antwoord}</p>
                  <a href={v.gids.href} className="inline-flex items-center gap-1.5 self-start text-[15px] font-semibold underline-offset-4 hover:underline" style={{ color: "var(--ls-kleur)" }}>
                    Lees verder in de gids {v.gids.naam}<LuArrowUpRight size={16} aria-hidden />
                  </a>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}

      {ingeklapt && lijst.length > EERST && (
        <button type="button" onClick={() => setAlles(true)} className="ls-knop-rand self-start">
          Toon alle {lijst.length} vragen
        </button>
      )}
    </div>
  );
}

function Chip({ actief, onClick, children }: { actief: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={actief} onClick={onClick}
      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[11px] px-3.5 text-[14.5px] font-semibold transition-colors"
      style={actief ? { background: "var(--ls-inkt)", color: "#fff" } : { background: "var(--ls-vlak)", color: "var(--ls-inkt)" }}>
      {children}
    </button>
  );
}
