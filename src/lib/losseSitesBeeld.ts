/**
 * Het pictogram van een losse site (lib/losseSites.ts) als SVG-tekst: een
 * afgerond vlak in de kleur van de site met het icoon in wit. Voor icon.svg,
 * favicon.ico, apple-icon.png en de deelafbeelding. De paden zijn die van
 * lucide (react-icons/lu), hier letterlijk, zodat een route ze zonder React
 * kan tekenen; Merk.tsx gebruikt dezelfde iconen als component.
 */
import type { LosseSite, SiteIcoon } from "./losseSites";

export const PADEN: Record<SiteIcoon, string[]> = {
  schild: [
    "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",
    "M12 8v4",
    "M12 16h.01",
  ],
  wegwijzer: [
    "M12 13v8",
    "M12 3v3",
    "M18 6a2 2 0 0 1 1.387.56l2.307 2.22a1 1 0 0 1 0 1.44l-2.307 2.22A2 2 0 0 1 18 13H6a2 2 0 0 1-1.387-.56l-2.306-2.22a1 1 0 0 1 0-1.44l2.306-2.22A2 2 0 0 1 6 6z",
  ],
  vraag: ["M7.9 20A9 9 0 1 0 4 16.1L2 22Z", "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3", "M12 17h.01"],
  weegschaal: [
    "m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z",
    "m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z",
    "M7 21h10",
    "M12 3v18",
    "M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2",
  ],
  overstap: ["m16 3 4 4-4 4", "M20 7H4", "m8 21-4-4 4-4", "M4 17h16"],
};

/**
 * Het pictogram op `maat` pixels. `vol`: zonder afgeronde hoeken (iOS rondt
 * een apple-touch-icon zelf af).
 */
export function pictogramSvg(site: LosseSite, maat = 64, vol = false): string {
  const r = vol ? 0 : Math.round(maat * 0.28);
  const binnen = maat * 0.56;
  const schaal = binnen / 24;
  const verschuif = (maat - binnen) / 2;
  const paden = PADEN[site.icoon].map((d) => `<path d="${d}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${maat}" height="${maat}" viewBox="0 0 ${maat} ${maat}"><rect width="${maat}" height="${maat}" rx="${r}" fill="${site.kleur}"/><g transform="translate(${verschuif} ${verschuif}) scale(${schaal})" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${paden}</g></svg>`;
}

