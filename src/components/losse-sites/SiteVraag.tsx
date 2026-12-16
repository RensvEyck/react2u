"use client";
import Link from "next/link";
import { useActionState, useId, useMemo, useState, useSyncExternalStore } from "react";
import { LuCheck } from "react-icons/lu";
import { submitSiteVraag, type FormState } from "@/app/(site)/actions";
import { metHerkomst } from "@/components/site/BronOnthouden";
import HerkomstSelect from "@/components/site/HerkomstSelect";
import type { LosseSite } from "@/lib/losseSites";
import { parseDatum } from "@/lib/poortwachter";
import { siteUitkomst, uitkomstTekst, type SiteUitkomst } from "@/lib/siteUitkomst";
import { VRAAG_ONDERWERPEN } from "@/lib/verzuimvragen";
import { geenAbonnement, useSiteStaat, useZiektedag, vandaagLokaal } from "./SiteStaat";

const VELD = "ls-veld";

/**
 * Wat de bezoeker in het hulpmiddel van deze site invulde, als een paar regels
 * (lib/siteUitkomst.ts); null zolang er niets staat. Leest dezelfde staat als
 * het hulpmiddel zelf, dus het formulier loopt mee terwijl je invult.
 */
function useUitkomst(site: LosseSite): SiteUitkomst | null {
  const s = useSiteStaat();
  const [ziektedag] = useZiektedag();
  const vandaagIso = useSyncExternalStore(geenAbonnement, vandaagLokaal, () => null);
  return useMemo(() => {
    const vandaag = parseDatum(vandaagIso);
    if (!vandaag) return null;
    return siteUitkomst(site.slug, {
      checkAntwoorden: s.checkAntwoorden, week: s.week, ziektedag, zoek: s.zoek,
      onderwerp: VRAAG_ONDERWERPEN.find((o) => o.slug === s.onderwerp)?.naam ?? null,
      vergelijk: s.vergelijk, namen: s.namen, werknemers: s.werknemers, einde: s.einde, termijn: s.termijn, anders: s.anders,
    }, vandaag);
  }, [site.slug, vandaagIso, ziektedag, s.checkAntwoorden, s.week, s.zoek, s.onderwerp, s.vergelijk, s.namen, s.werknemers, s.einde, s.termijn, s.anders]);
}

/**
 * Het formulier onderaan een losse site. Op verzuimvragen.nl is de vraag
 * verplicht ("Stel je verzuimvraag"); op de andere vier is het "Vraag een
 * casemanager" en mag de vraag leeg blijven. De actie (submitSiteVraag) zet
 * het domein als bron, zodat Bezoek per site telt.
 *
 * Heeft de bezoeker het hulpmiddel ingevuld, dan staat de uitkomst erboven met
 * een vinkje "Stuur mijn uitkomst mee". Het vinkje staat uit: de sites
 * beloven dat antwoorden in de browser blijven, dus meesturen is een keuze.
 * Wat er meegaat, staat er letterlijk onder.
 */
export default function SiteVraag({ site }: { site: LosseSite }) {
  const [state, action, bezig] = useActionState<FormState, FormData>((prev, fd) => submitSiteVraag(prev, metHerkomst(fd)), null);
  const id = useId();
  const isVraag = site.slug === "verzuimvragen";
  const uitkomst = useUitkomst(site);
  const [mee, setMee] = useState(false);
  const gaatMee = mee && uitkomst !== null;

  if (state?.ok) {
    return (
      <div role="status" className="flex flex-col items-start gap-4 py-6">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full" style={{ background: site.tint, color: site.kleur }}>
          <LuCheck size={26} strokeWidth={2.6} aria-hidden />
        </span>
        <h3 className="ls-kop m-0 text-[26px] leading-[1.15]" style={{ color: "var(--ls-inkt)" }}>{isVraag ? "Je vraag is binnen" : "Je bericht is binnen"}</h3>
        <p className="m-0 text-[16px] leading-[1.65]" style={{ color: "var(--ls-tekst)" }}>
          Een casemanager van React2u reageert binnen één werkdag, per mail of telefoon. Op werkdagen, van maandag tot en met vrijdag.
          {gaatMee && " Je uitkomst is meegestuurd, dus je hoeft niets opnieuw uit te leggen."}
        </p>
      </div>
    );
  }

  const label = "text-[14.5px] font-semibold";
  const uitkomstBlok = uitkomst && (
        <div className="rounded-[18px] p-4 md:p-5" style={{ background: "var(--ls-vlak)" }}>
          <label className="relative flex cursor-pointer items-start gap-3.5">
            <input type="checkbox" checked={mee} onChange={(e) => setMee(e.target.checked)} aria-describedby={`${id}-uitkomst`} className="ls-vink-veld peer absolute left-0 top-0 h-[26px] w-[26px] cursor-pointer opacity-0" />
            <span aria-hidden className="ls-vink mt-px grid h-[26px] w-[26px] shrink-0 place-items-center rounded-[8px]" style={mee ? { background: site.kleur, boxShadow: "none", color: "#ffffff" } : undefined}>
              <LuCheck size={17} strokeWidth={3.2} />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[16px] font-bold leading-[1.35]" style={{ color: "var(--ls-inkt)" }}>Stuur mijn uitkomst mee</span>
              <span className="text-[14.5px] leading-[1.5]" style={{ color: "var(--ls-tekst)" }}>Dan heeft de casemanager dit al voor zich, en niets anders:</span>
            </span>
          </label>
          <div id={`${id}-uitkomst`} className="mt-3.5 flex flex-col gap-1 border-t pt-3.5 text-[14.5px] leading-[1.5] md:ml-[40px]" style={{ borderColor: "rgba(50,46,131,.12)", color: "var(--ls-tekst)" }}>
            <span className="font-semibold" style={{ color: "var(--ls-inkt)" }}>{uitkomst.kop}</span>
            {uitkomst.regels.map((r) => <span key={r}>{r}</span>)}
          </div>
          {gaatMee && <input type="hidden" name="uitkomst" value={uitkomstTekst(uitkomst)} />}
        </div>
  );
  return (
    <form action={action} className="flex flex-col gap-5" noValidate={false}>
      <input type="hidden" name="site" value={site.slug} />
      {/* Honeypot: mensen zien dit veld niet, bots vullen het in. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      {!isVraag && uitkomstBlok}

      {isVraag && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-vraag`} className={label} style={{ color: "var(--ls-inkt)" }}>Je vraag</label>
          <textarea id={`${id}-vraag`} name="message" required rows={5} maxLength={4000}
            placeholder="Bijvoorbeeld: mijn medewerker is zes weken ziek en de bedrijfsarts heeft nog geen probleemanalyse gemaakt. Wat nu?"
            className={`${VELD} !h-auto py-3.5 leading-[1.55]`} />
          <span className="text-[13.5px]" style={{ color: "var(--ls-grijs)" }}>Geen namen of medische gegevens nodig.</span>
        </div>
      )}

      {isVraag && uitkomstBlok}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-naam`} className={label} style={{ color: "var(--ls-inkt)" }}>Naam</label>
          <input id={`${id}-naam`} name="name" required autoComplete="name" maxLength={120} className={VELD} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-bedrijf`} className={label} style={{ color: "var(--ls-inkt)" }}>Bedrijf <span className="font-normal" style={{ color: "var(--ls-grijs)" }}>(optioneel)</span></label>
          <input id={`${id}-bedrijf`} name="company" autoComplete="organization" maxLength={120} className={VELD} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-mail`} className={label} style={{ color: "var(--ls-inkt)" }}>E-mailadres</label>
          <input id={`${id}-mail`} name="email" type="email" required autoComplete="email" maxLength={200} className={VELD} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-tel`} className={label} style={{ color: "var(--ls-inkt)" }}>Telefoon <span className="font-normal" style={{ color: "var(--ls-grijs)" }}>(optioneel)</span></label>
          <input id={`${id}-tel`} name="phone" type="tel" autoComplete="tel" maxLength={40} className={VELD} />
        </div>
      </div>

      {!isVraag && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-vraag`} className={label} style={{ color: "var(--ls-inkt)" }}>Waar kunnen we mee helpen? <span className="font-normal" style={{ color: "var(--ls-grijs)" }}>(optioneel)</span></label>
          <textarea id={`${id}-vraag`} name="message" rows={4} maxLength={4000} className={`${VELD} !h-auto py-3.5 leading-[1.55]`} />
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-herkomst`} className={label} style={{ color: "var(--ls-inkt)" }}>Hoe kwam je hier?</label>
        <HerkomstSelect id={`${id}-herkomst`} className={`${VELD} cursor-pointer appearance-none`} kleur={site.kleur} />
      </div>

      {state?.error && <p role="alert" className="m-0 rounded-[12px] px-4 py-3 text-[15px] font-bold" style={{ background: "#FDECEC", color: "#9F1B1B" }}>{state.error}</p>}

      <div className="flex flex-col gap-3">
        <button type="submit" disabled={bezig} className="ls-knop ls-knop-roze !h-[58px] w-full !text-[16.5px] disabled:opacity-60">
          {bezig ? "Bezig met versturen…" : site.meekijken.knop}
        </button>
        <p className="m-0 text-[13.5px] leading-[1.55]" style={{ color: "var(--ls-grijs)" }}>
          We gebruiken je gegevens alleen om te antwoorden. Lees <Link href="/privacy" className="font-bold underline underline-offset-4">wat we bewaren</Link>.
        </p>
      </div>
    </form>
  );
}
