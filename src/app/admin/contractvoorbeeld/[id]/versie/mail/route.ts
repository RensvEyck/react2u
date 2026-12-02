import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/admin";
import { CONTRACT_EMAIL, type Contract } from "@/lib/contracten";
import { contractVersieHtml } from "@/lib/contractMail";
import { versieVan } from "@/lib/contractTekst";
import { voorbeeldVersie } from "@/lib/contractVersieVoorbeeld";
import { bedingArtikel } from "@/lib/contractVersies";
import { contractUrl, siteBasis } from "@/lib/mail";
import { offerteHuisstijl } from "@/lib/offerteHuisstijl";

export const dynamic = "force-dynamic";

/** De aankondigingsmail zoals de klant hem krijgt (of kreeg, met `?v=<id>`), om te bekijken vóór het versturen. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requirePerm("bellijst");
  const { data } = await sb.from("contracten").select("*").eq("id", id).maybeSingle();
  const c = data as Contract | null;
  if (!c?.getekend_inhoud) notFound();
  const versie = await voorbeeldVersie(sb, c, new URL(req.url).searchParams);
  if (!versie) notFound();
  const inhoud = c.getekend_inhoud;
  const { contact, certificaten } = await offerteHuisstijl();
  const html = contractVersieHtml({
    basis: siteBasis(),
    aanhef: inhoud.getekend_naam.split(" ")[0] || null,
    bedrijf: inhoud.opdrachtgever?.naam || c.bedrijf,
    nummer: c.nummer,
    link: contractUrl(c.token),
    versie: versie.tekst_versie,
    vanaf: versie.vanaf,
    vorige: versieVan(inhoud.tekst),
    toelichting: versie.toelichting,
    beding: bedingArtikel(inhoud.tekst),
    getekendOp: inhoud.getekend_at,
    getekendDoor: inhoud.getekend_naam,
    afzender: { naam: c.afzender_naam, functie: c.afzender_functie, email: c.afzender_email || CONTRACT_EMAIL, telefoon: c.afzender_telefoon },
    contact,
    certificaten,
  });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
