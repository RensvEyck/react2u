import { ImageResponse } from "next/og";
import { siteVoorSlug } from "@/lib/losseSites";
import { PictogramJsx } from "@/lib/losseSitesPictogram";
import { generateStaticParams, type SiteParams } from "../_statisch";

export { generateStaticParams };
export const dynamic = "force-static";
export const dynamicParams = false;

export async function GET(_req: Request, { params }: SiteParams) {
  const site = siteVoorSlug((await params).site);
  if (!site) return new Response("Niet gevonden", { status: 404 });
  return new ImageResponse(<PictogramJsx site={site} maat={180} vol />, { width: 180, height: 180 });
}
