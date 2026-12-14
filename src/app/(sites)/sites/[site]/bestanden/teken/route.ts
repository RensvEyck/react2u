import { siteVoorSlug } from "@/lib/losseSites";
import { pictogramSvg } from "@/lib/losseSitesBeeld";
import { generateStaticParams, type SiteParams } from "../_statisch";

export { generateStaticParams };
export const dynamic = "force-static";
export const dynamicParams = false;

export async function GET(_req: Request, { params }: SiteParams) {
  const site = siteVoorSlug((await params).site);
  if (!site) return new Response("Niet gevonden", { status: 404 });
  return new Response(pictogramSvg(site, 64), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
}
