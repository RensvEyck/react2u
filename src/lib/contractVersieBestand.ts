import "server-only";
import { createHash } from "crypto";
import { contractPdf } from "./contractPdf";
import type { GetekendContract } from "./contracten";
import { versiePdfNaam, type ContractVersiePubliek } from "./contractVersies";
import type { Bijlage } from "./mail";
import { offerteHuisstijl } from "./offerteHuisstijl";

/**
 * De aangepaste tekst als pdf (0064): bij de aankondigingsmail, als download
 * op de contractpagina en in het beheer. Dezelfde pdf op alle drie de plekken,
 * uit de getekende versie (kop, partijen, looptijd) en de aangekondigde tekst.
 */
export async function versiePdfBijlage(inhoud: GetekendContract, versie: ContractVersiePubliek, link: string): Promise<Bijlage> {
  const huis = await offerteHuisstijl();
  const content = await contractPdf({ inhoud, hash: "", handtekening: null, certificaat: null, contact: huis.contact, certificaten: huis.certificaten, link, versie });
  return { filename: versiePdfNaam(inhoud, versie.tekst_versie), content };
}

/** sha-256 van de aangekondigde tekst, zoals in de pdf en in `contract_versies.hash`. */
export function tekstHash(tekst: string): string {
  return createHash("sha256").update(tekst, "utf8").digest("hex");
}
