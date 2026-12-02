import { requirePerm } from "@/lib/admin";
import VersiePaneel from "@/components/admin/VersiePaneel";
import type { Kandidaat } from "@/components/admin/VersieAankondigen";
import { soortVan, type Contract } from "@/lib/contracten";
import { CONTRACT_EERDER, CONTRACT_STANDAARD, standaardVersie, versieVan } from "@/lib/contractTekst";
import { aankondigbaar, standaardToelichting, versieOntvanger, versieStand, wijzigingen, type ContractVersie } from "@/lib/contractVersies";
import { datumOver } from "@/lib/offertes";

/**
 * Een aangepaste tekst aankondigen (migratie 0064): de huidige standaardtekst
 * bij de getekende basiscontracten met een oudere tekst, op grond van artikel
 * 8.4. Hier alleen het laden en beoordelen; de weergave staat in
 * components/admin/VersiePaneel.tsx.
 */
export default async function VersieAankondigenPagina({ searchParams }: { searchParams: Promise<{ contract?: string }> }) {
  const { sb } = await requirePerm("bellijst");
  const voorkeur = (await searchParams).contract;
  const [{ data }, versiesRes] = await Promise.all([
    sb.from("contracten").select("*").eq("status", "getekend").order("getekend_at", { ascending: false }).limit(500),
    sb.from("contract_versies").select("*").order("aangekondigd_at", { ascending: false }).limit(2000),
  ]);
  const tabel = !versiesRes.error || (versiesRes.error.code !== "PGRST205" && versiesRes.error.code !== "42P01");
  const versies = (versiesRes.data as ContractVersie[] | null) || [];
  const vandaag = datumOver(0);
  const versie = standaardVersie("basiscontract");
  const contracten = ((data as Contract[] | null) || []).filter((c) => soortVan(c) === "basiscontract" && c.getekend_inhoud);
  const per = (c: Contract) => versies.filter((v) => v.contract_id === c.id);
  const beoordeeld = contracten.map((c) => ({ c, kan: aankondigbaar(c, per(c)) }));
  const kandidaten: Kandidaat[] = beoordeeld
    .filter(({ kan }) => kan === "ja")
    .map(({ c }) => ({
      id: c.id, bedrijf: c.bedrijf, nummer: c.nummer, versie: versieVan(c.getekend_inhoud!.tekst) ?? "aangepast",
      getekendOp: c.getekend_inhoud!.getekend_at, getekendDoor: c.getekend_inhoud!.getekend_naam, aan: versieOntvanger(c),
    }));
  const zonderBeding = beoordeeld.filter(({ kan }) => kan === "geen-beding" || kan === "aangepast");
  const actueel = beoordeeld.filter(({ kan }) => kan === "actueel" || kan === "al-aangekondigd").length;
  // De toelichting begint bij wat er veranderde ten opzichte van de tekst van het eerste contract, anders van de vorige standaard.
  const oud = kandidaten.length ? contracten.find((c) => c.id === kandidaten[0].id)!.getekend_inhoud!.tekst : CONTRACT_EERDER[0]?.tekst ?? CONTRACT_STANDAARD;
  const w = wijzigingen(oud, CONTRACT_STANDAARD);
  const toelichting = standaardToelichting(versie, w);
  const rijen = versies.map((v) => ({ v, c: contracten.find((c) => c.id === v.contract_id) ?? null, stand: versieStand(v, versies.filter((x) => x.contract_id === v.contract_id), vandaag) }));

  return <VersiePaneel tabel={tabel} versie={versie} vandaag={vandaag} kandidaten={kandidaten} zonderBeding={zonderBeding} actueel={actueel} toelichting={toelichting} w={w} rijen={rijen} voorkeur={voorkeur} />;
}
