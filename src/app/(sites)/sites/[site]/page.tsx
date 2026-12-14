import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SitePagina from "@/components/losse-sites/SitePagina";
import { CONTACT_FALLBACK, getSetting, type ContactInfo } from "@/lib/content";
import { telefoonInTaal } from "@/lib/taal";
import { siteVoorSlug } from "@/lib/losseSites";
import { verzuimvragen } from "@/lib/verzuimvragen";

export const revalidate = 86400;

type Props = { params: Promise<{ site: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = siteVoorSlug((await params).site);
  if (!site) return {};
  return { title: { absolute: site.seoTitel }, alternates: { canonical: "/" } };
}

export default async function LosseSiteHome({ params }: Props) {
  const site = siteVoorSlug((await params).site);
  if (!site) notFound();
  const c = { ...CONTACT_FALLBACK, ...((await getSetting<ContactInfo>("contact").catch(() => null)) || {}) };
  // Het nummer zoals react2u.nl het schrijft: 085 620 58 00.
  const contact = { ...c, phoneDisplay: telefoonInTaal(c.phoneDisplay, "nl") };
  return <SitePagina site={site} contact={contact} vragen={site.slug === "verzuimvragen" ? verzuimvragen() : []} />;
}
