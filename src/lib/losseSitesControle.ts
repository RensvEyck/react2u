/**
 * De live controle van de vijf losse sites (ADR 0009) voor het paneel
 * *Losse sites* op /admin/seo: vraagt elk domein zelf wat het doet, met en
 * zonder www, zonder een doorverwijzing te volgen. Zo ziet Rens in het
 * beheer of Vercel en Theiner klaar zijn, zonder terminal.
 */
import { LOSSE_SITES, type LosseSite } from "./losseSites";

/** De kop die de middleware op elk antwoord van een losse site zet. */
export const SITE_KOP = "x-losse-site";

export type HostStatus =
  | { status: "werkt"; code: number }
  | { status: "verkeerd"; code: number; uitleg: string }
  | { status: "onbereikbaar"; melding: string };

export type SiteControle = { apex: HostStatus; www: HostStatus };

/** De kale naam werkt als hij zelf antwoordt (200) met de kop van deze site. */
export function beoordeelApex(site: LosseSite, code: number, kop: string | null, locatie: string | null): HostStatus {
  if (code === 200 && kop === site.slug) return { status: "werkt", code };
  if (code === 200) return { status: "verkeerd", code, uitleg: "antwoordt, maar niet met de site: nog de parkeerpagina van Hostnet, of de DNS wijst nog niet naar Vercel" };
  if (code >= 300 && code < 400) return { status: "verkeerd", code, uitleg: locatie ? `stuurt door naar ${locatie}` : "stuurt door, zonder bestemming" };
  return { status: "verkeerd", code, uitleg: code === 404 ? "Vercel kent het domein nog niet in dit project" : `onverwacht antwoord` };
}

/** www werkt als het met een doorverwijzing naar de kale naam antwoordt. */
export function beoordeelWww(site: LosseSite, code: number, locatie: string | null): HostStatus {
  const naar = (locatie || "").replace(/\/$/, "");
  if ([301, 307, 308].includes(code) && naar === `https://${site.host}`) return { status: "werkt", code };
  if (code >= 300 && code < 400) return { status: "verkeerd", code, uitleg: locatie ? `stuurt door naar ${locatie}` : "stuurt door, zonder bestemming" };
  if (code === 200) return { status: "verkeerd", code, uitleg: "antwoordt zelf in plaats van door te sturen naar de kale naam: nog de parkeerpagina?" };
  return { status: "verkeerd", code, uitleg: code === 404 ? "Vercel kent www nog niet in dit project" : "onverwacht antwoord" };
}

/** Wat een netwerkfout voor het domein betekent, in gewone woorden. */
export function vertaalFout(e: unknown): string {
  const m = e instanceof Error ? `${e.message} ${String((e as { cause?: unknown }).cause ?? "")}` : String(e);
  if (/ENOTFOUND|EAI_AGAIN/.test(m)) return "De naam bestaat nog niet in DNS: Theiner heeft de records nog niet gezet.";
  if (/certificate|CERT_|SSL|TLS/i.test(m)) return "Geen geldig certificaat: het domein staat nog niet in Vercel, of de DNS wijst nog naar de parkeerpagina van Hostnet.";
  if (/abort|timeout/i.test(m)) return "Geen antwoord binnen zes seconden.";
  return m.trim() || "De controle mislukte.";
}

async function haalKop(url: string, haal: typeof fetch) {
  const r = await haal(url, { method: "HEAD", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(6000) });
  return { code: r.status, kop: r.headers.get(SITE_KOP), locatie: r.headers.get("location") };
}

/** Eén site, met en zonder www, tegelijk. */
export async function controleerSite(site: LosseSite, haal: typeof fetch = fetch): Promise<SiteControle> {
  const [apex, www] = await Promise.all([
    haalKop(`https://${site.host}/`, haal).then((r) => beoordeelApex(site, r.code, r.kop, r.locatie), (e) => ({ status: "onbereikbaar", melding: vertaalFout(e) }) as HostStatus),
    haalKop(`https://www.${site.host}/`, haal).then((r) => beoordeelWww(site, r.code, r.locatie), (e) => ({ status: "onbereikbaar", melding: vertaalFout(e) }) as HostStatus),
  ]);
  return { apex, www };
}

/** Alle vijf: tien HEAD-verzoeken tegelijk. */
export async function controleerLosseSites(haal: typeof fetch = fetch): Promise<Record<string, SiteControle>> {
  const paren = await Promise.all(LOSSE_SITES.map(async (s) => [s.slug, await controleerSite(s, haal)] as const));
  return Object.fromEntries(paren);
}
