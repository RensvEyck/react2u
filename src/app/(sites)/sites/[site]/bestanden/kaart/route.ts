import { siteUrl, siteVoorSlug } from "@/lib/losseSites";
import { generateStaticParams, type SiteParams } from "../_statisch";

export { generateStaticParams };
export const dynamic = "force-static";
export const dynamicParams = false;

/** De sitemap van een losse site: de voorpagina en de privacypagina. */
export async function GET(_req: Request, { params }: SiteParams) {
  const site = siteVoorSlug((await params).site);
  if (!site) return new Response("Niet gevonden", { status: 404 });
  const vandaag = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: siteUrl(site), prioriteit: "1.0" },
    { loc: siteUrl(site, "/privacy"), prioriteit: "0.2" },
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${vandaag}</lastmod><priority>${u.prioriteit}</priority></url>`).join("\n")}
</urlset>
`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
