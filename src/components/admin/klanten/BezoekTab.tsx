import Link from "next/link";
import { LuEye, LuCalendarDays, LuMousePointerClick, LuRoute } from "react-icons/lu";
import type { Session } from "@/lib/companies";
import {
  besteBelmoment, heatmapRijen, herkenning, kerncijfers, ontdubbel, routes, sessiesMetHash, uurdagRaster, type OfferteKort,
} from "@/lib/klantBezoek";
import type { KlantBezoekData } from "@/lib/klantBezoekDb";
import { datumLang, momentLang } from "@/lib/offertes";
import { Kerncijfer, MigratieNodig } from "@/components/admin/Kerncijfer";
import { interesse as interesseVan, SLEUTELPAGINAS } from "@/lib/interesse";
import { INTERESSE_ICOON, INTERESSE_KLEUR } from "@/components/admin/InteresseChips";
import Bezoeken from "@/components/admin/bezoek/Bezoeken";
import Heatmap from "@/components/admin/bezoek/Heatmap";
import OfferteRoute from "@/components/admin/bezoek/OfferteRoute";
import UurdagRaster from "@/components/admin/bezoek/UurdagRaster";

/**
 * Het tabblad Bezoek en route op de stamkaart (migratie 0071): hoe we deze
 * klant op de site herkennen, de kerncijfers, de heatmap van wat hij bekeek,
 * wanneer hij op de site is (met het beste belmoment), de route van het eerste
 * bezoek naar de offerte, en alle bezoeken op volgorde. De rekenregels staan
 * in lib/klantBezoek.ts; wat hier binnenkomt haalt lib/klantBezoekDb.ts op.
 */
export default function BezoekTab({
  klant, data, offertes, metBezoek, kennisPaden,
}: {
  klant: { id: string; bedrijf: string };
  data: KlantBezoekData;
  offertes: OfferteKort[];
  metBezoek: boolean;
  kennisPaden: ReadonlySet<string>;
}) {
  if (!data.aan) {
    return <MigratieNodig bestand="0071_klant_bezoek.sql" wat="Het tabblad Bezoek koppelt de persoonlijke links en de aanvragen van een klant aan het sitebezoek van die dag." />;
  }
  const h = herkenning(data.bezoekers, data.berichten, data.netwerk);
  const alle = [...data.views, ...data.netwerk];
  const cijfers = kerncijfers(alle);
  const rijen = heatmapRijen(alle, kennisPaden);
  const raster = uurdagRaster(alle);
  const belmoment = besteBelmoment(raster);
  const sessies: Session[] = sessiesMetHash(alle);
  const alleRoutes = routes({ offertes, gebeurtenissen: data.gebeurtenissen, berichten: data.berichten, views: alle, klikken: data.klikken });
  const leeg = alle.length === 0;
  // Interesse: de weergaven (één keer per weergave, ook als hij via een link én het netwerk binnenkwam) plus de gemeten secties (0075).
  const sig = interesseVan([...ontdubbel(alle), ...data.secties]);

  return (
    <div className="space-y-6" data-bezoektab>
      {/* Hoe we deze klant op de site herkennen */}
      <section className="acard p-4 sm:p-5" aria-labelledby="kb-herkenning">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="kb-herkenning" className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-black/45">Hoe we {klant.bedrijf} op de site herkennen</h2>
            {h.wegen.length ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {h.wegen.map((w) => (
                  <li key={w.label} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-medium ${w.soort === "link" ? "bg-[#eef0ff] text-[#312e82]" : w.soort === "aanvraag" ? "bg-[#fdeef4] text-[#b8285a]" : "bg-[#e6f7f4] text-[#0a7a4b]"}`}>
                    {w.label} <span className="rounded-full bg-white/70 px-1.5 text-[11px] tabular-nums">{w.aantal}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 max-w-[70ch] text-[13.5px] text-black/55">
                Nog niets. Zodra iemand van {klant.bedrijf} een persoonlijke link opent (offerte, brochure, contract, onboarding, evaluatie) of een formulier verstuurt, weten we welke dag dat was en komen de pagina&apos;s van die dag hier te staan.
                {metBezoek ? " Komt het bedrijf vanaf zijn eigen netwerk, dan telt dat ook mee." : ""}
              </p>
            )}
          </div>
          <p className="max-w-[34ch] text-[12px] leading-snug text-black/40">
            Alleen de dagen waarop de klant zich kenbaar maakte. Geen IP-adressen; de bezoekershash wisselt elke nacht.
          </p>
        </div>
      </section>

      {!leeg && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kerncijfer label="Bezoeken" waarde={String(cijfers.bezoeken)} sub={`op ${cijfers.dagen} ${cijfers.dagen === 1 ? "dag" : "dagen"}`} />
          <Kerncijfer label="Pagina's bekeken" waarde={String(cijfers.paginas)} sub={`${rijen.reduce((n, r) => n + r.cellen.filter((c) => c.weergaven).length, 0)} verschillende`} />
          <Kerncijfer label="Eerste bezoek" waarde={cijfers.eerste ? datumLang(cijfers.eerste) : "–"} sub={cijfers.eerste ? momentLang(cijfers.eerste).split(" om ")[1] : undefined} />
          <Kerncijfer label="Laatste bezoek" waarde={cijfers.laatst ? datumLang(cijfers.laatst) : "–"} sub={cijfers.laatst ? momentLang(cijfers.laatst).split(" om ")[1] : undefined} />
        </div>
      )}

      {/* Interesse (lib/interesse.ts): bekeek deze klant naast het contactformulier ook de prijzen en overstappen? */}
      {!leeg && (
        <section className="acard p-4 sm:p-5" aria-labelledby="kb-interesse" data-interesse-blok>
          <h2 id="kb-interesse" className="font-heading text-[16px] font-bold text-[#312e82]">Interesse</h2>
          <p className="mb-3 text-[13px] text-black/50">Bekeek {klant.bedrijf} naast het contactformulier ook de prijzen en overstappen?</p>
          <ul className="grid gap-3 sm:grid-cols-3">
            {SLEUTELPAGINAS.map((sp) => {
              const s = sig.find((x) => x.key === sp.key);
              const Icoon = INTERESSE_ICOON[sp.key];
              return (
                <li key={sp.key} data-interesse={sp.key} data-bekeken={s ? "ja" : "nee"} className={`rounded-xl border p-3.5 ${s ? `border-transparent ${INTERESSE_KLEUR[sp.key]}` : "border-dashed border-black/15 text-black/45"}`}>
                  <p className="flex items-center gap-2 text-[14px] font-bold"><Icoon className="text-[15px]" /> {sp.label}</p>
                  <p className="mt-1 text-[13px]">{s ? `${s.aantal === 1 ? "Eén keer bekeken" : `${s.aantal}× bekeken`}, ${s.aantal === 1 ? "op" : "laatst"} ${datumLang(s.laatste)}` : "Nog niet bekeken"}</p>
                  <p className="mt-0.5 truncate text-[11.5px] opacity-70" title={s ? s.paden.join(", ") : sp.paden}>{s ? s.paden.join(", ") : sp.paden}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Waar ze geweest zijn */}
      <section className="acard p-4 sm:p-5" aria-labelledby="kb-heatmap">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="kb-heatmap" className="flex items-center gap-2 font-heading text-[16px] font-bold text-[#312e82]"><LuEye className="text-[#e75387]" /> Waar ze geweest zijn</h2>
            <p className="text-[13px] text-black/50">Elke cel is een pagina; donkerder is vaker bekeken. Een stippellijn is een pagina die {klant.bedrijf} nooit opende.</p>
          </div>
        </div>
        {leeg ? (
          <p className="rounded-xl border border-dashed border-black/10 px-4 py-6 text-center text-[13px] text-black/45">Nog geen bezoek gekoppeld aan deze klant.</p>
        ) : (
          <Heatmap rijen={rijen} />
        )}
      </section>

      {/* Wanneer */}
      {!leeg && (
        <section className="acard p-4 sm:p-5" aria-labelledby="kb-wanneer">
          <h2 id="kb-wanneer" className="mb-1 flex items-center gap-2 font-heading text-[16px] font-bold text-[#312e82]"><LuCalendarDays className="text-[#e75387]" /> Wanneer ze op de site zijn</h2>
          <p className="mb-4 text-[13px] text-black/50">Per weekdag en uur. Wie overdag op de site zit, zit achter zijn werkscherm: dan is bellen kansrijk.</p>
          <UurdagRaster raster={raster} belmoment={belmoment} wie={klant.bedrijf} />
        </section>
      )}

      {/* De route naar de offerte */}
      <section aria-labelledby="kb-route" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2 px-1">
          <div>
            <h2 id="kb-route" className="flex items-center gap-2 font-heading text-[16px] font-bold text-[#312e82]"><LuRoute className="text-[#e75387]" /> De route naar de offerte</h2>
            <p className="text-[13px] text-black/50">Van het eerste bezoek via de aanvraag tot de handtekening, met wat de klant tussendoor nog bekeek.</p>
          </div>
          {offertes.length > 0 && <Link href="/admin/offertes" className="text-[12.5px] font-semibold text-[#312e82] hover:underline">Alle offertes</Link>}
        </div>
        {alleRoutes.length === 0 ? (
          <p className="acard px-4 py-6 text-center text-[13px] text-black/45">
            {offertes.length ? "Er is een offerte, maar geen bezoek of aanvraag om de route mee te beginnen." : "Nog geen offerte en geen aanvraag via de site."}
          </p>
        ) : (
          alleRoutes.map((r) => <OfferteRoute key={r.offerte?.id || r.bericht?.id || "los"} route={r} />)
        )}
      </section>

      {/* Alle bezoeken */}
      {!leeg && (
        <section className="acard p-4 sm:p-5" aria-labelledby="kb-bezoeken">
          <h2 id="kb-bezoeken" className="mb-1 flex items-center gap-2 font-heading text-[16px] font-bold text-[#312e82]"><LuMousePointerClick className="text-[#e75387]" /> Alle bezoeken</h2>
          <p className="mb-2 text-[13px] text-black/50">Nieuwste eerst; klap een bezoek open voor de pagina&apos;s op volgorde.</p>
          <Bezoeken sessies={sessies} open={1} />
        </section>
      )}
    </div>
  );
}
