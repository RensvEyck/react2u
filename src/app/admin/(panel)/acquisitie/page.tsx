import { requirePerm } from "@/lib/admin";
import { isMissingTable } from "@/lib/dbErrors";
import { haalBeschermdeRijen, haalLeads, haalTeam } from "@/lib/acquisitieDb";
import { beschermdDoor, maakBescherming, trefferTekst } from "@/lib/beschermd";
import Bord from "@/components/admin/acquisitie/Bord";
import { AcquisitieKop, NogNietAan } from "@/components/admin/acquisitie/bits";

/**
 * Koude acquisitie (0068): het pipelinebord met de leads die Sellbird meldt.
 * Een eigen omgeving, los van de bellijst en het klantenbord; pas bij een
 * offerte stapt een lead over naar het gewone traject.
 */
export default async function AcquisitiePagina() {
  const { sb, admin, user } = await requirePerm("bellijst");
  const [{ leads, fout }, team, rijenBeschermd] = await Promise.all([haalLeads(sb), haalTeam(sb), haalBeschermdeRijen(sb)]);
  // Koude leads die intussen een bestaande relatie zijn (klantenbord, bellijst, ...; 0069), behalve
  // wie via koude acquisitie zelf een offerte kreeg: die hoort daar juist.
  const beschermd: Record<string, string> = {};
  if (rijenBeschermd) {
    const b = maakBescherming(rijenBeschermd);
    for (const l of leads) {
      if (l.offerte_id || l.fase === "klant") continue;
      const t = beschermdDoor(b, { email: l.contact?.email, bedrijf: l.bedrijf?.naam, website: l.bedrijf?.website });
      if (t) beschermd[l.id] = trefferTekst(t);
    }
  }

  return (
    <>
      <AcquisitieKop
        actief="bord"
        titel="Pipeline"
        uitleg="Leads uit Sellbird per fase. Sleep een kaart naar een andere kolom om de fase te wijzigen; dat komt in de tijdlijn van de lead. Concepten keur je goed in Sellbird zelf."
      />
      {fout && isMissingTable(fout) ? (
        <NogNietAan />
      ) : leads.length === 0 ? (
        <div className="acard p-8 text-center text-[14px] text-black/55">
          Nog geen leads. Zodra Sellbird een event stuurt naar <code className="rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[13px]">/api/sellbird/webhook</code>, verschijnen ze hier. Zie docs/sellbird.md voor het instellen.
        </div>
      ) : (
        <Bord leads={leads} team={team} ik={admin.email} ikId={user.id} beschermd={beschermd} />
      )}
    </>
  );
}
