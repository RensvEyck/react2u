import { LOSSE_SITES } from "@/lib/losseSites";

/** Voor de bestanden van een losse site: één keer per site gebouwd, daarna statisch. */
export function generateStaticParams() {
  return LOSSE_SITES.map((s) => ({ site: s.slug }));
}

export type SiteParams = { params: Promise<{ site: string }> };
