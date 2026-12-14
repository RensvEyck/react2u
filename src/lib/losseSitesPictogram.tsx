import type { LosseSite } from "./losseSites";
import { PADEN } from "./losseSitesBeeld";

/**
 * Het pictogram als JSX-svg, voor ImageResponse (next/og): Satori tekent een
 * inline <svg> zelf, een data-URI met svg niet. Zelfde vorm als pictogramSvg.
 */
export function PictogramJsx({ site, maat, vol = false }: { site: LosseSite; maat: number; vol?: boolean }) {
  const r = vol ? 0 : Math.round(maat * 0.28);
  const binnen = maat * 0.56;
  const verschuif = (maat - binnen) / 2;
  return (
    <svg width={maat} height={maat} viewBox={`0 0 ${maat} ${maat}`} xmlns="http://www.w3.org/2000/svg">
      <rect width={maat} height={maat} rx={r} fill={site.kleur} />
      <g transform={`translate(${verschuif} ${verschuif}) scale(${binnen / 24})`} fill="none" stroke="#ffffff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        {PADEN[site.icoon].map((d) => <path key={d} d={d} />)}
      </g>
    </svg>
  );
}
