import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from "react";

/*
 * Het stramien van elk hulpmiddel op de vijf losse sites. Rens, 15 december
 * 2026: "nu we overal dezelfde header hebben zou ik de interface hetzelfde
 * indelen waar het kan en enkel in de informatievoorziening afwijken per
 * pagina". Elk hulpmiddel is daarom hetzelfde voorwerp in twee vlakken:
 *
 *   links, op wit: wat je invult      rechts, op lila: wat eruit komt
 *   - een label met het eerste veld   - een titel met de stand
 *   - de rest van de invoer           - de uitkomst: label, groot, één zin
 *   - een voetregel                   - een lijst
 *                                     - de knoppen, onderaan
 *
 * Zelfde kolommen (7 om 5), zelfde marge, zelfde letter per onderdeel. Wat per
 * site verschilt is de inhoud: de vraag, de datum, de lijst. Op de telefoon
 * staat de invoer boven de uitkomst.
 */

/** De marge in beide vlakken. */
export const RUIMTE = "p-5 md:p-8 lg:p-10";
/** Dezelfde marge, alleen opzij: voor een lijst die tot de rand van het vlak loopt. */
export const RUIMTE_X = "px-5 md:px-8 lg:px-10";
/** Het label boven een veld of boven de vraag. */
export const LABEL = "text-[15px] font-semibold";
/** De uitkomst in woorden ("Hoog risico", "Nog 47 dagen"). */
export const GROOT = "ls-kop text-[30px] leading-[1.08] md:text-[36px]";

/** Een rij in de lijst van het zijvlak, en wat erin staat. */
export const RIJ = "grid min-h-[38px] items-center gap-2.5 py-1.5 text-[14.5px] leading-[1.3]";
export const RIJ_LIJN: CSSProperties = { borderBottom: "1px solid var(--ls-wit-08)" };
export const LIJST_LIJN: CSSProperties = { borderTop: "1px solid var(--ls-wit-15)" };
export const NUMMER = "ls-tab grid h-[22px] w-[22px] place-items-center rounded-[6px] text-[11.5px] font-bold";
export const WAARDE = "ls-tab text-[13px] font-semibold";

/** Het voorwerp: twee vlakken naast elkaar vanaf 1024, daaronder onder elkaar. `vast` voor een vlak dat zelf scrolt. */
export function Werkblad({ children, vast = false, ref }: { children: ReactNode; vast?: boolean; ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className={`ls-werkblad lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] ${vast ? "lg:h-[680px]" : "lg:min-h-[680px]"}`}>
      {children}
    </div>
  );
}

/**
 * Het zijvlak: de titel met de stand, daaronder de uitkomst en de lijst, en
 * onderaan de voet met de knoppen. `plak` laat de inhoud meelopen naast een
 * lange lijst links (alleen op een scherm dat er hoog genoeg voor is).
 */
export function Zij({ titel, stand, voet, plak = false, children, className = "", ...rest }: { titel: ReactNode; stand?: ReactNode; voet?: ReactNode; plak?: boolean; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`ls-zij flex min-w-0 flex-col ${RUIMTE} ${className}`} {...rest}>
      <div className="flex-1">
        <div className={`flex flex-col gap-6 ${plak ? "[@media(min-height:900px)]:lg:sticky [@media(min-height:900px)]:lg:top-8" : ""}`}>
          <div className="flex items-baseline justify-between gap-4">
            <span className="ls-kop text-[20px] lg:text-[22px]">{titel}</span>
            {stand && <span className="ls-tab text-right text-[14px] font-semibold" style={{ color: "var(--ls-wit-70)" }}>{stand}</span>}
          </div>
          {children}
        </div>
      </div>
      {voet && <div className="pt-7">{voet}</div>}
    </div>
  );
}

/** De uitkomst: een klein label, het grote (woorden, een getal of een blad) en één zin. */
export function Uitkomst({ label, toon, zin, children }: { label: ReactNode; toon?: string; zin?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5" aria-live="polite">
      <span className={`truncate ${LABEL}`} style={{ color: toon ?? "var(--ls-licht)" }}>{label}</span>
      {children}
      {zin && <span className="text-[15px] leading-[1.5]" style={{ color: "var(--ls-wit-70)" }}>{zin}</span>}
    </div>
  );
}

/** De uitkomst als getal, met de eenheid erachter ("47 dagen", "6 van 9 ja"). */
export function Getal({ getal, eenheid, leeg = false, className = "" }: { getal: ReactNode; eenheid: ReactNode; leeg?: boolean; className?: string }) {
  return (
    <span className="flex items-baseline gap-3 pt-1">
      <span className={`ls-getal text-[72px] md:text-[88px] ${className}`} style={{ color: leeg ? "var(--ls-wit-15)" : "var(--ls-inkt)" }}>{getal}</span>
      <span className="text-[22px] font-semibold" style={{ color: leeg ? "var(--ls-wit-50)" : "var(--ls-wit-70)" }}>{eenheid}</span>
    </span>
  );
}

/** Onderaan het zijvlak: de knoppen (in het zijvlak onder elkaar, even breed), met eronder wat er nog bij te zeggen valt. */
export function ZijVoet({ children, noot }: { children?: ReactNode; noot?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      {children && <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">{children}</div>}
      {noot && <div className="text-[13.5px] leading-[1.5]" style={{ color: "var(--ls-wit-70)" }}>{noot}</div>}
    </div>
  );
}
