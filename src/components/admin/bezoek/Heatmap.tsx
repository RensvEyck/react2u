import { HEAT_KLEUREN, heatStap, type HeatRij } from "@/lib/klantBezoek";
import { momentLang } from "@/lib/offertes";

/**
 * De heatmap: per sectie van de site een rij cellen, één per pagina, van licht
 * naar donker naarmate deze klant (of alle klanten) er vaker was. Vaste cellen
 * staan er ook zonder bezoek, met een stippellijn: zo zie je in één oog wat
 * iemand níet bekeek (de tarieven, bijvoorbeeld). Eén tint, wortelschaal, de
 * kleurtrap uit lib/klantBezoek.ts. Elke cel heeft een tekstuele uitleg
 * (title en aria-label) en een zwevende toelichting bij aanwijzen of focus.
 */

/** Donkere tekst op de twee lichte stappen, witte op de drie donkere. */
const TEKST = ["#1c1a4e", "#1c1a4e", "#ffffff", "#ffffff", "#ffffff"];

export function HeatLegenda({ max, label = "weergaven" }: { max: number; label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-black/50">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3.5 w-7 rounded border border-dashed border-black/20" aria-hidden /> niet bekeken
      </span>
      <span className="inline-flex items-center gap-1">
        1
        {HEAT_KLEUREN.map((k) => <span key={k} className="h-3.5 w-5 rounded-sm" style={{ background: k }} aria-hidden />)}
        {max}
      </span>
      <span>{label}</span>
    </div>
  );
}

export default function Heatmap({ rijen, label = "weergaven", meervoud = "weergaven" }: { rijen: HeatRij[]; label?: string; meervoud?: string }) {
  const max = Math.max(0, ...rijen.flatMap((r) => r.cellen.map((c) => c.weergaven)));
  if (!rijen.length) return null;
  return (
    <div className="space-y-4">
      <HeatLegenda max={Math.max(1, max)} label={label} />
      <div className="space-y-3">
        {rijen.map((r) => (
          <div key={r.sectie.key} className="grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
            <div className="flex items-baseline justify-between gap-2 sm:block sm:pt-2">
              <h3 className="text-[12.5px] font-bold uppercase tracking-[0.06em] text-black/50">{r.sectie.label}</h3>
              <p className="text-[12px] tabular-nums text-black/40">{r.weergaven ? `${r.weergaven} ${r.weergaven === 1 ? meervoud.replace(/n$/, "") : meervoud}` : "niets"}</p>
            </div>
            <ul className="flex flex-wrap gap-1.5" aria-label={`Pagina's onder ${r.sectie.label}`}>
              {r.cellen.map((c) => {
                const stap = heatStap(c.weergaven, max);
                const uitleg = c.weergaven
                  ? `${c.naam}: ${c.weergaven} ${c.weergaven === 1 ? meervoud.replace(/n$/, "") : meervoud} in ${c.bezoeken} ${c.bezoeken === 1 ? "bezoek" : "bezoeken"}${c.laatst ? `, laatst ${momentLang(c.laatst)}` : ""}`
                  : `${c.naam}: niet bekeken`;
                return (
                  <li key={c.path} className="group relative">
                    <div
                      tabIndex={0}
                      role="img"
                      aria-label={uitleg}
                      title={uitleg}
                      data-heat={stap}
                      data-path={c.path}
                      className={`flex min-w-[92px] items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] leading-tight outline-none transition group-hover:ring-2 group-hover:ring-[#e75387]/60 focus-visible:ring-2 focus-visible:ring-[#e75387] ${
                        stap ? "font-semibold" : "border border-dashed border-black/15 text-black/40"
                      }`}
                      style={stap ? { background: HEAT_KLEUREN[stap - 1], color: TEKST[stap - 1] } : undefined}
                    >
                      <span className="truncate">{c.naam}</span>
                      <span className={`shrink-0 text-[11px] tabular-nums ${stap ? "opacity-80" : ""}`}>{c.weergaven || "–"}</span>
                    </div>
                    <div role="presentation" className="pointer-events-none absolute left-0 top-full z-20 mt-1.5 hidden min-w-[220px] rounded-xl bg-[#1c1a4e] px-3 py-2 text-[12px] leading-snug text-white shadow-lg group-hover:block group-focus-within:block">
                      <p className="font-semibold">{c.naam} <span className="font-normal text-white/60">{c.path}</span></p>
                      {c.weergaven ? (
                        <p className="mt-0.5 text-white/85">
                          <strong className="text-white">{c.weergaven}</strong> {c.weergaven === 1 ? meervoud.replace(/n$/, "") : meervoud} · {c.bezoeken} {c.bezoeken === 1 ? "bezoek" : "bezoeken"}
                          {c.laatst ? <><br />laatst {momentLang(c.laatst)}</> : null}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-white/70">Niet bekeken</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
