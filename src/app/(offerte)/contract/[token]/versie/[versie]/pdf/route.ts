import { notFound } from "next/navigation";
import { versieContractPdf } from "@/lib/contractGetekend";
import { pdfAntwoord } from "@/lib/offerteGetekend";

export const dynamic = "force-dynamic";

/**
 * Een aangekondigde tekst als pdf (0064): dezelfde pdf als in de
 * aankondigingsmail. Alleen met het token, bij een getekend contract en een
 * aankondiging die niet is ingetrokken; anders een 404. `?download=1` geeft het
 * als bestand.
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; versie: string }> }) {
  const { token, versie } = await params;
  if (!/^[a-f0-9]{48,}$/.test(token) || !/^[0-9a-f-]{36}$/.test(versie)) notFound();
  const pdf = await versieContractPdf(token, versie);
  if (!pdf) notFound();
  return pdfAntwoord(pdf, new URL(req.url).searchParams.has("download"));
}
