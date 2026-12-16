import type { Metadata } from "next";
import { notFound } from "next/navigation";
import HerinneringBeheer from "@/components/losse-sites/HerinneringBeheer";
import { BREEDTE } from "@/components/losse-sites/SiteChrome";
import { CONTACT_FALLBACK, getSetting, type ContactInfo } from "@/lib/content";
import { siteVoorSlug } from "@/lib/losseSites";
import { parseDatum } from "@/lib/poortwachter";
import { komendeMails, watJeKrijgt } from "@/lib/siteHerinnering";
import { bekijk } from "@/lib/siteHerinneringDb";
import { telefoonInTaal } from "@/lib/taal";

// De stand komt bij elk bezoek uit de database: aan, nog te bevestigen, of weg.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ site: string; token: string }>; searchParams: Promise<{ stop?: string }> };

export const metadata: Metadata = { title: "Je herinnering", robots: { index: false, follow: false } };

const kort = (d: Date) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * De pagina achter de link uit een herinneringsmail (migratie 0074): de
 * herinnering aanzetten na de eerste mail, zien wat er nog komt, en stoppen.
 * Aanzetten en stoppen zijn knoppen, geen gevolg van het openen van de link:
 * een mailprogramma dat links vooraf bekijkt, zet zo niets aan of uit.
 */
export default async function HerinneringPagina({ params, searchParams }: Props) {
  const { site: slug, token } = await params;
  const site = siteVoorSlug(slug);
  if (!site) notFound();
  const [stand, contact, { stop }] = await Promise.all([
    bekijk(token),
    getSetting<ContactInfo>("contact").catch(() => null).then((c) => ({ ...CONTACT_FALLBACK, ...(c || {}) })),
    searchParams,
  ]);
  // Een link van een andere site hoort hier niet.
  const h = stand && stand.site === site.slug ? stand : null;
  const vandaag = parseDatum(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" }))!;
  // Zoals de dagelijkse ronde stuurt: wat binnen de week valt, gaat de eerstvolgende ochtend.
  const lijst = h
    ? komendeMails(h, h.verstuurd, vandaag).map(({ moment: m, meteen }) => ({
        sleutel: m.sleutel, titel: m.titel, aard: m.aard, termijn: kort(m.termijn), wanneer: meteen ? "mail de eerstvolgende ochtend" : `mail op ${kort(m.op)}`,
      }))
    : [];

  return (
    <section aria-labelledby="herinnering-kop" className="bg-white">
      <div className={`${BREEDTE} py-10 md:py-16`}>
        <HerinneringBeheer
          token={token}
          begin={h ? (h.bevestigd ? "aan" : "wacht") : "weg"}
          stopEerst={stop === "1"}
          wat={h ? watJeKrijgt(h) : ""}
          lijst={lijst}
          telefoon={telefoonInTaal(contact.phoneDisplay, "nl")}
          tel={contact.phone}
        />
      </div>
    </section>
  );
}
