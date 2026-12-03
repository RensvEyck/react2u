"use client";
import { useState } from "react";
import { LuBuilding2, LuMapPin, LuVideo } from "react-icons/lu";
import { PLEKKEN, PLEK_KORT, PLEK_NAAM, WEEKDAGEN, WEEKDAG_NAAM, WEEK_OPSLAG, weekAlsTekst, weekSamenvatting, type Plek, type WeekKeuze, type Weekdag } from "@/lib/collectief";
import { NAVY, TEAL, SKY, ORANGE, BODY, MUTE, LINE, SOFT, LAV, kop, Pijl } from "../Gedeeld";

/* eslint-disable @typescript-eslint/no-explicit-any */

/*
 * De weekplanner op /zelfstandig-bedrijfsarts: kies je vaste dagen en waar je
 * dan spreekuur doet. De pagina laat zien hoe die week eruitziet en wat React2u
 * eromheen regelt; met de knop gaat de keuze mee naar het kennismaakformulier
 * (sessionStorage, dezelfde sleutel als het formulier leest). Niets gaat naar
 * een server tot de arts het formulier verstuurt.
 */

const PLEK_KLEUR: Record<Plek, { kleur: string; tint: string; Icoon: any; kort: string }> = {
  online: { kleur: SKY, tint: "#E9F5FC", Icoon: LuVideo, kort: "Online" },
  eindhoven: { kleur: NAVY, tint: LAV, Icoon: LuBuilding2, kort: "Eindhoven" },
  locatie: { kleur: ORANGE, tint: "#FEF3E3", Icoon: LuMapPin, kort: "Op locatie" },
};

export default function WeekPlanner({ t }: { t: any }) {
  const [keuze, setKeuze] = useState<WeekKeuze>({ di: "online", do: "eindhoven" });
  const [meegenomen, setMeegenomen] = useState(false);
  const { dagen, perPlek } = weekSamenvatting(keuze);
  const regelen: string[] = t.regelen || [];

  function wissel(d: Weekdag) {
    setMeegenomen(false);
    setKeuze((k) => {
      const n = { ...k };
      if (n[d]) delete n[d];
      else n[d] = "online";
      return n;
    });
  }
  function zetPlek(d: Weekdag, p: Plek) {
    setMeegenomen(false);
    setKeuze((k) => ({ ...k, [d]: p }));
  }
  function neemMee() {
    try {
      sessionStorage.setItem(WEEK_OPSLAG, weekAlsTekst(keuze));
    } catch {
      /* zonder opslag (privémodus) gaat de keuze niet mee; het formulier werkt gewoon */
    }
    window.dispatchEvent(new Event(WEEK_OPSLAG));
    setMeegenomen(true);
    const doel = document.getElementById("aanmelden");
    const rustig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    doel?.scrollIntoView({ behavior: rustig ? "auto" : "smooth", block: "start" });
  }

  const samenvatting = dagen === 0
    ? t.geenDagen || "Kies minstens één vaste dag."
    : [
        dagen === 1 ? t.eenDag || "1 vaste dag per week" : (t.meerDagen || "{n} vaste dagen per week").replace("{n}", String(dagen)),
        ...PLEKKEN.filter((p) => perPlek[p] > 0).map((p) => `${perPlek[p]}× ${PLEK_KORT[p]}`),
      ].join(" · ");

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
      <div className="flex flex-col gap-5 lg:col-span-7">
        {/* De week: vijf kolommen, aan of uit. */}
        <div role="group" aria-label={t.weekLabel || "Je vaste dagen"} className="grid grid-cols-5 gap-2 md:gap-3">
          {WEEKDAGEN.map((d) => {
            const p = keuze[d];
            const k = p ? PLEK_KLEUR[p] : null;
            const Icoon = k?.Icoon;
            return (
              <button key={d} type="button" aria-pressed={Boolean(p)} onClick={() => wissel(d)}
                className="flex min-h-[132px] flex-col items-center justify-between rounded-[20px] border-[2px] px-1 py-3 text-center transition-[background,border-color,transform] hover:-translate-y-0.5 md:min-h-[160px] md:py-4"
                style={p ? { background: k!.tint, borderColor: k!.kleur } : { background: "#ffffff", borderColor: LINE, borderStyle: "dashed" }}>
                <span className="text-[12px] font-bold uppercase tracking-[1.2px] md:text-[13px]" style={{ color: p ? NAVY : MUTE }}>{d}</span>
                {p ? (
                  <span className="grid h-11 w-11 place-items-center rounded-full text-white md:h-12 md:w-12" style={{ background: k!.kleur }}>
                    <Icoon size={20} aria-hidden />
                  </span>
                ) : (
                  <span className="grid h-11 w-11 place-items-center rounded-full md:h-12 md:w-12" style={{ background: SOFT, color: MUTE }}>
                    <span className="text-[18px] font-bold">+</span>
                  </span>
                )}
                <span className="text-[11.5px] font-bold leading-[1.2] md:text-[12.5px]" style={{ color: p ? k!.kleur === NAVY ? NAVY : k!.kleur : MUTE }}>
                  {p ? k!.kort : t.vrij || "Vrij"}
                </span>
              </button>
            );
          })}
        </div>

        {/* Per gekozen dag: waar. */}
        {dagen > 0 && (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {WEEKDAGEN.filter((d) => keuze[d]).map((d) => (
              <li key={d} className="flex flex-col gap-2 rounded-[16px] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[15px] font-bold" style={{ color: NAVY }}>{WEEKDAG_NAAM[d]}</span>
                <span role="radiogroup" aria-label={`${WEEKDAG_NAAM[d]}: waar`} className="flex flex-wrap gap-1.5">
                  {PLEKKEN.map((p) => {
                    const aan = keuze[d] === p;
                    return (
                      <button key={p} type="button" role="radio" aria-checked={aan} onClick={() => zetPlek(d, p)}
                        className="rounded-full border-[1.5px] px-3 py-1.5 text-[13.5px] font-bold transition-colors"
                        style={aan ? { background: PLEK_KLEUR[p].kleur, borderColor: PLEK_KLEUR[p].kleur, color: "#ffffff" } : { background: "#ffffff", borderColor: LINE, color: NAVY }}>
                        {PLEK_NAAM[p]}
                      </button>
                    );
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-5 rounded-[24px] bg-white p-6 md:p-7 lg:col-span-5">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold uppercase tracking-[1.4px]" style={{ color: TEAL }}>{t.samenvattingKop || "Jouw week"}</span>
          <span className={`${kop} text-[22px] leading-[1.25] md:text-[24px]`} style={{ color: NAVY }}>{samenvatting}</span>
          {t.samenvattingTekst && <span className="text-[15px] leading-[1.6]" style={{ color: BODY }}>{t.samenvattingTekst}</span>}
        </div>
        {regelen.length > 0 && (
          <div className="flex flex-col gap-3 border-t pt-5" style={{ borderColor: LINE }}>
            <span className="text-[15px] font-bold" style={{ color: NAVY }}>{t.regelenKop || "Wat wij eromheen regelen"}</span>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {regelen.map((r, i) => (
                <li key={i} className="flex items-start gap-3 text-[15px] leading-[1.5]" style={{ color: NAVY }}>
                  <span aria-hidden className="mt-[7px] h-2 w-2 shrink-0 rounded-full" style={{ background: TEAL }} />{r}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-col gap-2 pt-1">
          <button type="button" onClick={neemMee} disabled={dagen === 0}
            className="hv-btn hv-btn-roze inline-flex h-[54px] items-center justify-center gap-2.5 rounded-full px-6 text-[15px] font-bold disabled:opacity-50">
            {t.knop || "Neem mee naar de kennismaking"}<Pijl />
          </button>
          <span role="status" className="text-[13.5px]" style={{ color: MUTE }}>
            {meegenomen ? t.meegenomen || "Staat klaar in het formulier hieronder." : t.knopUitleg || "Je keuze komt in het formulier te staan; niets wordt nu al verstuurd."}
          </span>
        </div>
      </div>
    </div>
  );
}
