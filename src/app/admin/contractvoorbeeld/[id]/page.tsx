import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/admin";
import ContractPagina from "@/components/contract/ContractPagina";
import type { ChecklistStand } from "@/lib/contractChecklist";
import type { Contract, ContractPubliek } from "@/lib/contracten";
import { actieveVersies, type ContractVersie } from "@/lib/contractVersies";
import { offerteHuisstijl } from "@/lib/offerteHuisstijl";

export const dynamic = "force-dynamic";

/**
 * Het contract zoals de klant het ziet, ook als het nog een concept is. Buiten
 * het paneel (geen zijmenu), zoals het offertevoorbeeld; de gegevens komen met
 * je eigen sessie uit de database, zonder het bezoek te tellen.
 */
export default async function ContractVoorbeeld({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requirePerm("bellijst");
  const [{ data }, { data: checklist }, { data: versies }, huis] = await Promise.all([
    sb.from("contracten").select("*").eq("id", id).maybeSingle(),
    sb.from("contract_checklists").select("*").eq("contract_id", id).maybeSingle(),
    sb.from("contract_versies").select("*").eq("contract_id", id),
    offerteHuisstijl(),
  ]);
  if (!data) notFound();
  const contract: ContractPubliek = data as Contract;
  return (
    <ContractPagina
      contract={contract}
      modus="voorbeeld"
      contact={huis.contact}
      checklist={(checklist as ChecklistStand | null) ?? null}
      versies={actieveVersies((versies as ContractVersie[] | null) || [])}
    />
  );
}
