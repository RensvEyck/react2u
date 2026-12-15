import { requirePerm } from "@/lib/admin";
import { isMissingTable } from "@/lib/dbErrors";
import { isSegment, SEGMENTEN, type Segment } from "@/lib/acquisitie";
import { haalBeschermdeRijen, haalLeads, haalTeam } from "@/lib/acquisitieDb";
import { beschermdDoor, maakBescherming, trefferTekst } from "@/lib/beschermd";
import Bord from "@/components/admin/acquisitie/Bord";
import { AcquisitieKop, BordKeuze, NogNietAan } from "@/components/admin/acquisitie/bits";

/**
 * Koude acquisitie (0068): het pipelinebord met de leads die Sellbird meldt.
 * Een eigen omgeving, los van de bellijst en het klantenbord; pas bij een
 * offerte stapt een lead over naar het gewone traject.
 *
 * Drie borden (0072, Rens 14 dec 2026): MKB Nederland, Flexbranche en
 * Partnerprogramma. Welk bord open staat, staat in de url (`?bord=flex`), zodat
 * een link naar een bord te delen is; zonder keuze het MKB-bord.
 */
export default async function AcquisitiePagina({ searchParams }: { searchParams: Promise<{ bord?: string }> }) {
  const { bord } = await searchParams;
  const segment: Segment = isSegment(bord) ? bord : "mkb";
  const { sb, admin, user } = await requirePerm("bellijst");
  const [{ leads: alle, fout }, team, rijenBeschermd] = await Promise.all([haalLeads(sb), haalTeam(sb), haalBeschermdeRijen(sb)]);
  const leads = alle.filter((l) => (l.bedrijf?.segment ?? "mkb") === segment);
  const aantallen = Object.fromEntries(SEGMENTEN.map((s) => [s.key, alle.filter((l) => (l.bedrijf?.segment ?? "mkb") === s.key).length])) as Record<Segment, number>;
  // Koude leads die intussen een bestaande relatie zijn (klantenbord, bellijst, ...; 0069), behalve
  // wie via koude acquisitie zelf een offerte kreeg: die hoort daar juist.
  const beschermd: Record<string, string> = {};
  if (rijenBeschermd) {
    const b = maakBescherming(rijenBeschermd);
    for (const l of leads) {
      if (l.offerte_id || l.fase === "klant") continue;
      // Eén kaart per bedrijf (0073): elk adres op de kaart telt.
      const adressen = l.contacten.map((c) => c.email).filter(Boolean);
      for (const email of adressen.length ? adressen : [null]) {
        const t = beschermdDoor(b, { email, bedrijf: l.bedrijf?.naam, website: l.bedrijf?.website });
        if (t) { beschermd[l.id] = trefferTekst(t); break; }
      }
    }
  }
  const gekozen = SEGMENTEN.find((s) => s.key === segment)!;

  return (
    <>
      <AcquisitieKop
        actief="bord"
        titel="Pipeline"
        uitleg="Eén kaart per bedrijf, met de contactpersonen erop, per fase. Sleep een kaart naar een andere kolom om de fase te wijzigen; dat komt in de tijdlijn. De mails zelf schrijft en verstuurt het acquisitieprogramma."
      />
      {fout && isMissingTable(fout) ? (
        <NogNietAan />
      ) : (
        <>
          <BordKeuze actief={segment} aantallen={aantallen} />
          {alle.length === 0 ? (
            <div className="acard p-8 text-center text-[14px] text-black/55">
              Nog geen leads. Zodra het acquisitieprogramma een event stuurt naar <code className="rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[13px]">/api/sellbird/webhook</code>, verschijnen ze hier. Zie docs/sellbird.md voor het instellen.
            </div>
          ) : leads.length === 0 ? (
            <div className="acard p-8 text-center text-[14px] text-black/55">
              Nog geen leads op het bord {gekozen.label}. Een lead komt hier via zijn branche; op de leadpagina kun je een bedrijf naar een ander bord zetten.
            </div>
          ) : (
            <Bord key={segment} leads={leads} team={team} ik={admin.email} ikId={user.id} beschermd={beschermd} />
          )}
        </>
      )}
    </>
  );
}
