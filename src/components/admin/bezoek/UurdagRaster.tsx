import { LuPhoneCall } from "react-icons/lu";
import { DAG_KORT, DAG_LANG, HEAT_KLEUREN, heatStap, type UurDag } from "@/lib/klantBezoek";

/**
 * Wanneer de klant op de site is: zeven rijen (maandag eerst) en de uren van 6
 * tot 22, in Nederlandse tijd. Eén tint, dezelfde trap als de heatmap. Erbij
 * het beste belmoment: het blok van twee uur op een werkdag waarin deze klant
 * het vaakst op de site zat, want dan zit er iemand achter zijn scherm.
 */
const UREN = Array.from({ length: 17 }, (_, i) => i + 6);

export default function UurdagRaster({ raster, belmoment, wie = "deze klant" }: { raster: UurDag; belmoment: { dag: number; uur: number; aandeel: number } | null; wie?: string }) {
  const buiten = raster.raster.reduce((n, rij) => n + rij.reduce((m, x, uur) => (uur < 6 || uur > 22 ? m + x : m), 0), 0);
  return (
    <div className="space-y-4">
      {belmoment && (
        <p className="flex items-start gap-2.5 rounded-xl bg-[#fdeef4] px-3.5 py-2.5 text-[13.5px] text-[#1c1a4e]" data-belmoment>
          <LuPhoneCall className="mt-0.5 shrink-0 text-[15px] text-[#e0356b]" />
          <span>
            <strong className="font-semibold">Beste belmoment: {DAG_LANG[belmoment.dag]} tussen {belmoment.uur} en {belmoment.uur + 2} uur.</strong>{" "}
            Dan zat {wie} het vaakst op de site ({belmoment.aandeel}% van het bezoek).
          </span>
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-separate border-spacing-[3px] text-[11px]" aria-label="Weergaven per weekdag en uur">
          <thead>
            <tr>
              <th scope="col" className="w-7" />
              {UREN.map((u) => (
                <th key={u} scope="col" className={`text-center font-medium tabular-nums text-black/40 ${u % 2 ? "sm:text-transparent" : ""}`}>{u}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {raster.raster.map((rij, dag) => (
              <tr key={dag}>
                <th scope="row" className={`pr-1 text-left font-semibold ${dag >= 5 ? "text-black/35" : "text-black/55"}`}>{DAG_KORT[dag]}</th>
                {UREN.map((u) => {
                  const n = rij[u];
                  const stap = heatStap(n, raster.max);
                  const uitleg = `${DAG_LANG[dag]} ${u}–${u + 1} uur: ${n} ${n === 1 ? "weergave" : "weergaven"}`;
                  return (
                    <td key={u} className="p-0">
                      <div
                        role="img"
                        aria-label={uitleg}
                        title={uitleg}
                        data-heat={stap}
                        className={`h-5 w-full rounded-[4px] transition hover:ring-2 hover:ring-[#e75387]/60 ${stap ? "" : dag >= 5 ? "bg-black/[0.025]" : "bg-black/[0.045]"}`}
                        style={stap ? { background: HEAT_KLEUREN[stap - 1] } : undefined}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-black/45">
        Nederlandse tijd, 6 tot 22 uur{buiten ? `; daarbuiten nog ${buiten} ${buiten === 1 ? "weergave" : "weergaven"}` : ""}. Donkerder is vaker.
      </p>
    </div>
  );
}
