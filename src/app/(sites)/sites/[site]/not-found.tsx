import Link from "next/link";
import { LuArrowRight } from "react-icons/lu";
import { BREEDTE } from "@/components/losse-sites/SiteChrome";

/**
 * Niet gevonden op een losse site. `data-niet-gevonden` laat VisitTracker het
 * bezoek als 404 melden, zodat een kapotte link in Bezoek opvalt.
 */
export default function NietGevonden() {
  return (
    <section data-niet-gevonden className="bg-white">
      <div className={`${BREEDTE} pb-20 pt-6 md:pb-28 md:pt-10`}>
        <div className="relative isolate flex flex-col items-start gap-5 overflow-hidden rounded-[28px] px-6 py-12 md:rounded-[36px] md:px-14 md:py-16" style={{ background: "var(--ls-tint)" }}>
          <span aria-hidden className="absolute -right-28 -top-28 -z-10 h-[220px] w-[220px] rounded-full opacity-[.12] md:-right-24 md:-top-24 md:h-[360px] md:w-[360px]" style={{ background: "var(--ls-kleur)" }} />
          <span aria-hidden className="ls-getal text-[88px] md:text-[128px]" style={{ color: "var(--ls-kleur)" }}>404</span>
          <h1 className="ls-kop m-0 max-w-[760px] text-balance text-[34px] leading-[1.08] md:text-[50px] md:leading-[1.05]" style={{ color: "var(--ls-inkt)" }}>Deze pagina bestaat niet, het hulpmiddel wel</h1>
          <p className="m-0 max-w-[560px] text-[17.5px] leading-[1.6]" style={{ color: "var(--ls-tekst)" }}>Misschien is de link oud of zit er een typfout in. Op de voorpagina staat alles wat deze site doet.</p>
          <Link href="/" className="ls-knop ls-knop-roze mt-2">Naar de voorpagina<LuArrowRight size={18} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}
