import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { siteVoorSlug } from "@/lib/losseSites";
import { PictogramJsx } from "@/lib/losseSitesPictogram";
import { generateStaticParams, type SiteParams } from "../_statisch";

export { generateStaticParams };
export const dynamic = "force-static";
export const dynamicParams = false;

/** De deelafbeelding (1200 × 630) van een losse site: woordmerk, de vraag van de site en wie erachter zit. */
export async function GET(_req: Request, { params }: SiteParams) {
  const site = siteVoorSlug((await params).site);
  if (!site) return new Response("Niet gevonden", { status: 404 });
  const font = (naam: string) => readFile(path.join(process.cwd(), "src/lib/pdf/fonts", naam));
  const [vet, gewoon] = await Promise.all([font("outfit-latin-700-normal.woff"), font("outfit-latin-400-normal.woff")]);
  const [eerste, tweede] = site.woord;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 80px", background: site.tint, fontFamily: "Outfit" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <PictogramJsx site={site} maat={72} />
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>
            <span style={{ color: "#322E83" }}>{eerste}</span>
            <span style={{ color: site.kleur }}>{tweede}</span>
            <span style={{ color: "#6D6A92" }}>.nl</span>
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 68, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2, color: "#322E83", maxWidth: 1000 }}>{site.h1}</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 26, fontWeight: 400, color: "#5A5870", gap: 32 }}>
          <span>Van React2u, gecertificeerde arbodienst</span>
          <span style={{ display: "flex", flexShrink: 0, whiteSpace: "nowrap", padding: "14px 28px", borderRadius: 999, background: site.kleur, color: "#ffffff", fontWeight: 700 }}>Gratis, zonder account</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Outfit", data: vet, weight: 700, style: "normal" },
        { name: "Outfit", data: gewoon, weight: 400, style: "normal" },
      ],
    },
  );
}
