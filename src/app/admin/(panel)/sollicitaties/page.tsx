import Link from "next/link";
import { requirePerm } from "@/lib/admin";
import { saveApplicationNote, setApplicationStatus } from "@/app/admin/actions";
import StatusSelect from "@/components/admin/StatusSelect";
import KandidaatMail, { type Gemaild } from "@/components/admin/KandidaatMail";
import { mailVoorstel, SJABLONEN, voornaamUitEmail } from "@/lib/kandidaatMail";
import type { Application } from "@/lib/types";
import { SAMENVATTING_LABELS } from "@/lib/cvSamenvatting";
import { LuMail, LuPhone, LuFileText, LuLinkedin } from "react-icons/lu";

/**
 * Sollicitaties als pijplijn: nieuw, gebeld, gesprek, aanbod, aangenomen,
 * afgewezen (migratie 0018). Bovenaan per fase het aantal; een nieuwe
 * sollicitatie die langer dan 2 werkdagen wacht, valt op. Per sollicitant de
 * bron (aanbrenger, campagne, verwijzer), een interne notitie en "Mail kandidaat":
 * vaste mails (uitnodiging, tussenbericht, afwijzing, aanbod) in de taal van de
 * kandidaat, met de fase die erbij hoort en een logboek van wat er al gestuurd is.
 *
 * Inschrijvingen voor de talentpool (een bezette functiepagina, migratie 0067)
 * staan hier ook, met een eigen label en zonder de wachttijd: zij wachten op
 * een plek, niet op een telefoontje. Mailen doe je vanuit de vacature.
 */

const FASEN: [string, string][] = [
  ["nieuw", "Nieuw"],
  ["gebeld", "Gebeld"],
  ["gesprek", "Gesprek"],
  ["aanbod", "Aanbod"],
  ["aangenomen", "Aangenomen"],
  ["afgewezen", "Afgewezen"],
];
// Oudere rijen kunnen nog "in_behandeling" hebben; die tonen we als gebeld.
const fase = (s: string) => (s === "in_behandeling" ? "gebeld" : s);

function werkdagenSinds(iso: string) {
  let d = new Date(iso);
  const nu = new Date();
  let n = 0;
  while (d < nu) {
    d = new Date(d.getTime() + 86400000);
    const dag = d.getDay();
    if (d <= nu && dag !== 0 && dag !== 6) n++;
  }
  return n;
}

const VIA: Record<string, string> = { linkedin: "LinkedIn", google: "Google", apple: "Apple" };

/** Herkomst in grote lijnen: "campagne: indeed / feed" telt als "campagne: indeed", leeg als "direct". */
function herkomst(a: Application): string {
  const b = (a.bron || "").split(" / ")[0].trim();
  return b || "direct of onbekend";
}

function laatste90Dagen(alle: Application[]) {
  const sinds = Date.now() - 90 * 86400000;
  return alle.filter((a) => new Date(a.created_at).getTime() >= sinds);
}

export default async function ApplicationsAdmin({ searchParams }: { searchParams: Promise<{ fase?: string }> }) {
  const { sb, admin } = await requirePerm("postvak");
  const afzender = voornaamUitEmail(admin.email);
  const { fase: gekozen = "actief" } = await searchParams;
  const { data } = await sb.from("applications").select("*").order("created_at", { ascending: false });
  const alle = (data as Application[]) || [];
  const telling = Object.fromEntries(FASEN.map(([k]) => [k, alle.filter((a) => fase(a.status) === k).length]));
  const actief = alle.filter((a) => !["aangenomen", "afgewezen"].includes(fase(a.status)));
  const pool = alle.filter((a) => a.talentpool === true);
  const apps =
    gekozen === "actief" ? actief
    : gekozen === "alle" ? alle
    : gekozen === "talentpool" ? pool
    : alle.filter((a) => fase(a.status) === gekozen);
  const recent = laatste90Dagen(alle);
  const perBron = Object.entries(
    recent.reduce<Record<string, number>>((acc, a) => ({ ...acc, [herkomst(a)]: (acc[herkomst(a)] || 0) + 1 }), {})
  ).sort((x, y) => y[1] - x[1]);
  const perVia = Object.entries(VIA)
    .map(([k, label]) => [label, recent.filter((a) => a.aangemeld_via === k).length] as const)
    .filter(([, n]) => n > 0);
  const tab = (k: string, label: string, aantal: number) => (
    <Link key={k} href={`/admin/sollicitaties?fase=${k}`}
      className={`apill !px-3 !py-1.5 text-[13px] ${gekozen === k ? "bg-[#312e82] text-white" : "bg-black/[0.05] text-black/60 hover:bg-black/[0.08]"}`}>
      {label} <span className="opacity-70">{aantal}</span>
    </Link>
  );
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-[26px] font-bold text-[#312e82]">Sollicitaties</h1>
        <p className="text-[14.5px] text-black/50">
          Zet de fase via het menu, of mail de kandidaat met een vaste mail: dan schuift de fase vanzelf mee. Alleen de fase
          verzetten mailt niemand. Bel nieuwe kandidaten binnen 2 werkdagen: daarna haken de meesten af.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tab("actief", "Lopend", actief.length)}
        {FASEN.map(([k, l]) => tab(k, l, telling[k]))}
        {tab("alle", "Alle", alle.length)}
        {pool.length > 0 && tab("talentpool", "Talentpool", pool.length)}
      </div>

      {recent.length > 0 && (
        <div className="acard px-6 py-4 text-[13.5px] text-black/60">
          <p className="mb-2 font-semibold text-[#312e82]">Herkomst laatste 90 dagen ({recent.length})</p>
          <div className="flex flex-wrap gap-2">
            {perBron.map(([b, n]) => (
              <span key={b} className="apill bg-black/[0.05] text-black/70">{b} <span className="opacity-60">{n}</span></span>
            ))}
            {perVia.map(([label, n]) => (
              <span key={label} className="apill bg-[#e8f1fa] text-[#0a66c2]">ingelogd met {label} <span className="opacity-60">{n}</span></span>
            ))}
          </div>
        </div>
      )}

      {apps.length === 0 && (
        <div className="acard px-6 py-10 text-center text-black/45">Geen sollicitaties in deze fase.</div>
      )}

      <div className="space-y-3">
        {apps.map((a) => {
          const wacht = fase(a.status) === "nieuw" && !a.talentpool ? werkdagenSinds(a.created_at) : 0;
          const gemaild: Gemaild[] = (a.mails || []).map((m) => ({
            label: SJABLONEN.find((t) => t.key === m.sjabloon)?.label || m.sjabloon,
            wanneer: new Date(m.at).toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "Europe/Amsterdam" }),
            door: voornaamUitEmail(m.door),
          }));
          const { voorstel, herinnering } = mailVoorstel(fase(a.status), a.mails || []);
          return (
            <div key={a.id} id={`sollicitatie-${a.id}`} className={`acard scroll-mt-24 p-6 ${wacht > 2 ? "ring-2 ring-[#e0356b]/40" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#eef0ff] text-[16px] font-bold text-[#312e82]">
                    {(a.name[0] || "?").toUpperCase()}
                    {/* Foto van LinkedIn of Google; laadt die niet (verlopen link), dan blijft de letter zichtbaar. */}
                    {a.foto && <span aria-hidden="true" className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${a.foto})` }} />}
                  </div>
                  <div>
                    <p className="flex flex-wrap items-center gap-2 text-[16px] font-bold text-[#1c1a4e]">
                      {a.name}
                      {a.aangemeld_via && (
                        <span className="apill bg-[#e8f1fa] text-[#0a66c2]" title="Naam en e-mail kwamen via inloggen">via {VIA[a.aangemeld_via] || a.aangemeld_via}</span>
                      )}
                      {a.lang === "en" && (
                        <span className="apill bg-[#e6f0fb] text-[#1d5fa8]" title="Binnengekomen via de Engelse site (/en)" lang="en">EN</span>
                      )}
                      {a.talentpool && (
                        a.vacancy_id ? (
                          <Link href={`/admin/vacatures/${a.vacancy_id}#talentpool`} className="apill bg-[#f1eefc] text-[#5b3fc4] hover:bg-[#e7e1fa]"
                            title="Schreef zich in op een bezette functiepagina en wacht op de volgende plek">
                            Talentpool
                          </Link>
                        ) : (
                          <span className="apill bg-[#f1eefc] text-[#5b3fc4]" title="Schreef zich in op een bezette functiepagina en wacht op de volgende plek">Talentpool</span>
                        )
                      )}
                      {wacht > 0 && (
                        <span className={`apill ${wacht > 2 ? "bg-[#fdeef4] text-[#e0356b]" : "bg-[#fff4e5] text-[#c77700]"}`}>
                          wacht {wacht} {wacht === 1 ? "werkdag" : "werkdagen"}
                        </span>
                      )}
                    </p>
                    <p className="text-[13px] text-black/45">
                      {a.vacancy_title || "Sollicitatie"} ·{" "}
                      {new Date(a.created_at).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" })}
                      {a.bron && <> · <span className="font-medium text-[#312e82]">{a.bron}</span></>}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-4 text-[13.5px]">
                      <a href={`mailto:${a.email}`} className="flex items-center gap-1.5 font-medium text-[#e75387] hover:underline">
                        <LuMail className="text-[13px]" /> {a.email}
                      </a>
                      {a.phone && (
                        <a href={`tel:${a.phone}`} className="flex items-center gap-1.5 font-medium text-[#e75387] hover:underline">
                          <LuPhone className="text-[13px]" /> {a.phone}
                        </a>
                      )}
                      {a.linkedin && (
                        <a href={a.linkedin} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 font-medium text-[#e75387] hover:underline">
                          <LuLinkedin className="text-[13px]" /> LinkedIn-profiel
                        </a>
                      )}
                    </div>
                    {a.cv_samenvatting && (
                      <div className="mt-3 max-w-[640px] rounded-[12px] bg-[#f6f6fb] px-4 py-3 text-[13.5px] text-black/70">
                        <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#312e82]/70">Uit het cv</p>
                        {a.cv_samenvatting.samenvatting && <p className="mb-2 leading-[1.55]">{a.cv_samenvatting.samenvatting}</p>}
                        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                          {SAMENVATTING_LABELS.filter(([k]) => a.cv_samenvatting?.[k]).map(([k, label]) => (
                            <div key={k} className="contents">
                              <dt className="text-black/45">{label}</dt>
                              <dd className="m-0">{a.cv_samenvatting?.[k]}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {a.cv_path && (
                    <a href={`/admin/cv?path=${encodeURIComponent(a.cv_path)}`} target="_blank" className="abtn-ghost !py-1.5 text-[13px]">
                      <LuFileText className="text-[13px]" /> CV bekijken
                    </a>
                  )}
                  <StatusSelect action={setApplicationStatus.bind(null, a.id)} current={fase(a.status)} options={FASEN} />
                </div>
              </div>
              {a.motivation && (
                <p className="mt-4 whitespace-pre-line rounded-xl bg-[#fafafd] p-4 text-[14px] leading-relaxed text-black/70">
                  {a.motivation}
                </p>
              )}
              <form action={saveApplicationNote.bind(null, a.id)} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-start">
                <textarea name="notitie" rows={2} defaultValue={a.notitie || ""} placeholder="Interne notitie, bijv. gebeld op dinsdag, gesprek donderdag 10:00"
                  className="ainput flex-1 text-[13.5px]" />
                <button className="abtn-ghost !py-2 text-[13px]">Notitie opslaan</button>
              </form>
              <KandidaatMail
                appId={a.id} naam={a.name} email={a.email} vacature={a.vacancy_title}
                taal={a.lang === "en" ? "en" : "nl"} retainLonger={a.retain_longer === true}
                afzender={afzender} gemaild={gemaild} voorstel={voorstel} herinnering={herinnering}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
