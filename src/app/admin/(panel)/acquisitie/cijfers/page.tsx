import Link from "next/link";
import { requirePerm } from "@/lib/admin";
import { cijfers, weekVan, type CijferRij } from "@/lib/acquisitie";
import { haalActiviteitenVoorCijfers, haalLeads } from "@/lib/acquisitieDb";
import { AcquisitieKop, NogNietAan } from "@/components/admin/acquisitie/bits";
import { KLEUR, Staven } from "@/components/admin/Grafiek";

/**
 * Cijfers van koude acquisitie: per week en per campagne hoeveel bedrijven er
 * benaderd zijn, hoeveel reageerden (en welk percentage), en hoeveel er een
 * afspraak, offerte of klant werden.
 */
const PERIODES = [
  { key: "8", label: "8 weken", weken: 8 },
  { key: "13", label: "Kwartaal", weken: 13 },
  { key: "26", label: "Half jaar", weken: 26 },
] as const;

const KOLOMMEN: { key: keyof Omit<CijferRij, "key">; label: string }[] = [
  { key: "benaderd", label: "Benaderd" },
  { key: "gereageerd", label: "Gereageerd" },
  { key: "reactiepercentage", label: "Reactie %" },
  { key: "afspraken", label: "Afspraken" },
  { key: "offertes", label: "Offertes" },
  { key: "klanten", label: "Klanten" },
];

/** De maandagen van de laatste `aantal` weken, oudste eerst (Nederlandse tijd). */
function laatsteWeken(aantal: number, nu = new Date()): string[] {
  return Array.from({ length: aantal }, (_, i) => weekVan(new Date(nu.getTime() - (aantal - 1 - i) * 7 * 86_400_000).toISOString()));
}

function weekLabel(maandag: string): string {
  return new Date(`${maandag}T12:00:00Z`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "UTC" });
}

export default async function CijfersPagina({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const { sb } = await requirePerm("bellijst");
  const { periode = "8" } = await searchParams;
  const p = PERIODES.find((x) => x.key === periode) ?? PERIODES[0];
  const { leads, fout } = await haalLeads(sb);
  if (fout) return <><AcquisitieKop actief="cijfers" titel="Cijfers" /><NogNietAan /></>;

  // Begin van de periode: de maandag van (weken − 1) weken terug.
  const maandagen = laatsteWeken(p.weken);
  const begin = maandagen[0];
  const sinds = new Date(Date.parse(`${begin}T00:00:00Z`) - 2 * 3_600_000).toISOString();
  const activiteiten = await haalActiviteitenVoorCijfers(sb, sinds);
  const inPeriode = leads.filter((l) => weekVan(l.created_at) >= begin);
  const actInPeriode = activiteiten.filter((a) => weekVan(a.op) >= begin);

  // Per week: elke week tonen, ook als er niets gebeurde.
  // Alle leads meegeven: een antwoord deze week op een lead van vorige maand telt mee.
  // "Benaderd" valt in de week waarin de lead erbij kwam; weken vóór de periode worden niet getoond.
  const perWeekRuw = new Map(cijfers(leads, actInPeriode, "week").map((r) => [r.key, r]));
  const weken: CijferRij[] = maandagen.map((w) => perWeekRuw.get(w) ?? { key: w, benaderd: 0, gereageerd: 0, reactiepercentage: 0, afspraken: 0, offertes: 0, klanten: 0 });
  const idsInPeriode = new Set(inPeriode.map((l) => l.id));
  const perCampagne = cijfers(inPeriode, actInPeriode.filter((a) => idsInPeriode.has(a.lead_id)), "campagne");
  const totaal = weken.reduce(
    (t, r) => ({ benaderd: t.benaderd + r.benaderd, gereageerd: t.gereageerd + r.gereageerd, afspraken: t.afspraken + r.afspraken, offertes: t.offertes + r.offertes, klanten: t.klanten + r.klanten }),
    { benaderd: 0, gereageerd: 0, afspraken: 0, offertes: 0, klanten: 0 }
  );
  const pct = totaal.benaderd ? Math.round((totaal.gereageerd / totaal.benaderd) * 100) : 0;

  const tabel = (rijen: CijferRij[], eerste: string, label: (k: string) => string) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-[13.5px]">
        <thead>
          <tr className="border-b border-black/10 text-left text-[12px] uppercase tracking-wide text-black/45">
            <th className="py-2 pr-3 font-semibold">{eerste}</th>
            {KOLOMMEN.map((k) => <th key={k.key} className="px-2 py-2 text-right font-semibold">{k.label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-black/[0.06]">
          {rijen.map((r) => (
            <tr key={r.key}>
              <td className="py-2 pr-3 font-semibold text-[#1c1a4e]">{label(r.key)}</td>
              {KOLOMMEN.map((k) => (
                <td key={k.key} className="px-2 py-2 text-right tabular-nums text-black/70">{k.key === "reactiepercentage" ? `${r[k.key]}%` : r[k.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const kerncijfers = [
    { label: "Benaderd", waarde: String(totaal.benaderd) },
    { label: "Gereageerd", waarde: `${totaal.gereageerd} (${pct}%)` },
    { label: "Afspraken", waarde: String(totaal.afspraken) },
    { label: "Offertes", waarde: String(totaal.offertes) },
    { label: "Klanten", waarde: String(totaal.klanten) },
  ];

  return (
    <>
      <AcquisitieKop
        actief="cijfers"
        titel="Cijfers"
        uitleg="Benaderd telt bedrijven die erbij kwamen (het acquisitieprogramma meldt niet wanneer een mail echt verstuurd is). Reacties zonder afmeldingen."
        rechts={
          <div className="flex gap-1.5">
            {PERIODES.map((x) => (
              <Link key={x.key} href={x.key === "8" ? "/admin/acquisitie/cijfers" : `/admin/acquisitie/cijfers?periode=${x.key}`} aria-current={x.key === p.key ? "page" : undefined} className={`rounded-[10px] px-3 py-1.5 text-[13px] font-semibold ${x.key === p.key ? "bg-[#1c1a4e] text-white" : "bg-black/[0.04] text-black/60"}`}>
                {x.label}
              </Link>
            ))}
          </div>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {kerncijfers.map((k) => (
          <div key={k.label} className="acard p-4">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-black/45">{k.label}</p>
            <p className="mt-1 text-[22px] font-bold tabular-nums text-[#1c1a4e]">{k.waarde}</p>
          </div>
        ))}
      </div>
      <section className="acard mb-6 p-5">
        <h2 className="mb-4 text-[15px] font-bold text-[#1c1a4e]">Per week</h2>
        <Staven
          titel="Benaderd en gereageerd per week"
          reeksen={[{ key: "benaderd", label: "Benaderd", kleur: KLEUR.violet }, { key: "gereageerd", label: "Gereageerd", kleur: KLEUR.aqua }]}
          punten={weken.map((w) => ({ key: w.key, label: weekLabel(w.key), titel: `Week van ${weekLabel(w.key)}`, waarden: { benaderd: w.benaderd, gereageerd: w.gereageerd } }))}
          gestapeld={false}
          formaat={(n) => String(Math.round(n))}
          minTop={2}
        />
        <div className="mt-5">{tabel([...weken].reverse(), "Week van", weekLabel)}</div>
      </section>
      <section className="acard p-5">
        <h2 className="mb-4 text-[15px] font-bold text-[#1c1a4e]">Per campagne</h2>
        {perCampagne.length === 0 ? <p className="text-[14px] text-black/55">Nog geen leads in deze periode.</p> : tabel(perCampagne, "Campagne", (k) => k)}
      </section>
    </>
  );
}
