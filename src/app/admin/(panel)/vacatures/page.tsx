import Link from "next/link";
import { requirePerm } from "@/lib/admin";
import { hasVersions } from "@/lib/revisionsDb";
import { deleteVacancy } from "@/app/admin/actions";
import ConfirmButton from "@/components/admin/ConfirmButton";
import type { Application, Vacancy } from "@/lib/types";
import { wachtenden } from "@/lib/talentpool";
import { LuPlus, LuExternalLink, LuPencil, LuTrash2, LuMapPin, LuClock, LuEye, LuShare2, LuUsers } from "react-icons/lu";

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Concept", cls: "bg-black/[0.06] text-black/50" },
  published: { label: "Live", cls: "bg-[#e6f7f4] text-[#0e9f8a]" },
  // Bezet: de pagina blijft als functiepagina met talentpool (lib/talentpool.ts).
  closed: { label: "Bezet", cls: "bg-[#fff4e5] text-[#c77700]" },
};

function dertigDagenGeleden() {
  return new Date(Date.now() - 30 * 86400000).toISOString();
}

export default async function VacanciesAdmin() {
  const { sb, admin } = await requirePerm("vacatures");
  const versionsOn = await hasVersions(sb);
  const { data } = await sb.from("vacancies").select("*").order("created_at", { ascending: false });
  const vacancies = (data as Vacancy[]) || [];

  // Resultaat per vacature over de laatste 30 dagen: bezoeken (page_views,
  // NL en EN pad) en sollicitaties. Zo zie je welke titels en kanalen werken.
  const sinds = dertigDagenGeleden();
  const paden = vacancies.flatMap((v) => [`/vacatures/${v.slug}`, `/en/jobs/${v.slug}`]);
  const [{ data: views }, { data: apps }, talentpool] = await Promise.all([
    paden.length
      ? sb.from("page_views").select("path").gte("created_at", sinds).in("path", paden).limit(50000)
      : Promise.resolve({ data: [] as { path: string }[] }),
    sb.from("applications").select("vacancy_id").gte("created_at", sinds),
    // Wie op een plek wacht (migratie 0067). Zonder recht Postvak of zonder de kolom: geen telling.
    admin.permissions.includes("postvak")
      ? sb.from("applications").select("vacancy_id, status, created_at, retain_longer, talentpool, mails").eq("talentpool", true)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const wacht = new Map<string, number>();
  type Pool = Pick<Application, "vacancy_id" | "status" | "created_at" | "retain_longer" | "talentpool" | "mails">;
  for (const r of wachtenden(talentpool.error ? [] : (talentpool.data as Pool[]) || [])) {
    if (r.vacancy_id) wacht.set(r.vacancy_id, (wacht.get(r.vacancy_id) || 0) + 1);
  }
  const bezoek = new Map<string, number>();
  for (const r of (views as { path: string }[]) || []) {
    const slug = r.path.replace(/^\/(vacatures|en\/jobs)\//, "");
    bezoek.set(slug, (bezoek.get(slug) || 0) + 1);
  }
  const sol = new Map<string, number>();
  for (const r of (apps as { vacancy_id: string | null }[]) || []) {
    if (r.vacancy_id) sol.set(r.vacancy_id, (sol.get(r.vacancy_id) || 0) + 1);
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-[26px] font-bold text-[#312e82]">Vacatures</h1>
          <p className="text-[14.5px] text-black/50">
            Gepubliceerde vacatures verschijnen op de site én in Google for Jobs. Een bezette plek blijft staan als functiepagina met talentpool.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/prullenbak" className="abtn-ghost !px-3" title="Prullenbak" aria-label="Prullenbak"><LuTrash2 className="text-[15px]" /></Link>
          {/* Voorbeeldmodus (src/lib/voorbeeld.ts): de site met de concepten erbij, alleen voor jou. */}
          <a href="/api/voorbeeld?pad=/vacatures" target="_blank" className="abtn-ghost" title="Bekijk de site alsof de concepten al live staan">
            <LuEye /> Bekijk met concepten
          </a>
          <Link href="/admin/vacatures/nieuw" className="abtn"><LuPlus /> Nieuwe vacature</Link>
        </div>
      </div>

      <div className="space-y-2.5">
        {vacancies.length === 0 && (
          <div className="acard px-6 py-10 text-center text-black/45">Nog geen vacatures — maak je eerste vacature aan.</div>
        )}
        {vacancies.map((v) => (
          <div key={v.id} className="acard group flex items-center gap-4 px-6 py-4 transition hover:shadow-md">
            <div className="min-w-0 flex-1">
              <Link href={`/admin/vacatures/${v.id}`} className="text-[15px] font-semibold text-[#1c1a4e] hover:text-[#e75387]">
                {v.title}
              </Link>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-black/45">
                <span className="flex items-center gap-1"><LuMapPin className="text-[11px]" /> {v.location}</span>
                {v.hours && <span className="flex items-center gap-1"><LuClock className="text-[11px]" /> {v.hours}</span>}
                <span className="text-black/30">/vacatures/{v.slug}</span>
                {v.status !== "draft" && (() => {
                  const b = bezoek.get(v.slug) || 0;
                  const n = sol.get(v.id) || 0;
                  return (
                    <span className="font-medium text-[#312e82]" title="Laatste 30 dagen">
                      {b} bezoeken · {n} {n === 1 ? "sollicitatie" : "sollicitaties"}
                      {b > 0 && ` · ${((n / b) * 100).toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%`}
                    </span>
                  );
                })()}
              </div>
            </div>
            {(wacht.get(v.id) || 0) > 0 && (
              <Link href={`/admin/vacatures/${v.id}#talentpool`} className="apill bg-[#f1eefc] text-[#5b3fc4] hover:bg-[#e7e1fa]"
                title="Ingeschreven op de functiepagina, wachten op de volgende plek">
                <LuUsers className="text-[12px]" /> {wacht.get(v.id)} in talentpool
              </Link>
            )}
            <span className={`apill ${STATUS[v.status].cls}`}>{STATUS[v.status].label}</span>
            <div className="flex items-center gap-1 opacity-40 transition group-hover:opacity-100">
              {(v.status === "published" || v.status === "closed") && (
                <a href={`/vacatures/${v.slug}`} target="_blank" className="rounded-lg p-2 text-black/50 hover:bg-black/5 hover:text-[#312e82]"
                  title={v.status === "closed" ? "Bekijk functiepagina" : "Bekijk"}>
                  <LuExternalLink />
                </a>
              )}
              {v.status === "published" && (
                <Link href={`/admin/vacatures/${v.id}#delen`} className="rounded-lg p-2 text-black/50 hover:bg-black/5 hover:text-[#312e82]" title="Delen met je persoonlijke link">
                  <LuShare2 />
                </Link>
              )}
              {v.status === "draft" && (
                <a href={`/api/voorbeeld?pad=/vacatures/${v.slug}`} target="_blank" className="rounded-lg p-2 text-black/50 hover:bg-black/5 hover:text-[#312e82]" title="Voorbeeld">
                  <LuEye />
                </a>
              )}
              <Link href={`/admin/vacatures/${v.id}`} className="rounded-lg p-2 text-black/50 hover:bg-black/5 hover:text-[#e75387]" title="Bewerken">
                <LuPencil />
              </Link>
              <ConfirmButton
                action={deleteVacancy.bind(null, v.id)}
                message={versionsOn
                  ? `Vacature "${v.title}" verwijderen? Je kunt hem terughalen uit de prullenbak.`
                  : `Vacature "${v.title}" definitief verwijderen? Dit kan niet ongedaan worden gemaakt.`}
                className="rounded-lg p-2 text-black/50 hover:bg-[#fdeef4] hover:text-[#e0356b]"
              >
                <LuTrash2 />
              </ConfirmButton>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
