import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getZichtbareVacatures } from "@/lib/voorbeeld";
import { getBezetteFuncties } from "@/lib/content";
import { metOmschrijving, paginaTitel } from "@/lib/seo";
import { openGraphVoor } from "@/lib/og";
import { hreflangVoor } from "@/lib/taal";
import { VAKGEBIEDEN, vakgebiedOpSlug } from "@/lib/vakgebieden";
import { VakgebiedPagina } from "@/components/blocks/WerkenBij";

export const revalidate = 86400;
export const dynamicParams = false;

export function generateStaticParams() {
  return VAKGEBIEDEN.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const g = vakgebiedOpSlug(slug);
  if (!g) return {};
  const pad = `/en/jobs/vakgebied/${slug}`;
  return {
    title: { absolute: paginaTitel(g.en.titel) },
    ...metOmschrijving(g.en.seo),
    alternates: { canonical: pad, languages: hreflangVoor(`/vacatures/vakgebied/${slug}`) ?? undefined },
    openGraph: await openGraphVoor({ pad, taal: "en" }),
  };
}

export default async function VakgebiedPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = vakgebiedOpSlug(slug);
  if (!g) notFound();
  const [vacatures, bezet] = await Promise.all([getZichtbareVacatures(), getBezetteFuncties()]);
  return <VakgebiedPagina g={g} vacatures={vacatures} bezet={bezet} taal="en" />;
}
