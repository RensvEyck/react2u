import Link from "next/link";
import { notFound } from "next/navigation";
import { LuArrowLeft, LuFilePenLine, LuTrash2, LuGlobe, LuMapPin, LuUsersRound } from "react-icons/lu";
import { requirePerm } from "@/lib/admin";
import { ACTIVITEIT_SOORTEN, segmentLabel, toeTeWijzen } from "@/lib/acquisitie";
import { haalLead, haalTeam } from "@/lib/acquisitieDb";
import { verwijderLead, wisContact } from "@/app/admin/acquisitieActions";
import ConfirmButton from "@/components/admin/ConfirmButton";
import { BedrijfForm, ContactenBeheer, LeadStatus, NotitieForm } from "@/components/admin/acquisitie/LeadBeheer";
import { FasePil, tijdstip } from "@/components/admin/acquisitie/bits";

/**
 * Eén lead uit koude acquisitie: het bedrijf met al zijn contactpersonen
 * (0073), de tijdlijn met alle mails, antwoorden en notities, eigenaar en
 * fase, de gegevens van het bedrijf, en de knop die de bestaande offerteflow
 * opent. Elke contactpersoon staat één keer op de pagina, met alles wat we
 * van hem weten (ContactenBeheer); de tijdlijn noemt hem alleen als er meer
 * contactpersonen zijn, anders zegt dat niets. Verwijderen en wissen alleen
 * met het recht persoonsgegevens_wissen.
 */
export default async function LeadPagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { sb, admin, user } = await requirePerm("bellijst");
  const [gevonden, team] = await Promise.all([haalLead(sb, id), haalTeam(sb)]);
  if (!gevonden) notFound();
  const { lead, activiteiten, offerte } = gevonden;
  const magWissen = admin.permissions.includes("persoonsgegevens_wissen");
  const b = lead.bedrijf;
  const contacten = lead.contacten;
  // Over wie een tijdlijnregel gaat, alleen zinvol als er iets te onderscheiden valt.
  const naamVan = new Map(contacten.length > 1 ? contacten.map((c) => [c.id, c.gewist_at ? "gewiste contactpersoon" : c.naam || c.email || "contactpersoon"]) : []);
  const wis = magWissen ? Object.fromEntries(contacten.filter((c) => !c.gewist_at).map((c) => [c.id, wisContact.bind(null, c.id, lead.id)])) : undefined;
  const site = b?.website ? (() => { try { return new URL(b.website).hostname.replace(/^www\./, ""); } catch { return b.website; } })() : null;

  return (
    <div className="space-y-6">
      <Link href="/admin/acquisitie" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-black/50 hover:text-[#312e82]">
        <LuArrowLeft /> Pipeline
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-black/40">Koude acquisitie</p>
          <h1 className="font-heading text-[26px] font-bold text-[#312e82]">{b?.naam ?? "Onbekend bedrijf"}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-black/55">
            <Link href={b?.segment && b.segment !== "mkb" ? `/admin/acquisitie?bord=${b.segment}` : "/admin/acquisitie"} className="rounded-full bg-[#312e82]/8 px-2 py-0.5 text-[11.5px] font-bold uppercase tracking-wide text-[#312e82] hover:bg-[#312e82]/15">
              {segmentLabel(b?.segment ?? "mkb")}
            </Link>
            {b?.branche && <span>{b.branche}</span>}
            {b?.plaats && <span className="inline-flex items-center gap-1"><LuMapPin />{b.plaats}</span>}
            {b?.website && site && <a href={b.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#e75387] hover:underline"><LuGlobe />{site}</a>}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-black/55">
            <FasePil fase={lead.fase} />
            {contacten.length > 0 && (
              <a href="#contacten-kop" className="inline-flex items-center gap-1 hover:text-[#312e82]">
                <LuUsersRound className="text-black/35" />{contacten.length === 1 ? "1 contactpersoon" : `${contacten.length} contactpersonen`}
              </a>
            )}
            {toeTeWijzen(lead) && <span className="rounded-full bg-[#f0edff] px-2 py-0.5 text-[11.5px] font-bold uppercase text-[#6250d6]">klaar om toe te wijzen</span>}
          </div>
        </div>
        {offerte ? (
          <Link href={`/admin/offertes/${offerte.id}`} className="abtn"><LuFilePenLine /> Offerte {offerte.nummer ?? ""} ({offerte.status})</Link>
        ) : (
          <Link href={`/admin/offertes/nieuw?acquisitie=${lead.id}`} className="abtn"><LuFilePenLine /> Offerte maken</Link>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <div className="min-w-0 space-y-6">
          <LeadStatus lead={lead} team={team} ik={admin.email} ikId={user.id} />
          <NotitieForm leadId={lead.id} />

          <section className="acard p-5" aria-labelledby="tijdlijn-kop">
            <h2 id="tijdlijn-kop" className="mb-3 text-[15px] font-bold text-[#1c1a4e]">Tijdlijn</h2>
            {activiteiten.length === 0 ? (
              <p className="text-[14px] text-black/50">Nog niets gebeurd.</p>
            ) : (
              <ol className="space-y-3">
                {activiteiten.map((a) => (
                  <li key={a.id} className="rounded-[12px] border border-black/[0.06] bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                      <span className="flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 font-bold ${a.soort === "antwoord" ? "bg-[#f0edff] text-[#6250d6]" : a.soort === "afspraak" ? "bg-[#e9f8f1] text-[#0a7a4b]" : a.soort === "afmelding" || a.soort === "gewist" ? "bg-[#fdeef4] text-[#b0204f]" : "bg-black/[0.05] text-black/60"}`}>
                          {ACTIVITEIT_SOORTEN[a.soort] ?? a.soort}
                        </span>
                        <span className="text-black/45">
                          {a.bron === "sellbird" ? "Acquisitieprogramma" : a.door ?? "Beheer"}
                          {a.contact_id && naamVan.has(a.contact_id) && <> · {naamVan.get(a.contact_id)}</>}
                        </span>
                      </span>
                      <time dateTime={a.op} className="text-black/40">{tijdstip(a.op)}</time>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-[#1c1a4e]">{a.inhoud}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <BedrijfForm lead={lead} />
          <ContactenBeheer lead={lead} wis={wis} />
          <section className="acard space-y-2 p-5 text-[13px] text-black/55">
            <p>Herkomst in het acquisitieprogramma: {lead.bron ?? "onbekend"}{lead.campagne ? ` · campagne ${lead.campagne}` : ""}</p>
            <p>Aangemaakt {tijdstip(lead.created_at)} · laatst actief {tijdstip(lead.laatst_actief)}</p>
          </section>
          {magWissen && (
            <section className="acard space-y-3 border-[#e75387]/20 p-5" aria-labelledby="wissen-kop">
              <h2 id="wissen-kop" className="text-[15px] font-bold text-[#b0204f]">Verwijderen</h2>
              <p className="text-[13px] text-black/55">
                De kaart verwijderen haalt de lead met zijn hele tijdlijn weg; het bedrijf en de contactpersonen blijven in de lijsten staan. De persoonsgegevens van één persoon wissen (AVG) doe je bij die persoon, onder Bewerken.
              </p>
              <div className="flex flex-wrap gap-2">
                <ConfirmButton action={verwijderLead.bind(null, lead.id)} message="Deze kaart met zijn hele tijdlijn verwijderen? Het bedrijf en de contactpersonen blijven in de lijsten staan." className="abtn-ghost !text-[#b0204f]">
                  <LuTrash2 /> Kaart verwijderen
                </ConfirmButton>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
