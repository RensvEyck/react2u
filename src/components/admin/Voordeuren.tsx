"use client";
import { useActionState } from "react";
import { controleerVoordeurenAction, type VoordeurenState } from "@/app/admin/actions";
import { VOORDEUREN, voordeurBestemming, type Voordeur, type VoordeurStatus } from "@/lib/voordeuren";
import { LuArrowRight, LuCircleAlert, LuCircleCheck, LuExternalLink, LuLoaderCircle, LuRadar, LuTriangleAlert } from "react-icons/lu";

const IDLE: VoordeurenState = { status: "idle" };

/**
 * Paneel *Voordeuren* op /admin/seo: per domeinnaam waar hij heen stuurt, en
 * met één knop een live controle vanaf de server. Zo zie je zonder terminal
 * of Theiner de DNS heeft gezet en Vercel het certificaat heeft.
 */
export default function Voordeuren() {
  const [state, action, pending] = useActionState(controleerVoordeurenAction, IDLE);
  const uitslag = state.status === "klaar" ? state.uitslag : null;
  const werkend = uitslag ? Object.values(uitslag).filter((u) => u.apex.status === "werkt" && u.www.status === "werkt").length : null;

  return (
    <section className="acard overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-black/[0.06] px-6 py-4">
        <div>
          <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Voordeuren</h2>
          <p className="max-w-[640px] text-[13px] text-black/45">
            Vijf domeinnamen zonder eigen site: elk stuurt naar één pagina op react2u.nl, met de naam als bron in Bezoek.
            Werkt pas als de tien hostnamen (met en zonder www) in Vercel staan en Theiner de DNS heeft gezet.
          </p>
        </div>
        <form action={action} className="flex flex-col items-end gap-1.5">
          <button className="abtn-ghost !py-2 text-[13.5px] disabled:opacity-50" disabled={pending}>
            {pending ? <LuLoaderCircle className="animate-spin text-[14px]" /> : <LuRadar className="text-[14px]" />}
            {pending ? "Controleren…" : "Controleer nu"}
          </button>
          {werkend !== null && (
            <span className={`text-[12.5px] ${werkend === VOORDEUREN.length ? "text-[#0e9f8a]" : "text-black/40"}`}>
              {werkend === VOORDEUREN.length ? "Alle vijf werken, met en zonder www." : `${werkend} van ${VOORDEUREN.length} werken helemaal.`}
            </span>
          )}
        </form>
      </div>

      {state.status === "fout" && (
        <p role="alert" className="mx-6 mt-4 flex items-start gap-2.5 rounded-xl bg-[#fdeef4] px-4 py-3 text-[13.5px] text-[#b4234f]">
          <LuCircleAlert className="mt-0.5 shrink-0 text-[15px]" />
          <span>{state.melding}</span>
        </p>
      )}

      <div className="divide-y divide-black/[0.05]">
        {VOORDEUREN.map((v) => <Rij key={v.host} v={v} uitslag={uitslag?.[v.host]} />)}
      </div>
    </section>
  );
}

function Rij({ v, uitslag }: { v: Voordeur; uitslag?: { apex: VoordeurStatus; www: VoordeurStatus } }) {
  return (
    <div className="grid gap-3 px-6 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,320px)] md:items-start md:gap-6">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-[14.5px] font-semibold text-[#1c1a4e]">{v.host}</span>
          <span className={`apill ${v.definitief ? "bg-[#e6f7f4] text-[#0e9f8a]" : "bg-[#fff4e5] text-[#c77700]"}`} title={v.definitief ? "Permanent: browsers en Google onthouden de bestemming." : "Tijdelijk: tot het eigen hulpmiddel er is."}>
            {v.definitief ? "308 · permanent" : "307 · tijdelijk"}
          </span>
        </p>
        <p className="mt-1 text-[13px] text-black/45">{v.belofte}</p>
      </div>
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[13.5px] text-black/60">
          <LuArrowRight className="shrink-0 text-[14px] text-black/30" />
          <a href={v.doel} target="_blank" className="truncate font-medium text-[#312e82] hover:underline" title={voordeurBestemming(v)}>
            react2u.nl{v.doel}
          </a>
          <LuExternalLink className="shrink-0 text-[12px] text-black/30" />
        </p>
        <p className="mt-1 truncate text-[12px] text-black/35" title={voordeurBestemming(v)}>
          bron in Bezoek: campagne: {v.host} / voordeur
        </p>
      </div>
      <div className="space-y-1.5">
        {uitslag ? (
          <>
            <Status label={v.host} s={uitslag.apex} />
            <Status label={`www.${v.host}`} s={uitslag.www} />
          </>
        ) : (
          <p className="text-[12.5px] text-black/35">Nog niet gecontroleerd.</p>
        )}
      </div>
    </div>
  );
}

function Status({ label, s }: { label: string; s: VoordeurStatus }) {
  if (s.status === "werkt") {
    return (
      <p className="flex items-start gap-2 text-[12.5px] text-[#0e9f8a]">
        <LuCircleCheck className="mt-0.5 shrink-0 text-[14px]" />
        <span><span className="font-semibold">{label}</span>: {s.code} naar {s.via ? `${s.via}, die doorstuurt` : "react2u.nl"}</span>
      </p>
    );
  }
  if (s.status === "verkeerd") {
    return (
      <p className="flex items-start gap-2 text-[12.5px] text-[#c77700]">
        <LuTriangleAlert className="mt-0.5 shrink-0 text-[14px]" />
        <span>
          <span className="font-semibold">{label}</span>: {s.code}
          {s.locatie ? <> naar <span className="break-all">{s.locatie}</span></> : ", geen doorverwijzing"}
          <span className="text-black/40"> (nog de parkeerpagina van Hostnet?)</span>
        </span>
      </p>
    );
  }
  return (
    <p className="flex items-start gap-2 text-[12.5px] text-[#e0356b]">
      <LuCircleAlert className="mt-0.5 shrink-0 text-[14px]" />
      <span><span className="font-semibold">{label}</span>: {s.melding}</span>
    </p>
  );
}
