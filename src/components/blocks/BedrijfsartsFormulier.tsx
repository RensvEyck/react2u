"use client";
import { useActionState, useEffect, useState } from "react";
import { submitBedrijfsarts, type FormState } from "@/app/(site)/actions";
import { BEDRIJFSARTS_BESCHIKBAARHEID, BEDRIJFSARTS_REGIOS, BEDRIJFSARTS_SITUATIES, WEEK_OPSLAG } from "@/lib/collectief";
import { DOCUMENTEN } from "@/lib/documenten";
import TurnstileField from "@/components/site/TurnstileField";
import { metHerkomst } from "@/components/site/BronOnthouden";
import { useTaal } from "@/components/site/Taal";
import { NAVY, PINK, TEAL, BODY, MUTE, kop, Pijl } from "./Gedeeld";
import { LOKVELD, PRIVACYVINKJE, WEBMCP } from "@/lib/webmcp";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Bron en landingspagina erbij (BronOnthouden, migratie 0047), dan naar de server. */
async function verstuur(prev: FormState, fd: FormData): Promise<FormState> {
  return submitBedrijfsarts(prev, metHerkomst(fd));
}

/*
 * Kennismaken als bedrijfsarts (/zelfstandig-bedrijfsarts): een terugbelverzoek
 * met wat we over de arts moeten weten om het gesprek voor te bereiden. Gaat
 * via submitBedrijfsarts naar het Postvak IN en per mail naar wie de
 * aanmeldingen opvolgt. De teksten staan in de blokdata (`form`); de keuzes in
 * lib/collectief.ts, omdat de server alleen die aanneemt. Geen BIG-nummer en
 * geen cv: dat vragen we pas als het gesprek erom vraagt. De week uit de
 * planner (WeekPlanner.tsx) komt via sessionStorage mee als het veld `week`.
 */

const veld =
  "h-[52px] w-full rounded-[14px] border-[1.5px] border-[#D9D6E8] bg-white px-4 text-[16px] text-[#322E83] outline-none transition-[border-color,box-shadow] focus:border-[#322E83] focus:shadow-[0_0_0_3px_rgba(50,46,131,0.12)]";

function Label({ children }: { children: React.ReactNode }) {
  return <span className="text-[15px] font-bold" style={{ color: NAVY }}>{children}</span>;
}

function Keuze({ name, opties, leeg, required }: { name: string; opties: readonly string[]; leeg?: string; required?: boolean }) {
  return (
    <span className="relative block">
      <select className={`${veld} appearance-none pr-11`} name={name} defaultValue={leeg ? "" : opties[0]} required={required}>
        {leeg && <option value="">{leeg}</option>}
        {opties.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      <svg aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={NAVY} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </span>
  );
}

/** De week uit de planner, zolang die in sessionStorage staat; leeg zonder opslag (privémodus). */
function useWeek(): [string, () => void] {
  const [week, setWeek] = useState("");
  useEffect(() => {
    const lees = () => {
      try {
        setWeek(sessionStorage.getItem(WEEK_OPSLAG) || "");
      } catch {
        setWeek("");
      }
    };
    lees();
    window.addEventListener(WEEK_OPSLAG, lees);
    return () => window.removeEventListener(WEEK_OPSLAG, lees);
  }, []);
  const wis = () => {
    try {
      sessionStorage.removeItem(WEEK_OPSLAG);
    } catch {
      /* niets te wissen */
    }
    setWeek("");
  };
  return [week, wis];
}

export default function BedrijfsartsFormulier({ f }: { f: any }) {
  const { taal, t } = useTaal();
  const [state, action, pending] = useActionState<FormState, FormData>(verstuur, null);
  const [week, wisWeek] = useWeek();
  if (state?.ok) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <h3 className={`${kop} m-0 text-[26px] leading-[1.2]`} style={{ color: NAVY }}>{f.bedankt}</h3>
        <p className="m-0 text-[17px] leading-[1.6]" style={{ color: BODY }}>{f.bedanktTekst}</p>
      </div>
    );
  }
  return (
    <form action={action} {...WEBMCP.bedrijfsarts} className="flex flex-col gap-[18px]">
      <input type="hidden" name="taal" value={taal} />
      {week && (
        <div className="flex flex-col gap-1 rounded-[14px] px-4 py-3" style={{ background: "#E5F5F4" }}>
          <span className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[1.2px]" style={{ color: TEAL }}>
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: TEAL }} />{f.weekKop || "Je week uit de planner"}
          </span>
          <span className="flex flex-wrap items-center justify-between gap-2 text-[15px]" style={{ color: NAVY }}>
            <span className="font-bold">{week}</span>
            <button type="button" onClick={wisWeek} className="text-[13.5px] font-bold underline underline-offset-2" style={{ color: MUTE }}>{f.weekWis || "Wissen"}</button>
          </span>
          <input type="hidden" name="week" value={week} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1.5 sm:col-span-2"><Label>{f.naam}</Label>
          <input className={veld} name="name" autoComplete="name" required maxLength={200} /></label>
        <label className="flex min-w-0 flex-col gap-1.5"><Label>{f.email}</Label>
          <input className={veld} name="email" type="email" autoComplete="email" required maxLength={200} /></label>
        <label className="flex min-w-0 flex-col gap-1.5"><Label>{f.telefoon}</Label>
          <input className={veld} name="phone" type="tel" autoComplete="tel" required maxLength={40} /></label>
      </div>
      <label className="flex flex-col gap-1.5"><Label>{f.situatie}</Label>
        <Keuze name="situatie" opties={BEDRIJFSARTS_SITUATIES} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1.5"><Label>{f.regio}</Label>
          <Keuze name="regio" opties={BEDRIJFSARTS_REGIOS} leeg={f.regioLeeg} required /></label>
        <label className="flex min-w-0 flex-col gap-1.5"><Label>{f.beschikbaarheid}</Label>
          <Keuze name="beschikbaarheid" opties={BEDRIJFSARTS_BESCHIKBAARHEID} leeg={f.beschikbaarheidLeeg} /></label>
      </div>
      <label className="flex flex-col gap-1.5"><Label>{f.toelichting}</Label>
        <textarea className={`${veld} h-[112px] resize-none py-3.5 leading-[1.6]`} name="toelichting" maxLength={2000} placeholder={f.toelichtingPlaceholder} /></label>
      <label className="flex items-start gap-2.5 text-[15px] leading-[1.5]" style={{ color: BODY }}>
        <input type="checkbox" name="privacy" value="ja" required className="mt-[3px] h-[18px] w-[18px] shrink-0 accent-[#322E83]" {...PRIVACYVINKJE} />
        <span>
          {f.privacyVoor}{" "}
          <a href={DOCUMENTEN.privacyverklaring} target="_blank" rel="noopener" className="font-bold underline underline-offset-2" style={{ color: NAVY }}>{f.privacyLink}</a>
          {f.privacyNa}
        </span>
      </label>
      <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" {...LOKVELD} />
      <TurnstileField resetKey={state?.error} />
      {state?.error && <p role="alert" className="m-0 text-[15px] font-medium" style={{ color: PINK }}>{state.error}</p>}
      <button disabled={pending}
        className="hv-btn hv-btn-roze inline-flex h-[56px] items-center justify-center gap-2.5 whitespace-nowrap rounded-full px-5 text-[15px] font-bold disabled:opacity-60 sm:px-7 sm:text-[16px]">
        {pending ? t.formulier.bezig : <>{f.knop}<Pijl /></>}
      </button>
    </form>
  );
}
