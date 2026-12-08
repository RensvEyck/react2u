"use client";
import { useMemo, useState, useTransition } from "react";
import { LuBuilding2, LuCrown, LuLink2, LuSearch, LuUnlink, LuX } from "react-icons/lu";
import type { Gesprek, Klant } from "@/lib/klanten";
import { concerns, koppelKandidaten, werkgeverId } from "@/lib/concern";
import { koppelKlant, maakHoofdbedrijf, ontkoppelKlant, type ConcernResultaat } from "@/app/admin/klantenActions";
import { StatusPill } from "./bits";

/**
 * Werkgevers koppelen in het zijpaneel (0066): is een bedrijf met meerdere
 * bv's klant, dan hang je de bv's onder één hoofdbedrijf. Elke bv houdt zijn
 * eigen kaart; het bord telt de werkgever één keer. Hier zie je het concern
 * van deze kaart, koppel je er een kaart bij (wat er waarschijnlijk bij hoort
 * staat bovenaan), zet je een bv weer los of wissel je het hoofdbedrijf.
 */
export default function ConcernBlok({
  k, alle, onConcern, onOpen, meld,
}: {
  k: Klant;
  /** Alle kaarten op het bord, om uit te kiezen. */
  alle: Klant[];
  onConcern: (klanten: Klant[], gesprekken: Gesprek[]) => void;
  onOpen: (id: string) => void;
  meld: (ok: boolean, tekst: string) => void;
}) {
  const [bezig, start] = useTransition();
  const [fout, setFout] = useState<string | null>(null);
  const [kiezen, setKiezen] = useState(false);
  const [q, setQ] = useState("");
  const [gekozen, setGekozen] = useState<Klant | null>(null);
  /** Alleen als beide kaarten los staan: wie wordt het hoofdbedrijf. */
  const [hoofdIsGekozen, setHoofdIsGekozen] = useState(true);

  const alleConcerns = useMemo(() => concerns(alle), [alle]);
  const concern = alleConcerns.get(werkgeverId(k)) || null;
  const hoofd = concern ? concern.hoofd : null;
  const kandidaten = useMemo(() => koppelKandidaten(k, alle), [k, alle]);
  const zoek = q.trim().toLowerCase();
  const zichtbaar = (zoek ? kandidaten.filter((x) => x.klant.bedrijf.toLowerCase().includes(zoek) || (x.klant.contactpersoon || "").toLowerCase().includes(zoek)) : kandidaten.filter((x) => x.reden)).slice(0, 8);

  const doe = (fn: () => Promise<ConcernResultaat>, klaar: string) => {
    setFout(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setFout(r.fout);
      onConcern(r.klanten, r.gesprekken);
      setKiezen(false);
      setGekozen(null);
      setQ("");
      meld(true, klaar);
    });
  };

  // Wat er gebeurt als je `gekozen` koppelt. Staat een van de twee al in een concern, dan is er niets te kiezen.
  const gekozenConcern = gekozen ? alleConcerns.get(werkgeverId(gekozen)) || null : null;
  const beideLos = Boolean(gekozen && !concern && !gekozenConcern);
  const plan = (() => {
    if (!gekozen) return null;
    if (concern) return { kind: gekozen, hoofdId: werkgeverId(k), hoofdNaam: hoofd?.bedrijf || k.bedrijf };
    if (gekozenConcern) return { kind: k, hoofdId: werkgeverId(gekozen), hoofdNaam: gekozenConcern.hoofd?.bedrijf || gekozen.bedrijf };
    return hoofdIsGekozen ? { kind: k, hoofdId: gekozen.id, hoofdNaam: gekozen.bedrijf } : { kind: gekozen, hoofdId: k.id, hoofdNaam: k.bedrijf };
  })();
  const meeverhuizers = plan ? alleConcerns.get(plan.kind.id)?.leden.length || 0 : 0;

  const kop = "text-[11.5px] font-bold uppercase tracking-[0.08em] text-black/45";
  const rijKnop = "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-black/50 hover:bg-black/[0.05] hover:text-[#1c1a4e] disabled:opacity-40";

  return (
    <section className="acard p-4" aria-labelledby="kb-concern" data-concern-blok>
      <div className="flex items-center justify-between gap-3">
        <h3 id="kb-concern" className={`${kop} inline-flex items-center gap-1.5`}><LuBuilding2 className="text-[13px]" /> Werkgever en bv&apos;s</h3>
        {!kiezen && (
          <button type="button" onClick={() => setKiezen(true)} className="abtn-ghost !px-3 !py-1 !text-[12.5px]"><LuLink2 /> {concern ? "Bv erbij koppelen" : "Koppelen"}</button>
        )}
      </div>

      {!concern && !kiezen && (
        <p className="mt-2 text-[13px] text-black/50">
          Is deze werkgever met meerdere bv&apos;s aangesloten? Koppel de kaarten, dan telt de werkgever op het bord en in de klantenlijst één keer. Elke bv houdt zijn eigen kaart, contract en stamkaart.
          {kandidaten.some((x) => x.reden) && <span className="mt-1 block font-semibold text-[#0b6477]">{kandidaten.filter((x) => x.reden).length === 1 ? "Eén kaart lijkt erbij te horen." : `${kandidaten.filter((x) => x.reden).length} kaarten lijken erbij te horen.`}</span>}
        </p>
      )}

      {concern && (
        <ul className="mt-3 divide-y divide-black/[0.05] overflow-hidden rounded-xl border border-black/[0.07] bg-white" aria-label="Bv's van deze werkgever">
          {[...(hoofd ? [hoofd] : []), ...concern.leden].map((x) => {
            const isHoofd = !x.hoofd_id;
            const deze = x.id === k.id;
            return (
              <li key={x.id} className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 ${deze ? "bg-[#f4fbfc]" : ""}`} data-concern-lid={x.id}>
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  {isHoofd ? <LuCrown className="shrink-0 text-[13px] text-[#0b6477]" aria-label="Hoofdbedrijf" /> : <span className="ml-[5px] h-3 w-2 shrink-0 rounded-bl-[5px] border-b border-l border-black/20" aria-hidden="true" />}
                  {deze ? (
                    <span className="truncate text-[13.5px] font-bold text-[#1c1a4e]">{x.bedrijf}</span>
                  ) : (
                    <button type="button" onClick={() => onOpen(x.id)} className="truncate text-left text-[13.5px] font-semibold text-[#312e82] hover:underline">{x.bedrijf}</button>
                  )}
                  <span className="shrink-0 whitespace-nowrap"><StatusPill status={x.status} klein /></span>
                  {isHoofd && <span className="rounded-full bg-[#e0f4f7] px-2 py-0.5 text-[11px] font-bold text-[#0b6477]">hoofdbedrijf</span>}
                </span>
                {!isHoofd && (
                  <span className="flex shrink-0 items-center">
                    <button type="button" disabled={bezig} onClick={() => doe(() => maakHoofdbedrijf(x.id), `${x.bedrijf} is nu het hoofdbedrijf.`)} className={rijKnop} title="Maak dit het hoofdbedrijf; de andere bv's komen eronder">
                      <LuCrown className="text-[12px]" /> <span className="hidden sm:inline">Hoofdbedrijf</span>
                    </button>
                    <button type="button" disabled={bezig} onClick={() => doe(() => ontkoppelKlant(x.id), `${x.bedrijf} staat weer los.`)} className={`${rijKnop} hover:!bg-[#fdeef4] hover:!text-[#e0356b]`} title="Loskoppelen: weer een eigen werkgever" aria-label={`${x.bedrijf} loskoppelen`}>
                      <LuUnlink className="text-[12px]" /> <span className="hidden sm:inline">Los</span>
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {concern && !kiezen && (
        <p className="mt-2 text-[12.5px] text-black/45">Deze {concern.leden.length + 1} kaarten tellen samen als één werkgever.</p>
      )}

      {kiezen && !gekozen && (
        <div className="mt-3">
          <label className="relative block">
            <LuSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-black/35" />
            <input className="ainput !py-2 !pl-9 !text-[14px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoek de andere kaart op bedrijfsnaam" aria-label="Zoek een kaart om te koppelen" autoFocus />
          </label>
          {zichtbaar.length > 0 ? (
            <ul className="mt-2 space-y-1" aria-label={zoek ? "Gevonden kaarten" : "Lijkt erbij te horen"}>
              {!zoek && <li className="px-1 text-[12px] font-semibold text-black/45">Lijkt erbij te horen</li>}
              {zichtbaar.map(({ klant: x, reden }) => (
                <li key={x.id}>
                  <button type="button" onClick={() => { setGekozen(x); setHoofdIsGekozen(true); }} className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-black/[0.07] bg-white px-3 py-2 text-left hover:border-[#0b6477]/50" data-kandidaat={x.id}>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[#1c1a4e]">{x.bedrijf}</span>
                    <span className="shrink-0 whitespace-nowrap"><StatusPill status={x.status} klein /></span>
                    {reden && <span className="w-full text-[12px] text-[#0b6477]">{reden}</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 px-1 text-[12.5px] text-black/45">{zoek ? "Geen kaart gevonden met deze naam. Staat de bv nog niet op het bord? Zet hem er eerst op." : "Typ de naam van de andere bv of van het hoofdbedrijf."}</p>
          )}
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={() => { setKiezen(false); setQ(""); }} className="abtn-ghost !px-3 !py-1 !text-[12.5px]"><LuX /> Annuleren</button>
          </div>
        </div>
      )}

      {kiezen && gekozen && plan && (
        <div className="mt-3 rounded-xl border border-[#0b6477]/25 bg-[#f4fbfc] p-3">
          {beideLos ? (
            <fieldset>
              <legend className="text-[13px] font-semibold text-[#1c1a4e]">Wie is het hoofdbedrijf?</legend>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {[[gekozen, true], [k, false]].map(([x, isGekozen]) => {
                  const kaart = x as Klant;
                  const aan = hoofdIsGekozen === isGekozen;
                  return (
                    <label key={kaart.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border bg-white px-3 py-2 text-[13.5px] font-semibold ${aan ? "border-[#0b6477] text-[#0b6477]" : "border-black/[0.08] text-black/60"}`}>
                      <input type="radio" name="kb-hoofd" className="accent-[#0b6477]" checked={aan} onChange={() => setHoofdIsGekozen(isGekozen as boolean)} />
                      <span className="truncate">{kaart.bedrijf}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : null}
          <p className={`text-[13px] text-black/65 ${beideLos ? "mt-2.5" : ""}`}>
            <strong className="text-[#1c1a4e]">{plan.kind.bedrijf}</strong> komt als bv onder <strong className="text-[#1c1a4e]">{plan.hoofdNaam}</strong>
            {meeverhuizers ? `, met ${meeverhuizers === 1 ? "de bv" : `de ${meeverhuizers} bv's`} die eronder ${meeverhuizers === 1 ? "hangt" : "hangen"}` : ""}. Samen tellen ze als één werkgever.
          </p>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button type="button" onClick={() => setGekozen(null)} className="abtn-ghost !px-3 !py-1.5 !text-[13px]">Terug</button>
            <button type="button" disabled={bezig} onClick={() => doe(() => koppelKlant(plan.kind.id, plan.hoofdId), `${plan.kind.bedrijf} hoort nu bij ${plan.hoofdNaam}.`)} className="abtn !px-4 !py-1.5 !text-[13px] disabled:opacity-40">
              <LuLink2 /> {bezig ? "Koppelen…" : "Koppelen"}
            </button>
          </div>
        </div>
      )}

      {fout && <p className="mt-3 rounded-xl bg-[#fdeef4] px-4 py-2.5 text-[13px] font-semibold text-[#e0356b]" role="alert">{fout}</p>}
    </section>
  );
}
