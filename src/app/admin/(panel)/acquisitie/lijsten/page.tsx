import { requirePerm } from "@/lib/admin";
import { AcquisitieKop, NogNietAan } from "@/components/admin/acquisitie/bits";
import Lijsten, { type LijstBedrijf } from "@/components/admin/acquisitie/Lijsten";
import { isMissingTable } from "@/lib/dbErrors";

/**
 * Lijsten: bedrijven importeren of met de hand toevoegen, filteren, en een
 * selectie exporteren als CSV voor `sellbird import`.
 */
export default async function LijstenPagina() {
  const { sb } = await requirePerm("bellijst");
  const { data, error } = await sb
    .from("acquisitie_bedrijven")
    .select("id, naam, plaats, branche, bron, created_at, contacten:acquisitie_contacten(id, email, opt_out, gewist_at), leads:acquisitie_leads(fase)")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error && isMissingTable(error)) return <><AcquisitieKop actief="lijsten" titel="Lijsten" /><NogNietAan /></>;

  type Rij = { id: string; naam: string; plaats: string | null; branche: string | null; bron: string; created_at: string; contacten: { id: string; email: string | null; opt_out: boolean; gewist_at: string | null }[] | null; leads: { fase: string }[] | null };
  const bedrijven: LijstBedrijf[] = ((data as Rij[] | null) || []).map((b) => {
    const cs = b.contacten || [];
    return {
      id: b.id, naam: b.naam, plaats: b.plaats, branche: b.branche, bron: b.bron, created_at: b.created_at,
      contacten: cs.length,
      bruikbaar: cs.filter((c) => c.email && !c.opt_out && !c.gewist_at).length,
      afgemeld: cs.filter((c) => c.opt_out).length,
      fase: (b.leads || [])[0]?.fase ?? null,
    };
  });

  return (
    <>
      <AcquisitieKop actief="lijsten" titel="Lijsten" uitleg="Zet bedrijven klaar, kies een selectie en exporteer die voor sellbird import. Afgemelde en gewiste contacten gaan nooit mee." />
      <Lijsten bedrijven={bedrijven} />
    </>
  );
}
