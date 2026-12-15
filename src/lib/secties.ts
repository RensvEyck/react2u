/**
 * Secties: een deel van een pagina dat apart gemeten wordt, omdat het een
 * eigen verhaal is. Rens, 15 december 2026, over de interesse per lead:
 * "https://react2u.nl/werkgevers#starten — dit is de overstap pagina". Het
 * blok "Zo start je" (dgStarten met anker `starten`) staat midden op
 * /werkgevers (en dezelfde tekst op /diensten); een paginaweergave van
 * /werkgevers zegt niet of iemand dat blok las.
 *
 * Daarom meet de site (`SectieTracker`) of zo'n blok echt in beeld was: lang
 * genoeg en groot genoeg, niet alleen voorbijgescrold. Dat komt in
 * `sectie_weergaven` (migratie 0075), met dezelfde daghash als het bezoek en
 * verder niets. Alleen de secties in deze lijst worden gemeten.
 */

export const GEMETEN_SECTIES = ["starten"] as const;
export type GemetenSectie = (typeof GEMETEN_SECTIES)[number];

export function isGemetenSectie(s: unknown): s is GemetenSectie {
  return typeof s === "string" && (GEMETEN_SECTIES as readonly string[]).includes(s);
}

/** Zo lang moet een sectie onafgebroken in beeld zijn om als gezien te tellen. */
export const GEZIEN_MS = 2000;

/**
 * Is de sectie nu genoeg in beeld? De helft van de sectie, of — bij een sectie
 * die hoger is dan het scherm, zoals op de telefoon — de helft van het scherm.
 */
export function genoegGezien(m: { ratio: number; zichtbaar: number; scherm: number }): boolean {
  if (m.ratio <= 0 || m.zichtbaar <= 0) return false;
  return m.ratio >= 0.5 || (m.scherm > 0 && m.zichtbaar >= m.scherm * 0.5);
}

/** Hoe een sectieweergave als pad meedoet met de paginaweergaven: "/werkgevers#starten". */
export function sectiePad(path: string, sectie: string): string {
  return `${path}#${sectie}`;
}
