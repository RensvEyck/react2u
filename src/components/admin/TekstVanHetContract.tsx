import Link from "next/link";
import { trekVersieIn } from "@/app/admin/contractActions";
import ConfirmButton from "@/components/admin/ConfirmButton";
import { versieTekst, type Contract } from "@/lib/contracten";
import { standaardVersie } from "@/lib/contractTekst";
import { AANKONDIGBAAR_UITLEG, aankondigbaar, actieveVersies, geldendeVersie, VERSIE_STAND, versieStand, type ContractVersie } from "@/lib/contractVersies";
import { datumLang, momentLang } from "@/lib/offertes";
import { LuFileDown, LuMail, LuMailPlus, LuUndo2 } from "react-icons/lu";

/**
 * Welke tekst het getekende basiscontract heeft en wat er via het
 * wijzigingsbeding (0064) is aangekondigd: de getekende versie, de geldende of
 * komende aangepaste tekst, en per aankondiging de mail, de pdf en intrekken
 * zolang de tekst nog niet geldt. Zonder beding: alleen de uitleg waarom
 * aankondigen niet kan.
 */
export default function TekstVanHetContract({ c, versies }: { c: Contract; versies: ContractVersie[] }) {
  const inhoud = c.getekend_inhoud!;
  const actief = actieveVersies(versies);
  const geldend = geldendeVersie(actief);
  const kan = aankondigbaar(c, versies);
  const standaard = standaardVersie("basiscontract");
  return (
    <section className="acard p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Tekst van het contract</h2>
          <p className="mt-1 text-[13.5px] text-black/55">
            Getekend met de tekst {versieTekst(inhoud.tekst_versie, "basiscontract")}.{" "}
            {geldend ? `Sinds ${datumLang(geldend.vanaf)} geldt de aangepaste tekst ${geldend.tekst_versie}.` : `De standaardtekst is nu de versie ${standaard}.`}
          </p>
        </div>
        {kan === "ja" ? (
          <Link href={`/admin/contracten/versie?contract=${c.id}`} className="abtn !py-1.5 text-[13px]"><LuMailPlus /> Tekst {standaard} aankondigen</Link>
        ) : kan !== "actueel" && kan !== "al-aangekondigd" ? (
          <span className="apill bg-black/[0.04] text-black/55" title={AANKONDIGBAAR_UITLEG[kan]}>{kan === "geen-beding" ? "Geen wijzigingsbeding" : kan === "aangepast" ? "Aangepaste tekst" : AANKONDIGBAAR_UITLEG[kan]}</span>
        ) : null}
      </div>
      {kan === "geen-beding" && (
        <p className="mt-3 rounded-[12px] bg-[#fff4e5] p-3 text-[13.5px] text-[#7a4a06]">
          {AANKONDIGBAAR_UITLEG["geen-beding"]}
        </p>
      )}
      {versies.length > 0 && (
        <ol className="mt-4 divide-y divide-black/[0.06]">
          {versies.map((v) => {
            const stand = versieStand(v, versies);
            const sv = VERSIE_STAND[stand];
            return (
              <li key={v.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-[#1c1a4e]">
                    Tekst {v.tekst_versie}
                    <span className="apill" style={{ background: sv.achter, color: sv.kleur }}>{sv.label}</span>
                    {v.wettelijk && <span className="apill bg-[#fff4e5] text-[#7a4a06]">Wettelijk, korte termijn</span>}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-black/50">
                    {stand === "komt" ? "Geldt vanaf" : stand === "ingetrokken" ? "Zou gelden vanaf" : "Geldt sinds"} {datumLang(v.vanaf)} · aangekondigd {momentLang(v.aangekondigd_at)} aan {v.aan}{v.aangekondigd_door ? ` door ${v.aangekondigd_door}` : ""}
                    {v.ingetrokken_at && <> · ingetrokken {momentLang(v.ingetrokken_at)}{v.ingetrokken_door === "mail mislukt" ? ", omdat de mail niet wegkwam" : v.ingetrokken_door ? ` door ${v.ingetrokken_door}` : ""}</>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={`/admin/contractvoorbeeld/${c.id}/versie/mail?v=${v.id}`} target="_blank" className="abtn-ghost !py-1.5 text-[13px]" title="De aankondigingsmail zoals de klant hem kreeg"><LuMail /> Mail</a>
                  <a href={`/admin/contractvoorbeeld/${c.id}/versie?v=${v.id}`} target="_blank" className="abtn-ghost !py-1.5 text-[13px]" title="De pdf van de aangepaste tekst"><LuFileDown /> Pdf</a>
                  {stand === "komt" && (
                    <ConfirmButton
                      action={trekVersieIn.bind(null, c.id, v.id)}
                      message={`De aankondiging van de tekst ${v.tekst_versie} intrekken? De klant krijgt daar geen mail over; laat het hem zelf weten, met uitleg.`}
                      className="abtn-ghost !py-1.5 text-[13px] text-[#b42318]"
                    >
                      <LuUndo2 /> Intrekken
                    </ConfirmButton>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
