import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BREEDTE } from "@/components/losse-sites/SiteChrome";
import { CONTACT_FALLBACK, getSetting, type ContactInfo } from "@/lib/content";
import { DOCUMENTEN } from "@/lib/documenten";
import { REACT2U, siteVoorSlug } from "@/lib/losseSites";
import { telefoonInTaal } from "@/lib/taal";

export const revalidate = 86400;

type Props = { params: Promise<{ site: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = siteVoorSlug((await params).site);
  if (!site) return {};
  return { title: "Privacy", description: `Wat ${site.host} wel en niet bewaart.`, alternates: { canonical: "/privacy" } };
}

/**
 * De privacyverklaring van een losse site: kort, want er gebeurt weinig. Het
 * hulpmiddel rekent in de browser; alleen wat iemand zelf in het formulier zet
 * (met de uitkomst erbij als hij dat aanvinkt), komt bij React2u. Op
 * poortwachterwijzer.nl en arbodienstoverstappen.nl kan de bezoeker ook een
 * herinnering per mail aanzetten; dan bewaren we het adres en de datum. De
 * volledige verklaring is de pdf van React2u.
 */
export default async function Privacy({ params }: Props) {
  const site = siteVoorSlug((await params).site);
  if (!site) notFound();
  const contact = { ...CONTACT_FALLBACK, ...((await getSetting<ContactInfo>("contact").catch(() => null)) || {}) };
  // Alleen deze twee sites bewaren iets, en alleen als de bezoeker de herinnering aanzet (migratie 0074).
  const herinnering = {
    poortwachterwijzer: { wat: "de eerste ziektedag die je invulde", einde: "Na de laatste termijn verdwijnt het vanzelf." },
    arbodienstoverstappen: { wat: "de einddatum en de opzegtermijn van je contract", einde: "Na de opzegdatum verdwijnt het vanzelf." },
  }[site.slug as string] ?? null;
  const blokken: { kop: string; tekst: string }[] = [
    {
      kop: "Wie we zijn",
      tekst: `${site.host} is een gratis hulpmiddel van React2u II B.V., gecertificeerde arbodienst, ${contact.addressLine1}, ${contact.addressLine2}, KvK ${contact.kvk}. React2u is verantwoordelijk voor wat er met je gegevens gebeurt.`,
    },
    {
      kop: "Het hulpmiddel rekent in je browser",
      tekst: `Wat je in het hulpmiddel invult, blijft in je browser. Het gaat niet naar ons en we bewaren het niet. Sluit je de pagina, dan is het weg. ${herinnering ? "Er zijn twee uitzonderingen, en die kies je allebei zelf: je uitkomst meesturen met het formulier, en de herinnering per mail." : "Er is één uitzondering, en die kies je zelf: je uitkomst meesturen met het formulier."}`,
    },
    {
      kop: "Het formulier",
      tekst: "Vul je het formulier in, dan krijgen wij je naam, je e-mailadres, en wat je verder invult. Vink je \"Stuur mijn uitkomst mee\" aan, dan gaat ook de korte samenvatting mee die daar staat; zonder vinkje niet. We gebruiken dat alleen om je te antwoorden en bewaren het niet langer dan nodig. Zet geen medische gegevens of namen van medewerkers in je bericht.",
    },
    ...(herinnering
      ? [{
          kop: "De herinnering per mail",
          tekst: `Zet je de herinnering aan, dan bewaren we je e-mailadres en ${herinnering.wat}. Geen naam, geen bedrijf en niets over een medewerker. Je bevestigt eerst via een mail; zonder die klik verdwijnt je adres na een week. We gebruiken het adres alleen voor deze herinneringen. In elke mail staat ook hoe React2u bij die stap kan helpen, en een link om te stoppen: dan halen we je adres meteen weg. ${herinnering.einde} De mails versturen we via onze maildienst, Resend.`,
        }]
      : []),
    {
      kop: "Geen cookies, wel een telling",
      tekst: "Deze site zet geen cookies en gebruikt geen advertentie- of volgsoftware. We tellen wel welke pagina's bezocht worden en of iemand op ons telefoonnummer of mailadres klikt, zonder je IP-adres te bewaren en zonder je bedrijf te herkennen. Om zo'n klik één keer te tellen, onthoudt je browser hem tot je de pagina sluit.",
    },
    {
      kop: "Je rechten",
      tekst: `Je mag altijd vragen welke gegevens we van je hebben, en ze laten aanpassen of verwijderen. Mail ${contact.email} of bel ${telefoonInTaal(contact.phoneDisplay, "nl")}.`,
    },
  ];
  return (
    <>
      <section aria-labelledby="privacy-kop" className="bg-white">
        <div className={`${BREEDTE} pt-6 md:pt-10`}>
          <div className="relative isolate flex flex-col gap-4 overflow-hidden rounded-[28px] px-6 py-12 md:rounded-[36px] md:px-14 md:py-16" style={{ background: "var(--ls-tint)" }}>
            <span aria-hidden className="absolute -right-28 -top-28 -z-10 h-[220px] w-[220px] rounded-full opacity-[.12] md:-right-24 md:-top-24 md:h-[360px] md:w-[360px]" style={{ background: "var(--ls-kleur)" }} />
            <span className="ls-label">Privacy</span>
            <h1 id="privacy-kop" className="ls-kop m-0 max-w-[760px] break-words text-[34px] leading-[1.08] md:text-[50px] md:leading-[1.05]" style={{ color: "var(--ls-inkt)" }}>Wat {site.host} bewaart</h1>
            <p className="m-0 max-w-[580px] text-[17.5px] leading-[1.6] md:text-[19px]" style={{ color: "var(--ls-tekst)" }}>Kort gezegd: bijna niets, en alleen wat je zelf kiest. Dit is wat er met je gegevens gebeurt.</p>
          </div>
        </div>
      </section>
      <section className={`${BREEDTE} py-14 md:py-20`}>
        <div className="flex max-w-[1040px] flex-col">
          {blokken.map((b, i) => (
            <article key={b.kop} className={`grid gap-2 py-7 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-12 lg:py-9 ${i ? "border-t" : "pt-0 lg:pt-0"}`} style={{ borderColor: "var(--ls-lijn)" }}>
              <h2 className="ls-kop m-0 text-[22px] leading-[1.2] md:text-[24px]" style={{ color: "var(--ls-inkt)" }}>{b.kop}</h2>
              <p className="m-0 max-w-[640px] text-[16.5px] leading-[1.7]">{b.tekst}</p>
            </article>
          ))}
          <p className="m-0 border-t pt-7 text-[16px] leading-[1.7] lg:pl-[348px] lg:pt-9" style={{ borderColor: "var(--ls-lijn)" }}>
            De volledige privacyverklaring van React2u staat in{" "}
            <a href={`${REACT2U}${DOCUMENTEN.privacyverklaring}`} className="font-semibold underline underline-offset-4" style={{ color: "var(--ls-kleur)" }}>deze pdf</a>.
          </p>
        </div>
      </section>
    </>
  );
}
