import { siteUrl, siteVoorSlug } from "@/lib/losseSites";
import { generateStaticParams, type SiteParams } from "../_statisch";

export { generateStaticParams };
export const dynamic = "force-static";
export const dynamicParams = false;

/** robots.txt van een losse site: alles mag, met de eigen sitemap. */
export async function GET(_req: Request, { params }: SiteParams) {
  const site = siteVoorSlug((await params).site);
  if (!site) return new Response("Niet gevonden", { status: 404 });
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${siteUrl(site, "/sitemap.xml")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
