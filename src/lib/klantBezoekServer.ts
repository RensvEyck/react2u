import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { clientIp, isBotUserAgent, visitorHash } from "./analytics";
import type { KoppelBron } from "./klantBezoek";
import { supabasePublic } from "./supabase/public";

/**
 * Legt vast dat de klant achter een persoonlijke link (offerte, brochure,
 * contract, onboarding, machtiging, evaluatie) vandaag met deze daghash op de
 * site is (migratie 0071, klant_bezoekers). Daarmee zijn de paginaweergaven van
 * die dag van deze klant: de heatmap en de route op de stamkaart.
 *
 * Dezelfde hash als de bezoekregistratie (lib/analytics.ts): IP, user-agent,
 * datum en het geheime zout; het IP zelf verlaat deze functie niet. Zonder zout
 * gebeurt er niets, net als in /api/track. Een collega die zijn eigen link
 * controleert telt niet, een bot ook niet.
 *
 * De verzoekgegevens worden hier gelezen, vóór after(): in een servercomponent
 * mag headers() niet meer ín de after-callback.
 */
export async function koppelKlantBezoek(soort: KoppelBron, token: string, collega: boolean): Promise<void> {
  if (collega) return;
  if (!/^[a-f0-9]{48,}$/.test(token)) return;
  const salt = process.env.ANALYTICS_SALT;
  if (!salt) return;
  const h = await headers();
  const ua = h.get("user-agent") || "";
  if (isBotUserAgent(ua)) return;
  const ip = clientIp(h);
  if (!ip) return;
  const hash = visitorHash(ip, ua, new Date().toISOString().slice(0, 10), salt);
  after(async () => {
    try {
      await supabasePublic().rpc("klant_bezoeker_koppelen", { p_soort: soort, p_token: token, p_hash: hash });
    } catch {
      // Een zijspoor: de klant mag hier nooit iets van merken.
    }
  });
}
