import Link from "next/link";
import { LuArrowUpRight } from "react-icons/lu";
import Beeld from "@/components/site/Beeld";
import Logo from "@/components/site/Logo";
import type { ContactInfo } from "@/lib/contact";
import { DOCUMENTEN } from "@/lib/documenten";
import { keurmerkenVoor } from "@/lib/keurmerken";
import { andereSites, REACT2U, siteUrl, type LosseSite } from "@/lib/losseSites";
import type { Certificate } from "@/lib/nav";
import { Woordmerk } from "./Merk";

export const BREEDTE = "mx-auto w-full max-w-[1200px] px-5 md:px-10";

/** De knop naar het formulier: op verzuimvragen.nl stel je een vraag, op de andere vier vraag je een casemanager. */
export const vraagKnop = (site: LosseSite) => (site.slug === "verzuimvragen" ? "Stel je vraag" : "Vraag een casemanager");

/**
 * De kop: één rustige regel. Links het woordmerk van de site, rechts van wie
 * hij is en één knop naar het formulier. Geen balk erboven en geen tweede
 * kleur (Rens, 15 december 2026: "header heel rommelig en druk").
 */
export function SiteKop({ site }: { site: LosseSite }) {
  return (
    <header className="ls-niet-printen bg-white">
      <div className={`${BREEDTE} flex h-[68px] items-center justify-between gap-4 md:h-[88px]`}>
        <Link href="/" aria-label={`${site.host}, naar de voorpagina`} className="min-w-0 rounded-lg">
          <Woordmerk site={site} />
        </Link>
        <div className="flex shrink-0 items-center gap-7">
          <a href={REACT2U} className="hidden text-[14.5px] underline-offset-4 hover:underline lg:inline" style={{ color: "var(--ls-grijs)" }}>
            een hulpmiddel van <strong className="font-bold" style={{ color: "var(--ls-inkt)" }}>React2u</strong>
          </a>
          <a href="#vraag" className="ls-knop ls-knop-rand !h-[44px] !px-5 !text-[14.5px] md:!h-[48px] md:!px-6 md:!text-[15px]">
            <span className="sm:hidden">Vraag</span>
            <span className="hidden sm:inline">{vraagKnop(site)}</span>
          </a>
        </div>
      </div>
    </header>
  );
}

/** Wat React2u zelf doet, op react2u.nl. */
const VAN_REACT2U: { label: string; pad: string }[] = [
  { label: "Verzuimbegeleiding", pad: "/recover" },
  { label: "Tarieven", pad: "/verzuimabonnementen" },
  { label: "Overstappen", pad: "/werkgevers#starten" },
  { label: "Kennisbank", pad: "/kennis" },
  { label: "Kennismaken", pad: "/kennismaken" },
];

const KOLOMKOP = "ls-kop m-0 text-[15px]";
const LINK = "text-[15px] leading-[1.4] underline-offset-4 hover:underline";

/**
 * De voet: wit, met een dunne lijn erboven. Links van wie de site is, met het
 * logo van React2u (verplicht: naam, adres en KvK van de onderneming), dan de
 * andere vier hulpmiddelen, React2u zelf en contact. De keurmerken staan klein
 * in de onderste regel; ze komen uit Instellingen → Certificaten, net als op
 * react2u.nl (lib/keurmerken.ts).
 */
export function SiteVoet({ site, contact, certificaten }: { site: LosseSite; contact: ContactInfo; certificaten: Certificate[] }) {
  const jaar = new Date().getFullYear();
  const keurmerken = keurmerkenVoor(certificaten);
  return (
    <footer className="ls-niet-printen border-t bg-white" style={{ borderColor: "var(--ls-lijn)" }}>
      <div className={`${BREEDTE} flex flex-col gap-12 pb-10 pt-14 md:gap-16 md:pt-20`}>
        <div className="grid gap-10 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,.8fr)_minmax(0,.9fr)] xl:gap-12">
          <div className="flex max-w-[400px] flex-col gap-5 md:col-span-3 xl:col-span-1">
            <a href={REACT2U} aria-label="React2u, naar react2u.nl" className="self-start rounded-lg"><Logo title="" className="h-[44px] w-auto" /></a>
            <p className="m-0 text-[15px] leading-[1.65]">
              {site.host} is een gratis hulpmiddel van React2u, gecertificeerde arbodienst in Eindhoven. De casemanagers die het maakten, begeleiden elke dag werkgevers met zieke medewerkers.
            </p>
            <a href={REACT2U} className="inline-flex items-center gap-1.5 self-start text-[15px] font-bold underline-offset-4 hover:underline" style={{ color: "var(--ls-inkt)" }}>
              Naar react2u.nl<LuArrowUpRight size={16} aria-hidden />
            </a>
          </div>
          <nav aria-label="Meer hulpmiddelen" className="flex flex-col gap-4">
            <h2 className={KOLOMKOP} style={{ color: "var(--ls-inkt)" }}>Meer gratis hulpmiddelen</h2>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {andereSites(site.slug).map((s) => (
                <li key={s.slug} className="flex flex-col">
                  <a href={siteUrl(s)} className={`${LINK} font-bold`} style={{ color: "var(--ls-inkt)" }}>{s.host}</a>
                  <span className="text-[13.5px] leading-[1.45]" style={{ color: "var(--ls-grijs)" }}>{s.kort}</span>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Van React2u" className="flex flex-col gap-4">
            <h2 className={KOLOMKOP} style={{ color: "var(--ls-inkt)" }}>Van React2u</h2>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {VAN_REACT2U.map((l) => (
                <li key={l.pad}><a href={`${REACT2U}${l.pad}`} className={LINK}>{l.label}</a></li>
              ))}
            </ul>
          </nav>
          <div className="flex flex-col gap-4">
            <h2 className={KOLOMKOP} style={{ color: "var(--ls-inkt)" }}>Contact</h2>
            <div className="flex flex-col gap-2.5">
              <a href={`tel:${contact.phone}`} className={`${LINK} font-bold`} style={{ color: "var(--ls-inkt)" }}>{contact.phoneDisplay}</a>
              <a href={`mailto:${contact.email}`} className={`${LINK} font-bold`} style={{ color: "var(--ls-inkt)" }}>{contact.email}</a>
              <p className="m-0 mt-1 text-[14.5px] leading-[1.6]">
                React2u II B.V.<br />{contact.addressLine1}<br />{contact.addressLine2}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-6 border-t pt-7 md:flex-row md:items-center md:justify-between" style={{ borderColor: "var(--ls-lijn)" }}>
          <div className="flex flex-col gap-x-8 gap-y-1 text-[13.5px] md:flex-row md:flex-wrap md:items-center" style={{ color: "var(--ls-grijs)" }}>
            <span>© {jaar} React2u II B.V., KvK {contact.kvk}</span>
            <Link href="/privacy" className="inline-flex min-h-[36px] items-center font-semibold underline-offset-4 hover:underline md:min-h-0" style={{ color: "var(--ls-inkt)" }}>Privacy op {site.host}</Link>
            <a href={`${REACT2U}${DOCUMENTEN.privacyverklaring}`} className="inline-flex min-h-[36px] items-center font-semibold underline-offset-4 hover:underline md:min-h-0" style={{ color: "var(--ls-inkt)" }}>Privacyverklaring React2u (pdf)</a>
          </div>
          {keurmerken.length > 0 && (
            <ul aria-label="Keurmerken van React2u" className="m-0 flex shrink-0 list-none flex-wrap items-center gap-4 p-0">
              {keurmerken.map((k, i) => {
                const tegel = k.src
                  ? <Beeld src={k.src} alt={k.alt} sizes="52px" className="h-[52px] w-[52px] object-contain" />
                  : <span className="text-[12px] font-bold leading-tight" style={{ color: "var(--ls-inkt)" }}>{k.naam}</span>;
                return (
                  <li key={i} className="grid place-items-center">
                    {k.href
                      ? <a href={k.href} target="_blank" rel="noopener noreferrer" className="grid place-items-center rounded-lg" aria-label={k.alt || k.naam}>{tegel}</a>
                      : tegel}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </footer>
  );
}
