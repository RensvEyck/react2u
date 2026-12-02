import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Contract } from "./contracten";
import { standaardTekst, standaardVersie } from "./contractTekst";
import { tekstHash } from "./contractVersieBestand";
import { standaardVanaf, type ContractVersie, type ContractVersiePubliek } from "./contractVersies";

const UUID = /^[0-9a-f-]{36}$/;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Welke aangepaste tekst het beheer wil zien (0064): met `v` een aankondiging
 * uit de database, anders een voorbeeld van de huidige standaardtekst met de
 * ingangsdatum en toelichting uit het paneel, nog niet opgeslagen. Null als de
 * aankondiging niet bij dit contract hoort.
 */
export async function voorbeeldVersie(sb: SupabaseClient, c: Contract, sp: URLSearchParams): Promise<ContractVersiePubliek | null> {
  const v = sp.get("v");
  if (v) {
    if (!UUID.test(v)) return null;
    const { data } = await sb.from("contract_versies").select("*").eq("id", v).eq("contract_id", c.id).maybeSingle();
    return (data as ContractVersie | null) ?? null;
  }
  const tekst = standaardTekst("basiscontract");
  const vanaf = sp.get("vanaf") || "";
  return {
    id: "voorbeeld",
    tekst,
    tekst_versie: standaardVersie("basiscontract"),
    hash: tekstHash(tekst),
    vanaf: DATUM.test(vanaf) ? vanaf : standaardVanaf(),
    toelichting: (sp.get("toelichting") || "").trim().slice(0, 5000) || null,
    aangekondigd_at: new Date().toISOString(),
  };
}
