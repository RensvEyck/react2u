import { requirePerm } from "@/lib/admin";
import { isMissingTable } from "@/lib/dbErrors";
import { bezoekPerKlant, vandaagNL, type Bezoek, type Klant } from "@/lib/klanten";
import { werkrij } from "@/lib/werkrij";
import { belPortie, belrij, korteNotitie, leesPortie, type LeadRij } from "@/lib/belrij";
import { haalVerkoop, verkoopOverzicht } from "@/lib/opvolgenDb";
import { fetchPageViews } from "@/lib/analyticsDb";
import { netwerkPerBedrijf, netwerkWeergaven, type InteresseSignaal, type Weergave } from "@/lib/interesse";
import { interessePerId } from "@/lib/interesseDb";
import { summarize, type CompanyProfile } from "@/lib/companies";
import type { PageView } from "@/lib/types";
import Werkrij from "@/components/admin/klantenbord/Werkrij";

/**
 * De werkrij voor vandaag: wie bel ik nu. De kaarten van het bord, de
 * opvolgsignalen van het Verkoopblok en het sitebezoek samen in één rij per
 * klant (lib/werkrij.ts), warmste eerst, met het toetsenbord erdoorheen.
 * Daaronder de bellijst (lib/belrij.ts): wie beloofde terug te bellen en een
 * portie uit de voorraad; `?bellijst=20` toont er meer.
 */
export default async function VandaagPagina({ searchParams }: { searchParams: Promise<{ bellijst?: string }> }) {
  const { sb, admin } = await requirePerm("bellijst");
  const { bellijst: ruwPortie } = await searchParams;
  const portie = leesPortie(ruwPortie);
  const nu = new Date();
  const vandaag = vandaagNL(nu);
  const metBezoek = admin.permissions.includes("bezoek");
  const sinds = new Date(nu.getTime() - 14 * 86_400_000).toISOString();

  const [kRes, lRes, verkoop, pv, pr] = await Promise.all([
    // Ook de inactieve kaarten: wie op het bord staat, hoort niet op de bellijst. De werkrij zelf slaat ze over.
    sb.from("klanten").select("*").limit(2000),
    sb.from("leads").select("id, name, company, phone, email, status, notes, follow_up_on, last_called_at, source, created_at").limit(3000),
    haalVerkoop(sb, nu),
    metBezoek ? fetchPageViews(sb, sinds, "path, referrer_host, visitor_hash, created_at, company, company_domain, company_source, is_company", { onlyCompanies: true }).catch(() => [] as PageView[]) : Promise.resolve([] as PageView[]),
    metBezoek ? sb.from("company_profiles").select("key, name, domain, ignored, lead_id") : Promise.resolve({ data: null }),
  ]);
  const tabel = !kRes.error || !isMissingTable(kRes.error);
  const klanten = (kRes.data as Klant[] | null) || [];
  const leads = (lRes.data as LeadRij[] | null) || [];
  const bedrijvenOpSite = metBezoek ? summarize(pv.filter((v) => v.is_company), ((pr as { data: CompanyProfile[] | null }).data) || [], [], nu).filter((c) => !c.ignored) : [];
  const bezoekers = bedrijvenOpSite.map((c) => ({ naam: c.name, domein: c.domain, laatst: c.lastSeen, paginas: c.views }));
  const { signalen } = verkoopOverzicht(verkoop, bezoekers, nu);
  const bezoek: Record<string, Bezoek> = bezoekPerKlant(klanten, bedrijvenOpSite);
  const rijen = werkrij(klanten, signalen, bezoek, vandaag, nu);
  const bellijst = belPortie(belrij(leads, klanten, vandaag), portie);
  // Interesse (lib/interesse.ts): bekeek deze klant of lead het contactformulier, de prijzen, overstappen? De kaarten uit de eigen
  // dagen (0071) en het bedrijfsnetwerk; de bellijst via de aanvragen op het e-mailadres en, bij een herkend bedrijf, het netwerk.
  // Met de daghash erbij, zodat ook het blok "Zo start je" (gemeten sectie, 0075) van die bezoeken meetelt.
  const perBedrijf = netwerkPerBedrijf(pv.filter((v) => v.is_company));
  const netwerkLeads = new Map<string, Weergave[]>();
  for (const c of bedrijvenOpSite) if (c.lead?.id && perBedrijf.has(c.key)) netwerkLeads.set(c.lead.id, perBedrijf.get(c.key)!);
  const geen = () => ({} as Record<string, InteresseSignaal[]>);
  const [interesseKlant, interesseLead] = await Promise.all([
    interessePerId(sb, klanten, { metKoppelingen: true, extra: netwerkWeergaven(klanten, bedrijvenOpSite, perBedrijf) }).catch(geen),
    interessePerId(sb, bellijst.tonen.map((r) => r.lead), { extra: netwerkLeads }).catch(geen),
  ]);
  for (const r of rijen) r.interesse = interesseKlant[r.klant.id] || [];
  // De rij laat de eerste woorden van de notities zien; de hele tekst staat op de bellijst.
  bellijst.tonen = bellijst.tonen.map((r) => ({ ...r, interesse: interesseLead[r.lead.id] || [], lead: { ...r.lead, notes: korteNotitie(r.lead.notes) } }));

  return <Werkrij key={portie} rijen={rijen} bellijst={bellijst} portie={portie} vandaag={vandaag} tabel={tabel} />;
}
