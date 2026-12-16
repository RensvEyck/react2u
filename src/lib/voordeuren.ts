/**
 * De voordeuren: domeinnamen zonder eigen site, die elk naar één pagina op
 * react2u.nl sturen (ADR 0007). Dit is de enige lijst; `next.config.ts`
 * maakt er de doorverwijzingen van, de hulpmiddelvoet noemt de naam, en
 * /admin/seo toont per naam of hij al werkt.
 *
 * Waarom geen vijf sites: losse sites verdelen de autoriteit van react2u.nl,
 * geven dubbele inhoud en vijfvoudig onderhoud, en een domeinnaam die op het
 * zoekwoord lijkt telt al jaren niet meer mee bij Google. De namen zijn wel
 * goud als uitspreekbaar, meetbaar adres in een gesprek of een post.
 *
 * `definitief` bepaalt de statuscode. Een naam die al op zijn eigen
 * hulpmiddel landt, is een 308 (permanent): browsers en Google onthouden hem.
 * Een naam die nog een tussenstation krijgt (het hulpmiddel bestaat nog niet)
 * is een 307 (tijdelijk), zodat niemand het tussenstation vastzet.
 *
 * De bestemming krijgt `utm_source=<host>&utm_medium=voordeur`, zodat
 * BronOnthouden de bron "campagne: <host> / voordeur" meeneemt tot in
 * /admin/bezoek en het klantenbord. Zonder die parameters zou een bezoek via
 * loonsanctiecheck.nl niet te onderscheiden zijn van een direct bezoek.
 */

export type Voordeur = {
  /** De domeinnaam zonder www., in kleine letters. */
  host: string;
  /** Het pad op react2u.nl waar de naam heen stuurt. */
  doel: string;
  /** Waar hij voor bedoeld is, voor het beheer. */
  belofte: string;
  /** Landt de naam al op zijn eigen hulpmiddel (308), of nog op een tussenstation (307)? */
  definitief: boolean;
};

export const SITE = "https://react2u.nl";

export const VOORDEUREN: Voordeur[] = [
  {
    host: "loonsanctiecheck.nl",
    doel: "/kennis/loonsanctie-check",
    belofte: "De loonsanctie-check: twaalf vragen over het dossier.",
    definitief: true,
  },
  {
    host: "poortwachterwijzer.nl",
    doel: "/kennis/poortwachter-planner",
    belofte: "De Poortwachter-planner: alle termijnen op datum.",
    definitief: true,
  },
  {
    host: "verzuimvragen.nl",
    doel: "/kennis",
    belofte: "Straks: alle vragen uit de gidsen op één plek, met een formulier om je eigen vraag te stellen.",
    definitief: false,
  },
  {
    host: "arbodienstvergelijken.nl",
    doel: "/arbodienst",
    belofte: "Straks: de arbodienst-vergelijker, nu de gids over arbodiensten.",
    definitief: false,
  },
  {
    host: "arbodienstoverstappen.nl",
    doel: "/arbodienst",
    belofte: "Straks: de overstap-planner met opzegbrief, nu de gids over arbodiensten.",
    definitief: false,
  },
];

export function voordeurVoor(host: string): Voordeur | null {
  const h = host.trim().toLowerCase().replace(/^www\./, "");
  return VOORDEUREN.find((v) => v.host === h) ?? null;
}

/** De voordeur die op dit pad landt, als die er is (voor de hulpmiddelvoet). */
export function voordeurBij(pad: string): Voordeur | null {
  return VOORDEUREN.find((v) => v.doel === pad) ?? null;
}

/** Waar een voordeur heen stuurt, met de meting erbij. */
export function voordeurBestemming(v: Voordeur): string {
  return `${SITE}${v.doel}?utm_source=${encodeURIComponent(v.host)}&utm_medium=voordeur`;
}

/**
 * De regel voor `redirects()` in next.config.ts: elk pad op de naam, met of
 * zonder www., naar de bestemming. Dezelfde opbouw als WWW_REDIRECT daar.
 * Het pad gaat niet mee: een voordeur heeft maar één deur.
 */
export function voordeurRegel(v: Voordeur) {
  return {
    source: "/:path*",
    has: [{ type: "host" as const, value: `(www\\.)?${v.host.replace(/\./g, "\\.")}` }],
    destination: voordeurBestemming(v),
    permanent: v.definitief,
  };
}

export const VOORDEUR_REDIRECTS = VOORDEUREN.map(voordeurRegel);

/** Alle hostnamen die in Vercel aan het project moeten hangen: apex én www. */
export function voordeurHosts(): string[] {
  return VOORDEUREN.flatMap((v) => [v.host, `www.${v.host}`]);
}

/* ---------- de live controle in het beheer ---------- */

export type VoordeurStatus =
  | { status: "werkt"; code: number; locatie: string; via?: string }
  | { status: "verkeerd"; code: number; locatie: string | null }
  | { status: "onbereikbaar"; melding: string };

/**
 * Wat een antwoord van de voordeur betekent. Werkt: een 307 of 308 naar de
 * bestemming op react2u.nl. Verkeerd: wel een antwoord, maar niet dat. Zo
 * ziet Rens in het beheer of Theiner klaar is, zonder terminal.
 */
export function beoordeel(v: Voordeur, code: number, locatie: string | null): VoordeurStatus {
  if ((code !== 307 && code !== 308) || !locatie) return { status: "verkeerd", code, locatie };
  const verwacht = voordeurBestemming(v);
  if (locatie.split("?")[0] === verwacht.split("?")[0]) return { status: "werkt", code, locatie };
  // Vercel kan www. eerst naar de kale naam sturen; die stuurt dan door. Een
  // keten van twee, maar hij komt aan.
  const apex = v.host.replace(/^www\./, "");
  if (v.host !== apex && locatie.replace(/\/$/, "") === `https://${apex}`) return { status: "werkt", code, locatie, via: apex };
  return { status: "verkeerd", code, locatie };
}

/**
 * Vraagt de voordeur zelf wat hij doet: een HEAD zonder de doorverwijzing te
 * volgen, met een korte wachttijd. Draait op de server (geen CORS, geen
 * cache van de browser).
 */
export async function controleerVoordeur(v: Voordeur, haal: typeof fetch = fetch): Promise<VoordeurStatus> {
  try {
    const r = await haal(`https://${v.host}/`, { method: "HEAD", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(6000) });
    return beoordeel(v, r.status, r.headers.get("location"));
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    // Node vertaalt een vergeten certificaat of een niet-bestaande naam naar
    // een cryptische code; zeg wat het voor de voordeur betekent.
    if (/ENOTFOUND|EAI_AGAIN/.test(m)) return { status: "onbereikbaar", melding: "De naam bestaat nog niet in DNS: Theiner heeft de records nog niet gezet." };
    if (/certificate|CERT_|SSL|TLS/i.test(m)) return { status: "onbereikbaar", melding: "Geen geldig certificaat: het domein staat nog niet (goed) in Vercel." };
    if (/abort|timeout/i.test(m)) return { status: "onbereikbaar", melding: "Geen antwoord binnen zes seconden." };
    return { status: "onbereikbaar", melding: m };
  }
}
