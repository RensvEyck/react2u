import Link from "next/link";
import { trekVersieIn } from "@/app/admin/contractActions";
import ConfirmButton from "@/components/admin/ConfirmButton";
import VersieAankondigen, { type Kandidaat } from "@/components/admin/VersieAankondigen";
import { looptijdNu, versieTekst, type Contract } from "@/lib/contracten";
import { CONTRACT_EERDER, versieVan } from "@/lib/contractTekst";
import {
  AANKONDIGBAAR_UITLEG, BEZWAAR_TERMIJN, VERSIE_STAND, VERSIE_TERMIJN, wijzigingenZin,
  type Aankondigbaar, type ContractVersie, type VersieStand, type Wijzigingen,
} from "@/lib/contractVersies";
import { datumLang, momentLang } from "@/lib/offertes";
import { LuArrowLeft, LuBan, LuDatabase, LuEye, LuFileDown, LuHistory, LuInfo, LuMail } from "react-icons/lu";

export type VersiePaneelProps = {
  /** Of de tabel contract_versies bestaat (migratie 0064). */
  tabel: boolean;
  /** De huidige standaardversie van het basiscontract. */
  versie: string;
  vandaag: string;
  kandidaten: Kandidaat[];
  /** Getekende contracten met een oudere tekst zonder het beding, of met een aangepaste tekst. */
  zonderBeding: { c: Contract; kan: Aankondigbaar }[];
  /** Hoeveel contracten de huidige tekst al hebben of waar hij al is aangekondigd. */
  actueel: number;
  toelichting: string;
  w: Wijzigingen;
  rijen: { v: ContractVersie; c: Contract | null; stand: VersieStand }[];
  voorkeur?: string;
};

/**
 * De weergave van /admin/contracten/versie, los van het laden: zo kan een
 * proefpagina hem met voorbeeldgegevens tonen. Drie delen: wat er nu kan (de
 * contracten met het beding), wat niet kan en waarom, en wat er al is
 * aangekondigd, met intrekken zolang de tekst nog niet geldt.
 */
export default function VersiePaneel({ tabel, versie, vandaag, kandidaten, zonderBeding, actueel, toelichting, w, rijen, voorkeur }: VersiePaneelProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3">
        <Link href="/admin/contracten" className="inline-flex items-center gap-1.5 self-start text-[13.5px] font-semibold text-black/50 hover:text-[#312e82]">
          <LuArrowLeft /> Alle contracten
        </Link>
        <div>
          <h1 className="font-heading text-[26px] font-bold text-[#312e82]">Aangepaste tekst aankondigen</h1>
          <p className="max-w-[760px] text-[14.5px] text-black/50">
            De standaardtekst van het basiscontract is nu de versie <strong className="text-[#1c1a4e]">{versie}</strong>. Een getekend contract houdt de tekst die is
            getekend; met het wijzigingsbeding (artikel 8.4) mag React2u die tekst aanpassen aan gewijzigde wet- en regelgeving en de certificatieregeling. Je mailt
            de klant dan de nieuwe tekst met een toelichting en de ingangsdatum, en vanaf die dag geldt hij zonder nieuwe handtekening.
          </p>
        </div>
      </div>

      {!tabel && (
        <div className="acard flex items-start gap-4 p-6">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef0ff] text-[18px] text-[#312e82]"><LuDatabase /></span>
          <p className="text-[14px] text-black/55">
            Aankondigen staat nog niet aan: voer <code className="rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[13px]">supabase/migrations/0064_contract_versies.sql</code> eerst uit in Supabase.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="acard p-6">
          <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Nu aan te kondigen</h2>
          {kandidaten.length ? (
            <>
              <p className="mt-0.5 text-[13px] text-black/45">
                {kandidaten.length} getekende {kandidaten.length === 1 ? "basiscontract heeft" : "basiscontracten hebben"} een oudere tekst met het wijzigingsbeding.
              </p>
              <div className="mt-4">
                <VersieAankondigen kandidaten={kandidaten} versie={versie} vandaag={vandaag} toelichting={toelichting} voorkeur={voorkeur ? [voorkeur] : []} />
              </div>
            </>
          ) : (
            <div className="mt-3 flex items-start gap-3 rounded-[14px] bg-black/[0.025] p-4 text-[13.5px] text-black/60">
              <LuInfo className="mt-0.5 shrink-0 text-[16px] text-[#312e82]" />
              <p>
                Er is nu niets aan te kondigen.{" "}
                {zonderBeding.length
                  ? `${zonderBeding.length} getekende ${zonderBeding.length === 1 ? "contract heeft" : "contracten hebben"} een oudere tekst, maar zonder het beding (hieronder). `
                  : ""}
                {actueel ? `${actueel} ${actueel === 1 ? "contract heeft" : "contracten hebben"} de huidige tekst al, of hij is al aangekondigd.` : ""}
                {!zonderBeding.length && !actueel ? "Er zijn nog geen getekende basiscontracten." : ""}
              </p>
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <section className="acard p-6">
            <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Zo werkt het</h2>
            <ol className="mt-3 space-y-3 text-[13.5px] text-black/60">
              {[
                ["Mail met de tekst", "Elke klant krijgt een mail met je toelichting, de ingangsdatum en de volledige nieuwe tekst als pdf, op het adres waarmee het contract is getekend."],
                [`Ten minste ${VERSIE_TERMIJN} dagen`, "De ingangsdatum ligt ten minste 30 dagen na de mail; eerder alleen als de wet- of regelgeving dat voorschrijft."],
                ["Bezwaar", `Tegen een aanpassing die niet rechtstreeks uit wet- en regelgeving volgt kan de klant binnen ${BEZWAAR_TERMIJN} dagen schriftelijk bezwaar maken; dan blijft voor dat onderdeel de oude tekst gelden en overleg je.`],
                ["Vanaf de ingangsdatum", "Geldt de nieuwe tekst zonder nieuwe handtekening. De getekende versie en de hash blijven vastgelegd; de contractpagina toont beide."],
              ].map(([kop, tekst], i) => (
                <li key={kop} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef0ff] text-[11.5px] font-bold text-[#312e82]">{i + 1}</span>
                  <span><span className="block font-semibold text-[#1c1a4e]">{kop}</span>{tekst}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="acard p-6">
            <h2 className="flex items-center gap-2 font-heading text-[16px] font-bold text-[#312e82]"><LuHistory /> Versie {versie}</h2>
            <p className="mt-2 text-[13.5px] text-black/60">
              {wijzigingenZin(w) || "Geen verschil met de vorige tekst."}
              {CONTRACT_EERDER[0] && kandidaten.length === 0 ? ` (ten opzichte van de versie ${CONTRACT_EERDER[0].versie})` : ""}
            </p>
          </section>
        </aside>
      </div>

      {zonderBeding.length > 0 && (
        <section className="acard overflow-hidden">
          <div className="px-6 pt-6">
            <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Zonder wijzigingsbeding</h2>
            <p className="mt-0.5 max-w-[760px] text-[13px] text-black/45">
              Deze contracten houden hun tekst tot de klant instemt of je de nieuwe versie bij de verlenging aanzegt (opzegtermijn 3 maanden, artikel 1.1). Stuur dan een
              nieuw basiscontract ter ondertekening; daarin staat het beding wel.
            </p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-[14px]">
              <thead>
                <tr className="border-b border-black/[0.06] text-left text-[11.5px] font-bold uppercase tracking-[0.08em] text-black/45">
                  <th className="px-6 py-3">Klant</th>
                  <th className="px-4 py-3">Tekst</th>
                  <th className="px-4 py-3">Loopt tot</th>
                  <th className="px-4 py-3">Aanzeggen uiterlijk</th>
                </tr>
              </thead>
              <tbody>
                {zonderBeding.map(({ c, kan }) => {
                  const i = c.getekend_inhoud!;
                  const n = i.einddatum ? looptijdNu(i.ingangsdatum, i.einddatum, vandaag) : null;
                  return (
                    <tr key={c.id} className="border-b border-black/[0.05] last:border-b-0 hover:bg-black/[0.015]">
                      <td className="px-6 py-3.5">
                        <Link href={`/admin/contracten/${c.id}`} className="font-semibold text-[#1c1a4e] hover:text-[#312e82]">{c.bedrijf}</Link>
                        <p className="mt-0.5 text-[12.5px] text-black/45">{c.nummer} · getekend {datumLang(i.getekend_at)} door {i.getekend_naam}</p>
                      </td>
                      <td className="px-4 py-3.5 text-black/60" title={AANKONDIGBAAR_UITLEG[kan]}>{kan === "aangepast" ? "Aangepaste tekst" : `Versie ${versieVan(i.tekst)}`}</td>
                      <td className="px-4 py-3.5 text-black/60">{n ? datumLang(n.periodeEinde) : "–"}</td>
                      <td className="px-4 py-3.5 text-black/60">{n ? datumLang(n.opzeggenUiterlijk) : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="acard overflow-hidden">
        <div className="px-6 pt-6">
          <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Aangekondigd</h2>
          <p className="mt-0.5 text-[13px] text-black/45">Wat er per contract is gemaild, en vanaf wanneer het geldt. Intrekken kan zolang de tekst nog niet geldt; laat de klant dat dan zelf weten.</p>
        </div>
        {rijen.length === 0 ? (
          <p className="px-6 pb-6 pt-4 text-[14px] text-black/45">Nog niets aangekondigd.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-[14px]">
              <thead>
                <tr className="border-b border-black/[0.06] text-left text-[11.5px] font-bold uppercase tracking-[0.08em] text-black/45">
                  <th className="px-6 py-3">Klant</th>
                  <th className="px-4 py-3">Tekst</th>
                  <th className="px-4 py-3">Geldt vanaf</th>
                  <th className="px-4 py-3">Aangekondigd</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rijen.map(({ v, c, stand }) => {
                  const s = VERSIE_STAND[stand];
                  return (
                    <tr key={v.id} className="border-b border-black/[0.05] last:border-b-0 hover:bg-black/[0.015]">
                      <td className="px-6 py-3.5">
                        {c ? <Link href={`/admin/contracten/${c.id}`} className="font-semibold text-[#1c1a4e] hover:text-[#312e82]">{c.bedrijf}</Link> : <span className="text-black/45">Onbekend contract</span>}
                        {c && <p className="mt-0.5 text-[12.5px] text-black/45">{c.nummer} · getekend met de tekst {versieTekst(c.getekend_inhoud!.tekst_versie)}</p>}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <span className="text-[#1c1a4e]">Versie {v.tekst_versie}</span>
                          <span className="apill" style={{ background: s.achter, color: s.kleur }}>{s.label}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-black/60">{datumLang(v.vanaf)}{v.wettelijk ? <span className="block text-[12px] text-black/45">eerder: wettelijk vereist</span> : null}</td>
                      <td className="px-4 py-3.5 text-black/60">
                        <span className="block">{momentLang(v.aangekondigd_at)}</span>
                        <span className="block text-[12.5px] text-black/45">{v.aan ? `naar ${v.aan}` : "niet gemaild"}{v.aangekondigd_door ? ` · door ${v.aangekondigd_door}` : ""}</span>
                        {v.ingetrokken_at && <span className="block text-[12.5px] text-black/45">Ingetrokken {momentLang(v.ingetrokken_at)}{v.ingetrokken_door ? ` (${v.ingetrokken_door})` : ""}</span>}
                      </td>
                      <td className="px-4 py-3.5">
                        {c && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <a href={`/admin/contractvoorbeeld/${c.id}/versie/mail?v=${v.id}`} target="_blank" rel="noopener" className="abtn-ghost !py-1 text-[12.5px]" title="De mail zoals de klant hem kreeg" aria-label="De mail"><LuMail /></a>
                            <a href={`/admin/contractvoorbeeld/${c.id}/versie?v=${v.id}`} target="_blank" rel="noopener" className="abtn-ghost !py-1 text-[12.5px]" title="De pdf met de aangepaste tekst" aria-label="De pdf"><LuFileDown /></a>
                            <Link href={`/admin/contractvoorbeeld/${c.id}`} target="_blank" className="abtn-ghost !py-1 text-[12.5px]" title="Zoals de klant het ziet" aria-label="Zoals de klant het ziet"><LuEye /></Link>
                            {stand === "komt" && (
                              <ConfirmButton
                                action={trekVersieIn.bind(null, c.id, v.id)}
                                message={`De aankondiging van de tekst ${v.tekst_versie} bij ${c.bedrijf} intrekken? De klant kreeg de mail al; laat hem zelf weten dat de tekst niet ingaat.`}
                                className="abtn-ghost !py-1 text-[12.5px] text-[#b42318]"
                              >
                                <LuBan /> Intrekken
                              </ConfirmButton>
                            )}
                          </div>
                        )}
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
