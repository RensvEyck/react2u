"use client";
import { useActionState } from "react";
import { LuCircleAlert, LuCircleCheck, LuExternalLink, LuLoaderCircle, LuRadar, LuTriangleAlert } from "react-icons/lu";
import { controleerLosseSitesAction, type LosseSitesState } from "@/app/admin/actions";
import { LOSSE_SITES, type LosseSite } from "@/lib/losseSites";
import type { HostStatus, SiteControle } from "@/lib/losseSitesControle";

const IDLE: LosseSitesState = { status: "idle" };

/** `herinneringen`: hoeveel herinneringen per mail aan staan; null op een site zonder, of als het tellen niet lukt. */
export type SiteCijfers = Record<string, { bezoek: number | null; berichten: number | null; herinneringen?: number | null }>;

/**
 * Paneel *Losse sites* op /admin/seo (ADR 0009): de vijf domeinen met hun
 * bezoek en berichten van de laatste dertig dagen (en, waar die er is, hoeveel
 * herinneringen per mail aan staan: alleen het aantal), en met één knop een live
 * controle vanaf de server. Zo zie je zonder terminal of Vercel en Theiner
 * klaar zijn.
 */
export default function LosseSites({ cijfers }: { cijfers: SiteCijfers }) {
  const [state, action, pending] = useActionState(controleerLosseSitesAction, IDLE);
  const uitslag = state.status === "klaar" ? state.uitslag : null;
  const werkend = uitslag ? Object.values(uitslag).filter((u) => u.apex.status === "werkt" && u.www.status === "werkt").length : null;

  return (
    <section className="acard overflow-hidden" aria-labelledby="losse-sites-kop">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-black/[0.06] px-6 py-4">
        <div>
          <h2 id="losse-sites-kop" className="font-heading text-[16px] font-bold text-[#312e82]">Losse sites</h2>
          <p className="max-w-[660px] text-[13px] text-black/45">
            Vijf domeinen met elk een eigen site en één hulpmiddel. Ze werken pas als de tien hostnamen (met en zonder www) in Vercel staan en Theiner de DNS heeft gezet. Bezoek en berichten over de laatste dertig dagen.
          </p>
        </div>
        <form action={action} className="flex flex-col items-end gap-1.5">
          <button className="abtn-ghost !py-2 text-[13.5px] disabled:opacity-50" disabled={pending}>
            {pending ? <LuLoaderCircle className="animate-spin text-[14px]" aria-hidden /> : <LuRadar className="text-[14px]" aria-hidden />}
            {pending ? "Controleren…" : "Controleer nu"}
          </button>
          {werkend !== null && (
            <span role="status" className={`text-[12.5px] ${werkend === LOSSE_SITES.length ? "text-[#0e9f8a]" : "text-black/40"}`}>
              {werkend === LOSSE_SITES.length ? "Alle vijf werken, met en zonder www." : `${werkend} van ${LOSSE_SITES.length} werken helemaal.`}
            </span>
          )}
        </form>
      </div>

      {state.status === "fout" && (
        <p role="alert" className="mx-6 mt-4 flex items-start gap-2.5 rounded-xl bg-[#fdeef4] px-4 py-3 text-[13.5px] text-[#b4234f]">
          <LuCircleAlert className="mt-0.5 shrink-0 text-[15px]" aria-hidden />
          <span>{state.melding}</span>
        </p>
      )}

      <div className="divide-y divide-black/[0.05]">
        {LOSSE_SITES.map((s) => <Rij key={s.slug} site={s} cijfers={cijfers[s.slug]} uitslag={uitslag?.[s.slug]} />)}
      </div>
    </section>
  );
}

const getal = (n: number | null | undefined) => (typeof n === "number" ? n.toLocaleString("nl-NL") : "—");

function Rij({ site, cijfers, uitslag }: { site: LosseSite; cijfers?: SiteCijfers[string]; uitslag?: SiteControle }) {
  return (
    <div className="grid gap-3 px-6 py-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,150px)_minmax(0,1fr)] md:items-start md:gap-6">
      <div className="flex min-w-0 items-start gap-3">
        <span aria-hidden className="mt-0.5 h-8 w-8 shrink-0 rounded-[10px]" style={{ background: site.kleur }} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5">
            <a href={`https://${site.host}`} target="_blank" rel="noreferrer" className="text-[14.5px] font-semibold text-[#1c1a4e] hover:underline">{site.host}</a>
            <LuExternalLink className="text-[12px] text-black/30" aria-hidden />
          </p>
          <p className="mt-0.5 text-[13px] text-black/45">{site.kort}</p>
          <p className="mt-1 text-[12px] text-black/35">
            Voorbeeld zonder domein: <a href={`/sites/${site.slug}`} target="_blank" className="font-medium text-[#312e82] hover:underline">/sites/{site.slug}</a>
            <span className="text-black/30"> (alleen op staging en lokaal)</span>
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-1 md:gap-1">
        <div className="flex items-baseline gap-1.5"><dt className="text-[12px] text-black/40">Bezoek</dt><dd className="text-[14px] font-semibold tabular-nums text-[#1c1a4e]">{getal(cijfers?.bezoek)}</dd></div>
        <div className="flex items-baseline gap-1.5"><dt className="text-[12px] text-black/40">Berichten</dt><dd className="text-[14px] font-semibold tabular-nums text-[#1c1a4e]">{getal(cijfers?.berichten)}</dd></div>
        {typeof cijfers?.herinneringen === "number" && (
          <div className="flex items-baseline gap-1.5" title="Bezoekers die een herinnering per mail aan hebben staan. Adressen en datums staan niet in het beheer.">
            <dt className="text-[12px] text-black/40">Herinneringen</dt><dd className="text-[14px] font-semibold tabular-nums text-[#1c1a4e]">{getal(cijfers.herinneringen)}</dd>
          </div>
        )}
      </dl>
      <div className="space-y-1.5">
        {uitslag ? (
          <>
            <Status label={site.host} s={uitslag.apex} werkt="200, de eigen site" />
            <Status label={`www.${site.host}`} s={uitslag.www} werkt={`naar ${site.host}`} />
          </>
        ) : (
          <p className="text-[12.5px] text-black/35">Nog niet gecontroleerd.</p>
        )}
      </div>
    </div>
  );
}

function Status({ label, s, werkt }: { label: string; s: HostStatus; werkt: string }) {
  if (s.status === "werkt") {
    return (
      <p className="flex items-start gap-2 text-[12.5px] text-[#0e9f8a]">
        <LuCircleCheck className="mt-0.5 shrink-0 text-[14px]" aria-hidden />
        <span><span className="font-semibold">{label}</span>: {s.code === 200 ? werkt : `${s.code} ${werkt}`}</span>
      </p>
    );
  }
  if (s.status === "verkeerd") {
    return (
      <p className="flex items-start gap-2 text-[12.5px] text-[#c77700]">
        <LuTriangleAlert className="mt-0.5 shrink-0 text-[14px]" aria-hidden />
        <span><span className="font-semibold">{label}</span>: {s.code}, <span className="break-words">{s.uitleg}</span></span>
      </p>
    );
  }
  return (
    <p className="flex items-start gap-2 text-[12.5px] text-[#e0356b]">
      <LuCircleAlert className="mt-0.5 shrink-0 text-[14px]" aria-hidden />
      <span><span className="font-semibold">{label}</span>: {s.melding}</span>
    </p>
  );
}
