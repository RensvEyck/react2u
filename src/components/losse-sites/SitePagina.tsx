import Beeld from "@/components/site/Beeld";
import { LuArrowDown, LuArrowUpRight, LuCheck, LuPlus } from "react-icons/lu";
import type { ContactInfo } from "@/lib/contact";
import { jsonLd } from "@/lib/jsonld";
import { agendaHulp, REACT2U, siteUrl, type LosseSite } from "@/lib/losseSites";
import type { Verzuimvraag } from "@/lib/verzuimvragen";
import CheckKaart from "./CheckKaart";
import DossierLijst from "./DossierLijst";
import { OverstapKaart } from "./Overstap";
import OverstapPlanner from "./OverstapPlanner";
import { PoortwachterKaart, TermijnLijst } from "./Poortwachter";
import { BREEDTE } from "./SiteChrome";
import { SiteStaatProvider } from "./SiteStaat";
import SiteVraag from "./SiteVraag";
import { VergelijkKaart } from "./Vergelijk";
import Vergelijker from "./Vergelijker";
import Vragenlijst, { ZoekKaart } from "./Vragenlijst";

/*
 * De voorpagina van een losse site, in de vormtaal van react2u.nl (Rens,
 * 14 december 2026: "ga door op deze stijl en verwijs ook naar React2u"),
 * maar rustig (15 december: "veel te druk", "header heel rommelig en druk").
 * Per scherm één ding: eerst de kop (het vlak in de kleur van de site over een
 * foto, met de vraag en één knop), dan het hulpmiddel op wit, dan de uitleg en
 * de vragen op één lila vlak, dan het contactblok met het formulier. Geen
 * overlap, geen labels in kapitalen, geen tegels in vijf kleuren: de andere
 * vier sites staan in de voet.
 * Wat per site verschilt komt uit lib/losseSites.ts.
 */

/** Lange woorden in de kop breken op een plek die leest ("poortwachter-termijn", niet "poortwach-tertermijn"). */
const AFBREKEN: Record<string, string> = { poortwachtertermijn: "poortwachter\u00ADtermijn" };
const afgebroken = (tekst: string) => tekst.replace(/\p{L}+/gu, (w) => AFBREKEN[w] ?? w);

const H2 = "ls-kop m-0 text-balance text-[30px] leading-[1.1] md:text-[40px] md:leading-[1.08]";

/** Waar de mensen op de foto in de kop staan, zodat het kleurvlak er niet overheen valt. */
const FOTO_STAND = "78% 45%";

function Kaart({ site, vragen, hulp }: { site: LosseSite; vragen: Verzuimvraag[]; hulp: string }) {
  switch (site.slug) {
    case "loonsanctiecheck": return <CheckKaart gids={`${REACT2U}/loonsanctie`} />;
    case "poortwachterwijzer": return <PoortwachterKaart />;
    case "verzuimvragen": return <ZoekKaart vragen={vragen} />;
    case "arbodienstvergelijken": return <VergelijkKaart />;
    case "arbodienstoverstappen": return <OverstapKaart site={siteUrl(site)} hulp={hulp} />;
  }
}

/**
 * Het hulpmiddel voluit, onder het werkblad: op elke site dezelfde inleiding
 * (kop en één alinea), daaronder wat de site eigen heeft: de twaalf stukken,
 * de termijnen, alle vragen, de vergelijker of de overstap met opzegbrief.
 */
function Voluit({ site, vragen, hulp }: { site: LosseSite; vragen: Verzuimvraag[]; hulp: string }) {
  const anker = { loonsanctiecheck: "stukken", poortwachterwijzer: "termijnen", verzuimvragen: "vragen", arbodienstvergelijken: "vergelijker", arbodienstoverstappen: undefined }[site.slug];
  return (
    <section id={anker} aria-labelledby="voluit-kop" className="scroll-mt-4 bg-white">
      <div className={`${BREEDTE} flex flex-col gap-10 border-t pb-16 pt-14 md:pb-24 md:pt-20`} style={{ borderColor: "var(--ls-lijn)" }}>
        <div className="flex max-w-[760px] flex-col gap-4">
          <h2 id="voluit-kop" className={H2} style={{ color: "var(--ls-inkt)" }}>{site.hulpmiddel.titel}</h2>
          <p className="m-0 text-[17px] leading-[1.65]">{site.hulpmiddel.tekst}</p>
        </div>
        {site.slug === "loonsanctiecheck" && <DossierLijst />}
        {site.slug === "poortwachterwijzer" && <TermijnLijst gids={`${REACT2U}/wet-verbetering-poortwachter`} />}
        {site.slug === "verzuimvragen" && <Vragenlijst vragen={vragen} />}
        {site.slug === "arbodienstvergelijken" && <Vergelijker />}
        {site.slug === "arbodienstoverstappen" && <OverstapPlanner site={siteUrl(site)} hulp={hulp} />}
      </div>
    </section>
  );
}

function structuur(site: LosseSite) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl(site)}/#website`,
        url: siteUrl(site),
        name: site.host,
        description: site.seoOmschrijving,
        inLanguage: "nl-NL",
        publisher: { "@id": "https://react2u.nl/#organization" },
      },
      {
        "@type": "Organization",
        "@id": "https://react2u.nl/#organization",
        name: "React2u",
        legalName: "React2u II B.V.",
        url: "https://react2u.nl",
      },
      {
        "@type": "WebApplication",
        name: `${site.woord.join("")}.nl`,
        url: siteUrl(site),
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
        publisher: { "@id": "https://react2u.nl/#organization" },
      },
      {
        "@type": "FAQPage",
        mainEntity: site.vragen.map((v) => ({ "@type": "Question", name: v.vraag, acceptedAnswer: { "@type": "Answer", text: v.antwoord } })),
      },
    ],
  };
}

/**
 * De kop: het vlak in de kleur van de site met de grote ronde hoek, over een
 * foto, zoals op react2u.nl. Alleen de vraag, één alinea en één knop.
 */
function Held({ site }: { site: LosseSite }) {
  return (
    <section aria-labelledby="kop" className="bg-white ls-niet-printen md:px-3">
      <div className="relative isolate overflow-hidden md:rounded-[28px]">
        <div className="relative h-[190px] sm:h-[280px] md:absolute md:inset-y-0 md:left-[44%] md:right-0 md:h-auto">
          <Beeld src={site.foto.src} alt={site.foto.alt} fill priority fetchPriority="high" sizes="(min-width: 768px) 56vw, 100vw" className="object-cover" style={{ objectPosition: FOTO_STAND }} />
        </div>
        <div className="ls-vlak-kleur relative -mt-7 rounded-tr-[88px] px-5 pb-12 pt-11 text-white sm:rounded-tr-[140px] md:mt-0 md:flex md:min-h-[560px] md:w-[66%] md:flex-col md:justify-center md:rounded-tr-[200px] md:px-0 md:py-16 lg:min-h-[548px] lg:w-[60%] lg:rounded-tr-[260px] lg:py-20 xl:w-[58%]" style={{ background: site.kleur }}>
          <div className="md:pl-[max(28px,calc((100vw-1200px)/2+28px))] md:pr-16 lg:pr-24">
            <h1 id="kop" className={`ls-kop m-0 max-w-[620px] text-balance break-words text-[33px] leading-[1.08] [hyphens:manual] md:text-[40px] xl:text-[46px]`} style={{ color: "#ffffff" }}>
              {afgebroken(site.h1)}
            </h1>
            <p className="m-0 mt-5 max-w-[540px] text-[16.5px] leading-[1.6] text-white/90 md:mt-6 md:text-[18px]">{site.intro}</p>
            <a href="#hulpmiddel" className="ls-knop ls-knop-wit mt-8 md:mt-9">Begin hier<LuArrowDown size={17} aria-hidden /></a>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function SitePagina({ site, contact, vragen = [] }: { site: LosseSite; contact: ContactInfo; vragen?: Verzuimvraag[] }) {
  // De slotzin in elke agenda-afspraak: het nummer van React2u, op de dag dat de termijn speelt.
  const hulp = agendaHulp(contact.phoneDisplay);
  return (
    <SiteStaatProvider>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuur(site)) }} />

      {/* Alleen op papier: de kop in het klein, met van wie de site is. De foto en de knoppen blijven op het scherm. */}
      <div className={`${BREEDTE} hidden pt-2 print:block`}>
        <div className="flex items-baseline justify-between gap-6 border-b-2 pb-3" style={{ borderColor: "var(--ls-inkt)" }}>
          <span className="ls-kop text-[19px] leading-none" style={{ color: "var(--ls-inkt)" }}>{site.host}</span>
          <span className="text-right text-[12.5px] leading-[1.4]" style={{ color: "var(--ls-tekst)" }}>Een gratis hulpmiddel van React2u, gecertificeerde arbodienst</span>
        </div>
      </div>

      <Held site={site} />

      {/* Het hulpmiddel, op wit onder de kop. */}
      <section aria-labelledby="hulpmiddel-kop" className={`bg-white ${site.slug === "arbodienstvergelijken" ? "ls-niet-printen" : ""}`}>
        <div className={`${BREEDTE} pb-16 pt-10 md:pb-24 md:pt-16`}>
          {/* De kop van dit deel, voor schermlezers en de opbouw van de pagina; wat in het hulpmiddel staat, zit een niveau lager (h3). */}
          <h2 id="hulpmiddel-kop" className="sr-only">{site.hulpmiddel.kop}</h2>
          <div id="hulpmiddel" className="scroll-mt-6">
            <Kaart site={site} vragen={vragen} hulp={hulp} />
          </div>
          <ul className="m-0 mt-6 flex list-none flex-col gap-2 p-0 ls-niet-printen md:mt-7 md:flex-row md:flex-wrap md:justify-center md:gap-x-9">
            {site.belofte.map((b) => (
              <li key={b} className="flex items-center gap-2 text-[14.5px]" style={{ color: "var(--ls-grijs)" }}>
                <LuCheck aria-hidden size={15} strokeWidth={2.6} className="shrink-0" />{b}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Voluit site={site} vragen={vragen} hulp={hulp} />

      {/* Alleen op papier: wie er meekijkt, onder wat de bezoeker afdrukt. */}
      <div className={`${BREEDTE} hidden break-inside-avoid pb-2 print:block`}>
        <div className="flex flex-col gap-1.5 border-t-2 pt-4 text-[13.5px] leading-[1.55]" style={{ borderColor: "var(--ls-inkt)", color: "var(--ls-tekst)" }}>
          <p className="m-0">
            <strong className="text-[15px]" style={{ color: "var(--ls-inkt)" }}>Hulp bij deze stap?</strong>{" "}
            Bel React2u, <strong style={{ color: "var(--ls-inkt)" }}>{contact.phoneDisplay}</strong> (maandag tot en met vrijdag, 9 tot 17 uur) of mail {contact.email}. Een casemanager kijkt vrijblijvend met je mee.
          </p>
          {site.slug === "arbodienstvergelijken" && <p className="m-0">De antwoorden en tarieven in de kolom React2u komen van React2u zelf. Over andere arbodiensten zeggen we niets; die kolommen vul je zelf in.</p>}
          <p className="m-0 text-[12.5px]">Afgedrukt van {site.host}, een gratis hulpmiddel van React2u, gecertificeerde arbodienst. react2u.nl</p>
        </div>
      </div>

      {/* Goed om te weten: de uitleg als tekst op het lila vlak, daaronder de vragen. Eén hoofdstuk, geen kaartjes, en overal dezelfde twee kolommen: links de kop, rechts de tekst. */}
      <section aria-labelledby="uitleg-kop" className="ls-lila ls-niet-printen">
        <div className={`${BREEDTE} flex flex-col py-16 md:py-24`}>
          <h2 id="uitleg-kop" className={H2} style={{ color: "var(--ls-inkt)" }}>Goed om te weten</h2>
          <div className="mt-8 flex flex-col gap-9 md:mt-12 lg:gap-11">
            {site.uitleg.map((u) => (
              <article key={u.kop} className="grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
                <h3 className="ls-kop m-0 text-balance text-[21px] leading-[1.25] md:text-[22px]" style={{ color: "var(--ls-inkt)" }}>{u.kop}</h3>
                <p className="m-0 max-w-[680px] text-[16.5px] leading-[1.7]">{u.tekst}</p>
              </article>
            ))}
          </div>

          <div id="veelgesteld" className="mt-14 grid gap-8 border-t pt-14 md:mt-20 md:pt-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16" style={{ borderColor: "#DDD9EE" }}>
            <div className="flex flex-col gap-9 lg:sticky lg:top-10 lg:self-start">
              <div className="flex flex-col gap-3">
                <h2 id="vragen-kop" className="ls-kop m-0 text-[26px] leading-[1.15] md:text-[30px]" style={{ color: "var(--ls-inkt)" }}>Wat werkgevers vaak vragen</h2>
                <p className="m-0 text-[16px] leading-[1.6]">Staat je vraag er niet bij? Bel <a href={`tel:${contact.phone}`} className="whitespace-nowrap font-bold underline-offset-4 hover:underline" style={{ color: "var(--ls-inkt)" }}>{contact.phoneDisplay}</a> of <a href="#vraag" className="font-bold underline underline-offset-4" style={{ color: "var(--ls-inkt)" }}>stel hem hier</a>.</p>
              </div>
              <nav aria-labelledby="lees-kop" className="flex flex-col gap-3">
                <h3 id="lees-kop" className="m-0 text-[15px] font-bold" style={{ color: "var(--ls-inkt)" }}>Verder lezen op react2u.nl</h3>
                <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                  {site.react2u.lees.map((l) => (
                    <li key={l.pad}>
                      <a href={`${REACT2U}${l.pad}`} className="text-[15.5px] leading-[1.45] underline decoration-[#C9C4E3] underline-offset-4 hover:decoration-[var(--ls-inkt)]" style={{ color: "var(--ls-inkt)" }}>{l.label}</a>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
            <div className="flex flex-col border-t" style={{ borderColor: "#DDD9EE" }}>
              {site.vragen.map((v) => (
                <details key={v.vraag} className="ls-faq border-b" style={{ borderColor: "#DDD9EE" }}>
                  <summary className="flex cursor-pointer items-center justify-between gap-6 py-5 md:py-6">
                    <span className="text-[16.5px] font-bold leading-[1.4] md:text-[17.5px]" style={{ color: "var(--ls-inkt)" }}>{v.vraag}</span>
                    <span aria-hidden className="ls-faq-plus grid h-8 w-8 shrink-0 place-items-center" style={{ color: "var(--ls-inkt)" }}><LuPlus size={19} strokeWidth={2.2} /></span>
                  </summary>
                  <p className="m-0 max-w-[680px] pb-7 pr-14 text-[16px] leading-[1.7]">{v.antwoord}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Het contactblok: wat React2u doet, hoe je ons bereikt en het formulier. Het enige donkere vlak van de pagina. */}
      <section id="vraag" aria-labelledby="vraag-kop" className="scroll-mt-4 bg-white ls-niet-printen">
        <div className={`${BREEDTE} py-16 md:py-24`}>
          <div className="ls-donker grid gap-10 rounded-[28px] px-6 py-10 md:rounded-[36px] md:px-12 md:py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16 lg:px-16 lg:py-[72px]">
            <div className="flex flex-col gap-8">
              <div className="flex flex-col gap-5">
                <h2 id="vraag-kop" className="ls-kop m-0 text-balance text-[30px] leading-[1.1] md:text-[40px] md:leading-[1.08]" style={{ color: "#ffffff" }}>{site.meekijken.kop}</h2>
                <p className="m-0 max-w-[460px] text-[16.5px] leading-[1.65] text-white/85 md:text-[17px]">{site.meekijken.tekst}</p>
              </div>
              <div className="flex flex-col gap-1.5">
                <a href={`tel:${contact.phone}`} className="ls-kop self-start text-[26px] leading-[1.2] underline-offset-4 hover:underline md:text-[30px]">{contact.phoneDisplay}</a>
                <span className="text-[14.5px] text-white/70">Maandag tot en met vrijdag, 9 tot 17 uur</span>
                <a href={`mailto:${contact.email}`} className="mt-2 self-start text-[17px] font-bold underline-offset-4 hover:underline">{contact.email}</a>
              </div>
              <a href={`${REACT2U}${site.react2u.knop.pad}`} className="inline-flex items-center gap-2 self-start text-[15.5px] font-bold underline decoration-white/35 underline-offset-4 hover:decoration-white">
                {site.react2u.knop.label}<LuArrowUpRight size={16} aria-hidden />
              </a>
            </div>
            <div className="self-start rounded-[22px] bg-white p-6 md:p-9" style={{ color: "var(--ls-tekst)" }}>
              <SiteVraag site={site} />
            </div>
          </div>
        </div>
      </section>
    </SiteStaatProvider>
  );
}
