import type { Metadata } from "next";
import { getZichtbareVacatures } from "@/lib/voorbeeld";
import { getBezetteFuncties } from "@/lib/content";
import { WerkenBijPagina } from "@/components/blocks/WerkenBij";
import { hreflangVoor } from "@/lib/taal";
import { woordenboek } from "@/lib/woordenboek";
import { openGraphVoor } from "@/lib/og";

export const revalidate = 86400;

const t = woordenboek("en").vacatures.seo;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.titel,
    description: t.omschrijving,
    alternates: { canonical: "/en/jobs", languages: hreflangVoor("/vacatures") ?? undefined },
    openGraph: await openGraphVoor({ pad: "/en/jobs", taal: "en" }),
  };
}

/** Working at React2u: dezelfde pagina als /vacatures, met de teksten uit het Engelse woordenboek. */
export default async function JobsPage() {
  const [vacancies, bezet] = await Promise.all([getZichtbareVacatures(), getBezetteFuncties()]);
  return <WerkenBijPagina vacatures={vacancies} bezet={bezet} taal="en" />;
}
