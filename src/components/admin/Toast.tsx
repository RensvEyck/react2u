"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LuCircleCheck, LuCircleAlert } from "react-icons/lu";

// Elke `redirect(...?fout=x)` in de server actions hoort hier een tekst te
// hebben. Ontbreekt er één, dan krijgt de gebruiker "Er ging iets mis" en moet
// hij raden — precies het geval waarin je juist wilt weten wát er scheelt.
const FOUT_TEKST: Record<string, string> = {
  wissen: "Wissen lukte niet. Probeer het opnieuw; blijft het misgaan, kijk dan of migratie 0068 gedraaid is.",
  verwijderen: "Verwijderen lukte niet. Mogelijk mis je het recht Persoonsgegevens wissen.",
  onbekend: "Dit onderdeel bestaat niet (meer).",
  json: "Opslaan mislukt — ongeldige invoer.",
  "titel-of-slug": "Vul een titel en URL-slug in.",
  "slug-bestaat-al": "Dit adres (URL-slug) is al in gebruik — kies een ander.",
  naam: "Vul een naam in.",
  onvolledig: "Vul een e-mailadres in en kies een rol.",
  "geen-sleutel":
    "Uitnodigen staat uit: SUPABASE_SERVICE_ROLE_KEY ontbreekt in Vercel.",
  uitnodigen:
    "Uitnodigen mislukt. Controleer of /admin/uitnodiging bij de Redirect URLs in Supabase staat.",
  "laatste-beheerder":
    "Geweigerd: er moet minstens één gebruiker overblijven die rollen mag beheren.",
  jezelf: "Je kunt je eigen toegang niet intrekken.",
  "mfa-jezelf": "Je eigen tweestapsverificatie stel je opnieuw in op Account.",
  "mfa-eerst-zelf":
    "Stel eerst zelf tweestapsverificatie in (Account) en log opnieuw in met een code. Pas dan kun je die van een collega herstellen.",
  "mfa-herstellen": "Herstellen mislukt bij Supabase. Probeer het opnieuw; blijft het misgaan, kijk dan in de Vercel-logs.",
  systeemrol: "De vaste rol kan niet verwijderd worden.",
  "rol-in-gebruik": "Deze rol is nog aan iemand gekoppeld — verplaats die eerst.",
  "rol-bestaat-al": "Er bestaat al een rol met deze naam.",
  "geen-rechten": "Je hebt geen toegang tot dat onderdeel.",
  "cv-verwijderen": "Het cv kon niet verwijderd worden, dus de sollicitatie staat er nog. Mogelijk ontbreekt het verwijderrecht op de opslag (migratie 0009).",
  opslaan: "Opslaan mislukt.",
  arbodienst: "Vul minstens de naam van de vorige arbodienst in.",
  // Doorverwijzingen
  "bron-leeg": "Vul het oude adres in.",
  "bron-home": "De homepage (en de hele site met /*) kun je niet doorsturen.",
  "bron-gereserveerd": "Adressen onder /admin en /api kun je niet doorsturen.",
  "bron-extensie": "Adressen met een bestandsextensie (zoals .html of .pdf) kan de site niet doorsturen.",
  "bron-ander-domein": "Het oude adres moet op react2u.nl staan.",
  "bron-te-lang": "Dat adres is te lang.",
  "bron-sterretje": "Een * mag alleen aan het eind staan, als /oud-pad/* — dan gaat alles eronder mee.",
  "bron-bestaat": "Op dat adres staat een bestaande pagina — een doorverwijzing zou hem onbereikbaar maken.",
  "bron-vast": "Dat adres wordt al doorgestuurd door de vaste lijst van de oude site.",
  "bron-dubbel": "Voor dat adres bestaat al een doorverwijzing.",
  "doel-leeg": "Vul in waar het naartoe moet.",
  "doel-geen-https": "Een adres op een andere site moet met https:// beginnen.",
  "doel-ongeldig": "Dat is geen geldig adres.",
  zelfde: "Het oude en het nieuwe adres zijn hetzelfde.",
  lus: "Dat zou een lus maken: het nieuwe adres stuurt zelf weer terug.",
  migratie: "Doorverwijzingen staan nog niet aan: migratie 0007 moet eerst in Supabase worden uitgevoerd.",
  // Versies
  "versie-weg": "Die versie bestaat niet meer.",
  "pagina-eerst": "De pagina van dit blok is ook verwijderd — zet eerst de pagina terug.",
  terugzetten: "Terugzetten mislukt.",
  // Bedrijfsbezoek
  "bedrijf-weg": "Dat bedrijf staat niet (meer) in het bezoek van de afgelopen 90 dagen.",
  "migratie-0010": "Hiervoor moet migratie 0010 eerst in Supabase worden uitgevoerd.",
  // Partners
  // Omzet en uren
  "medewerker-naam": "Vul de naam van de medewerker in.",
  "medewerker-account": "Dat account is al aan een andere medewerker gekoppeld.",
  "migratie-0035": "Hiervoor moet migratie 0035 eerst in Supabase worden uitgevoerd.",
  stoppen: "Beëindigen mislukt: kies de maand vanaf wanneer het abonnement stopt.",
  "los-bedrijf": "Vul de naam van de klant in.",
  "los-bedrag": "Vul een bedrag in, bijvoorbeeld 450 of 1.250,50.",
  "los-datum": "Vul een geldige datum in.",
  "los-stop": "De laatste maand moet na de startdatum liggen.",
  "migratie-0036": "Hiervoor moet migratie 0036 eerst in Supabase worden uitgevoerd.",
  // Weekevaluatie
  "weekevaluatie-schaal": "Er ontbreekt nog iets: een cijfer van 1 tot 10 bij elke vraag met cijfers en bij je doelen, een aantal bij een schatting, of bij je weekdoel of het gehaald is.",
  "weekevaluatie-week": "Die week is gesloten: een week kun je tot het eind van de week erna invullen of aanpassen.",
  "weekevaluatie-recht": "Je mag alleen je eigen weekevaluatie invullen.",
  "migratie-0044": "De weekevaluatie staat nog niet aan: migratie 0044 moet eerst in Supabase worden uitgevoerd.",
  "migratie-0049": "Normen bewaren kan zodra migratie 0049 in Supabase is uitgevoerd.",
  "migratie-0045": "Doelen staan nog niet aan: migratie 0045 moet eerst in Supabase worden uitgevoerd.",
  "doel-titel": "Geef het doel een korte titel.",
  "melding-mail": "Je weekevaluatie is bewaard, maar je melding kon niet gemaild worden. Hij staat wel in je kwartaalmeeting; is het dringend, bel dan.",
  "doel-max": "Hooguit drie doelen per kwartaal. Meer is geen doel meer maar een takenlijst.",
  "rol-dubbel": "Kies twee verschillende collega's: één persoon kan niet allebei de directierollen hebben.",
  "migratie-0077": "De directierollen staan nog niet aan: migratie 0077 moet eerst in Supabase worden uitgevoerd.",
  "migratie-0050": "De inwerkreis staat nog niet aan: migratie 0050 moet eerst in Supabase worden uitgevoerd.",
  "migratie-0053": "Het CM-overleg staat nog niet aan: migratie 0053 moet eerst in Supabase worden uitgevoerd.",
  "migratie-0054": "Het nieuwe format van het CM-overleg staat nog niet aan: migratie 0054 moet eerst in Supabase worden uitgevoerd.",
  "migratie-0056": "Dossiers per persoon staat nog niet aan: migratie 0056 moet eerst in Supabase worden uitgevoerd.",
  "overleg-notulist": "De notulist moet ook aanwezig zijn. Vink die persoon aan bij Aanwezig.",
  "overleg-geen-notulist": "Alleen de notulist van dit overleg (of het beheer) schrijft de notulen en actiepunten. Klik bij Notulen op Ik notuleer.",
  "overleg-notulist-recht": "Dat lukte niet: je kiest alleen jezelf als notulist, en alleen bij een overleg dat nog loopt. Het beheer kan ook een collega kiezen.",
  "migratie-0065": "Zelf notulist worden en aantekeningen maken kan zodra migratie 0065 in Supabase is uitgevoerd.",
  "migratie-0076": "Doorzetten en afronden door de notulist kan zodra migratie 0076 in Supabase is uitgevoerd.",
  "overleg-afronden-recht": "Dat lukte niet: het overleg rondt de notulist af (of het beheer), en alleen zolang het nog loopt.",
  "overleg-titel": "Geef het agendapunt een titel.",
  "overleg-te-lang": "Dat is te lang. Houd het kort; de details bespreek je in het overleg.",
  "overleg-actie": "Vul in wat er moet gebeuren en kies een collega. Een datum mag leeg.",
  "overleg-moment": "Kies een datum en een tijd.",
  "overleg-ritme": "Kies hoe vaak, op welke dag en hoe laat het overleg is.",
  "overleg-al-gepland": "Er staat al een overleg gepland. Verzet dat, of rond het eerst af.",
  "overleg-gesloten": "Dit overleg is al geweest. Breng je punt in bij het volgende.",
  "overleg-niet-van-jou": "Je haalt alleen je eigen punten van de agenda.",
  // Ideeënbord (0055)
  "migratie-0055": "Het ideeënbord staat nog niet aan: migratie 0055 moet eerst in Supabase worden uitgevoerd.",
  "idee-leeg": "Geef je idee een titel en vertel er iets bij.",
  "idee-te-lang": "Dat is te lang: een titel mag 120 tekens zijn, de tekst 4000, een reden 1000.",
  "idee-status": "Kies een status.",
  "idee-reden": "Bij Niet nu hoort een reden, zodat de collega weet waarom.",
  "idee-niet-van-jou": "Dit idee is niet van jou, of het beheer heeft het al bekeken. Dan verandert alleen het beheer het nog.",
  "migratie-0060": "De waarneming staat nog niet aan: migratie 0060 moet eerst in Supabase worden uitgevoerd.",
  "waarneming-datum": "Vul een begin- en een einddatum in.",
  "waarneming-volgorde": "De einddatum ligt vóór de begindatum.",
  "waarneming-voorbij": "Die periode is al voorbij.",
  "waarneming-lang": "Een waarneming loopt hooguit 400 dagen. Splits een langere periode.",
  "waarneming-wie": "Kies een collega die kan waarnemen, of laat het open.",
  "waarneming-zelf": "Je kunt niet voor jezelf waarnemen. Kies een collega, of laat het open.",
  "waarneming-toelichting": "De toelichting is te lang (hooguit 1000 tekens).",
  "waarneming-klanten": "Dat zijn te veel klanten voor één waarneming.",
  "waarneming-niet-van-jou": "Deze waarneming is niet van jou. Alleen de afwezige collega en het beheer passen die aan.",
  "reactie-leeg": "Schrijf eerst je reactie.",
  "reactie-te-lang": "Een reactie mag hooguit 1000 tekens zijn. Houd het kort.",
  "inwerk-fase": "Kies in welke fase de stap hoort.",
  "inwerk-soort": "Kies of het een taak, oefencasus of mijlpaal is.",
  "inwerk-titel": "Geef de stap een titel.",
  "inwerk-te-lang": "Te lang: een titel mag 200 tekens zijn, een uitleg 2000.",
  "inwerk-functie": "Vul de naam van de functie in (hooguit 120 tekens).",
  "inwerk-functie-bestaat": "Er is al een sjabloon voor die functie.",
  "inwerk-sjabloon-in-gebruik": "Dit sjabloon hoort bij een inwerkreis en kan niet weg. Verwijder eerst die reis.",
  "inwerk-al-reis": "Deze collega heeft al een inwerkreis. Open die om hem aan te passen.",
  "inwerk-reis": "Kies een collega, een functie en een eerste werkdag. Een buddy mag hooguit 120 tekens zijn.",
  "partner-kantoor": "Vul de naam van het kantoor in.",
  "partner-code": "Die partnercode is al in gebruik. Kies een andere, of laat het veld leeg voor een voorstel.",
  "partner-klanten": "Deze partner heeft klanten en kan niet weg. Zet hem op inactief: dan koppelt zijn link geen nieuwe aanvragen meer.",
  "partner-klant": "Vul bedrijf, aantal medewerkers, tarief en startdatum in.",
  "partner-eind": "De einddatum ligt vóór de startdatum.",
  "migratie-0022": "Partners staan nog niet aan: migratie 0022 moet eerst in Supabase worden uitgevoerd.",
  // Offertes
  "offerte-onvolledig": "De offerte is nog niet compleet: kijk bij Versturen wat er ontbreekt.",
  "offerte-getekend": "Deze offerte is getekend en kan niet meer worden gewijzigd of verwijderd.",
  "sjabloon-naam": "Kies een sjabloon om te overschrijven, of geef het nieuwe sjabloon een naam.",
  "sjabloon-bestaat": "Er is al een sjabloon met (bijna) die naam. Kies een andere naam, of overschrijf het bestaande.",
  "migratie-0025": "Sjablonen staan nog niet aan: migratie 0025 moet eerst in Supabase worden uitgevoerd.",
  // Brochures
  "brochure-onvolledig": "Vul de naam van het bedrijf in voordat je de brochure openzet.",
  "onboarding-onvolledig": "Vul de naam van het bedrijf in en kies minstens één document voordat je de onboarding openzet.",
  "migratie-0030": "Brochures staan nog niet aan: migratie 0030 moet eerst in Supabase worden uitgevoerd.",
  // Contracten
  "contract-onvolledig": "Het contract is nog niet compleet: kijk bij Versturen wat er ontbreekt.",
  "migratie-0031": "Contracten staan nog niet aan: migratie 0031 moet eerst in Supabase worden uitgevoerd.",
  // Klantevaluaties (0043)
  "evaluatie-onvolledig": "Vul de naam van het bedrijf in voordat je de evaluatie openzet.",
};

// Bij `?opgeslagen=<sleutel>` een specifiekere bevestiging dan de standaard.
const OK_TEKST: Record<string, string> = {
  notitie: "Notitie opgeslagen.",
  "mfa-hersteld": "Tweestapsverificatie gewist. Bij de volgende inlog stelt je collega een nieuwe telefoon in.",
  doorverwijzing: "Doorverwijzing staat — binnen een halve minuut overal actief.",
  verwijderd: "Verwijderd — terug te halen uit de prullenbak.",
  "definitief-weg": "Verwijderd.",
  teruggezet: "Teruggezet — de site is bijgewerkt.",
  definitief: "Verwijderd, cv's inbegrepen.",
  gelezen: "Gemarkeerd als gelezen.",
  "op-bellijst": "Op de bellijst gezet, met wat ze bekeken in de notitie.",
  "niet-volgen": "Niet meer volgen — nieuwe bezoeken worden zonder bedrijfsnaam opgeslagen.",
  "weer-volgen": "Wordt weer gevolgd.",
  vergeten: "Vergeten — de bedrijfsnaam is uit alle eerdere bezoeken gehaald.",
  partner: "Partner toegevoegd. Stuur de aanmeldlink hieronder naar het kantoor.",
  "partner-klant": "Klant opgeslagen; het kwartaaloverzicht is bijgewerkt.",
  offerte: "Offerte opgeslagen.",
  "offerte-nieuw": "Offerte aangemaakt. Bekijk het voorbeeld en verstuur hem als hij klaar is.",
  "offerte-open": "De link staat open voor de klant. Stuur hem door.",
  "offerte-ingetrokken": "Ingetrokken: de link toont alleen nog je contactgegevens.",
  brochure: "Brochure opgeslagen.",
  "brochure-nieuw": "Brochure aangemaakt. Bekijk het voorbeeld en verstuur hem.",
  "brochure-open": "De link staat open voor de prospect. Stuur hem door.",
  "brochure-ingetrokken": "Ingetrokken: de link toont alleen nog je contactgegevens.",
  "brochure-heropend": "De brochure staat weer open.",
  "brochure-link": "Nieuwe link gemaakt. De oude werkt niet meer.",
  onboarding: "Onboarding opgeslagen.",
  "onboarding-nieuw": "Onboarding aangemaakt. Bekijk het voorbeeld en verstuur hem.",
  "onboarding-open": "De link staat open voor de klant. Stuur hem door.",
  "onboarding-ingetrokken": "Ingetrokken: de link toont alleen nog je contactgegevens.",
  "onboarding-heropend": "De onboarding staat weer open.",
  "onboarding-link": "Nieuwe link gemaakt. De oude werkt niet meer.",
  "taak-klaar": "Afgevinkt.",
  arbodienst: "Vorige arbodienst opgeslagen.",
  "onboarding-live": "Alles af: de klant is live en heeft de mail \"jullie zijn live\" gekregen.",
  "taak-open": "Weer opengezet.",
  "offerte-heropend": "Heropend: de klant kan weer kiezen en tekenen.",
  "offerte-kopie": "Kopie gemaakt als nieuw concept, met een eigen nummer en link.",
  "offerte-link": "Nieuwe link gemaakt. De oude werkt niet meer.",
  contract: "Contract opgeslagen.",
  medewerker: "Medewerker opgeslagen.",
  "medewerker-weg": "Medewerker en zijn uren verwijderd.",
  gestopt: "Abonnement beëindigd: vanaf die maand telt het niet meer in de omzet.",
  hervat: "Abonnement loopt weer: het telt opnieuw mee in de omzet.",
  los: "Opgeslagen.",
  "los-nieuw": "Opgevoerd: het telt mee in het salesdashboard en de omzet.",
  "los-weg": "Verwijderd.",
  weekevaluatie: "Weekevaluatie bewaard. Tot het eind van volgende week kun je hem nog aanpassen.",
  "weekevaluatie-melding": "Weekevaluatie bewaard, en je melding is doorgestuurd.",
  normen: "Normen opgeslagen. De prognose rekent er meteen mee.",
  doel: "Doel vastgelegd. De collega ziet het vanaf nu in zijn weekevaluatie.",
  "doel-weg": "Doel verwijderd.",
  rollen: "Rollen bewaard. Vanaf de open weken krijgen de directeuren hun eigen vragen.",
  "inwerk-sjabloon": "Sjabloon aangemaakt. Voeg nu de stappen toe.",
  "inwerk-sjabloon-weg": "Sjabloon verwijderd.",
  "inwerk-stap": "Stap toegevoegd. Wie met dit sjabloon onderweg is, ziet hem meteen.",
  "inwerk-stap-bewaard": "Stap bewaard.",
  "inwerk-stap-weg": "Stap verwijderd.",
  inwerkreis: "Inwerkreis gestart. De collega ziet hem vanaf nu onder Inwerkreis en op het dashboard.",
  "inwerkreis-bewaard": "Inwerkreis bewaard.",
  "inwerkreis-af": "Inwerkreis afgerond.",
  "inwerkreis-heropend": "De inwerkreis loopt weer.",
  "inwerkreis-weg": "Inwerkreis verwijderd.",
  "inwerkreis-gekozen": "Inwerkreis gestart en aan gezet, met vandaag als eerste werkdag. Die pas je zo nodig aan onder Inwerken.",
  "inwerkreis-functie": "De inwerkreis volgt nu de nieuwe functie. Wat al gedaan was, blijft bewaard.",
  "overleg-gepland": "Overleg gepland, met de vaste agendapunten erin. Collega's kunnen nu punten inbrengen.",
  "overleg-verzet": "Overleg verzet. De herinnering gaat de werkdag ervoor opnieuw.",
  "overleg-notulen": "Notulen bewaard.",
  "overleg-afgerond": "Overleg afgerond: de notulen zijn gemaild naar de aanwezigen en staan in het archief. Het volgende overleg staat gepland, met de doorgezette punten.",
  "overleg-afgerond-geen-mail": "Overleg afgerond en in het archief, het volgende staat gepland. Er ging geen mail uit: niemand van de aanwezigen heeft een inlog, of het mailen lukte niet.",
  "overleg-bezetting": "Aanwezigen en notulist bewaard.",
  "overleg-notulist-ik": "Jij notuleert dit overleg. Je staat bij de aanwezigen; wat je per punt typt, wordt vanzelf bewaard.",
  "overleg-notulist-gekozen": "Notulist gekozen. Die collega staat bij de aanwezigen en kan nu meeschrijven.",
  "agendapunt-volgend": "Bewaard voor het volgende overleg.",
  "overleg-weg": "Overleg verwijderd.",
  "overleg-ritme": "Ritme bewaard.",
  agendapunt: "Op de agenda gezet.",
  "agendapunt-weg": "Van de agenda gehaald.",
  actiepunt: "Actiepunt gemaakt. Het staat ook op het dashboard van de collega.",
  "actiepunt-weg": "Actiepunt verwijderd.",
  idee: "Je idee staat op het bord. Collega's kunnen erop stemmen en reageren; het beheer laat weten wat ermee gebeurt.",
  "idee-bewaard": "Idee bewaard.",
  "idee-weg": "Van het bord gehaald.",
  reactie: "Reactie geplaatst.",
  "reactie-weg": "Reactie verwijderd.",
  "idee-status-ingediend": "Status: weer ingediend. De collega krijgt een bericht.",
  "idee-status-bekeken": "Status: bekeken. De collega krijgt een bericht.",
  "idee-status-opgepakt": "Status: opgepakt. De collega krijgt een bericht.",
  "idee-status-gedaan": "Status: gedaan. De collega krijgt een bericht.",
  "idee-status-niet_nu": "Status: niet nu, met je reden. De collega krijgt een bericht.",
  "waarneming": "Waarneming gepland. De waarnemer krijgt een mail.",
  "waarneming-bewaard": "Waarneming bijgewerkt.",
  "waarneming-weg": "Waarneming verwijderd.",
  "contract-nieuw": "Contract aangemaakt. Bekijk het voorbeeld en verstuur het als het klaar is.",
  "contract-open": "De link staat open voor de klant. Stuur hem door.",
  "contract-ingetrokken": "Ingetrokken: de link toont alleen nog je contactgegevens.",
  "contract-heropend": "Het contract staat weer open.",
  "contract-link": "Nieuwe link gemaakt. De oude werkt niet meer.",
  sjabloon: "Bewaard als sjabloon. Nieuwe offertes van deze vorm beginnen voortaan hiermee.",
  evaluatie: "Evaluatie opgeslagen.",
  "evaluatie-nieuw": "Evaluatie aangemaakt. Bekijk het voorbeeld en verstuur hem.",
  "evaluatie-open": "De link staat open voor de klant. Stuur hem door.",
  "evaluatie-ingetrokken": "Ingetrokken: de link toont alleen nog je contactgegevens.",
  "evaluatie-heropend": "De evaluatie staat weer open.",
  "evaluatie-link": "Nieuwe link gemaakt. De oude werkt niet meer.",
  "sjabloon-standaard": "Terug naar de standaardversie.",
  "acquisitie-gewist": "Persoonsgegevens gewist. Het adres staat op de blokkadelijst; wis de persoon ook in het acquisitieprogramma (never-email-lijst).",
  "acquisitie-verwijderd": "Kaart verwijderd, met zijn tijdlijn. Het bedrijf en de contactpersonen staan nog in de lijsten.",
};

export default function Toast() {
  const params = useSearchParams();
  const ok = params.get("opgeslagen");
  const fout = params.get("fout");
  const key = ok || fout ? `${ok ?? ""}|${fout ?? ""}` : null;

  // De melding wordt overgenomen zodra hij in de URL verschijnt, en daarna
  // haalt het effect hieronder hem uit de URL. Zo werkt een tweede keer opslaan
  // op hetzelfde scherm ook: eerder bleef ?opgeslagen=1 staan, gaf de volgende
  // opslag precies dezelfde URL, en verscheen er geen bevestiging meer. En een
  // herlaadde pagina meldt niet opnieuw "opgeslagen".
  // Afgeleid tijdens het renderen in plaats van in een effect: dat scheelt een
  // render en het flikkeren bij terugkomen op dezelfde pagina.
  const [seen, setSeen] = useState<string | null>(null);
  const [shown, setShown] = useState<{ isOk: boolean; text: string; n: number } | null>(null);
  if (key !== seen) {
    setSeen(key);
    if (key) {
      const isOk = !!ok && !fout;
      setShown({
        isOk,
        text: isOk ? OK_TEKST[ok || ""] || "Opgeslagen — de site is bijgewerkt." : FOUT_TEKST[fout || ""] || "Er ging iets mis.",
        n: (shown?.n ?? 0) + 1,
      });
    }
  }

  useEffect(() => {
    if (!key) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("opgeslagen");
    url.searchParams.delete("fout");
    // `null` als state, niet history.state: Next herkent zijn eigen state en
    // werkt dan useSearchParams niet bij, waardoor de volgende opslag weer naar
    // dezelfde URL ging en de melding uitbleef.
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [key]);

  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(null), 3800);
    return () => clearTimeout(t);
  }, [shown]);

  if (!shown) return null;
  return (
    <div key={shown.n} role="status" className="pointer-events-none fixed bottom-6 right-6 z-[100] animate-[fadeIn_0.2s_ease-out]">
      <div className={`flex items-center gap-3 rounded-2xl px-5 py-3.5 text-[14.5px] font-semibold text-white shadow-xl ${shown.isOk ? "bg-[#0e9f8a]" : "bg-[#e0356b]"}`}>
        {shown.isOk ? <LuCircleCheck className="text-lg" /> : <LuCircleAlert className="text-lg" />}
        {shown.text}
      </div>
    </div>
  );
}
