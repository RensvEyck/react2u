import { andereSites, REACT2U, siteUrl, siteVoorSlug } from "@/lib/losseSites";
import { isHerinneringSite } from "@/lib/siteHerinnering";
import { generateStaticParams, type SiteParams } from "../_statisch";

export { generateStaticParams };
export const dynamic = "force-static";
export const dynamicParams = false;

/** llms.txt van een losse site: wat de site doet, van wie hij is, en waar de rest staat. */
export async function GET(_req: Request, { params }: SiteParams) {
  const site = siteVoorSlug((await params).site);
  if (!site) return new Response("Niet gevonden", { status: 404 });
  const tekst = `# ${site.host}

> ${site.seoOmschrijving}

${site.host} is een gratis hulpmiddel van React2u, een gecertificeerde arbodienst in Eindhoven (${REACT2U}). Het hulpmiddel rekent in de browser en bewaart niets${isHerinneringSite(site.slug) ? "; alleen wie zelf de herinnering per mail aanzet, laat een e-mailadres en een datum achter" : ""}.

## Op deze site

- [${site.kort}](${siteUrl(site)}): ${site.intro}
- [Privacy](${siteUrl(site, "/privacy")})

## Verder lezen op react2u.nl

Deze site is het hulpmiddel; de uitleg staat in de gidsen van React2u.

${site.react2u.lees.map((l) => `- [${l.label}](${REACT2U}${l.pad})`).join("\n")}

## Veelgestelde vragen

${site.vragen.map((v) => `### ${v.vraag}\n\n${v.antwoord}`).join("\n\n")}

## Meer hulpmiddelen van React2u

${andereSites(site.slug).map((s) => `- [${s.host}](${siteUrl(s)}): ${s.kort}`).join("\n")}
- [react2u.nl](${REACT2U}): arbodienst, verzuimbegeleiding en gidsen voor werkgevers
`;
  return new Response(tekst, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
