"use client";
import Link from "next/link";
import { useActionState } from "react";
import { LuBellOff, LuBellRing, LuCheck, LuPhone } from "react-icons/lu";
import { beheerHerinnering, type BeheerState } from "@/app/(sites)/herinneringActions";

/*
 * Wat de pagina achter de link uit een herinneringsmail laat zien
 * (sites/[site]/herinnering/[token]). Vier standen: nog te bevestigen, aan,
 * net gestopt, en een link die niet meer bestaat. De knoppen lopen via
 * beheerHerinnering; de pagina zelf verandert niets bij het openen.
 */

type Regel = { sleutel: string; titel: string; aard: string; termijn: string; wanneer: string };
type Stand = "wacht" | "aan" | "uit" | "weg";

const KOP: Record<Stand, string> = {
  wacht: "Zet je herinnering aan",
  aan: "Je herinnering staat aan",
  uit: "De herinnering staat uit",
  weg: "Deze link werkt niet meer",
};

export default function HerinneringBeheer({ token, begin, stopEerst, wat, lijst, telefoon, tel }: {
  token: string; begin: "wacht" | "aan" | "weg"; stopEerst: boolean; wat: string; lijst: Regel[]; telefoon: string; tel: string;
}) {
  const [state, action, bezig] = useActionState<BeheerState, FormData>(beheerHerinnering, null);
  const stand: Stand = state?.stand ?? begin;
  // Wie op "Stop de herinneringen" in een mail klikte, krijgt die vraag eerst.
  const vraagStop = stopEerst && stand === "aan" && !state;
  const Icoon = stand === "aan" || stand === "wacht" ? LuBellRing : LuBellOff;

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-8">
      <div aria-live="polite" className="relative isolate flex flex-col gap-4 overflow-hidden rounded-[28px] px-6 py-10 md:rounded-[36px] md:px-12 md:py-14" style={{ background: "var(--ls-tint)" }}>
        <span aria-hidden className="absolute -right-24 -top-24 -z-10 h-[240px] w-[240px] rounded-full opacity-[.12]" style={{ background: "var(--ls-kleur)" }} />
        <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full bg-white" style={{ color: "var(--ls-kleur)" }}><Icoon size={22} /></span>
        <h1 id="herinnering-kop" className="ls-kop m-0 text-[32px] leading-[1.08] md:text-[44px]" style={{ color: "var(--ls-inkt)" }}>
          {vraagStop ? "De herinneringen stoppen?" : KOP[stand]}
        </h1>
        <p className="m-0 max-w-[560px] text-[17px] leading-[1.6] md:text-[18px]" style={{ color: "var(--ls-tekst)" }}>
          {stand === "wacht" && `${wat} Klik op de knop om dat aan te zetten.`}
          {stand === "aan" && !vraagStop && wat}
          {vraagStop && "Dan krijg je geen mails meer over deze termijnen en halen we je adres weg."}
          {stand === "uit" && "Je krijgt geen mails meer en je adres is verwijderd. De termijnen zelf lopen door: zet ze in je agenda als je dat nog niet deed."}
          {stand === "weg" && "De herinnering is gestopt, of de laatste termijn is voorbij. Op de site zet je in een minuut een nieuwe aan."}
        </p>

        {(stand === "wacht" || stand === "aan") && (
          <form action={action} className="mt-2 flex flex-wrap items-center gap-3">
            <input type="hidden" name="token" value={token} />
            {stand === "wacht" && (
              <button type="submit" name="actie" value="aan" disabled={bezig} className="ls-knop ls-knop-roze disabled:opacity-60">
                <LuCheck size={18} aria-hidden />{bezig ? "Bezig…" : "Zet de herinnering aan"}
              </button>
            )}
            {stand === "aan" && (
              <button type="submit" name="actie" value="stop" disabled={bezig} className={`${vraagStop ? "ls-knop" : "ls-knop-rand"} disabled:opacity-60`}>
                <LuBellOff size={17} aria-hidden />{bezig ? "Bezig…" : vraagStop ? "Ja, stop de herinneringen" : "Stop de herinneringen"}
              </button>
            )}
            {vraagStop && <Link href={`/herinnering/${token}`} className="ls-knop-rand">Nee, laat aan</Link>}
          </form>
        )}
        {(stand === "uit" || stand === "weg") && (
          <div className="mt-2"><Link href="/" className="ls-knop">Naar de site</Link></div>
        )}
      </div>

      {stand === "aan" && lijst.length > 0 && (
        <div className="flex flex-col gap-4">
          <h2 className="ls-kop m-0 text-[22px] leading-[1.2] md:text-[24px]" style={{ color: "var(--ls-inkt)" }}>Dit komt er nog aan</h2>
          <ol className="m-0 flex list-none flex-col border-t p-0" style={{ borderColor: "var(--ls-inkt)" }}>
            {lijst.map((r) => (
              <li key={r.sleutel} className="grid gap-1 border-b py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-6" style={{ borderColor: "var(--ls-lijn)" }}>
                <span className="text-[16.5px] font-semibold leading-[1.4]" style={{ color: "var(--ls-inkt)" }}>{r.titel}<span className="font-normal" style={{ color: "var(--ls-tekst)" }}>, {r.aard} {r.termijn}</span></span>
                <span className="text-[14.5px]" style={{ color: "var(--ls-grijs)" }}>{r.wanneer}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {stand !== "weg" && (
        <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15.5px] leading-[1.6]">
          <span>Hulp bij een van deze stappen? Een casemanager van React2u kijkt met je mee.</span>
          <a href={`tel:${tel}`} className="inline-flex items-center gap-1.5 whitespace-nowrap font-bold underline underline-offset-4" style={{ color: "var(--ls-inkt)" }}><LuPhone size={15} aria-hidden />{telefoon}</a>
        </p>
      )}
    </div>
  );
}
