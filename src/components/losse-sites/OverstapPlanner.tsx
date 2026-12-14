"use client";
import { useId, useState } from "react";
import { LuCalendarPlus, LuCheck, LuCopy, LuDownload, LuPrinter } from "react-icons/lu";
import { isoDatum, plusDagen } from "@/lib/poortwachter";
import { briefAlsTekst, briefAlsWord, datumKortNl, LEGE_BRIEF, opzegbrief, overstapIcs, type BriefGegevens } from "@/lib/overstap";
import DatumVeld from "./DatumVeld";
import { download, useOverstap } from "./Overstap";
import Herinnering from "./Herinnering";

/*
 * Het tweede deel van arbodienstoverstappen.nl: de zeven stappen op datum en
 * de opzegbrief. De einddatum en de opzegtermijn vult de bezoeker in de kaart
 * bovenaan in (Overstap.tsx); hier alleen de startdatum bij de nieuwe
 * arbodienst, die de laatste vier stappen verschuift. Agenda en Word-bestand
 * worden in de browser gemaakt; niets gaat naar de server.
 */

export default function OverstapPlanner({ site, hulp }: { site: string; hulp: string }) {
  const id = useId();
  const { start, setStart, eindeDatum, plan, maanden, vandaag } = useOverstap();
  const [brief, setBrief] = useState<BriefGegevens>(LEGE_BRIEF);
  const [gekopieerd, setGekopieerd] = useState(false);
  const alineas = opzegbrief(brief, { einde: eindeDatum, maanden: maanden || 3 }, vandaag);

  const kopieer = async () => {
    try {
      await navigator.clipboard.writeText(briefAlsTekst(alineas));
      setGekopieerd(true);
      setTimeout(() => setGekopieerd(false), 2500);
    } catch {
      setGekopieerd(false);
    }
  };
  const veld = (k: keyof BriefGegevens) => ({
    value: brief[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setBrief({ ...brief, [k]: e.target.value.slice(0, 160) }),
  });

  return (
    <div className="flex flex-col gap-16">
      {/* Zonder einddatum staan de stappen als voorbeeld op de maandliniaal; hier pas met datums. */}
      {eindeDatum && <section id="stappen" aria-labelledby={`${id}-stappen`} className="flex scroll-mt-6 flex-col gap-6">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-end">
          <div className="flex flex-col gap-2">
            <h3 id={`${id}-stappen`} className="ls-kop m-0 text-[28px] leading-[1.12] md:text-[34px]" style={{ color: "var(--ls-inkt)" }}>
              Je overstap, stap voor stap
            </h3>
            <p className="m-0 max-w-[620px] text-[16px] leading-[1.65]">
              {plan ? `Opzeggen uiterlijk ${datumKortNl(plan.opzeggen)}, de nieuwe arbodienst begint op ${datumKortNl(plan.start)}.` : "Kies een geldige opzegtermijn, dan krijgt elke stap een datum."}
            </p>
          </div>
          {eindeDatum && (
            <DatumVeld label="Start bij de nieuwe arbodienst" waarde={start || isoDatum(plusDagen(eindeDatum, 1))} onChange={setStart}
              hint="Standaard de dag na de einddatum, zodat er geen gat valt." />
          )}
        </div>

        {plan && (
          <>
            <ol className="m-0 flex list-none flex-col border-t p-0" style={{ borderColor: "var(--ls-inkt)" }}>
              {plan.stappen.map((s, i) => (
                <li key={s.sleutel} className="grid grid-cols-[44px_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-b py-6 md:grid-cols-[64px_minmax(0,1fr)_240px] md:gap-x-8"
                  style={{ borderColor: "var(--ls-lijn)" }}>
                  <span className="ls-getal text-[34px] leading-none md:text-[44px]" style={{ color: s.hard ? "var(--ls-kleur)" : "var(--ls-inkt)" }}>{i + 1}</span>
                  <span className="flex flex-col gap-1.5">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="ls-kop text-[20px] leading-[1.25] md:text-[22px]" style={{ color: "var(--ls-inkt)" }}>{s.titel}</span>
                      {s.hard && <span className="rounded-[7px] px-2 py-0.5 text-[12.5px] font-semibold text-white" style={{ background: "var(--ls-kleur)" }}>Harde termijn</span>}
                    </span>
                    <span className="text-[15.5px] leading-[1.6]">{s.tekst}</span>
                    <span className="text-[14px] font-semibold md:hidden" style={{ color: s.hard ? "var(--ls-kleur)" : "var(--ls-inkt)" }}>{s.wanneer}, {s.wie.toLowerCase()}</span>
                  </span>
                  <span className="hidden flex-col gap-1 text-right md:flex">
                    <span className="text-[15px] font-semibold" style={{ color: s.hard ? "var(--ls-kleur)" : "var(--ls-inkt)" }}>{s.wanneer}</span>
                    <span className="text-[14px]" style={{ color: "var(--ls-grijs)" }}>{s.wie}</span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <p className="m-0 max-w-[640px] text-[14px] leading-[1.6]" style={{ color: "var(--ls-grijs)" }}>
                De opzegdatum rekent met hele maanden terug vanaf de einddatum. Valt hij in een weekend, dan staat hier de vrijdag ervoor. Controleer altijd de opzegtermijn in je eigen contract; dit hulpmiddel is geen juridisch advies en bewaart niets, tenzij je hieronder de herinnering per mail aanzet.
              </p>
              <div className="flex flex-wrap gap-2.5 ls-niet-printen">
                <button type="button" onClick={() => download(`overstap-arbodienst-${isoDatum(plan.einde)}.ics`, "text/calendar;charset=utf-8", overstapIcs(plan, site, hulp))}
                  className="ls-knop">
                  <LuCalendarPlus size={18} aria-hidden />Zet in je agenda
                </button>
                <button type="button" onClick={() => window.print()} className="ls-knop-rand">
                  <LuPrinter size={18} aria-hidden />Afdrukken
                </button>
              </div>
            </div>
          </>
        )}
      </section>}

      <Herinnering site="arbodienstoverstappen" datum={eindeDatum ? isoDatum(eindeDatum) : ""} maanden={maanden >= 1 ? maanden : null} />

      {/* De opzegbrief */}
      <section id="brief" aria-labelledby={`${id}-brief`} className="grid scroll-mt-6 gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className="flex flex-col gap-5 ls-niet-printen">
          <div className="flex flex-col gap-2">
            <h3 id={`${id}-brief`} className="ls-kop m-0 text-[28px] leading-[1.12] md:text-[34px]" style={{ color: "var(--ls-inkt)" }}>De opzegbrief staat al klaar</h3>
            <p className="m-0 text-[16px] leading-[1.65]">Vul je gegevens in en de brief past zich aan. Kopieer hem of download hem als Word-bestand, en stuur hem per mail of post. Vraag altijd om een schriftelijke bevestiging van de einddatum.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              ["bedrijf", "Je bedrijfsnaam", "organization"],
              ["plaats", "Plaats", "address-level2"],
              ["arbodienst", "Naam van je huidige arbodienst", "off"],
              ["contractnummer", "Contract- of klantnummer", "off"],
              ["naam", "Je naam", "name"],
              ["functie", "Je functie", "organization-title"],
            ] as [keyof BriefGegevens, string, string][]).map(([k, label, auto]) => (
              <label key={k} className="flex flex-col gap-1.5">
                <span className="text-[14px] font-semibold" style={{ color: "var(--ls-inkt)" }}>{label}</span>
                <input {...veld(k)} autoComplete={auto} className="ls-veld !h-[48px] !rounded-[12px] !px-3.5" />
              </label>
            ))}
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-[14px] font-semibold" style={{ color: "var(--ls-inkt)" }}>Adres van je bedrijf</span>
              <input {...veld("adres")} autoComplete="street-address" placeholder="Straat 1, 1234 AB Plaats" className="ls-veld !h-[48px] !rounded-[12px] !px-3.5" />
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-[14px] font-semibold" style={{ color: "var(--ls-inkt)" }}>Adres van je arbodienst</span>
              <input {...veld("arbodienstAdres")} autoComplete="off" placeholder="Staat op de factuur of het contract" className="ls-veld !h-[48px] !rounded-[12px] !px-3.5" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={kopieer} className="ls-knop">
              {gekopieerd ? <LuCheck size={18} aria-hidden /> : <LuCopy size={18} aria-hidden />}{gekopieerd ? "Gekopieerd" : "Kopieer de brief"}
            </button>
            <button type="button" onClick={() => download("opzegging-arbodienst.doc", "application/msword", briefAlsWord(alineas))} className="ls-knop-rand">
              <LuDownload size={18} aria-hidden />Download als Word
            </button>
          </div>
          <span role="status" className="sr-only">{gekopieerd ? "De brief staat op het klembord." : ""}</span>
        </div>
        <article aria-label="Voorbeeld van de opzegbrief" className="ls-brief px-6 py-9 text-[15.5px] leading-[1.75] md:px-14 md:py-14 lg:sticky lg:top-6">
          {alineas.map((a, i) => (
            <p key={i} className={`m-0 ${a.soort === "adres" || a.soort === "plaatsdatum" || a.soort === "betreft" ? "mb-5" : "mb-4"} ${a.soort === "betreft" ? "font-semibold" : ""}`}>
              {a.regels.map((r, j) => (
                <span key={j} className="block">
                  {r.split(/(\[[^\]]+\])/).map((stuk, k) => (/^\[.*\]$/.test(stuk) ? <mark key={k} className="ls-gat">{stuk}</mark> : stuk))}
                </span>
              ))}
            </p>
          ))}
        </article>
      </section>
    </div>
  );
}
