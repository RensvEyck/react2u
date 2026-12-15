import Link from "next/link";
import { requirePerm } from "@/lib/admin";
import { ACTIVITEIT_SOORTEN } from "@/lib/acquisitie";
import { haalFeed, haalTeam } from "@/lib/acquisitieDb";
import { vandaagNL } from "@/lib/klanten";
import { AcquisitieKop, EigenaarPil, tijdstip } from "@/components/admin/acquisitie/bits";
import Verversen from "@/components/admin/acquisitie/Verversen";

/**
 * De activiteitenfeed van koude acquisitie: wat er vandaag en deze week
 * gebeurde, nieuwste eerst, te filteren op teamlid (de eigenaar van de lead,
 * of wie het deed). Ververst zichzelf elke 30 seconden.
 */
export default async function ActiviteitPagina({ searchParams }: { searchParams: Promise<{ wie?: string; periode?: string }> }) {
  const { sb } = await requirePerm("bellijst");
  const { wie = "", periode = "week" } = await searchParams;
  const vandaag = vandaagNL();
  // Maandag van deze week en middernacht vandaag, in Nederlandse tijd (de server draait in UTC).
  const d = new Date(`${vandaag}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const maandag = d.toISOString().slice(0, 10);
  const sindsDag = periode === "vandaag" ? vandaag : maandag;
  // Middernacht NL ligt 1–2 uur vóór middernacht UTC: ruim ophalen, daarna exact filteren op de NL-datum.
  const ruim = new Date(Date.parse(`${sindsDag}T00:00:00Z`) - 2 * 3_600_000).toISOString();
  const [regels, team] = await Promise.all([haalFeed(sb, ruim), haalTeam(sb)]);
  const dagNL = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
  const zichtbaar = regels
    .filter((r) => dagNL(r.op) >= sindsDag)
    .filter((r) => !wie || r.eigenaar_email === wie || r.door === wie);
  const vandaagRegels = zichtbaar.filter((r) => dagNL(r.op) === vandaag);
  const eerder = zichtbaar.filter((r) => dagNL(r.op) !== vandaag);

  const href = (p: Record<string, string>) => {
    const q = new URLSearchParams({ ...(wie ? { wie } : {}), ...(periode !== "week" ? { periode } : {}), ...p });
    for (const [k, v] of [...q.entries()]) if (!v) q.delete(k);
    const s = q.toString();
    return `/admin/acquisitie/activiteit${s ? `?${s}` : ""}`;
  };

  const lijst = (rs: typeof zichtbaar) => (
    <ol className="divide-y divide-black/[0.06]">
      {rs.map((r) => (
        <li key={r.id} className="flex items-start gap-3 py-3">
          <EigenaarPil email={r.eigenaar_email} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] text-[#1c1a4e]">
              <span className="font-semibold">{ACTIVITEIT_SOORTEN[r.soort] ?? r.soort}</span>
              {" · "}
              <Link href={`/admin/acquisitie/${r.lead_id}`} className="font-semibold text-[#312e82] hover:underline">{r.bedrijf}</Link>
              {r.contact && <span className="text-black/50"> ({r.contact})</span>}
            </p>
            <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-[13px] text-black/55">{r.inhoud}</p>
          </div>
          <div className="shrink-0 text-right text-[12px] text-black/40">
            <time dateTime={r.op}>{tijdstip(r.op)}</time>
            <p>{r.bron === "sellbird" ? "Acquisitieprogramma" : r.door}</p>
          </div>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <AcquisitieKop actief="activiteit" titel="Activiteit" uitleg="Wat er vandaag en deze week gebeurde met koude leads." rechts={<Verversen />} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {[{ k: "vandaag", l: "Vandaag" }, { k: "week", l: "Deze week" }].map((p) => (
          <Link key={p.k} href={href({ periode: p.k === "week" ? "" : p.k })} aria-current={periode === p.k ? "page" : undefined} className={`rounded-[10px] px-3 py-1.5 text-[13.5px] font-semibold ${periode === p.k ? "bg-[#1c1a4e] text-white" : "bg-black/[0.04] text-black/60"}`}>
            {p.l}
          </Link>
        ))}
        <span className="mx-1 h-5 w-px bg-black/10" aria-hidden="true" />
        <Link href={href({ wie: "" })} className={`rounded-full px-3 py-1 text-[13px] font-semibold ${!wie ? "bg-[#312e82] text-white" : "bg-black/[0.04] text-black/60"}`}>Iedereen</Link>
        {team.map((t) => (
          <Link key={t.user_id} href={href({ wie: t.email })} className={`rounded-full px-3 py-1 text-[13px] font-semibold ${wie === t.email ? "bg-[#312e82] text-white" : "bg-black/[0.04] text-black/60"}`}>
            {t.email.split("@")[0]}
          </Link>
        ))}
      </div>
      {zichtbaar.length === 0 ? (
        <div className="acard p-8 text-center text-[14px] text-black/55">Nog niets gebeurd in deze periode.</div>
      ) : (
        <div className="space-y-6">
          {vandaagRegels.length > 0 && (
            <section className="acard p-5"><h2 className="text-[15px] font-bold text-[#1c1a4e]">Vandaag ({vandaagRegels.length})</h2>{lijst(vandaagRegels)}</section>
          )}
          {periode === "week" && eerder.length > 0 && (
            <section className="acard p-5"><h2 className="text-[15px] font-bold text-[#1c1a4e]">Eerder deze week ({eerder.length})</h2>{lijst(eerder)}</section>
          )}
        </div>
      )}
    </>
  );
}
