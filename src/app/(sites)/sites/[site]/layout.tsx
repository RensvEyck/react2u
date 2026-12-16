import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import { notFound } from "next/navigation";
import RootHtml from "@/components/site/RootHtml";
import VisitTracker from "@/components/site/VisitTracker";
import KlikTracker from "@/components/site/KlikTracker";
import { SiteKop, SiteVoet } from "@/components/losse-sites/SiteChrome";
import { CONTACT_FALLBACK, getSetting, type ContactInfo } from "@/lib/content";
import { normalizeCertificates } from "@/lib/nav";
import { telefoonInTaal } from "@/lib/taal";
import { intern, LOSSE_SITES, siteUrl, siteVoorSlug } from "@/lib/losseSites";

/*
 * De root layout van de vijf losse sites (lib/losseSites.ts,
 * docs/adr/0009-vijf-losse-sites.md). De middleware herschrijft
 * loonsanctiecheck.nl/… naar /sites/loonsanctiecheck/…; deze layout geeft elke
 * site zijn eigen <head>, kleur, kop en voet. Geen cookiemelding: de sites
 * zetten geen cookies en tellen bezoek zonder bedrijfsherkenning
 * (VisitTracker met consent=false).
 */

// De letters van react2u.nl: Outfit voor koppen en grote getallen, DM Sans
// (uit RootHtml) voor tekst en knoppen. De losse sites zijn familie van
// react2u.nl (Rens, 14 december 2026); wat ze eigen maakt is hun naam, hun
// teken en hun kleur, niet een andere letter.
const kopLetter = Outfit({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--ls-letter-kop", display: "swap" });

export const revalidate = 86400;
export const dynamicParams = false;

export function generateStaticParams() {
  return LOSSE_SITES.map((s) => ({ site: s.slug }));
}

type Props = { params: Promise<{ site: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = siteVoorSlug((await params).site);
  if (!site) return {};
  return {
    metadataBase: new URL(siteUrl(site)),
    title: { default: site.seoTitel, template: `%s • ${site.host}` },
    description: site.seoOmschrijving,
    applicationName: site.host,
    authors: [{ name: "React2u", url: "https://react2u.nl" }],
    publisher: "React2u II B.V.",
    icons: {
      icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
      shortcut: [{ url: "/favicon.ico" }],
      apple: [{ url: "/apple-icon.png", sizes: "180x180" }],
    },
    openGraph: {
      type: "website",
      siteName: site.host,
      locale: "nl_NL",
      url: "/",
      title: site.h1,
      description: site.seoOmschrijving,
      images: [{ url: "/og.png", width: 1200, height: 630, alt: site.h1 }],
    },
    twitter: { card: "summary_large_image", title: site.h1, description: site.seoOmschrijving, images: ["/og.png"] },
    formatDetection: { telephone: false },
  };
}

// De balk bovenaan is indigo, zoals op react2u.nl; de browser kleurt mee.
export const viewport: Viewport = { themeColor: "#322E83" };

export default async function LosseSiteLayout({ params, children }: Props & { children: React.ReactNode }) {
  const site = siteVoorSlug((await params).site);
  if (!site) notFound();
  const [contact, certificaten] = await Promise.all([
    getSetting<ContactInfo>("contact").catch(() => null).then((c) => c || CONTACT_FALLBACK),
    getSetting<unknown>("certificates").catch(() => null).then(normalizeCertificates),
  ]);
  const c = { ...CONTACT_FALLBACK, ...contact };
  const volledig = { ...c, phoneDisplay: telefoonInTaal(c.phoneDisplay, "nl") };
  const stijl = { "--ls-kleur": site.kleur, "--ls-diep": site.diep, "--ls-tint": site.tint, "--ls-licht": site.licht } as React.CSSProperties;
  return (
    <RootHtml taal="nl">
      <div className={`ls ${kopLetter.variable} flex min-h-screen flex-col bg-white text-[var(--ls-tekst)]`} style={stijl} data-site={site.slug}>
        <a href="#inhoud" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-5 focus:py-3 focus:font-bold focus:text-[var(--ls-inkt)] focus:shadow-lg">
          Naar de inhoud
        </a>
        <SiteKop site={site} />
        <main id="inhoud" className="flex-1">{children}</main>
        <SiteVoet site={site} contact={volledig} certificaten={certificaten} />
      </div>
      <VisitTracker voorvoegsel={intern(site.slug)} consent={false} />
      <KlikTracker voorvoegsel={intern(site.slug)} consent={false} />
    </RootHtml>
  );
}
