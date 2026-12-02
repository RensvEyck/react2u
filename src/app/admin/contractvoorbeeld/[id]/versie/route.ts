import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/admin";
import { versiePdfBijlage } from "@/lib/contractVersieBestand";
import { voorbeeldVersie } from "@/lib/contractVersieVoorbeeld";
import { contractUrl } from "@/lib/mail";
import { pdfAntwoord } from "@/lib/offerteGetekend";
import type { Contract } from "@/lib/contracten";

export const dynamic = "force-dynamic";

/**
 * De pdf met een aangepaste tekst (0064), vanuit het beheer: met `?v=<id>` een
 * aankondiging die er al is (dezelfde pdf als de klant kreeg), anders een
 * voorbeeld van de huidige standaardtekst met `?vanaf=` en `?toelichting=`,
 * zoals het paneel Aankondigen hem zou versturen.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requirePerm("bellijst");
  const { data } = await sb.from("contracten").select("*").eq("id", id).maybeSingle();
  const c = data as Contract | null;
  if (!c?.getekend_inhoud) notFound();
  const sp = new URL(req.url).searchParams;
  const versie = await voorbeeldVersie(sb, c, sp);
  if (!versie) notFound();
  const pdf = await versiePdfBijlage(c.getekend_inhoud, versie, contractUrl(c.token));
  return pdfAntwoord(pdf, sp.has("download"));
}
