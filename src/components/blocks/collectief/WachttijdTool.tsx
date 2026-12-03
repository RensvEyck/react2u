"use client";
import { useId, useMemo, useState } from "react";
import { BELOFTE_WERKDAGEN, WACHT_ELDERS_WEKEN, parseDatum, vandaagIso, wachttijdUitkomst } from "@/lib/collectief";
import { datumLangNl } from "@/lib/poortwachter";
import { NAVY, PINK, TEAL, BODY, MUTE, LINE, SOFT, kop } from "../Gedeeld";

/* eslint-disable @typescript-eslint/no-explicit-any */

/*
 * De rekenhulp op /snel-een-bedrijfsarts: één datum en één keuze, en je ziet
 * wat wachten kost aan tijd tot week 6. Het rekenwerk staat in lib/collectief.ts
 * (en lib/poortwachter.ts voor week 6); hier alleen de invoer en de tijdlijn.
 * Niets wordt opgeslagen of verstuurd. De teksten komen uit de blokdata (`tool`).
 */

const VELD =
  "h-[56px] w-full rounded-[14px] border bg-white px-4 text-[17px] outline-none transition-[border-color,box-shadow] focus:shadow-[0_0_0_3px_rgba(50,46,131,0.12)]";

function vul(s: unknown, w: Record<string, string | number>): string {
  return String(s ?? "").replace(/\{(\w+)\}/g, (_, k) => String(w[k] ?? ""));
}

function datumKort(d: Date): string {
  return d.toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export default function WachttijdTool({ t }: { t: any }) {
  const id = useId();
  const [datum, setDatum] = useState(() => vandaagIso());
  const [weken, setWeken] = useState<number>(3);
  const melding = useMemo(() => parseDatum(datum), [datum]);
  const u = useMemo(() => (melding ? wachttijdUitkomst(melding, weken) : null), [melding, weken]);

  // De tijdlijn loopt van dag 1 tot (minstens) het einde van week 6; wie langer wacht dan week 6 ziet de balk doorlopen.
  const einde = u ? Math.max(42, u.dag.elders + 3) : 42;
  const pos = (dag: number) => `${((dag - 1) / (einde - 1)) * 100}%`;

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={(e) => e.preventDefault()} className="grid gap-4 rounded-[24px] border bg-white p-6 md:grid-cols-2 md:gap-5 md:p-7" style={{ borderColor: LINE }}>
        <label htmlFor={`${id}-d`} className="flex flex-col gap-2">
          <span className="text-[15px] font-bold" style={{ color: NAVY }}>{t.datumLabel || "Eerste ziektedag"}</span>
          <input id={`${id}-d`} type="date" value={datum} onChange={(e) => setDatum(e.target.value)} className={VELD} style={{ borderColor: LINE, color: NAVY }} />
          <span className="text-[13.5px]" style={{ color: MUTE }}>{t.datumUitleg || "Bij React2u meld je op dag één; vanaf die dag tellen de weken."}</span>
        </label>
        <label htmlFor={`${id}-w`} className="flex flex-col gap-2">
          <span className="text-[15px] font-bold" style={{ color: NAVY }}>{t.wachtLabel || "Hoe lang wacht je nu op een eerste spreekuur?"}</span>
          <span className="relative block">
            <select id={`${id}-w`} value={weken} onChange={(e) => setWeken(Number(e.target.value))} className={`${VELD} appearance-none pr-11`} style={{ borderColor: LINE, color: NAVY }}>
              {WACHT_ELDERS_WEKEN.map((w) => <option key={w} value={w}>{w === 1 ? "1 week" : `${w} weken`}</option>)}
            </select>
            <svg aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={NAVY} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
          </span>
          <span className="text-[13.5px]" style={{ color: MUTE }}>{t.wachtUitleg || "De wachttijd bij je huidige arbodienst, van ziekmelding tot het eerste spreekuur."}</span>
        </label>
      </form>

      {u && (
        <div className="flex flex-col gap-6 rounded-[28px] p-6 md:p-8" style={{ background: SOFT }}>
          <p className={`${kop} m-0 max-w-[820px] text-[22px] leading-[1.3] md:text-[26px]`} style={{ color: NAVY, fontWeight: 500 }}>
            {vul(t.zin, { r2u: datumKort(u.react2u), ruimte: Math.max(u.ruimteReact2u, 0) })}{" "}
            <span style={{ color: u.ruimteElders < 0 ? PINK : NAVY }}>
              {u.ruimteElders < 0
                ? vul(t.zinTeLaat, { weken, elders: datumKort(u.elders), over: -u.ruimteElders })
                : vul(t.zinElders, { weken, elders: datumKort(u.elders), ruimte: u.ruimteElders })}
            </span>
          </p>

          {/* De tijdlijn: dag 1 tot het einde van week 6, met beide spreekuren en de grens. */}
          <div role="img" aria-label={vul(t.tijdlijnLabel, { r2u: datumLangNl(u.react2u), elders: datumLangNl(u.elders), week6: datumLangNl(u.week6) })} className="flex flex-col gap-2 pt-2">
            <div className="relative h-14">
              <span className="absolute left-0 right-0 top-1/2 h-3 -translate-y-1/2 rounded-full" style={{ background: "linear-gradient(90deg, #CDEBE9 0%, #CDEBE9 " + pos(u.dag.week6) + ", #F9D7E6 " + pos(u.dag.week6) + ", #F9D7E6 100%)" }} />
              <span className="absolute top-1/2 h-9 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: pos(u.dag.week6), background: NAVY }} />
              <span className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white" style={{ left: pos(u.dag.react2u), background: TEAL, boxShadow: "0 2px 8px rgba(50,46,131,0.25)" }} />
              <span className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white" style={{ left: pos(u.dag.elders), background: PINK, boxShadow: "0 2px 8px rgba(50,46,131,0.25)" }} />
            </div>
            <div className="relative h-5 text-[12px] font-bold" style={{ color: MUTE }}>
              <span className="absolute left-0">{t.dag1 || "dag 1"}</span>
              <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: pos(u.dag.week6), color: NAVY }}>{t.week6Kort || "week 6"}</span>
              {einde > 42 && <span className="absolute right-0">{vul(t.dagN, { n: einde })}</span>}
            </div>
          </div>

          <dl className="m-0 grid gap-3 sm:grid-cols-3">
            {[
              { kleur: TEAL, label: t.react2uLabel || "Spreekuur bij React2u", datum: u.react2u, sub: vul(t.react2uSub, { n: BELOFTE_WERKDAGEN, dag: u.dag.react2u }) },
              { kleur: PINK, label: vul(t.eldersLabel, { weken }), datum: u.elders, sub: vul(t.eldersSub, { dag: u.dag.elders }) },
              { kleur: NAVY, label: t.week6Label || "Probleemanalyse uiterlijk", datum: u.week6, sub: t.week6Sub || "Het einde van week 6" },
            ].map((k) => (
              <div key={k.label} className="flex flex-col gap-1 rounded-[20px] bg-white p-5">
                <dt className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[1.2px]" style={{ color: MUTE }}>
                  <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: k.kleur }} />{k.label}
                </dt>
                <dd className={`${kop} m-0 text-[22px] leading-[1.15]`} style={{ color: NAVY }}>{datumKort(k.datum)}</dd>
                <dd className="m-0 text-[14px]" style={{ color: BODY }}>{k.sub}</dd>
              </div>
            ))}
          </dl>
          {t.noot && <p className="m-0 text-[13px] leading-[1.55]" style={{ color: MUTE }}>{t.noot}</p>}
        </div>
      )}
    </div>
  );
}
