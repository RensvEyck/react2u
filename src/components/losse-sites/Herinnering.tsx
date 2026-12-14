"use client";
import Link from "next/link";
import { useActionState, useId, useState, useSyncExternalStore } from "react";
import { LuBellRing, LuMailCheck } from "react-icons/lu";
import { zetHerinneringAan, type HerinneringState } from "@/app/(sites)/herinneringActions";
import { datumKortNl, opzegdatum } from "@/lib/overstap";
import { parseDatum } from "@/lib/poortwachter";
import { komendeMails, type HerinneringSite } from "@/lib/siteHerinnering";
import { geenAbonnement, vandaagLokaal } from "./SiteStaat";

/*
 * "Mail me een week voor elke termijn" op poortwachterwijzer.nl en "Mail me
 * een maand en een week voor de opzegdatum" op arbodienstoverstappen.nl
 * (migratie 0074, lib/siteHerinnering.ts). Het enige op deze sites dat iets
 * bewaart: het e-mailadres en de datum, pas na een klik in de eerste mail, en
 * tot de laatste termijn voorbij is. Dat staat er letterlijk onder.
 *
 * Zonder datum in het hulpmiddel is er niets om aan te herinneren; dan zegt
 * het blok wat er eerst moet gebeuren.
 */

const TEKST: Record<HerinneringSite, { kop: string; eerst: string; bewaard: string }> = {
  poortwachterwijzer: {
    kop: "Mail me een week voor elke termijn",
    eerst: "Vul bovenaan eerst de eerste ziektedag in. Dan weten we wanneer elke termijn valt.",
    bewaard: "je e-mailadres en de eerste ziektedag",
  },
  arbodienstoverstappen: {
    kop: "Mail me een maand en een week voor de opzegdatum",
    eerst: "Vul bovenaan eerst de einddatum van je contract in. Dan weten we wanneer je uiterlijk opzegt.",
    bewaard: "je e-mailadres, de einddatum en de opzegtermijn",
  },
};

type Props = { site: HerinneringSite; datum: string; maanden?: number | null };

/** Na een aanmelding kan er nog een bij (een tweede medewerker, een ander contract): dan begint het formulier opnieuw. */
export default function Herinnering(props: Props) {
  const [ronde, setRonde] = useState(0);
  return <Blok key={ronde} {...props} opnieuw={() => setRonde((n) => n + 1)} />;
}

function Blok({ site, datum, maanden = null, opnieuw }: Props & { opnieuw: () => void }) {
  const id = useId();
  const [state, action, bezig] = useActionState<HerinneringState, FormData>(zetHerinneringAan, null);
  const vandaagIso = useSyncExternalStore(geenAbonnement, vandaagLokaal, () => null);
  const vandaag = parseDatum(vandaagIso);
  const d = parseDatum(datum);
  const t = TEKST[site];
  const aantal = d && vandaag ? komendeMails({ site, datum, maanden }, [], vandaag).length : 0;
  const kan = aantal > 0;

  let uitleg = t.eerst;
  if (d && vandaag && !kan) {
    uitleg = site === "poortwachterwijzer" ? "Voor deze ziektedag komt er geen termijn meer aan." : "De opzegdatum is al voorbij. Bel ons, dan kijken we wat nog kan.";
  } else if (kan && site === "poortwachterwijzer") {
    uitleg = `Er ${aantal === 1 ? "komt nog één termijn" : `komen nog ${aantal} termijnen`}, dus ${aantal === 1 ? "één korte mail" : `${aantal} korte mails`}. In elke mail staat ook hoe React2u bij die stap helpt.`;
  } else if (kan && d && maanden) {
    uitleg = `${aantal === 1 ? "Eén korte mail" : "Twee korte mails"}, zodat ${datumKortNl(opzegdatum(d, maanden))} niet ongemerkt voorbijgaat. Er staat ook in hoe React2u bij de overstap helpt.`;
  }

  return (
    <section id="herinnering" aria-labelledby={`${id}-kop`} className="ls-lila ls-niet-printen scroll-mt-6 rounded-[24px] p-6 md:rounded-[28px] md:p-9">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-center lg:gap-12">
        <div className="flex items-start gap-4">
          <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white" style={{ color: "var(--ls-kleur)" }}>
            <LuBellRing size={22} />
          </span>
          <div className="flex min-w-0 flex-col gap-2">
            <h3 id={`${id}-kop`} className="ls-kop m-0 text-balance text-[22px] leading-[1.2] md:text-[26px]" style={{ color: "var(--ls-inkt)" }}>{t.kop}</h3>
            <p className="m-0 max-w-[520px] text-[15.5px] leading-[1.6]">{uitleg}</p>
          </div>
        </div>

        {state?.ok ? (
          <div role="status" className="flex items-start gap-3.5 rounded-[18px] bg-white p-5">
            <span aria-hidden className="mt-0.5 shrink-0" style={{ color: "var(--ls-kleur)" }}><LuMailCheck size={24} /></span>
            <p className="m-0 text-[15.5px] leading-[1.6]">
              <strong className="block text-[17px]" style={{ color: "var(--ls-inkt)" }}>Kijk in je mail</strong>
              Klik op de knop in de mail van React2u om de herinnering aan te zetten. Geen mail na een paar minuten? Kijk bij ongewenste post.
              <button type="button" onClick={opnieuw} className="mt-2 block font-bold underline underline-offset-4" style={{ color: "var(--ls-inkt)" }}>
                {site === "poortwachterwijzer" ? "Nog een ziektedag aanmelden" : "Nog een contract aanmelden"}
              </button>
            </p>
          </div>
        ) : (
          <form action={action} className="flex flex-col gap-3">
            <input type="hidden" name="site" value={site} />
            <input type="hidden" name="datum" value={datum} />
            {maanden ? <input type="hidden" name="maanden" value={maanden} /> : null}
            {/* Honeypot: mensen zien dit veld niet, bots vullen het in. */}
            <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
            </div>
            <label htmlFor={`${id}-mail`} className="text-[14.5px] font-semibold" style={{ color: "var(--ls-inkt)" }}>E-mailadres</label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input id={`${id}-mail`} name="email" type="email" required autoComplete="email" maxLength={200} disabled={!kan} placeholder="naam@bedrijf.nl"
                className="ls-veld w-full min-w-0 sm:w-auto sm:flex-1 disabled:cursor-not-allowed disabled:opacity-60" />
              <button type="submit" disabled={!kan || bezig} className="ls-knop shrink-0 disabled:cursor-not-allowed disabled:opacity-55">
                {bezig ? "Bezig…" : "Zet aan"}
              </button>
            </div>
            {state?.error && <p role="alert" className="m-0 rounded-[12px] px-4 py-3 text-[14.5px] font-bold" style={{ background: "#FDECEC", color: "#9F1B1B" }}>{state.error}</p>}
            <p className="m-0 text-[13.5px] leading-[1.55]" style={{ color: "var(--ls-grijs)" }}>
              Je bevestigt eerst via een mail. We bewaren alleen {t.bewaard}, tot de laatste termijn voorbij is. Stoppen kan in elke mail.{" "}
              <Link href="/privacy" className="font-bold underline underline-offset-4">Privacy</Link>
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
