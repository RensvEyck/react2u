import Link from "next/link";
import { LuChevronRight, LuIdCard, LuRoute } from "react-icons/lu";
import { requirePerm } from "@/lib/admin";
import { isMissingTable } from "@/lib/dbErrors";
import { GIDS_PADEN } from "@/lib/gidsen";
import { bedrijfSleutel, type Klant } from "@/lib/klanten";
import {
  besteBelmoment, heatmapRijen, kerncijfers, paginaNaam, routeStatistiek, routes, uurdagRaster, type Ranglijst, type Route,
} from "@/lib/klantBezoek";
import { laadKlantenBezoek, sectiesSinds } from "@/lib/klantBezoekDb";
import { fetchPageViews } from "@/lib/analyticsDb";
import { aandeel, interesse as interesseVan, trechter, type InteresseGroep } from "@/lib/interesse";
import { aanvraagHashes } from "@/lib/interesseDb";
import type { PageView } from "@/lib/types";
import InteresseChips from "@/components/admin/InteresseChips";
import { datumLang } from "@/lib/offertes";
import { echteKlanten } from "@/lib/stamkaart";
import BezoekTabs from "@/components/admin/BezoekTabs";
import { Kerncijfer, MigratieNodig } from "@/components/admin/Kerncijfer";
import Heatmap from "@/components/admin/bezoek/Heatmap";
import UurdagRaster from "@/components/admin/bezoek/UurdagRaster";
import { StatusPill } from "@/components/admin/klantenbord/bits";

/**
 * Bezoek → Klanten (migratie 0071): wat onze klanten samen op de site deden
 * vóór ze klant werden, en de route naar de offerte over alle klanten heen.
 * Eén heatmap van alle gekoppelde bezoeken, wanneer klanten op de site zijn,
 * de kerncijfers van de route (hoeveel pagina's, hoe lang, hoe vaak getekend)
 * met de pagina's waar routes beginnen, eindigen en langskomen, en per klant
 * een regel met de link naar het tabblad Bezoek op de stamkaart.
 */
export default async function KlantenBezoekPagina() {
  const { sb } = await requirePerm("bezoek");
  const kRes = await sb.from("klanten").select("id, bedrijf, sleutel, status, email, eigenaar, hoofd_id, contract_retour, koppeling, facturatie, startdatum").order("bedrijf").limit(5000);
  if (kRes.error && isMissingTable(kRes.error)) {
    return (
      <div className="space-y-6">
        <Kop />
        <MigratieNodig bestand="0040_klantenbord.sql" wat="Het bezoek per klant hangt aan de kaarten van het klantenbord." />
      </div>
    );
  }
  type Rij = Pick<Klant, "id" | "bedrijf" | "sleutel" | "status" | "email" | "eigenaar" | "hoofd_id" | "contract_retour" | "koppeling" | "facturatie" | "startdatum">;
  const klanten = echteKlanten((kRes.data as Rij[] | null) || []);
  const data = await laadKlantenBezoek(sb, klanten.map((k) => ({ id: k.id, bedrijf: k.bedrijf, sleutel: k.sleutel || bedrijfSleutel(k.bedrijf), status: k.status, email: k.email, eigenaar: k.eigenaar, hoofd_id: k.hoofd_id })));
  if (!data.aan) {
    return (
      <div className="space-y-6">
        <Kop />
        <BezoekTabs active="klanten" />
        <MigratieNodig bestand="0071_klant_bezoek.sql" wat="Het bezoek per klant koppelt persoonlijke links en aanvragen aan het sitebezoek van die dag." />
      </div>
    );
  }

  // De trechter (lib/interesse.ts): over álle bezoekers van de laatste negentig dagen, anoniem per daghash — niet alleen de klanten.
  const sinds90 = new Date(new Date().getTime() - 90 * 86_400_000).toISOString();
  const [alleBezoekers, aanvragen, alleSecties] = await Promise.all([
    fetchPageViews(sb, sinds90, "id, path, visitor_hash, created_at").catch(() => [] as PageView[]),
    aanvraagHashes(sb, sinds90).catch(() => new Set<string>()),
    // Het blok "Zo start je" (#starten) telt als overstappen zodra het in beeld was (lib/secties.ts, 0075).
    sectiesSinds(sb, sinds90).catch(() => []),
  ]);
  const t = trechter([...alleBezoekers, ...alleSecties], aanvragen);

  const kennisPaden = new Set(GIDS_PADEN);
  const perKlant = klanten.map((k) => {
    const d = data.perKlant.get(k.id)!;
    const cijfers = kerncijfers(d.views);
    const kr: Route[] = routes({
      offertes: d.offertes,
      gebeurtenissen: data.gebeurtenissen.filter((g) => d.offertes.some((o) => o.id === g.offerte_id)),
      berichten: d.berichten,
      views: d.views,
      klikken: data.klikken.filter((kl) => d.views.some((v) => v.visitor_hash === kl.visitor_hash)),
    });
    return { k, cijfers, routes: kr, bezoekers: d.bezoekers.length, berichten: d.berichten.length, interesse: interesseVan([...d.views, ...d.secties]) };
  });
  const metBezoek = perKlant.filter((p) => p.cijfers.bezoeken > 0).sort((a, b) => (b.cijfers.laatst || "").localeCompare(a.cijfers.laatst || ""));
  const alleViews = [...data.perKlant.values()].flatMap((d) => d.views);
  const alleRoutes = perKlant.flatMap((p) => p.routes);
  const stat = routeStatistiek(alleRoutes);
  const rijen = heatmapRijen(alleViews, kennisPaden);
  const raster = uurdagRaster(alleViews);
  const totaal = kerncijfers(alleViews);

  return (
    <div className="space-y-6">
      <Kop />
      <BezoekTabs active="klanten" klanten={metBezoek.length || undefined} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kerncijfer label="Klanten met bezoek" waarde={String(metBezoek.length)} sub={`van ${klanten.length} klanten`} />
        <Kerncijfer label="Bezoeken" waarde={String(totaal.bezoeken)} sub={`${totaal.paginas} pagina's bekeken`} />
        <Kerncijfer label="Routes met aanvraag" waarde={String(stat.metAanvraag)} sub={stat.metAanvraag ? `${stat.getekend} getekend` : undefined} accent={stat.getekend > 0} />
        <Kerncijfer label="Pagina's vóór de aanvraag" waarde={stat.mediaanPaginas === null ? "–" : String(stat.mediaanPaginas)} sub={stat.mediaanMinuten === null ? "mediaan" : `mediaan · ${minutenTekst(stat.mediaanMinuten)} op de site`} />
      </div>

      {/* Interesse (lib/interesse.ts): bekeek wie het contactformulier bekeek of een aanvraag stuurde ook de prijzen of overstappen? */}
      <section className="acard p-4 sm:p-5" aria-labelledby="trechter-kop" data-trechter>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="trechter-kop" className="font-heading text-[16px] font-bold text-[#312e82]">Van contactformulier naar prijzen en overstappen</h2>
            <p className="max-w-[80ch] text-[13px] text-black/50">Alle bezoekers van de laatste negentig dagen, anoniem per dag: wie het contactformulier bekeek of een aanvraag stuurde, bekeek die ook de prijzen (/verzuimabonnementen) of overstappen (het blok Zo start je op /werkgevers, als dat echt in beeld was)?</p>
          </div>
          <p className="text-[12px] text-black/40" data-contact-bekeken={t.contactBekeken}>{t.contactBekeken} {t.contactBekeken === 1 ? "dagbezoeker bekeek" : "dagbezoekers bekeken"} het contactformulier</p>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TrechterGroep titel="Stuurde een aanvraag" uitleg="Formulier verstuurd: een bericht in het Postvak IN of een conversie." groep={t.aanvragers} soort="aanvragers" />
          <TrechterGroep titel="Bekeek het formulier, stuurde niets" uitleg="Kwam tot het contactformulier en haakte af." groep={t.kijkers} soort="kijkers" />
        </div>
      </section>

      {alleViews.length === 0 ? (
        <section className="acard p-6">
          <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Nog geen bezoek gekoppeld aan een klant</h2>
          <p className="mt-2 max-w-[70ch] text-[14px] text-black/55">
            Een klant wordt aan zijn sitebezoek gekoppeld op de dag dat hij zich kenbaar maakt: hij verstuurt een formulier, of opent een persoonlijke link (offerte, brochure, contract, onboarding, evaluatie). Vanaf dan verschijnen die dagen hier en op het tabblad Bezoek van de stamkaart. Geen IP-adressen; de bezoekershash wisselt elke nacht.
          </p>
        </section>
      ) : (
        <>
          <section className="acard p-4 sm:p-5">
            <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Waar klanten geweest zijn</h2>
            <p className="mb-4 text-[13px] text-black/50">Alle gekoppelde bezoeken van alle klanten bij elkaar; donkerder is vaker bekeken.</p>
            <Heatmap rijen={rijen} />
          </section>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section className="acard min-w-0 p-4 sm:p-5">
              <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Wanneer klanten op de site zijn</h2>
              <p className="mb-4 text-[13px] text-black/50">Per weekdag en uur, over alle klanten. Het beste moment om een nieuwe lead te bellen is het moment waarop onze klanten zelf zochten.</p>
              <UurdagRaster raster={raster} belmoment={besteBelmoment(raster)} wie="klanten" />
            </section>

            <section className="acard min-w-0 p-4 sm:p-5" aria-labelledby="route-stat">
              <h2 id="route-stat" className="flex items-center gap-2 font-heading text-[16px] font-bold text-[#312e82]"><LuRoute className="text-[#e75387]" /> De route naar de offerte</h2>
              <p className="mb-4 text-[13px] text-black/50">
                {stat.metAanvraag
                  ? <>Over {stat.metAanvraag} {stat.metAanvraag === 1 ? "route" : "routes"} met een aanvraag via de site{stat.mediaanDoorlooptijd ? `; van aanvraag tot handtekening duurt het meestal ${stat.mediaanDoorlooptijd}` : ""}.</>
                  : "Nog geen route met een aanvraag via de site."}
              </p>
              <Ranglijstje titel="Waar routes beginnen" items={stat.binnenkomst} />
              <Ranglijstje titel="Laatste pagina vóór de aanvraag" items={stat.laatsteVoorAanvraag} />
              <Ranglijstje titel="Komt in de meeste routes voor" items={stat.onderweg} />
            </section>
          </div>
        </>
      )}

      <section className="acard overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-2 px-4 pt-4 sm:px-5">
          <div>
            <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Per klant</h2>
            <p className="text-[13px] text-black/50">Laatst op de site eerst. Open een klant voor de heatmap en de route op de stamkaart.</p>
          </div>
        </div>
        {metBezoek.length === 0 ? (
          <p className="px-4 py-6 text-center text-[13px] text-black/45 sm:px-5">Nog geen klant met gekoppeld bezoek.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-[13.5px]">
              <thead>
                <tr className="border-y border-black/[0.06] bg-black/[0.02] text-left text-[11.5px] font-bold uppercase tracking-[0.06em] text-black/45">
                  <th className="px-4 py-2 sm:px-5">Klant</th>
                  <th className="px-3 py-2 text-right">Bezoeken</th>
                  <th className="px-3 py-2 text-right">Pagina&apos;s</th>
                  <th className="px-3 py-2">Route</th>
                  <th className="px-3 py-2">Interesse</th>
                  <th className="px-3 py-2">Laatst</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {metBezoek.map(({ k, cijfers, routes: kr, interesse }) => {
                  const r = kr[0];
                  const uitkomst = r?.samenvatting.uitkomst?.soort;
                  return (
                    <tr key={k.id} className="hover:bg-[#eef0ff]/40" data-klant-bezoek={k.id}>
                      <td className="px-4 py-2.5 sm:px-5">
                        <Link href={`/admin/klanten/${k.id}?tab=bezoek`} className="font-semibold text-[#1c1a4e] hover:text-[#312e82] hover:underline">{k.bedrijf}</Link>
                        <span className="ml-2 inline-block align-middle"><StatusPill status={k.status} /></span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{cijfers.bezoeken}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{cijfers.paginas}</td>
                      <td className="px-3 py-2.5 text-black/60">
                        {r ? (
                          <span className={uitkomst === "getekend" ? "font-semibold text-[#0a7a4b]" : uitkomst === "afgewezen" ? "font-semibold text-[#e0356b]" : ""}>
                            {r.samenvatting.paginasVoorAanvraag ? `${r.samenvatting.paginasVoorAanvraag} pagina's → aanvraag` : r.samenvatting.aanvraag ? "aanvraag" : r.offerte ? `offerte ${r.offerte.nummer}` : "–"}
                            {uitkomst ? ` → ${uitkomst}` : r.offerte ? ` → ${r.offerte.status}` : ""}
                          </span>
                        ) : <span className="text-black/35">geen offerte</span>}
                      </td>
                      <td className="px-3 py-2.5">{interesse.length ? <InteresseChips signalen={interesse} maat="s" /> : <span className="text-black/35">–</span>}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-black/60">{cijfers.laatst ? datumLang(cijfers.laatst) : "–"}</td>
                      <td className="px-3 py-2.5 text-right">
                        <Link href={`/admin/klanten/${k.id}?tab=bezoek`} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#312e82] hover:underline" aria-label={`Bezoek van ${k.bedrijf}`}>
                          <LuIdCard /> Stamkaart <LuChevronRight />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="px-1 text-[12px] text-black/40">Alleen de dagen waarop een klant zich kenbaar maakte via een formulier of een persoonlijke link. Geen IP-adressen; de bezoekershash wisselt elke nacht en de koppelingen gaan na een jaar weg.</p>
    </div>
  );
}

function Kop() {
  return (
    <div>
      <h1 className="font-heading text-[26px] font-bold text-[#312e82]">Bezoek</h1>
      <p className="text-[14.5px] text-black/50">Wat onze klanten op de site deden vóór ze klant werden, en hun route naar de offerte.</p>
    </div>
  );
}

/** Eén groep van de trechter: hoeveel ervan de prijzen, overstappen, allebei of geen van beide bekeken. */
function TrechterGroep({ titel, uitleg, groep, soort }: { titel: string; uitleg: string; groep: InteresseGroep; soort: "aanvragers" | "kijkers" }) {
  const rijen: { label: string; n: number; kleur: string }[] = [
    { label: "Bekeek de prijzen", n: groep.prijzen, kleur: "bg-[#312e82]" },
    { label: "Bekeek overstappen", n: groep.overstappen, kleur: "bg-[#6a6ecf]" },
    { label: "Allebei", n: groep.beide, kleur: "bg-[#a9aef2]" },
    { label: "Geen van beide", n: groep.geen, kleur: "bg-black/20" },
  ];
  return (
    <div className="rounded-xl border border-black/[0.06] p-4" data-trechter-groep={soort} data-totaal={groep.totaal}>
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-[14px] font-bold text-[#1c1a4e]">{titel}</span>
        <span className="text-[22px] font-bold tabular-nums text-[#312e82]">{groep.totaal}</span>
      </p>
      <p className="text-[12px] text-black/45">{uitleg}</p>
      {groep.totaal === 0 ? (
        <p className="mt-3 text-[13px] text-black/40">Nog niemand in deze groep.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rijen.map((r) => (
            <li key={r.label} className="text-[13px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-black/70">{r.label}</span>
                <span className="tabular-nums text-black/60"><strong className="text-[#1c1a4e]">{aandeel(r.n, groep.totaal)}%</strong> · {r.n}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/[0.05]" aria-hidden="true"><div className={`h-full rounded-full ${r.kleur}`} style={{ width: `${aandeel(r.n, groep.totaal)}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Ranglijstje({ titel, items }: { titel: string; items: Ranglijst[] }) {
  if (!items.length) return null;
  const max = items[0].aantal;
  return (
    <div className="mb-4 last:mb-0">
      <h3 className="mb-1.5 text-[11.5px] font-bold uppercase tracking-[0.06em] text-black/45">{titel}</h3>
      <ol className="space-y-1">
        {items.slice(0, 5).map((it) => (
          <li key={it.path || it.label} className="grid grid-cols-[minmax(0,1fr)_48px] items-center gap-2 text-[13px]">
            <span className="relative block h-6 overflow-hidden rounded-md bg-black/[0.03]">
              <span className="absolute inset-y-0 left-0 rounded-md bg-[#a9aef2]" style={{ width: `${Math.max(6, Math.round((it.aantal / max) * 100))}%` }} aria-hidden />
              <span className="relative z-10 block truncate px-2 leading-6 text-[#1c1a4e]">{it.path ? paginaNaam(it.path) : it.label}</span>
            </span>
            <span className="text-right text-[12px] tabular-nums text-black/55">{it.aantal}× <span className="text-black/35">{Math.round(it.aandeel)}%</span></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function minutenTekst(min: number): string {
  if (min < 60) return `${min} min`;
  if (min < 24 * 60) return `${Math.round(min / 60)} uur`;
  return `${Math.round(min / (24 * 60))} dagen`;
}
