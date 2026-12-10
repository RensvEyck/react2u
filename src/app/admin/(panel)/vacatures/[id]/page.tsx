import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/admin";
import { saveVacancy } from "@/app/admin/actions";
import VacancyFields from "@/components/admin/VacancyFields";
import VersionHistory from "@/components/admin/VersionHistory";
import { loadVersions } from "@/lib/revisionsDb";
import type { Application, Vacancy } from "@/lib/types";
import { engelseVeldenBestaan } from "@/lib/vacaturesDb";
import DeelVacature from "@/components/blocks/DeelVacature";
import TalentpoolMail from "@/components/admin/TalentpoolMail";
import { stelOp, voornaamUitEmail } from "@/lib/kandidaatMail";
import { plekOpenGemaild, teMailen, wachtenden } from "@/lib/talentpool";
import { LuArrowLeft, LuCircleCheck, LuExternalLink, LuMail } from "react-icons/lu";

type Inschrijving = Pick<Application, "id" | "name" | "email" | "lang" | "status" | "created_at" | "retain_longer" | "talentpool" | "mails">;

const datum = (iso: string) =>
  new Date(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Amsterdam" });

/**
 * De talentpool van één functie: wie zich op de bezette functiepagina
 * inschreef (applications.talentpool, migratie 0067) en nog wacht. Bij een
 * bezette plek alleen de lijst; staat de vacature weer open, dan de knop om
 * iedereen die nog niets hoorde in één keer te mailen.
 */
function Talentpool({ v, inschrijvingen, afzender, kanMailen }: { v: Vacancy; inschrijvingen: Inschrijving[]; afzender: string; kanMailen: boolean }) {
  const wacht = wachtenden(inschrijvingen);
  const nogMailen = teMailen(inschrijvingen, v);
  const n = wacht.length;
  // Het voorbeeld: de eerste die nog bericht moet krijgen, anders de eerste die wacht.
  const eerste = nogMailen[0] ?? wacht[0];
  const eersteTaal = eerste?.lang === "en" ? "en" : "nl";
  const brief = eerste
    ? stelOp("plek_open", {
        naam: eerste.name,
        vacature: eersteTaal === "en" ? v.title_en || v.title : v.title,
        taal: eersteTaal,
        retainLonger: true,
        afzender,
      })
    : null;
  const uitleg =
    v.status === "closed"
      ? "De plek is bezet. Wie zich op de functiepagina inschrijft, komt hier. Komt er weer plek? Zet de vacature hieronder op Gepubliceerd en mail ze dan in één keer."
      : v.status === "published"
        ? nogMailen.length
          ? "De plek is weer open. Laat de talentpool het als eerste weten: ze kregen nog geen bericht sinds de vacature openging."
          : n
            ? "Iedereen in de talentpool kreeg bericht sinds de plek openging. Hoe het verder ging, zie je bij Sollicitaties."
            : "Er wacht niemand op deze plek."
        : "Een concept staat niet op de site, dus hier komt niemand bij.";
  return (
    <section id="talentpool" className="acard scroll-mt-24 overflow-hidden">
      <div className="px-6 py-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#5b3fc4]">Talentpool</p>
        <h2 className="mt-1 font-heading text-[20px] font-bold text-[#312e82]">
          {n === 0 ? "Nog niemand in de talentpool" : `${n} ${n === 1 ? "persoon wacht" : "mensen wachten"} op deze plek`}
        </h2>
        <p className="mt-1.5 max-w-[720px] text-[13.5px] leading-[1.55] text-black/55">{uitleg}</p>
      </div>
      {v.status === "published" && eerste && brief && (kanMailen ? (
        <TalentpoolMail
          vacancyId={v.id}
          aantal={nogMailen.length}
          afzender={afzender}
          voorbeeld={{ aan: `${eerste.name} <${eerste.email}>`, taal: eersteTaal, onderwerp: brief.onderwerp, alineas: [brief.aanhef, ...brief.alineas] }}
        />
      ) : (
        <p className="border-t border-black/[0.06] bg-[#fafafd] px-6 py-5 text-[13.5px] text-black/55">
          Kandidaten mailen kan alleen met het recht Postvak. Vraag een collega die dat heeft.
        </p>
      ))}
      {n > 0 && (
        <ul className="divide-y divide-black/[0.06] border-t border-black/[0.06]">
          {wacht.map((a) => {
            const gemaild = plekOpenGemaild(a, v.status === "published" ? v.published_at : null);
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-6 py-3 text-[13.5px]">
                <a href={`/admin/sollicitaties?fase=talentpool#sollicitatie-${a.id}`} className="min-w-[180px] font-semibold text-[#1c1a4e] hover:text-[#e75387]">
                  {a.name}
                </a>
                <a href={`mailto:${a.email}`} className="flex items-center gap-1.5 text-black/55 hover:text-[#e75387]">
                  <LuMail className="text-[12px]" /> {a.email}
                </a>
                <span className="text-black/40">ingeschreven {datum(a.created_at)}</span>
                {a.lang === "en" && <span className="apill bg-[#e6f0fb] text-[#1d5fa8]" lang="en">EN</span>}
                {gemaild && (
                  <span className="ml-auto flex items-center gap-1.5 font-medium text-[#0b6b5d]">
                    <LuCircleCheck className="text-[13px]" /> gemaild {datum(gemaild)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://react2u.nl").replace(/\/$/, "");

export default async function EditVacancy({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ heropend?: string }>;
}) {
  const { id } = await params;
  const { heropend } = await searchParams;
  const { sb, admin } = await requirePerm("vacatures");
  const { data } = await sb.from("vacancies").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const v = data as Vacancy;
  const kanMailen = admin.permissions.includes("postvak");
  const [history, engels, pool] = await Promise.all([
    loadVersions(sb, "vacancies", id),
    engelseVeldenBestaan(sb),
    // Zonder recht Postvak laat RLS de sollicitaties niet zien; vóór migratie 0067 ontbreekt de kolom.
    kanMailen
      ? sb.from("applications").select("id, name, email, lang, status, created_at, retain_longer, talentpool, mails")
          .eq("vacancy_id", id).eq("talentpool", true).order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const inschrijvingen = pool.error ? null : ((pool.data as Inschrijving[]) || []);
  const wachtend = inschrijvingen ? wachtenden(inschrijvingen).length : 0;
  const toonPool = inschrijvingen !== null && kanMailen && (v.status === "closed" || wachtend > 0);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/vacatures" className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-black/45 hover:text-[#e75387]">
            <LuArrowLeft className="text-[12px]" /> Alle vacatures
          </Link>
          <h1 className="font-heading text-[26px] font-bold text-[#312e82]">{v.title}</h1>
        </div>
        {(v.status === "published" || v.status === "closed") && (
          <a href={`/vacatures/${v.slug}`} target="_blank" className="abtn-ghost">
            {v.status === "closed" ? "Bekijk functiepagina" : "Bekijk vacature"} <LuExternalLink className="text-[13px]" />
          </a>
        )}
      </div>
      {heropend === "1" && v.status === "published" && (
        <p role="status" className="flex items-start gap-2.5 rounded-xl bg-[#e6f7f4] px-5 py-4 text-[14px] leading-[1.5] text-[#0b6b5d]">
          <LuCircleCheck className="mt-0.5 shrink-0 text-[16px]" />
          <span>
            De vacature staat weer open, met een nieuwe publicatiedatum: Google for Jobs ziet haar als nieuw.
            {wachtend > 0 && ` ${wachtend === 1 ? "Er wacht 1 persoon" : `Er wachten ${wachtend} mensen`} in de talentpool: laat het ze hieronder weten.`}
          </span>
        </p>
      )}
      {toonPool && inschrijvingen && <Talentpool v={v} inschrijvingen={inschrijvingen} afzender={voornaamUitEmail(admin.email)} kanMailen={kanMailen} />}
      {/* Intern: delen met een persoonlijke link (?ref=naam) voor de aanbrengpremie.
          Staat bewust niet op de publieke vacaturepagina. */}
      {v.status === "published" && (
        <div id="delen" className="scroll-mt-24">
          <DeelVacature url={`${SITE_URL}/vacatures/${v.slug}`} titel={v.title} t={{
            kop: "Delen met je persoonlijke link",
            tekst: "Vul je naam in en deel de vacature. Een sollicitatie via jouw link krijgt in Sollicitaties de bron \"aanbrenger: jouw naam\".",
            naam: "Je naam",
            kopieer: "Kopieer link",
            gekopieerd: "Gekopieerd",
            premie: "Collega's krijgen € 1.500 netto als iemand via hun link begint en de proeftijd doorkomt.",
          }} />
        </div>
      )}
      <form action={saveVacancy} className="acard overflow-hidden">
        <input type="hidden" name="id" value={v.id} />
        <VacancyFields v={v} engels={engels} />
        <div className="flex justify-end bg-[#fafafd] px-6 py-4">
          <button className="abtn">Opslaan</button>
        </div>
      </form>
      <VersionHistory
        versions={history}
        currentUserId={admin.userId}
        back={`/admin/vacatures/${id}`}
        canRestore
      />
    </div>
  );
}
