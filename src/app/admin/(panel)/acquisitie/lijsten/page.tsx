import { requirePerm } from "@/lib/admin";
import { AcquisitieKop, NogNietAan } from "@/components/admin/acquisitie/bits";
import Lijsten, { type LijstBedrijf } from "@/components/admin/acquisitie/Lijsten";
import { isMissingTable } from "@/lib/dbErrors";
import { haalBeschermdeRijen } from "@/lib/acquisitieDb";
import { alleRijen } from "@/lib/alleRijen";
import { beschermdDoor, bronLabel, maakBescherming, trefferTekst } from "@/lib/beschermd";

/**
 * Lijsten: bedrijven importeren of met de hand toevoegen, filteren, en een
 * selectie exporteren als CSV voor `sellbird import`.
 */
export default async function LijstenPagina() {
  const { sb } = await requirePerm("bellijst");
  type Rij = { id: string; naam: string; website: string | null; plaats: string | null; branche: string | null; bron: string; created_at: string; contacten: { id: string; email: string | null; opt_out: boolean; gewist_at: string | null }[] | null; leads: { fase: string }[] | null };
  // In blokken op id (lib/alleRijen.ts: Supabase geeft er hooguit 1000 per keer), daarna nieuwste eerst.
  const { rijen: data, fout: error } = await alleRijen<Rij>(
    (van, tot) => sb
      .from("acquisitie_bedrijven")
      .select("id, naam, website, plaats, branche, bron, created_at, contacten:acquisitie_contacten(id, email, opt_out, gewist_at), leads:acquisitie_leads(fase)")
      .order("id")
      .range(van, tot),
    { max: 20_000 }
  );
  data.sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (error && isMissingTable(error)) return <><AcquisitieKop actief="lijsten" titel="Lijsten" /><NogNietAan /></>;

  const [rijenBeschermd, { data: gezienData }] = await Promise.all([
    haalBeschermdeRijen(sb),
    sb.from("acquisitie_beschermd_gezien").select("email, naam, bedrijf, bron, event_type, eerste_at, laatste_at, aantal").order("laatste_at", { ascending: false }).limit(200),
  ]);
  const bescherming = rijenBeschermd ? maakBescherming(rijenBeschermd) : null;
  const gezien = (gezienData as { email: string; naam: string | null; bedrijf: string | null; bron: string; event_type: string | null; laatste_at: string; aantal: number }[] | null) || [];

  const bedrijven: LijstBedrijf[] = data.map((b) => {
    const cs = b.contacten || [];
    return {
      id: b.id, naam: b.naam, plaats: b.plaats, branche: b.branche, bron: b.bron, created_at: b.created_at,
      contacten: cs.length,
      bruikbaar: cs.filter((c) => c.email && !c.opt_out && !c.gewist_at).length,
      afgemeld: cs.filter((c) => c.opt_out).length,
      fase: (b.leads || [])[0]?.fase ?? null,
      // Op het klantenbord, in een offerte, contract, ...: nooit exporteren (0069; de bellijst mag wel, 0070).
      beschermd: (() => {
        if (!bescherming) return null;
        const t = beschermdDoor(bescherming, { bedrijf: b.naam, website: b.website })
          ?? cs.map((c) => beschermdDoor(bescherming, { email: c.email })).find(Boolean) ?? null;
        return t ? trefferTekst(t) : null;
      })(),
    };
  });

  return (
    <>
      <AcquisitieKop actief="lijsten" titel="Lijsten" uitleg="Zet bedrijven klaar, kies een selectie en exporteer die voor het acquisitieprogramma. Bestaande relaties (klantenbord, offertes, contracten en meer; de bellijst mag wel) en afgemelde of gewiste contacten gaan nooit mee." />
      {!bescherming && (
        <p role="alert" className="acard mb-4 border-l-4 border-[#b0204f] p-4 text-[13.5px] text-[#b0204f]">
          De lijst met bestaande relaties kon niet worden geladen. Exporteren en importeren zijn uit voorzorg geblokkeerd tot dat weer lukt.
        </p>
      )}
      {gezien.length > 0 && (
        <section className="acard mb-6 border-l-4 border-[#eda100] p-5" aria-labelledby="kop-gezien">
          <h2 id="kop-gezien" className="text-[15px] font-bold text-[#1c1a4e]">Het acquisitieprogramma noemde bestaande relaties ({gezien.length})</h2>
          <p className="mt-1 text-[13px] text-black/60">
            Deze mensen staan al bij React2u. Het beheer heeft er niets van aangemaakt, maar het acquisitieprogramma kan ze gemaild hebben. Zet ze daar op de blokkadelijst en controleer of de automatische nooit-benaderen-lijst draait.
          </p>
          <ul className="mt-3 divide-y divide-black/[0.06] text-[13.5px]">
            {gezien.map((g) => (
              <li key={g.email} className="flex flex-wrap items-baseline gap-x-3 py-2">
                <span className="font-semibold text-[#1c1a4e]">{g.bedrijf || g.naam || g.email}</span>
                <span className="text-black/55">{g.email}</span>
                <span className="text-black/45">{bronLabel(g.bron)}</span>
                <span className="ml-auto text-[12px] text-black/40">{g.aantal}× · laatst {new Date(g.laatste_at).toLocaleDateString("nl-NL", { timeZone: "Europe/Amsterdam" })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Lijsten bedrijven={bedrijven} />
    </>
  );
}
