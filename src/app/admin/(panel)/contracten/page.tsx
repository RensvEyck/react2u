import Link from "next/link";
import { requirePerm } from "@/lib/admin";
import { CONTRACT_SOORT, CONTRACT_WEERGAVE, contractWeergave, looptijdNu, soortVan, type Contract, type ContractSoort } from "@/lib/contracten";
import { aankondigbaar, actieveVersies, geldendeVersie, komendeVersies, type ContractVersie } from "@/lib/contractVersies";
import { standaardVersie } from "@/lib/contractTekst";
import { datumLang, datumOver, momentLang } from "@/lib/offertes";
import { LuChevronRight, LuDatabase, LuEye, LuScrollText, LuPlus, LuHandshake, LuClipboardList, LuHistory, LuMailPlus } from "react-icons/lu";

/**
 * Alle contracten (migratie 0031 en 0033): de basiscontracten met klanten en
 * de resellerovereenkomsten met partners. Wat er verstuurd en getekend is, en
 * van elk getekend basiscontract tot wanneer het loopt en tot wanneer het nog
 * kan worden opgezegd (artikel 1.1: telkens 12 maanden verlengd, 3 maanden
 * opzegtermijn). Een resellerovereenkomst loopt voor onbepaalde tijd.
 */

/** Een basiscontract waarvan de laatste dag om op te zeggen binnen drie maanden valt: tijd voor een gesprek over de verlenging. */
function opzeggenKrap(c: Contract, vandaag: string): boolean {
  if (c.status !== "getekend" || soortVan(c) !== "basiscontract" || !c.ingangsdatum || !c.einddatum) return false;
  const n = looptijdNu(c.ingangsdatum, c.einddatum, vandaag);
  return n.opzeggenUiterlijk >= vandaag && n.opzeggenUiterlijk <= datumOver(92);
}

const FILTERS: { soort: ContractSoort | null; label: string }[] = [
  { soort: null, label: "Alle" },
  { soort: "basiscontract", label: "Basiscontracten" },
  { soort: "reseller", label: "Resellerovereenkomsten" },
];

export default async function Contracten({ searchParams }: { searchParams: Promise<{ soort?: string }> }) {
  const { sb } = await requirePerm("bellijst");
  const filter = (await searchParams).soort;
  const gekozen: ContractSoort | null = filter === "reseller" || filter === "basiscontract" ? filter : null;
  const [{ data, error }, checklistRes, versieRes] = await Promise.all([
    sb.from("contracten").select("*").order("created_at", { ascending: false }).limit(300),
    sb.from("contract_checklists").select("contract_id").limit(1000),
    sb.from("contract_versies").select("*").limit(2000),
  ]);
  const tabel = !error || (error.code !== "PGRST205" && error.code !== "42P01");
  // Welke basiscontracten een ingevulde Checklist arbeidsomstandigheden hebben (0042).
  const metChecklist = new Set(((checklistRes.data as { contract_id: string }[] | null) || []).map((k) => k.contract_id));
  // Aangekondigde teksten per contract (0064); zonder de tabel gewoon leeg.
  const versiesPer = new Map<string, ContractVersie[]>();
  for (const v of (versieRes.data as ContractVersie[] | null) || []) versiesPer.set(v.contract_id, [...(versiesPer.get(v.contract_id) || []), v]);
  const vandaag = datumOver(0);
  const rijen = ((data as Contract[] | null) || []).map((c) => ({ c, w: contractWeergave(c) }));
  const alle = gekozen ? rijen.filter(({ c }) => soortVan(c) === gekozen) : rijen;
  const getekend = alle.filter(({ c }) => c.status === "getekend");
  const open = alle.filter(({ c }) => c.status === "verstuurd");
  const binnenkort = getekend.filter(({ c }) => opzeggenKrap(c, vandaag));
  // Getekende basiscontracten met een ouder tekstversie die via het wijzigingsbeding bijgewerkt kunnen worden.
  const aanTeKondigen = rijen.filter(({ c }) => aankondigbaar(c, versiesPer.get(c.id) || []) === "ja");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-[26px] font-bold text-[#312e82]">Contracten</h1>
          <p className="text-[14.5px] text-black/50">
            Het Basiscontract Arbodienstverlening met klanten en de Resellerovereenkomst met partners: stuur een link, de ander leest het, vult zijn gegevens in en tekent online.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/contracten/versie" className="abtn-ghost" title="Een nieuwe tekst van het basiscontract aankondigen bij klanten die al getekend hebben (artikel 8.4)"><LuMailPlus /> Tekst aankondigen</Link>
          <Link href="/admin/contracten/nieuw?soort=reseller" className="abtn-ghost"><LuHandshake /> Nieuwe resellerovereenkomst</Link>
          <Link href="/admin/contracten/nieuw" className="abtn"><LuPlus /> Nieuw basiscontract</Link>
        </div>
      </div>

      {aanTeKondigen.length > 0 && (
        <section className="acard flex flex-wrap items-center justify-between gap-4 border-[#312e82]/15 bg-[#eef0ff] p-5">
          <div className="flex items-start gap-3">
            <LuHistory className="mt-0.5 shrink-0 text-[20px] text-[#312e82]" />
            <div>
              <p className="font-heading text-[15px] font-bold text-[#312e82]">
                {aanTeKondigen.length === 1 ? "Eén getekend basiscontract heeft" : `${aanTeKondigen.length} getekende basiscontracten hebben`} nog een oudere tekst
              </p>
              <p className="mt-0.5 text-[13.5px] text-[#312e82]/75">
                De standaardtekst is nu de versie {standaardVersie("basiscontract")}. Via het wijzigingsbeding (artikel 8.4) kondig je de nieuwe tekst per mail aan; hij geldt dan na dertig dagen zonder nieuwe handtekening.
              </p>
            </div>
          </div>
          <Link href="/admin/contracten/versie" className="abtn"><LuMailPlus /> Nieuwe tekst aankondigen</Link>
        </section>
      )}

      {rijen.some(({ c }) => soortVan(c) === "reseller") && (
        <nav aria-label="Soort contract" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const hier = f.soort === gekozen;
            return (
              <Link
                key={f.label}
                href={f.soort ? `/admin/contracten?soort=${f.soort}` : "/admin/contracten"}
                aria-current={hier ? "page" : undefined}
                className={`apill transition-colors ${hier ? "bg-[#312e82] text-white" : "bg-black/[0.04] text-black/60 hover:bg-black/[0.08]"}`}
              >
                {f.label} <span className={hier ? "text-white/70" : "text-black/40"}>{f.soort ? rijen.filter(({ c }) => soortVan(c) === f.soort).length : rijen.length}</span>
              </Link>
            );
          })}
        </nav>
      )}

      {!tabel && (
        <div className="acard flex items-start gap-4 p-6">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef0ff] text-[18px] text-[#312e82]"><LuDatabase /></span>
          <p className="text-[14px] text-black/55">
            Contracten staan nog niet aan: voer{" "}
            <code className="rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[13px]">supabase/migrations/0031_contracten.sql</code> eerst uit in Supabase.
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Getekend" waarde={String(getekend.length)} sub={`${alle.length} contracten in totaal`} accent />
        <Kpi label="Wacht op ondertekening" waarde={String(open.length)} sub={`${alle.filter(({ w }) => w === "bekeken").length} al bekeken door de klant`} />
        {gekozen === "reseller" ? (
          <Kpi label="Partners met overeenkomst" waarde={String(new Set(getekend.map(({ c }) => c.partner_id || c.id)).size)} sub="getekend, voor onbepaalde tijd" />
        ) : (
          <Kpi label="Opzegtermijn loopt af" waarde={String(binnenkort.length)} sub="basiscontracten: binnen 3 maanden de laatste dag om op te zeggen" />
        )}
      </div>

      <section className="acard overflow-hidden">
        {alle.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef0ff] text-[22px] text-[#312e82]"><LuScrollText /></span>
            <p className="text-[15px] font-semibold text-[#1c1a4e]">Nog geen contracten</p>
            <p className="max-w-[440px] text-[13.5px] text-black/50">
              Maak er een voor een klant, of open een getekende offerte en kies daar Basiscontract: dan staat alles al klaar. Een resellerovereenkomst
              maak je het snelst vanuit de partner.
            </p>
            <Link href={gekozen === "reseller" ? "/admin/contracten/nieuw?soort=reseller" : "/admin/contracten/nieuw"} className="abtn mt-2">
              <LuPlus /> {gekozen === "reseller" ? "Nieuwe resellerovereenkomst" : "Nieuw basiscontract"}
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[14px]">
              <thead>
                <tr className="border-b border-black/[0.06] text-left text-[11.5px] font-bold uppercase tracking-[0.08em] text-black/45">
                  <th className="px-6 py-3">{gekozen === "reseller" ? "Partner" : "Klant"}</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Looptijd</th>
                  <th className="px-4 py-3">Laatste activiteit</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {alle.map(({ c, w }) => {
                  const s = CONTRACT_WEERGAVE[w];
                  const reseller = soortVan(c) === "reseller";
                  const n = !reseller && c.ingangsdatum && c.einddatum ? looptijdNu(c.ingangsdatum, c.einddatum, vandaag) : null;
                  const krap = opzeggenKrap(c, vandaag);
                  const versies = actieveVersies(versiesPer.get(c.id));
                  const geldend = geldendeVersie(versies, vandaag);
                  const komend = komendeVersies(versies, vandaag)[0];
                  const activiteit = c.getekend_at
                    ? `Getekend ${momentLang(c.getekend_at)}`
                    : c.laatst_bekeken_at
                      ? `Bekeken ${momentLang(c.laatst_bekeken_at)}`
                      : c.verstuurd_at
                        ? `Verstuurd ${momentLang(c.verstuurd_at)}`
                        : `Aangemaakt ${momentLang(c.created_at)}`;
                  return (
                    <tr key={c.id} className="border-b border-black/[0.05] last:border-b-0 hover:bg-black/[0.015]">
                      <td className="px-6 py-3.5">
                        <Link href={`/admin/contracten/${c.id}`} className="font-semibold text-[#1c1a4e] hover:text-[#312e82]">{c.bedrijf}</Link>
                        <p className="mt-0.5 text-[12.5px] text-black/45">
                          {c.nummer} · {CONTRACT_SOORT[soortVan(c)].naam}{c.offerte_kenmerk ? ` · ${c.offerte_kenmerk}` : ""}{c.afzender_naam ? ` · door ${c.afzender_naam}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-2">
                          <span className="apill" style={{ background: s.achter, color: s.kleur }}>{s.label}</span>
                          {c.aantal_bekeken > 0 && c.status !== "getekend" && <span className="inline-flex items-center gap-1 text-[12.5px] text-black/45"><LuEye /> {c.aantal_bekeken}</span>}
                          {metChecklist.has(c.id) && <span className="inline-flex items-center gap-1 text-[12.5px] text-[#0b5f5a]" title="Checklist arbeidsomstandigheden ingevuld"><LuClipboardList /> Checklist</span>}
                          {komend ? (
                            <span className="inline-flex items-center gap-1 text-[12.5px] text-[#312e82]" title={`Aangekondigd op ${datumLang(komend.aangekondigd_at)}: de tekst ${komend.tekst_versie} geldt vanaf ${datumLang(komend.vanaf)}`}><LuHistory /> Tekst {komend.tekst_versie} vanaf {datumLang(komend.vanaf)}</span>
                          ) : geldend ? (
                            <span className="inline-flex items-center gap-1 text-[12.5px] text-black/45" title={`Aangekondigd op ${datumLang(geldend.aangekondigd_at)}, geldt sinds ${datumLang(geldend.vanaf)}`}><LuHistory /> Tekst {geldend.tekst_versie}</span>
                          ) : null}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-black/60">
                        {reseller ? (
                          <>
                            <span className="block text-[#1c1a4e]">Onbepaalde tijd</span>
                            <span className="block text-[12.5px] text-black/45">{c.ingangsdatum ? `Sinds ${datumLang(c.ingangsdatum)}, opzeggen met 1 maand` : "Gaat in bij ondertekening"}</span>
                          </>
                        ) : c.status === "getekend" && n ? (
                          <>
                            <span className="block text-[#1c1a4e]">{n.verlengd ? "Verlengd tot" : n.begonnen ? "Loopt tot" : `Start ${datumLang(c.ingangsdatum)}, tot`} {datumLang(n.periodeEinde)}</span>
                            <span className={`block text-[12.5px] ${krap ? "font-semibold text-[#b25e09]" : "text-black/45"}`}>Opzeggen uiterlijk {datumLang(n.opzeggenUiterlijk)}</span>
                          </>
                        ) : (
                          <span>{datumLang(c.ingangsdatum)} tot en met {datumLang(c.einddatum)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-black/60">{activiteit}</td>
                      <td className="px-4 py-3.5 text-right">
                        <Link href={`/admin/contracten/${c.id}`} aria-label={`Open het contract voor ${c.bedrijf}`} className="text-black/30 hover:text-[#312e82]"><LuChevronRight /></Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, waarde, sub, accent }: { label: string; waarde: string; sub: string; accent?: boolean }) {
  return (
    <div className="acard p-5">
      <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-black/45">{label}</p>
      <p className={`mt-2 font-heading text-[28px] font-bold leading-none ${accent ? "text-[#0a7a4b]" : "text-[#1c1a4e]"}`}>{waarde}</p>
      <p className="mt-2 text-[12.5px] text-black/45">{sub}</p>
    </div>
  );
}
