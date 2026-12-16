import { LuArrowUpRight } from "react-icons/lu";
import { CHECK_VRAGEN } from "@/lib/loonsanctieCheck";
import { REACT2U } from "@/lib/losseSites";
import { STUK } from "@/lib/siteUitkomst";

/*
 * Het tweede deel van loonsanctiecheck.nl: de twaalf stukken van de check, op
 * volgorde van de week, in dezelfde vorm als de termijnen op
 * poortwachterwijzer.nl (Poortwachter.tsx, TermijnLijst).
 *
 * Aanvullend op react2u.nl: daar staat bij de check waarom UWV op elk stuk let
 * (`waarom` in lib/loonsanctieCheck.ts). Hier staat wat er in het dossier
 * hoort, wie het levert en wat je doet als het ontbreekt (`herstel`, op
 * react2u.nl alleen in de uitkomst). CHECK_VRAGEN blijft zoals hij is; de
 * volgorde hier is een gesorteerde kopie.
 */

type Stuk = { wanneer: "week" | "vanaf week" | "uiterlijk week" | "rond week"; wie: string; inDossier: string };

const STUKKEN: Record<string, Stuk> = {
  ziekmelding: { wanneer: "week", wie: "Werkgever", inDossier: "De datum waarop je de ziekmelding bij de arbodienst deed, zwart op wit." },
  dossier: { wanneer: "vanaf week", wie: "Werkgever", inDossier: "Elk gesprek, elke afspraak en elk advies van de bedrijfsarts, op datum en bij elkaar." },
  probleemanalyse: { wanneer: "uiterlijk week", wie: "Bedrijfsarts", inDossier: "Het rapport van de bedrijfsarts, met de datum erop." },
  "plan-van-aanpak": { wanneer: "uiterlijk week", wie: "Werkgever en werknemer", inDossier: "Het plan met het doel en de stappen, ondertekend door jou en je medewerker." },
  "eigen-werk": { wanneer: "vanaf week", wie: "Werkgever", inDossier: "Welke aanpassingen of welke opbouw in het eigen werk zijn geprobeerd, en wat dat opleverde." },
  werknemer: { wanneer: "vanaf week", wie: "Werkgever", inDossier: "Dat je medewerker elk stuk heeft gekregen en erop kon reageren." },
  evaluaties: { wanneer: "vanaf week", wie: "Werkgever en werknemer", inDossier: "Een kort verslag van elke evaluatie, minstens om de zes weken, ook als er niets verandert." },
  "ander-werk": { wanneer: "vanaf week", wie: "Werkgever", inDossier: "Welke andere functies of afdelingen bij jou zijn bekeken, en waarom ze wel of niet passen." },
  "42-weken": { wanneer: "uiterlijk week", wie: "Werkgever", inDossier: "De bevestiging van UWV dat de 42e-weeksmelding binnen is." },
  arbeidsdeskundig: { wanneer: "rond week", wie: "Arbeidsdeskundige", inDossier: "Het rapport van de arbeidsdeskundige, met een advies over het eigen of ander werk." },
  eerstejaarsevaluatie: { wanneer: "uiterlijk week", wie: "Werkgever en werknemer", inDossier: "Een verslag met een conclusie over terugkeer en de keuze voor het spoor, door beiden getekend." },
  "tweede-spoor": { wanneer: "uiterlijk week", wie: "Werkgever", inDossier: "Als terugkeer bij jou niet haalbaar is: het startdocument van het traject en de voortgangsrapportages." },
};

/** De twaalf stukken op volgorde van de week; bij gelijke week de volgorde van de check. */
const OP_VOLGORDE = CHECK_VRAGEN.map((v, i) => ({ v, i })).sort((a, b) => a.v.vanafWeek - b.v.vanafWeek || a.i - b.i).map(({ v }) => v);

export default function DossierLijst() {
  return (
    <div className="flex flex-col gap-8">
      <ol className="m-0 flex list-none flex-col border-t p-0" style={{ borderColor: "var(--ls-inkt)" }}>
        {OP_VOLGORDE.map((v) => {
          const s = STUKKEN[v.id];
          return (
            <li key={v.id} className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-5 gap-y-2 border-b py-6 md:grid-cols-[96px_minmax(0,1fr)_220px] md:gap-x-8"
              style={{ borderColor: "var(--ls-lijn)" }}>
              <span className="flex flex-col">
                <span className="ls-getal text-[36px] leading-none md:text-[46px]" style={{ color: "var(--ls-inkt)" }}>{v.vanafWeek}</span>
                <span className="mt-1 text-[12.5px] font-semibold leading-[1.3]" style={{ color: "var(--ls-grijs)" }}>{s.wanneer}</span>
              </span>
              <span className="flex flex-col gap-1.5">
                <h3 className="ls-kop m-0 text-[20px] leading-[1.25] md:text-[22px]" style={{ color: "var(--ls-inkt)" }}>{STUK[v.id]}</h3>
                <span className="text-[15.5px] leading-[1.6]">{s.inDossier}</span>
                <span className="text-[15.5px] leading-[1.6]"><strong style={{ color: "var(--ls-inkt)" }}>Ontbreekt het?</strong> {v.herstel}</span>
                <span className="text-[14px] font-semibold md:hidden" style={{ color: "var(--ls-inkt)" }}>{s.wie}{v.gewicht === 3 ? ", weegt zwaar" : ""}</span>
              </span>
              <span className="hidden flex-col gap-1 text-right md:flex">
                <span className="text-[14.5px] font-semibold" style={{ color: "var(--ls-inkt)" }}>{s.wie}</span>
                {v.gewicht === 3 && <span className="text-[14px]" style={{ color: "var(--ls-kleur)" }}>Weegt zwaar</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <p className="m-0 max-w-[620px] text-[14px] leading-[1.6]" style={{ color: "var(--ls-grijs)" }}>
          De weken komen uit de Wet verbetering poortwachter; eerder mag altijd. Wat zwaar weegt, is onze inschatting van waar UWV het strengst naar kijkt, geen oordeel van UWV.
        </p>
        <div className="flex flex-wrap gap-2.5 ls-niet-printen">
          <a href="#hulpmiddel" className="ls-knop">Doe de check</a>
          <a href={`${REACT2U}/kennis/checklist-poortwachterdossier`} className="ls-knop-rand">De hele checklist<LuArrowUpRight size={16} aria-hidden /></a>
        </div>
      </div>
    </div>
  );
}
