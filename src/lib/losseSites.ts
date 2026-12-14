/**
 * De vijf losse sites (december 2026, docs/adr/0009-vijf-losse-sites.md).
 *
 * Theiner legde op 10 november 2026 vijf domeinnamen vast voor React2u. Het
 * eerste plan was een eigen site per naam (optie B op het ontwerpcanvas van
 * 3 december). Op 3 december koos Rens eerst voor vijf voordeuren naar
 * react2u.nl (optie A, PR #132), maar die zijn nooit aangesloten. Op
 * 12 december 2026 besloot hij: de namen gaan los, zoals in het eerste plan.
 *
 * Elke site draait in deze zelfde app. De middleware herkent het domein en
 * herschrijft het verzoek naar /sites/<slug>/… (app/(sites)); de bezoeker
 * ziet alleen loonsanctiecheck.nl. Op react2u.nl zelf bestaat /sites/ niet
 * (404), zodat geen pagina op twee adressen staat.
 *
 * Dit bestand is de enige lijst: domein, kleur, woordmerk en alle teksten.
 * Een tekst aanpassen is hier één regel; de test (losseSites.test.ts) bewaakt
 * dat elke site compleet is en dat het hostpatroon in de middleware er precies
 * bij past.
 */

export type SiteSlug =
  | "loonsanctiecheck"
  | "poortwachterwijzer"
  | "verzuimvragen"
  | "arbodienstvergelijken"
  | "arbodienstoverstappen";

export type SiteIcoon = "schild" | "wegwijzer" | "vraag" | "weegschaal" | "overstap";

export type LosseSite = {
  slug: SiteSlug;
  /** Het kale domein; www. stuurt door naar dit adres. */
  host: string;
  /** Het woordmerk in twee delen: het tweede deel staat in de kleur van de site. */
  woord: [string, string];
  /**
   * De kleur van de site, uit het labelpalet van React2u (Reward, Resist,
   * Recover, Reflex, Restart): het vlak in de kop, het teken, het tweede deel van
   * het woordmerk, knoppen en accenten. Witte tekst erop: contrast ≥ 4,5.
   */
  kleur: string;
  /** Donkerder, voor hover (contrast ≥ 7). */
  diep: string;
  /** De labeltint van react2u.nl: lichte vlakken en de tegels van de reeks. */
  tint: string;
  /** Accent op het indigo vlak van het instrument (contrast met indigo ≥ 4,5). */
  licht: string;
  icoon: SiteIcoon;
  /** De band onder de kop met het kenmerk van de site (het weekraster, de liniaal…): kop en één of twee zinnen. */
  kenmerk: { kop: string; tekst: string };
  /** De foto in de kop. Op alle vijf dezelfde: het team van React2u (`KOP_FOTO`). */
  foto: { src: string; alt: string };
  seoTitel: string;
  seoOmschrijving: string;
  /** Kleine regel boven de H1. */
  eyebrow: string;
  h1: string;
  intro: string;
  /** Drie korte zekerheden onder de intro. */
  belofte: [string, string, string];
  /** Kop en uitleg boven het hulpmiddel. */
  /** Het blok met het hulpmiddel: bovenregel, kop (niet dezelfde als de h1) en uitleg. */
  hulpmiddel: { kop: string; titel: string; tekst: string };
  /** "Zo werkt het": drie stappen. */
  stappen: [Stap, Stap, Stap];
  /** Achtergrond in een paar blokken, eigen tekst per site. */
  uitleg: { kop: string; tekst: string }[];
  /** Veelgestelde vragen, ook als FAQPage in de structured data. */
  vragen: { vraag: string; antwoord: string }[];
  /** Het blok met het formulier onderaan. */
  meekijken: { eyebrow: string; kop: string; tekst: string; punten: string[]; knop: string };
  /** Eén regel voor de kaart op de andere vier sites. */
  kort: string;
  /**
   * "Zo helpt React2u": de verwijzing naar react2u.nl, met de dienst die erbij
   * hoort en de gidsen. De teksten volgen wat react2u.nl zelf zegt.
   */
  react2u: {
    kop: string;
    tekst: string;
    /** De hoofdknop op de kaart van de dienst. */
    knop: { label: string; pad: string };
    /** Verder lezen op react2u.nl. */
    lees: { label: string; pad: string }[];
  };
};

/** Het label op de kaart van "Zo helpt React2u", zoals op react2u.nl (lib/offerteMerk.ts). */
/**
 * De foto in de kop van alle vijf sites: de casemanagers van React2u zelf, aan
 * tafel (Rens, 15 december 2026: "overal de foto header van verzuimvragen.nl").
 * Een echte foto van het team, geen beeld per onderwerp.
 */
export const KOP_FOTO = { src: "/beeld/kantoor/overleg.webp", alt: "Casemanagers van React2u in overleg aan een lange tafel" } as const;

export const RECOVER = { naam: "Recover", wat: "Verzuimbegeleiding voor werkgevers", tekst: "#C2105E", tint: "#FDECF4", pad: "/recover" } as const;

type Stap = { titel: string; tekst: string };

export const LOSSE_SITES: LosseSite[] = [
  {
    slug: "loonsanctiecheck",
    host: "loonsanctiecheck.nl",
    woord: ["loonsanctie", "check"],
    kleur: "#B3121F",
    diep: "#8A0E18",
    tint: "#FBEAEC",
    licht: "#FF9BA6",
    icoon: "schild",
    kenmerk: {
      kop: "Twee jaar loon, en soms een derde",
      tekst: "Bij ziekte betaal je twee jaar loon door. Vindt UWV dat er te weinig aan re-integratie is gedaan, dan komt daar tot 52 weken bij: de loonsanctie.",
    },
    foto: KOP_FOTO,
    seoTitel: "Loonsanctie check: hoe groot is je risico? • loonsanctiecheck.nl",
    seoOmschrijving:
      "Twaalf vragen over het re-integratiedossier van je zieke medewerker, langs de punten waar UWV op let. Zie je risico op een loonsanctie en wat je nu nog herstelt.",
    eyebrow: "Voor werkgevers met een zieke medewerker",
    h1: "Hoe groot is jouw risico op een loonsanctie?",
    intro:
      "Twaalf vragen over het re-integratiedossier, langs de punten waar UWV naar kijkt als je medewerker de WIA aanvraagt. Je ziet meteen waar het dossier zwak is en wat je nu nog kunt herstellen.",
    belofte: ["Gratis en zonder account", "Je antwoorden blijven in je browser", "Gemaakt door casemanagers van een gecertificeerde arbodienst"],
    hulpmiddel: {
      kop: "De check",
      titel: "Twaalf vragen over je re-integratiedossier",
      tekst: "Beantwoord elke vraag met ja, nee of weet ik niet. Weet je het niet, dan telt het als een risico: een stap die je niet kunt laten zien, bestaat voor UWV niet.",
    },
    stappen: [
      { titel: "Beantwoord twaalf vragen", tekst: "Over de probleemanalyse, het plan van aanpak, de evaluaties, het tweede spoor en de rest van het dossier." },
      { titel: "Zie je risico", tekst: "Laag, verhoogd of hoog, met bij elk zwak punt waarom UWV erop let." },
      { titel: "Herstel wat nog kan", tekst: "Bij elk punt staat wat je nu doet. Hoe eerder je het oppakt, hoe meer het telt." },
    ],
    uitleg: [
      {
        kop: "Wat is een loonsanctie?",
        tekst:
          "Vindt UWV bij de WIA-aanvraag dat werkgever en werknemer niet genoeg aan de re-integratie hebben gedaan, dan moet je het loon langer doorbetalen: maximaal 52 weken bovenop de twee jaar. Dat is een loonsanctie. In die tijd doe je alsnog wat er ontbrak.",
      },
      {
        kop: "Waar UWV naar kijkt",
        tekst:
          "UWV beoordeelt het re-integratieverslag: de probleemanalyse, het plan van aanpak en de bijstellingen, de evaluaties, de eerstejaarsevaluatie, het arbeidsdeskundig onderzoek en wat er in het eerste en het tweede spoor is gedaan. De vraag is steeds of er een goede reden is voor wat er wel en niet is gebeurd.",
      },
      {
        kop: "Herstellen kan, ook nu nog",
        tekst:
          "Een gemiste stap is niet meteen een sanctie. Een stap die te laat is maar goed is gezet, weegt anders dan een stap die ontbreekt. Twijfel je over de koers, dan kun je bij UWV een deskundigenoordeel aanvragen. Loopt er al een loonsanctie, dan kun je UWV vragen hem in te korten zodra je het tekort hebt hersteld.",
      },
    ],
    vragen: [
      {
        vraag: "Hoe lang duurt een loonsanctie?",
        antwoord: "Maximaal 52 weken. Heb je het tekort eerder hersteld, dan kun je UWV vragen de sanctie in te korten. UWV beoordeelt dan of het herstel echt gelukt is.",
      },
      {
        vraag: "Wanneer beoordeelt UWV het dossier?",
        antwoord: "Bij de WIA-aanvraag. Je medewerker vraagt die uiterlijk in week 93 van het verzuim aan, met het re-integratieverslag erbij. UWV kijkt dan terug op de hele periode.",
      },
      {
        vraag: "Wat weegt zwaarder: een stap te laat of een stap die ontbreekt?",
        antwoord:
          "Een stap die ontbreekt, meestal. Een probleemanalyse die een paar weken te laat kwam maar goed is uitgevoerd, hoeft geen sanctie op te leveren. Geen tweede spoor terwijl terugkeer in het eigen werk niet lukt, levert die vaak wel op.",
      },
      {
        vraag: "Is de uitkomst een oordeel van UWV?",
        antwoord: "Nee. De check geeft een eerste indruk op basis van de punten waar UWV op let. Alleen UWV beslist. Wil je zekerheid, laat dan iemand meekijken die het dossier zelf ziet.",
      },
      {
        vraag: "Wat gebeurt er met mijn antwoorden?",
        antwoord: "Niets. De check rekent in je browser en stuurt niets naar ons. Alleen als je zelf het formulier onderaan invult, krijgen wij je vraag; je uitkomst gaat daarbij alleen mee als je dat aanvinkt.",
      },
      {
        vraag: "Werkt de check ook als het dossier bij een andere arbodienst loopt?",
        antwoord: "Ja, de check werkt voor elk dossier. Wil je dat een casemanager van React2u meekijkt, ook als je nu ergens anders zit, laat dan onderaan je gegevens achter.",
      },
    ],
    meekijken: {
      eyebrow: "Laat iemand meekijken",
      kop: "Twijfel je over een dossier?",
      tekst:
        "Een casemanager van React2u kijkt met je mee: wat er mist, wat je nog kunt herstellen en wat je UWV laat zien. Je krijgt binnen één werkdag reactie.",
      punten: ["Een casemanager die dagelijks dossiers voor UWV opbouwt", "Ook als je nu bij een andere arbodienst zit", "Vrijblijvend"],
      knop: "Vraag een casemanager",
    },
    kort: "Hoe groot is je risico op een loonsanctie?",
    react2u: {
      kop: "Liever iemand die het dossier voor je bewaakt?",
      tekst: "Een vaste casemanager van React2u houdt elke termijn in de gaten, de bedrijfsarts doet de beoordeling en het dossier is altijd compleet voor UWV. Ook als je nu nog bij een andere arbodienst zit.",
      knop: { label: "Meer over React2u Recover", pad: "/recover" },
      lees: [
        { label: "Gids: wat is een loonsanctie en hoe voorkom je hem?", pad: "/loonsanctie" },
        { label: "Gids: de stappen van de Wet verbetering poortwachter", pad: "/wet-verbetering-poortwachter" },
        { label: "Checklist: is je poortwachterdossier compleet?", pad: "/kennis/checklist-poortwachterdossier" },
      ],
    },
  },
  {
    slug: "poortwachterwijzer",
    host: "poortwachterwijzer.nl",
    woord: ["poortwachter", "wijzer"],
    kleur: "#007A6D",
    diep: "#00594F",
    tint: "#E5F5F4",
    licht: "#7FE3D6",
    icoon: "wegwijzer",
    kenmerk: {
      kop: "104 weken, tien vaste momenten",
      tekst: "De Wet verbetering poortwachter legt vast wie wanneer wat doet. Vul de eerste ziektedag in en elk moment krijgt een datum.",
    },
    foto: KOP_FOTO,
    seoTitel: "Poortwachter termijnen op datum • poortwachterwijzer.nl",
    seoOmschrijving:
      "Vul de eerste ziektedag in en zie elke termijn uit de Wet verbetering poortwachter als datum: probleemanalyse, plan van aanpak, evaluaties, ziekmelding bij UWV en de WIA-aanvraag.",
    eyebrow: "Wet verbetering poortwachter, op datum",
    h1: "Welke poortwachtertermijn komt eraan, en wanneer?",
    intro:
      "Vul de eerste ziektedag in en zie elke stap uit de Wet verbetering poortwachter als datum, van de probleemanalyse in week 6 tot de WIA-aanvraag. Met één klik in je agenda.",
    belofte: ["Alle termijnen, ook de evaluaties tussendoor", "In je agenda met één klik", "Geen website van UWV, maar van de casemanagers van React2u"],
    hulpmiddel: {
      kop: "De planner",
      titel: "Elke termijn op datum, met wie wat doet",
      tekst: "Kies de eerste ziektedag. De planner zet elke termijn op datum, met wie hem zet en wat erin moet. Wat al voorbij is, staat apart.",
    },
    stappen: [
      { titel: "Vul de eerste ziektedag in", tekst: "De dag waarop je medewerker ziek werd. Een eerdere periode telt mee als er minder dan vier weken tussen zat." },
      { titel: "Zie wat er komt", tekst: "Elke stap met datum, met wie hem zet en wat erin moet." },
      { titel: "Zet het in je agenda", tekst: "Download alle termijnen als agendabestand, of deel de link: de datum staat erin." },
    ],
    uitleg: [
      {
        kop: "Twee jaar in vaste stappen",
        tekst:
          "De wet maakt werkgever en werknemer samen verantwoordelijk voor de re-integratie. De bedrijfsarts maakt in week 6 een probleemanalyse, in week 8 staat het plan van aanpak en daarna evalueer je regelmatig. In week 42 meld je het verzuim bij UWV, rond week 52 volgt de eerstejaarsevaluatie en uiterlijk in week 93 vraagt je medewerker de WIA aan.",
      },
      {
        kop: "Waarom de datum telt",
        tekst:
          "Ontbreekt er een stap of is de koers niet goed onderbouwd, dan kan UWV bij de WIA-aanvraag een loonsanctie opleggen: tot 52 weken extra loon doorbetalen. Wie de termijnen op datum heeft, ziet ze aankomen in plaats van ze te missen.",
      },
      {
        kop: "Ziek, beter, weer ziek",
        tekst:
          "Meldt je medewerker zich binnen vier weken opnieuw ziek, dan tellen de periodes bij elkaar op. Vul dan de eerste ziektedag van de eerste periode in. Zat er vier weken of meer tussen, dan begint de telling opnieuw.",
      },
    ],
    vragen: [
      {
        vraag: "Welke datum vul ik in?",
        antwoord: "De eerste ziektedag. Was je medewerker eerder ziek en zat er minder dan vier weken tussen, vul dan de eerste ziektedag van die eerdere periode in.",
      },
      {
        vraag: "Wat als een termijn al voorbij is?",
        antwoord:
          "Dan staat hij bij wat al had moeten gebeuren. Is de stap gezet, dan is er niets aan de hand. Ontbreekt hij, haal hem dan zo snel mogelijk in en leg vast waarom het later werd. Een te late stap weegt minder zwaar dan een stap die ontbreekt.",
      },
      {
        vraag: "Is dit een website van UWV?",
        antwoord:
          "Nee. De poortwachterwijzer is gemaakt door de casemanagers van React2u, een gecertificeerde arbodienst. De termijnen volgen de wet en de werkwijze van UWV, maar een oordeel van UWV is het niet.",
      },
      {
        vraag: "Kan ik de planning delen?",
        antwoord: "Ja. De eerste ziektedag staat in de link, dus wie de link opent, ziet dezelfde planning. Er staan geen namen of andere gegevens in.",
      },
      {
        vraag: "Wie doet wat in deze stappen?",
        antwoord:
          "De bedrijfsarts maakt de probleemanalyse en geeft de beoordelingen, de casemanager bewaakt de termijnen en het dossier. Jij en je medewerker maken samen het plan van aanpak en voeren het uit. De verantwoordelijkheid voor het dossier blijft bij jou als werkgever.",
      },
    ],
    meekijken: {
      eyebrow: "Termijnen uit handen",
      kop: "Liever niet zelf elke termijn bewaken?",
      tekst:
        "Een vaste casemanager van React2u houdt de termijnen bij, zet de documenten klaar en zorgt dat het dossier compleet is als UWV erom vraagt. Je krijgt binnen één werkdag reactie.",
      punten: ["Eén vaste casemanager die je bedrijf kent", "Elk dossier volgens de Wet verbetering poortwachter", "Vrijblijvend"],
      knop: "Vraag een casemanager",
    },
    kort: "Welke poortwachtertermijn komt eraan, en wanneer?",
    react2u: {
      kop: "Liever dat iemand de termijnen voor je bewaakt?",
      tekst: "Een vaste casemanager van React2u houdt elke termijn in de gaten, de bedrijfsarts doet de beoordeling en het dossier is altijd compleet voor UWV. Ook als je nu nog bij een andere arbodienst zit.",
      knop: { label: "Meer over React2u Recover", pad: "/recover" },
      lees: [
        { label: "Gids: de stappen van de Wet verbetering poortwachter", pad: "/wet-verbetering-poortwachter" },
        { label: "Gids: wat gebeurt er na twee jaar ziekte?", pad: "/twee-jaar-ziek" },
        { label: "Checklist: is je poortwachterdossier compleet?", pad: "/kennis/checklist-poortwachterdossier" },
      ],
    },
  },
  {
    slug: "verzuimvragen",
    host: "verzuimvragen.nl",
    woord: ["verzuim", "vragen"],
    kleur: "#C2105E",
    diep: "#9A0C4A",
    tint: "#FDECF4",
    licht: "#FFA8CD",
    icoon: "vraag",
    kenmerk: {
      kop: "Vier onderwerpen, elk antwoord met een gids erbij",
      tekst: "Van de eerste ziekmelding tot de regels rond de WIA. Kies een onderwerp of zoek op een woord.",
    },
    foto: KOP_FOTO,
    seoTitel: "Verzuimvragen van werkgevers, met antwoord • verzuimvragen.nl",
    seoOmschrijving:
      "Ruim negentig vragen die werkgevers stellen over verzuim, re-integratie, preventie en de regels, doorzoekbaar en met antwoord. Staat je vraag er niet bij? Een casemanager antwoordt binnen één werkdag.",
    eyebrow: "Voor werkgevers, over verzuim",
    h1: "Welke vraag over verzuim heb jij?",
    intro:
      "Ruim negentig vragen die werkgevers ons stellen, op één plek en doorzoekbaar, elk met de gids waar het antwoord staat. Staat je vraag er niet bij? Stel hem, en een casemanager antwoordt binnen één werkdag.",
    belofte: ["Doorzoekbaar per onderwerp", "Antwoord van een casemanager, niet van een chatbot", "Over de werkgeverskant, niets medisch"],
    hulpmiddel: {
      kop: "Alle vragen",
      titel: "Ruim negentig verzuimvragen, met antwoord",
      tekst: "Zoek op een woord of kies een onderwerp. Bij elke vraag staat de gids met het hele antwoord.",
    },
    stappen: [
      { titel: "Zoek je vraag", tekst: "Op een woord of per onderwerp: verzuim, re-integratie, preventie, wet en regels." },
      { titel: "Lees het antwoord", tekst: "Elke vraag leidt naar de gids waar het antwoord staat, met de achtergrond erbij." },
      { titel: "Of stel hem zelf", tekst: "Een casemanager van React2u antwoordt binnen één werkdag, ook als je geen klant bent." },
    ],
    uitleg: [
      {
        kop: "Wat we beantwoorden",
        tekst:
          "Alles over de werkgeverskant van verzuim: de termijnen, het re-integratiedossier, de rol van de bedrijfsarts en de arbodienst, de loondoorbetaling en de regels van UWV.",
      },
      {
        kop: "Wat we niet beantwoorden",
        tekst:
          "Niets medisch en geen oordeel over een individueel dossier. Dat hoort bij de bedrijfsarts, die een beroepsgeheim heeft. Wel leggen we uit hoe het loopt en wat je als werkgever mag vragen.",
      },
    ],
    vragen: [
      {
        vraag: "Wie beantwoordt mijn vraag?",
        antwoord: "Een casemanager van React2u, een gecertificeerde arbodienst uit Eindhoven. Je krijgt antwoord per mail, binnen één werkdag.",
      },
      {
        vraag: "Kost het iets?",
        antwoord: "Nee. Een vraag stellen is gratis en verplicht je tot niets, ook als je bij een andere arbodienst bent aangesloten.",
      },
      {
        vraag: "Mag ik een vraag stellen over een medewerker?",
        antwoord: "Ja, over de aanpak: de termijnen, het dossier, wat je mag vragen. Zet geen naam of medische gegevens in je vraag; die hebben we niet nodig.",
      },
      {
        vraag: "Wat gebeurt er met mijn vraag?",
        antwoord: "We gebruiken je gegevens alleen om je vraag te beantwoorden. Komt een vraag vaker voor, dan nemen we hem op in de lijst, zonder je naam of bedrijf.",
      },
    ],
    meekijken: {
      eyebrow: "Stel je verzuimvraag",
      kop: "Staat je vraag er niet bij?",
      tekst:
        "Stel hem hier. Een casemanager van React2u antwoordt binnen één werkdag, over de werkgeverskant van verzuim: termijnen, het dossier, de arbodienst, de regels. Ook als je geen klant bent.",
      punten: ["Antwoord binnen één werkdag, per mail", "Gratis, ook voor wie geen klant is", "Niets medisch: dat blijft bij de bedrijfsarts"],
      knop: "Verstuur je vraag",
    },
    kort: "Ruim negentig verzuimvragen van werkgevers, met antwoord",
    react2u: {
      kop: "Liever een casemanager die je organisatie kent?",
      tekst: "Bij React2u krijg je geen keuzemenu, maar een vaste casemanager die jouw organisatie en je mensen kent. Van de eerste ziektedag tot volledig herstel.",
      knop: { label: "Meer over React2u Recover", pad: "/recover" },
      lees: [
        { label: "De kennisbank van React2u: verzuim, re-integratie en de regels", pad: "/kennis" },
        { label: "Gids: zieke werknemer, wat moet je regelen?", pad: "/zieke-werknemer" },
        { label: "Gids: wat doet een casemanager verzuim?", pad: "/casemanager-verzuim" },
      ],
    },
  },
  {
    slug: "arbodienstvergelijken",
    host: "arbodienstvergelijken.nl",
    woord: ["arbodienst", "vergelijken"],
    kleur: "#1C6A93",
    diep: "#154F70",
    tint: "#E9F5FC",
    licht: "#9BD6F5",
    icoon: "weegschaal",
    kenmerk: {
      kop: "Negen vragen, naast elkaar",
      tekst: "Wat elke arbodienst zegt op de vragen die er echt toe doen. Vul je huidige in, zet er andere naast, en React2u als je wilt.",
    },
    foto: KOP_FOTO,
    seoTitel: "Arbodienst vergelijken op service en kosten • arbodienstvergelijken.nl",
    seoOmschrijving:
      "Zet tot drie arbodiensten naast elkaar op de negen vragen die tellen en reken hun offertes om naar wat een jaar kost bij jouw aantal medewerkers. Gratis, niets wordt opgeslagen.",
    eyebrow: "Arbodiensten naast elkaar",
    h1: "Welke arbodienst past bij jouw bedrijf, en wat kost hij echt?",
    intro:
      "Zet tot drie arbodiensten naast elkaar op de negen vragen die tellen, en op de prijsonderdelen die een offerte uit elkaar trekken. Je ziet per arbodienst wat je mist en wat een jaar kost bij jouw aantal medewerkers.",
    belofte: ["Negen vragen die er echt toe doen", "Kosten per jaar, niet per regel", "Af te drukken, niets wordt opgeslagen"],
    hulpmiddel: {
      kop: "De vergelijker",
      titel: "Zet arbodiensten naast elkaar",
      tekst: "Vul per kolom een arbodienst in en klik bij elke vraag op het antwoord. De kolom React2u staat vooraf ingevuld met onze eigen antwoorden en prijslijst; je verbergt hem met één klik.",
    },
    stappen: [
      { titel: "Vul de namen in", tekst: "Tot drie arbodiensten die je overweegt, of je huidige naast een nieuwe." },
      { titel: "Beantwoord de vragen", tekst: "Ja, nee of weet ik niet, met wat ze je vertelden of in de offerte zetten." },
      { titel: "Vergelijk de kosten", tekst: "Abonnement, casemanager, bedrijfsarts en probleemanalyse, omgerekend naar een jaar bij jouw bedrijf." },
    ],
    uitleg: [
      {
        kop: "Kijk verder dan het abonnement",
        tekst:
          "Een laag bedrag per medewerker zegt weinig als de bedrijfsarts, de probleemanalyse en de onderzoeken apart worden gerekend. Reken daarom met wat een jaar met verzuim kost: het abonnement plus de uren en verrichtingen die je bij jouw verzuim nodig hebt.",
      },
      {
        kop: "Wat in elk basiscontract staat",
        tekst:
          "Sinds 2017 is een basiscontract met de arbodienst verplicht. Daarin staan onder meer de toegang tot de bedrijfsarts en een open spreekuur, de mogelijkheid van een second opinion, een klachtenprocedure, een bezoek aan de werkplek en advies over preventie samen met je preventiemedewerker.",
      },
      {
        kop: "Vergelijk ook de mensen",
        tekst:
          "Een vaste casemanager die je bedrijf kent, scheelt elke keer opnieuw uitleggen. Vraag wie je aanspreekpunt is, hoe snel er contact is na een ziekmelding en hoe snel iemand bij de bedrijfsarts terechtkan.",
      },
    ],
    vragen: [
      {
        vraag: "Moet een arbodienst gecertificeerd zijn?",
        antwoord:
          "Ja, als hij de wettelijke taken voor je uitvoert. Het certificaat (SBCA) laat zien dat hij aan de eisen voldoet. Alleen met de maatwerkregeling, via een cao of met instemming van de ondernemingsraad, mag je het anders regelen.",
      },
      {
        vraag: "Waarom staat React2u in de vergelijker?",
        antwoord:
          "Wij hebben de vergelijker gemaakt, dus onze eigen antwoorden en tarieven staan er standaard in, uit onze openbare prijslijst. Over andere arbodiensten zeggen we niets: die vul je zelf in. Wil je React2u er niet bij, verberg de kolom dan met één klik.",
      },
      {
        vraag: "Welke tarieven vul ik in?",
        antwoord:
          "Het abonnement per medewerker per jaar, het uurtarief van de casemanager en van de bedrijfsarts, en de prijs van een probleemanalyse. Zit de casemanager bij een arbodienst in het abonnement, vul dan 0 in. Staat iets niet in de offerte, vraag het dan na: ook dat zegt iets.",
      },
      {
        vraag: "Hoeveel uren en analyses reken ik?",
        antwoord:
          "Neem de cijfers van vorig jaar: hoeveel uur de casemanager en de bedrijfsarts besteedden en hoeveel probleemanalyses er waren. Ze staan op de facturen van je huidige arbodienst, of vraag ze daar op. De vergelijker begint met een voorbeeld dat je zelf aanpast.",
      },
      {
        vraag: "Kan ik de vergelijking bewaren?",
        antwoord: "Druk hem af, of sla hem via de afdrukknop op als pdf. De vergelijker bewaart zelf niets: sluit je de pagina, dan is alles weg.",
      },
    ],
    meekijken: {
      eyebrow: "Een offerte op maat",
      kop: "Vergelijk ons gerust",
      tekst:
        "Wil je weten wat React2u kost voor jouw bedrijf, met jouw aantal medewerkers en jouw verzuim? Je krijgt een offerte met alle onderdelen erin, binnen één werkdag reactie.",
      punten: ["Tarieven openbaar op react2u.nl", "Eén vaste casemanager", "SBCA-gecertificeerd, met ISO 9001"],
      knop: "Vraag een offerte",
    },
    kort: "Zet arbodiensten naast elkaar op service en kosten",
    react2u: {
      kop: "Ook React2u bekijken?",
      tekst: "React2u maakte deze vergelijker en staat er zelf in, met eigen antwoorden en de prijzen uit de openbare prijslijst. Bij React2u heb je één vaste casemanager die je organisatie en je mensen kent.",
      knop: { label: "Bekijk de tarieven van React2u", pad: "/verzuimabonnementen" },
      lees: [
        { label: "Gids: wat doet een arbodienst en hoe kies je er een?", pad: "/arbodienst" },
        { label: "Gids: wat is een verzuimverzekering?", pad: "/verzuimverzekering" },
      ],
    },
  },
  {
    slug: "arbodienstoverstappen",
    host: "arbodienstoverstappen.nl",
    woord: ["arbodienst", "overstappen"],
    kleur: "#A35700",
    diep: "#7A4000",
    tint: "#FEF3E3",
    licht: "#FFC46B",
    icoon: "overstap",
    kenmerk: {
      kop: "Zeven stappen, één harde termijn",
      tekst: "De opzegging is de enige datum die vastligt. Vul de einddatum van je contract in en elke stap van de overstap krijgt een datum.",
    },
    foto: KOP_FOTO,
    seoTitel: "Arbodienst opzeggen en overstappen: de planning • arbodienstoverstappen.nl",
    seoOmschrijving:
      "Bereken wanneer je je arbodienst uiterlijk opzegt, zie elke stap van de overstap op datum en download een opzegbrief die al klaarstaat. Gratis, je gegevens blijven in je browser.",
    eyebrow: "Overstappen naar een andere arbodienst",
    h1: "Wanneer moet je je arbodienst opzeggen om op tijd over te stappen?",
    intro:
      "Vul de einddatum van je contract en de opzegtermijn in. Je ziet de uiterste opzegdatum, elke stap van de overstap op datum en een opzegbrief die al klaarstaat.",
    belofte: ["De uiterste opzegdatum, op de dag", "Opzegbrief om te kopiëren of te downloaden", "Je gegevens blijven in je browser"],
    hulpmiddel: {
      kop: "De overstap-planner",
      titel: "Je overstap in zeven stappen, met opzegbrief",
      tekst: "De einddatum en de opzegtermijn staan in je basiscontract of de algemene voorwaarden van je arbodienst.",
    },
    stappen: [
      { titel: "Vul je contract in", tekst: "De einddatum, de opzegtermijn en wanneer je bij de nieuwe arbodienst wilt beginnen." },
      { titel: "Zie de planning", tekst: "De uiterste opzegdatum en zeven stappen, tot en met de evaluatie na drie maanden." },
      { titel: "Stuur de brief", tekst: "Vul je gegevens in en kopieer de opzegbrief, of download hem als Word-bestand." },
    ],
    uitleg: [
      {
        kop: "Kijk eerst naar je contract",
        tekst:
          "De meeste contracten met een arbodienst lopen per jaar en verlengen stilzwijgend. Zeg je niet op tijd op, dan zit je er weer een jaar aan vast. De opzegtermijn is meestal een tot drie maanden en staat in je basiscontract of de algemene voorwaarden.",
      },
      {
        kop: "Lopende dossiers zonder gat",
        tekst:
          "Een overstap mag geen termijn kosten. Spreek met beide arbodiensten af wie wat doet in de laatste weken, en zorg dat de nieuwe casemanager de stand van elk dossier kent vóór de eerste dag. De medische dossiers gaan van bedrijfsarts naar bedrijfsarts, buiten jou om.",
      },
      {
        kop: "Betrek de ondernemingsraad",
        tekst:
          "Heb je een ondernemingsraad of personeelsvertegenwoordiging, dan heeft die instemmingsrecht bij de keuze voor een arbodienst en het basiscontract. Betrek ze op tijd, dan loopt de planning niet vast.",
      },
    ],
    vragen: [
      {
        vraag: "Wat als ik de opzegdatum al heb gemist?",
        antwoord: "Dan loopt het contract meestal nog een periode door, vaak een jaar. Vraag je arbodienst wat de eerstvolgende einddatum is en of het contract eerder kan stoppen, en reken opnieuw.",
      },
      {
        vraag: "Moet ik de opzegging aangetekend versturen?",
        antwoord:
          "Meestal niet, als je kunt aantonen dat de opzegging is aangekomen. Stuur hem per mail en vraag om een schriftelijke bevestiging van de einddatum. Schrijft je contract een vorm voor, houd je daar dan aan.",
      },
      {
        vraag: "Kan ik zonder arbodienst?",
        antwoord:
          "Niet zonder iets anders te regelen. Elke werkgever moet zich laten ondersteunen bij verzuim en preventie, door een gecertificeerde arbodienst of via de maatwerkregeling met eigen deskundigen. Sinds 2017 is een basiscontract met vaste onderdelen verplicht.",
      },
      {
        vraag: "Wie draagt de lopende dossiers over?",
        antwoord: "De oude arbodienst, aan de nieuwe. Jij zorgt dat beide dat op tijd afspreken. Medische gegevens gaan van bedrijfsarts naar bedrijfsarts, buiten jou om.",
      },
      {
        vraag: "Wat kost overstappen?",
        antwoord:
          "De overstap zelf hoeft niets te kosten. Let wel op wat er in de oude aansluiting nog loopt, zoals lopende onderzoeken of een eindafrekening, en vergelijk de nieuwe offertes op alle onderdelen.",
      },
    ],
    meekijken: {
      eyebrow: "De overstap uit handen",
      kop: "De overstap regelen wij",
      tekst:
        "Stap je over naar React2u, dan teken je online een machtiging en sturen wij de opdracht aan je huidige arbodienst namens jou. Je casemanager neemt de lopende dossiers over, zonder gat in de termijnen.",
      punten: ["Machtiging online getekend, in een paar minuten", "De opdracht aan je huidige arbodienst gaat namens jou", "Lopende dossiers zonder gat"],
      knop: "Vraag naar de overstap",
    },
    kort: "Op tijd opzeggen en zonder gat overstappen",
    react2u: {
      kop: "Overstappen naar React2u?",
      tekst: "Al een arbodienst? Overstappen is minder werk dan je denkt. Lopende verzuimdossiers nemen we over, zodat er geen termijn wordt gemist.",
      knop: { label: "Zo start je bij React2u", pad: "/werkgevers#starten" },
      lees: [
        { label: "Gids: wat doet een arbodienst en hoe kies je er een?", pad: "/arbodienst" },
        { label: "De tarieven van React2u", pad: "/verzuimabonnementen" },
      ],
    },
  },
];

/**
 * Het hostpatroon (zonder poort, zoals Next een `has: host` vergelijkt), ook
 * letterlijk in de matcher van src/middleware.ts: die moet statisch zijn. De
 * test vergelijkt de twee en controleert dat elk domein erin past.
 */
export const LOSSE_SITE_HOSTS_PATROON =
  "(?:www\\.)?(?:loonsanctiecheck|poortwachterwijzer|verzuimvragen|arbodienstvergelijken|arbodienstoverstappen)\\.(?:nl|localhost)";

export function siteVoorSlug(slug: string): LosseSite | undefined {
  return LOSSE_SITES.find((s) => s.slug === slug);
}

/**
 * De site bij een Host-header: hoofdletters en poort eraf, met of zonder www.
 * Lokaal werkt ook `<slug>.localhost`, zodat je een site zonder DNS kunt
 * bekijken (http://loonsanctiecheck.localhost:3000).
 */
export function siteVoorHost(host: string | null | undefined): { site: LosseSite; www: boolean } | null {
  if (!host) return null;
  const kaal = host.trim().toLowerCase().replace(/:\d+$/, "");
  const www = kaal.startsWith("www.");
  const zonder = www ? kaal.slice(4) : kaal;
  const site = LOSSE_SITES.find((s) => s.host === zonder || `${s.slug}.localhost` === zonder);
  return site ? { site, www } : null;
}

/** Het interne pad achter een site: /sites/<slug>[/pad]. Ook het pad in Bezoek. */
export function intern(slug: SiteSlug, pad = "/"): string {
  const schoon = pad === "/" || pad === "" ? "" : pad.startsWith("/") ? pad : `/${pad}`;
  return `/sites/${slug}${schoon}`;
}

/**
 * Een pad op de site met het interne pad ervoor, voor Bezoek en de
 * conversies: "/" wordt het voorvoegsel zelf, een ander pad komt erachter, een
 * pad dat het voorvoegsel al heeft blijft zoals het is.
 */
export function metVoorvoegsel(voorvoegsel: string, pad: string): string {
  if (!voorvoegsel || pad === voorvoegsel || pad.startsWith(`${voorvoegsel}/`)) return pad;
  return pad === "/" || pad === "" ? voorvoegsel : `${voorvoegsel}${pad.startsWith("/") ? pad : `/${pad}`}`;
}

/** Het publieke adres van een pagina op een site. */
export function siteUrl(site: LosseSite, pad = "/"): string {
  return `https://${site.host}${pad === "/" ? "" : pad}`;
}

/** De andere vier sites, voor de kaarten onderaan. */
export function andereSites(slug: SiteSlug): LosseSite[] {
  return LOSSE_SITES.filter((s) => s.slug !== slug);
}

/**
 * De regel die meegaat in wat een bezoeker meeneemt: elke afspraak in een
 * agendabestand en de afdruk. Zo staat React2u erbij op de dag dat de termijn
 * speelt, niet alleen op de dag van het bezoek.
 */
export function agendaHulp(telefoon: string): string {
  return `Hulp bij deze stap? React2u, ${telefoon}.`;
}

/** react2u.nl, voor links naar de gidsen en de prijslijst. Altijd het echte adres, ook op een preview. */
export const REACT2U = "https://react2u.nl";
