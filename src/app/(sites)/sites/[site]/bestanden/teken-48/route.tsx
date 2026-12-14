import { ImageResponse } from "next/og";
import { siteVoorSlug } from "@/lib/losseSites";
import { PictogramJsx } from "@/lib/losseSitesPictogram";
import { generateStaticParams, type SiteParams } from "../_statisch";

export { generateStaticParams };
export const dynamic = "force-static";
export const dynamicParams = false;

/** favicon.ico voor browsers die erom vragen: een png van 48 px (browsers lezen de inhoud, niet de naam). */
export async function GET(_req: Request, { params }: SiteParams) {
  const site = siteVoorSlug((await params).site);
  if (!site) return new Response("Niet gevonden", { status: 404 });
  return new ImageResponse(<PictogramJsx site={site} maat={48} />, { width: 48, height: 48 });
}
