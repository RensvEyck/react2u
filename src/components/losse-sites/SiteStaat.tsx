"use client";
import { createContext, useContext, useMemo, useState, useSyncExternalStore } from "react";
import type { OnderwerpSlug } from "@/lib/gidsen";
import type { Antwoord as CheckAntwoord } from "@/lib/loonsanctieCheck";
import type { Antwoord as VergelijkAntwoord } from "@/lib/vergelijker";

/*
 * Wat de bezoeker op een losse site invult, gedeeld tussen de kaart in de kop,
 * het kenmerk eronder en het hulpmiddel verderop. Vul je op
 * poortwachterwijzer.nl in de kop de eerste ziektedag in, dan krijgen de
 * liniaal en de lijst dezelfde datum. Alles blijft in het geheugen van de
 * pagina en komt niet in de opslag van de browser. Naar de server gaat het
 * alleen als de bezoeker in het formulier onderaan "Stuur mijn uitkomst mee"
 * laat staan (SiteVraag, lib/siteUitkomst.ts).
 */

export type SiteStaat = {
  // loonsanctiecheck.nl
  checkAntwoorden: Partial<Record<string, CheckAntwoord>>;
  setCheckAntwoorden: (a: Partial<Record<string, CheckAntwoord>>) => void;
  week: string;
  setWeek: (w: string) => void;
  // poortwachterwijzer.nl
  /** null zolang de bezoeker niets heeft ingevuld; dan geldt ?datum= uit het adres (useZiektedag). */
  ziektedag: string | null;
  setZiektedag: (d: string) => void;
  // verzuimvragen.nl
  zoek: string;
  setZoek: (z: string) => void;
  onderwerp: OnderwerpSlug | null;
  setOnderwerp: (o: OnderwerpSlug | null) => void;
  // arbodienstvergelijken.nl: antwoorden per "vraag|kolom", namen per kolom
  vergelijk: Record<string, VergelijkAntwoord>;
  setVergelijk: (a: Record<string, VergelijkAntwoord>) => void;
  namen: string[];
  setNamen: (n: string[]) => void;
  react2u: boolean;
  setReact2u: (b: boolean) => void;
  /** Het aantal werknemers uit de kostenvergelijking, zodra de bezoeker het zelf invult; leeg zolang het voorbeeld er staat. */
  werknemers: string;
  setWerknemers: (w: string) => void;
  // arbodienstoverstappen.nl
  einde: string;
  setEinde: (d: string) => void;
  termijn: string;
  setTermijn: (t: string) => void;
  anders: string;
  setAnders: (a: string) => void;
  start: string;
  setStart: (d: string) => void;
};

const Context = createContext<SiteStaat | null>(null);

export function SiteStaatProvider({ children }: { children: React.ReactNode }) {
  const [checkAntwoorden, setCheckAntwoorden] = useState<Partial<Record<string, CheckAntwoord>>>({});
  const [week, setWeek] = useState("");
  const [ziektedag, setZiektedag] = useState<string | null>(null);
  const [zoek, setZoek] = useState("");
  const [onderwerp, setOnderwerp] = useState<OnderwerpSlug | null>(null);
  const [vergelijk, setVergelijk] = useState<Record<string, VergelijkAntwoord>>({});
  const [namen, setNamen] = useState<string[]>(["", "", ""]);
  const [react2u, setReact2u] = useState(true);
  const [werknemers, setWerknemers] = useState("");
  const [einde, setEinde] = useState("");
  const [termijn, setTermijn] = useState("3");
  const [anders, setAnders] = useState("");
  const [start, setStart] = useState("");
  const waarde = useMemo<SiteStaat>(
    () => ({
      checkAntwoorden, setCheckAntwoorden, week, setWeek, ziektedag, setZiektedag, zoek, setZoek, onderwerp, setOnderwerp,
      vergelijk, setVergelijk, namen, setNamen, react2u, setReact2u, werknemers, setWerknemers, einde, setEinde, termijn, setTermijn, anders, setAnders, start, setStart,
    }),
    [checkAntwoorden, week, ziektedag, zoek, onderwerp, vergelijk, namen, react2u, werknemers, einde, termijn, anders, start],
  );
  return <Context.Provider value={waarde}>{children}</Context.Provider>;
}

export function useSiteStaat(): SiteStaat {
  const s = useContext(Context);
  if (!s) throw new Error("useSiteStaat buiten SiteStaatProvider");
  return s;
}

/** Vandaag in de browser (de pagina is statisch), als "JJJJ-MM-DD" in de eigen tijdzone; null tijdens het renderen op de server. */
export function vandaagLokaal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const geenAbonnement = () => () => {};

const leesDatumUitAdres = () => new URLSearchParams(window.location.search).get("datum");

/**
 * De eerste ziektedag op poortwachterwijzer.nl: wat de bezoeker invulde, of
 * anders ?datum= uit het adres, zodat een planning te delen is.
 */
export function useZiektedag(): [string, (d: string) => void] {
  const { ziektedag, setZiektedag } = useSiteStaat();
  const uitAdres = useSyncExternalStore(geenAbonnement, leesDatumUitAdres, () => null);
  return [ziektedag ?? uitAdres ?? "", setZiektedag];
}

