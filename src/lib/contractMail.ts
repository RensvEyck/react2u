import type { ContactInfo } from "./content";
import type { Certificate } from "./nav";
import { CHECKLIST_NAAM, CHECKLIST_UITLEG } from "./contractChecklist";
import { CONTRACT_SOORT, soortVan, type ContractSoort } from "./contracten";
import { BEZWAAR_TERMIJN } from "./contractVersies";
import { datumLang } from "./offertes";
import { MERKEN } from "./offerteMerk";
import {
  afzenderKaart, alineasUit, esc, eyebrow, FONT, FONT_KOP, heldAchtergrond, KLEUR, knop, linkAlsTekst, omhulsel, p, pil, scheiding, stappen,
  vak, vinkjes, type Feit, type MailAfzender,
} from "./offerteMail";

/*
 * De mails over een contract (migratie 0031): het contract zelf, de code om te
 * tekenen en de bevestiging daarna. Dezelfde opmaak als de offertemails
 * (lib/offerteMail.ts), in de kleuren van React2u zelf zoals de brochure: een
 * basiscontract hoort bij de arbodienst, niet bij één label. De
 * resellerovereenkomst met een partner (0033) gebruikt dezelfde mails, met
 * zijn eigen woorden. Bij een basiscontract gaat de Checklist
 * arbeidsomstandigheden (0042) mee: een blok in de contractmail, een kopie aan
 * de klant als hij hem invult, en een regel in de bevestiging na het tekenen.
 * Sinds 0064 ook de aankondiging van een aangepaste tekst (artikel 8.4), met
 * de nieuwe tekst als pdf in de bijlage.
 */

/** De indigo tint van React2u Ready als kleur van de kop, net als bij de brochure. */
const HUIS = MERKEN.ready;

const ruimte = (px: number) => `<div style="height:${px}px;line-height:${px}px;font-size:0">&nbsp;</div>`;

/** "React2u" met "Basiscontract" (of "Reseller") groot eronder, zoals het woordmerk van een label. */
function woordmerk(soort: ContractSoort) {
  const sd = CONTRACT_SOORT[soort];
  return `<p style="margin:0;font-family:${FONT_KOP};font-size:22px;line-height:1.1;font-weight:700;letter-spacing:-0.01em;color:${KLEUR.indigo}">React2u</p>
<p class="label" style="margin:2px 0 0;font-family:${FONT_KOP};font-size:50px;line-height:1;font-weight:700;letter-spacing:-0.025em;color:${KLEUR.indigo}">${esc(sd.woordmerk)}</p>
<p style="margin:18px 0 0;font-family:${FONT};font-size:18px;line-height:1.35;font-weight:700;color:${KLEUR.indigo}">${esc(sd.ondertitel)}</p>
<p style="margin:2px 0 0;font-family:${FONT};font-size:18px;line-height:1.35;font-style:italic;color:${KLEUR.indigo}">Jouw mensen, <span style="color:${KLEUR.roze}">onze aandacht.</span></p>`;
}

function feitenRij(feiten: Feit[]) {
  if (!feiten.length) return "";
  return `${ruimte(22)}${scheiding}${ruimte(20)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${feiten
    .map(
      (f, i) => `<td class="kol" valign="top" width="${Math.floor(100 / feiten.length)}%" style="padding:0 ${i === feiten.length - 1 ? 0 : 12}px 0 0">
  <p style="margin:0 0 4px;font-family:${FONT};font-size:12px;line-height:1.3;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${KLEUR.grijs}">${esc(f.label)}</p>
  <p style="margin:0;font-family:${FONT_KOP};font-size:19px;line-height:1.25;font-weight:700;color:${KLEUR.inkt}">${esc(f.waarde)}</p>
  ${f.sub ? `<p style="margin:2px 0 0;font-family:${FONT};font-size:13px;line-height:1.4;color:${KLEUR.grijs}">${esc(f.sub)}</p>` : ""}
</td>`,
    )
    .join("")}</tr></table>`;
}

/* ---------- het contract ---------- */

export type ContractMail = {
  basis: string;
  soort?: ContractSoort;
  aanhef: string | null;
  bedrijf: string;
  nummer: string;
  link: string;
  bericht: string | null;
  afzender: MailAfzender;
  herinnering?: boolean;
  /** Ingangsdatum, looptijd en offerte voor de kaart. */
  feiten: Feit[];
  /** De belangrijkste afspraken in gewone woorden, als vinkjes. */
  kort: string[];
  /** De Checklist arbeidsomstandigheden gaat mee (basiscontract, 0042): het blok "Bij dit contract" en de pdf in de bijlage. */
  checklist?: boolean;
  contact?: ContactInfo;
  /** De certificaten uit Instellingen, voor de keurmerken onder de mail. */
  certificaten: Certificate[];
};

/** Het blok over de checklist in de contractmail: wat het is, en dat hij online in te vullen is. */
function checklistKaart() {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:${HUIS.tint};border-radius:18px;padding:20px 22px" class="binnen">
  <p style="margin:0 0 4px;font-family:${FONT_KOP};font-size:18px;line-height:1.25;font-weight:700;color:${KLEUR.inkt}">${esc(CHECKLIST_NAAM)}</p>
  <p style="margin:0;font-family:${FONT};font-size:15px;line-height:1.55;color:${KLEUR.tekst}">${esc(CHECKLIST_UITLEG.mail)}</p>
  <p style="margin:10px 0 0;font-family:${FONT};font-size:13px;line-height:1.4;font-weight:700;color:${KLEUR.grijs}">Als pdf in de bijlage</p>
</td></tr></table>`;
}

export function contractMailHtml(c: ContractMail): string {
  const bedrijf = esc(c.bedrijf);
  const reseller = soortVan(c) === "reseller";
  const sd = CONTRACT_SOORT[soortVan(c)];
  const kaart = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:#ffffff;border-radius:20px;padding:26px 28px 28px" class="binnen">
  ${eyebrow(`Contract ${esc(c.nummer)}`, HUIS.tekst)}
  <p class="kop-groot" style="margin:0;font-family:${FONT_KOP};font-size:28px;line-height:1.18;font-weight:700;letter-spacing:-0.015em;color:${KLEUR.inkt}">${bedrijf}</p>
  <p style="margin:6px 0 0;font-family:${FONT};font-size:16px;line-height:1.5;color:${KLEUR.tekst}">${
    reseller ? `De resellerovereenkomst tussen React2u en ${bedrijf}: wat je verdient aan de werkgevers die je bij ons aanbrengt.` : `Het basiscontract tussen React2u en ${bedrijf}, zoals de Arbowet het vraagt.`
  }</p>
  ${feitenRij(c.feiten.slice(0, 3))}
  ${ruimte(26)}
  ${knop(reseller ? "Bekijk en onderteken de overeenkomst" : "Bekijk en onderteken het contract", c.link)}
</td></tr></table>`;

  const kop = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="held" style="${heldAchtergrond(c.basis, HUIS)};border-radius:27px 27px 0 0;padding:38px 40px 36px">
  ${pil(
    reseller ? (c.herinnering ? "Je overeenkomst staat nog voor je klaar" : "Je overeenkomst staat klaar") : c.herinnering ? "Je contract staat nog voor je klaar" : "Je contract staat klaar",
    KLEUR.roze,
  )}
  ${ruimte(26)}
  ${woordmerk(soortVan(c))}
  ${ruimte(28)}
  ${kaart}
</td></tr></table>`;

  const brief = [
    `Beste ${esc(c.aanhef?.trim() || "relatie")},`,
    ...alineasUit(c.bericht),
    c.herinnering
      ? `${reseller ? "De resellerovereenkomst" : "Het basiscontract"} voor ${esc(c.bedrijf.trim())} staat nog voor je klaar. Lees ${reseller ? "hem" : "het"} rustig door; akkoord? Dan teken je online, in een paar minuten.`
      : reseller
        ? `In deze resellerovereenkomst leggen we vast hoe onze samenwerking werkt: hoe je een klant aanmeldt, wat je ervoor krijgt en dat jouw klant jouw klant blijft. Vrijblijvend en niet exclusief. Lees hem rustig door; akkoord? Dan teken je online.`
        : `Sinds 1 juli 2017 vraagt de Arbowet dat elke werkgever een basiscontract heeft met zijn arbodienst. Hierin staat wat je van ons kunt verwachten: de begeleiding bij verzuim, het open spreekuur bij de bedrijfsarts, de second opinion en hoe we met de gegevens van je mensen omgaan. Lees het rustig door; akkoord? Dan teken je online.`,
  ].map((a) => p(a));

  const werkwijze = [
    { kop: "Lezen", tekst: `${reseller ? "De hele overeenkomst" : "Het hele contract"} staat op één pagina, met de afspraken per artikel. Ook als pdf om intern te bespreken.` },
    {
      kop: "Gegevens invullen",
      tekst: reseller
        ? "De statutaire naam, het adres en het KvK-nummer van je kantoor, en het e-mailadres en telefoonnummer voor de mededelingen."
        : "De statutaire naam, het adres en het KvK-nummer van je organisatie, zoals in het handelsregister.",
    },
    { kop: "Ondertekenen", tekst: `Je tekent online en bevestigt met een code per mail. Je krijgt ${reseller ? "de getekende overeenkomst" : "het getekende contract"} als pdf.` },
  ];

  const romp = vak(`${brief.join("")}
${ruimte(8)}
${c.kort.length ? `${eyebrow("In het kort", HUIS.tekst)}${vinkjes(HUIS, c.kort.map(esc))}${ruimte(32)}` : ""}
${eyebrow("Zo werkt het", HUIS.tekst)}
${stappen(HUIS, werkwijze)}
${c.checklist && !reseller ? `${ruimte(32)}${eyebrow("Bij dit contract", HUIS.tekst)}${checklistKaart()}` : ""}
${ruimte(34)}
${scheiding}
${ruimte(28)}
${afzenderKaart(c.afzender, HUIS)}
${ruimte(30)}
${linkAlsTekst(c.link)}`);

  return omhulsel({
    basis: c.basis,
    titel: `${sd.naam} ${c.nummer} voor ${c.bedrijf}`,
    preheader: c.herinnering
      ? `${reseller ? "De resellerovereenkomst" : "Het basiscontract"} voor ${c.bedrijf.trim()} staat nog voor je klaar.`
      : `${reseller ? "De resellerovereenkomst" : "Het basiscontract arbodienstverlening"} voor ${c.bedrijf}: lezen en online ondertekenen.`,
    kaart: kop + romp,
    voetnoot: "Deze link is persoonlijk: stuur hem alleen door aan wie mag meebeslissen of tekenen.",
    contact: c.contact,
    certificaten: c.certificaten,
  });
}

/* ---------- een aangepaste tekst (0064) ---------- */

export type ContractVersieMail = {
  basis: string;
  aanhef: string | null;
  bedrijf: string;
  nummer: string;
  /** De contractpagina, waar de aangepaste tekst naast de getekende versie staat. */
  link: string;
  /** "maart 2027": de versie van de nieuwe tekst. */
  versie: string;
  /** jjjj-mm-dd: vanaf die dag geldt de tekst. */
  vanaf: string;
  /** De versie die tot dan geldt, of null bij een aangepaste tekst. */
  vorige: string | null;
  /** De toelichting van de collega: wat er verandert en waarom. */
  toelichting: string | null;
  /** "artikel 8.4": het wijzigingsbeding in het getekende contract. */
  beding: string;
  getekendOp: string;
  getekendDoor: string;
  afzender: MailAfzender;
  contact?: ContactInfo;
  certificaten: Certificate[];
};

/**
 * De aankondiging van een aangepaste tekst, zoals het wijzigingsbeding vraagt:
 * de tekst zelf als pdf in de bijlage, een toelichting en de ingangsdatum. Met
 * de weg naar bezwaar, en dat de rest van het contract blijft zoals het is.
 */
export function contractVersieHtml(c: ContractVersieMail): string {
  const bedrijf = esc(c.bedrijf);
  const vanaf = datumLang(c.vanaf);
  const feiten: Feit[] = [
    { label: "Nieuwe tekst", waarde: `versie ${c.versie}`, sub: c.vorige ? `vervangt versie ${c.vorige}` : "vervangt de aangepaste tekst" },
    { label: "Geldt vanaf", waarde: vanaf, sub: "zonder nieuwe handtekening" },
    { label: "Getekend op", waarde: datumLang(c.getekendOp), sub: `door ${c.getekendDoor}` },
  ];
  const kaart = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:#ffffff;border-radius:20px;padding:26px 28px 28px" class="binnen">
  ${eyebrow(`Contract ${esc(c.nummer)}`, HUIS.tekst)}
  <p class="kop-groot" style="margin:0;font-family:${FONT_KOP};font-size:28px;line-height:1.18;font-weight:700;letter-spacing:-0.015em;color:${KLEUR.inkt}">${bedrijf}</p>
  <p style="margin:6px 0 0;font-family:${FONT};font-size:16px;line-height:1.5;color:${KLEUR.tekst}">De tekst van het basiscontract tussen React2u en ${bedrijf} is aangepast. De nieuwe tekst zit als pdf bij deze mail en geldt vanaf ${esc(vanaf)}.</p>
  ${feitenRij(feiten)}
  ${ruimte(26)}
  ${knop("Bekijk je contract", c.link)}
</td></tr></table>`;

  const kop = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="held" style="${heldAchtergrond(c.basis, HUIS)};border-radius:27px 27px 0 0;padding:38px 40px 36px">
  ${pil("Aangepaste contracttekst", KLEUR.roze)}
  ${ruimte(26)}
  ${woordmerk("basiscontract")}
  ${ruimte(28)}
  ${kaart}
</td></tr></table>`;

  const brief = [
    `Beste ${esc(c.aanhef?.trim() || "relatie")},`,
    `Op ${esc(datumLang(c.getekendOp))} tekende ${esc(c.getekendDoor)} namens ${bedrijf} het basiscontract arbodienstverlening met React2u. We hebben de tekst van dat contract aangepast. Hieronder lees je wat er verandert en waarom; de volledige nieuwe tekst zit als pdf bij deze mail.`,
    ...alineasUit(c.toelichting),
    `Volgens ${esc(c.beding)} van je contract mogen we de tekst aanpassen aan gewijzigde wet- en regelgeving en aan de eisen van de certificatieregeling arbodiensten, en hem verduidelijken zonder de strekking te wijzigen. We sturen je de aangepaste tekst dan per e-mail, met een toelichting en de datum waarop hij ingaat. Dat is deze mail: de nieuwe tekst geldt vanaf ${esc(vanaf)}.`,
  ].map((a) => p(a));

  const werkwijze = [
    { kop: "Lezen", tekst: "De volledige aangepaste tekst zit als pdf bij deze mail en staat op je contractpagina, naast de versie die je tekende." },
    {
      kop: "Vragen of bezwaar",
      tekst: `Heb je vragen, bel of mail ons gerust. Gaat een aanpassing niet rechtstreeks over gewijzigde wet- en regelgeving en ben je het er niet mee eens? Laat het ons dan binnen ${BEZWAAR_TERMIJN} dagen na deze mail schriftelijk weten: dan blijft voor dat onderdeel de bestaande tekst gelden en overleggen we.`,
    },
    { kop: `Vanaf ${vanaf}`, tekst: `Dan geldt de aangepaste tekst zonder nadere ondertekening. Je getekende contract en de afspraken uit je offerte blijven zoals ze zijn.` },
  ];

  const romp = vak(`${brief.join("")}
${ruimte(8)}
${eyebrow("Zo werkt het", HUIS.tekst)}
${stappen(HUIS, werkwijze)}
${ruimte(34)}
${scheiding}
${ruimte(28)}
${afzenderKaart(c.afzender, HUIS)}
${ruimte(30)}
${linkAlsTekst(c.link)}`);

  return omhulsel({
    basis: c.basis,
    titel: `Aangepaste tekst van basiscontract ${c.nummer} voor ${c.bedrijf}`,
    preheader: `De tekst van je basiscontract is aangepast; de nieuwe versie geldt vanaf ${vanaf}. De tekst zit als pdf bij deze mail.`,
    kaart: kop + romp,
    voetnoot: "Je krijgt deze mail omdat je het basiscontract met React2u ondertekende. De link naar je contract is persoonlijk.",
    contact: c.contact,
    certificaten: c.certificaten,
  });
}

/* ---------- de code om te ondertekenen ---------- */

export function contractCodeHtml(c: {
  basis: string; soort?: ContractSoort; code: string; nummer: string; bedrijf: string; afzender: MailAfzender; contact?: ContactInfo; certificaten: Certificate[];
}): string {
  const zin = CONTRACT_SOORT[soortVan(c)].zin;
  const kaart = vak(`${pil(`Contract ${esc(c.nummer)}`, KLEUR.roze)}
${ruimte(22)}
<p class="kop-groot" style="margin:0 0 12px;font-family:${FONT_KOP};font-size:32px;line-height:1.15;font-weight:700;letter-spacing:-0.015em;color:${KLEUR.indigo}">Je code om te ondertekenen</p>
${p(`Vul deze code in op de contractpagina om ${zin} voor ${esc(c.bedrijf.trim())} te ondertekenen.`, "margin-bottom:22px")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="center" style="background:#ffffff;border-radius:20px;padding:24px 16px">
  <p style="margin:0;font-family:${FONT_KOP};font-size:44px;line-height:1.1;font-weight:700;letter-spacing:0.24em;color:${KLEUR.indigo};mso-line-height-rule:exactly">${esc(c.code)}</p>
  <p style="margin:8px 0 0;font-family:${FONT};font-size:13px;line-height:1.4;color:${KLEUR.grijs}">Een kwartier geldig</p>
</td></tr></table>`, `${heldAchtergrond(c.basis, HUIS)};border-radius:27px 27px 0 0`);
  const romp = vak(`${p("Heb je niet zelf om deze code gevraagd? Dan hoef je niets te doen. Zonder de code kan niemand namens jou tekenen.")}
${ruimte(8)}
${afzenderKaart(c.afzender, HUIS)}`);
  return omhulsel({
    basis: c.basis,
    titel: `Je code voor contract ${c.nummer}`,
    preheader: `${c.code} is je code om ${zin} te ondertekenen. Een kwartier geldig.`,
    kaart: kaart + romp,
    contact: c.contact,
    certificaten: c.certificaten,
  });
}

/* ---------- de bevestiging na het tekenen ---------- */

export function contractGetekendHtml(b: {
  basis: string; soort?: ContractSoort; naam: string; bedrijf: string; nummer: string; link: string; hash: string; moment: string;
  regels: { label: string; waarde: string }[]; afzender: MailAfzender; pdf: boolean; contact?: ContactInfo; certificaten: Certificate[];
  /** Basiscontract (0042): de ingevulde checklist zit erbij, of staat nog open. */
  checklist?: "bijgevoegd" | "open";
}): string {
  const voornaam = b.naam.trim().split(/\s+/)[0] || b.naam;
  const reseller = soortVan(b) === "reseller";
  const sd = CONTRACT_SOORT[soortVan(b)];
  const rij = (l: string, r: string, laatste: boolean) =>
    `<tr><td valign="top" style="padding:11px 12px 11px 0;font-family:${FONT};font-size:14px;line-height:1.45;color:${KLEUR.grijs};white-space:nowrap;${laatste ? "" : `border-bottom:1px solid ${KLEUR.lijn};`}">${esc(l)}</td>` +
    `<td align="right" valign="top" style="padding:11px 0;font-family:${FONT};font-size:15px;line-height:1.45;font-weight:600;color:${KLEUR.inkt};${laatste ? "" : `border-bottom:1px solid ${KLEUR.lijn};`}">${esc(r)}</td></tr>`;

  const overzicht = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:#ffffff;border-radius:20px;padding:22px 26px 24px" class="binnen">
  ${eyebrow(`Contract ${esc(b.nummer)}`, HUIS.tekst)}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${b.regels.map((r, i) => rij(r.label, r.waarde, i === b.regels.length - 1)).join("")}</table>
</td></tr></table>`;

  const kop = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="held" style="${heldAchtergrond(b.basis, HUIS)};border-radius:27px 27px 0 0;padding:38px 40px 36px">
  ${pil("Ondertekend", KLEUR.roze, "&#10003;")}
  ${ruimte(22)}
  <p class="kop-groot" style="margin:0;font-family:${FONT_KOP};font-size:36px;line-height:1.12;font-weight:700;letter-spacing:-0.02em;color:${KLEUR.indigo}">Bedankt, ${esc(voornaam)}.<br><span style="color:${KLEUR.roze}">${reseller ? "Welkom als partner." : "Het contract is rond."}</span></p>
  <p style="margin:14px 0 0;font-family:${FONT};font-size:16px;line-height:1.6;color:${KLEUR.tekst}">Je hebt op ${esc(b.moment)} ${reseller ? "de resellerovereenkomst" : "het basiscontract arbodienstverlening"} voor ${esc(b.bedrijf.trim())} ondertekend.</p>
  ${ruimte(26)}
  ${overzicht}
</td></tr></table>`;

  const romp = vak(`${p(
    reseller
      ? b.pdf
        ? "In de bijlage zit de ondertekende overeenkomst als pdf, met achterin het ondertekeningscertificaat. Een klant aanmelden doe je via sales@react2u.nl of met je persoonlijke aanmeldlink; die krijg je van je contactpersoon."
        : "Via de knop zie je de ondertekende overeenkomst terug en download je hem als pdf. Een klant aanmelden doe je via sales@react2u.nl of met je persoonlijke aanmeldlink."
      : b.pdf
        ? "In de bijlage zit het ondertekende contract als pdf, met achterin het ondertekeningscertificaat. Bewaar het bij je administratie; je ondernemingsraad of personeelsvertegenwoordiging mag het inzien."
        : "Via de knop zie je het ondertekende contract terug en download je het als pdf.",
  )}
${b.checklist === "bijgevoegd"
    ? p(`De ingevulde ${esc(CHECKLIST_NAAM)} zit er ook bij als pdf. Aanvullen kan altijd via dezelfde link.`)
    : b.checklist === "open"
      ? p(`Bij het contract hoort ook de ${esc(CHECKLIST_NAAM)}: de inventarisatie van de verplichte onderdelen. Die vul je via dezelfde link in, wanneer het jou past.`)
      : ""}
${ruimte(6)}
${knop(reseller ? "Bekijk de ondertekende overeenkomst" : "Bekijk het ondertekende contract", b.link, KLEUR.indigo, 340)}
${ruimte(34)}
${scheiding}
${ruimte(28)}
${afzenderKaart(b.afzender, HUIS)}`);

  return omhulsel({
    basis: b.basis,
    titel: `Ondertekend: ${sd.naam.toLowerCase()} ${b.nummer}`,
    preheader: `Je hebt ${sd.zin} voor ${b.bedrijf.trim()} ondertekend.${b.pdf ? ` ${reseller ? "De getekende overeenkomst" : "Het getekende contract"} zit als pdf in de bijlage.` : ""}`,
    kaart: kop + romp,
    voetnoot: `Kenmerk van de ondertekende versie: <span style="font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all">${esc(b.hash)}</span>`,
    contact: b.contact,
    certificaten: b.certificaten,
  });
}

/* ---------- de kopie van de checklist (0042) ---------- */

/** Aan de klant, zodra hij de Checklist arbeidsomstandigheden invult of bijwerkt: wat er staat, en de pdf in de bijlage. */
export function contractChecklistHtml(c: {
  basis: string; aanhef: string | null; bedrijf: string; nummer: string; link: string; beantwoord: number; totaal: number; opnieuw: boolean;
  door: string | null; afzender: MailAfzender; pdf: boolean; contact?: ContactInfo; certificaten: Certificate[];
}): string {
  const kaart = vak(`${pil(`Contract ${esc(c.nummer)}`, KLEUR.roze)}
${ruimte(22)}
<p class="kop-groot" style="margin:0 0 12px;font-family:${FONT_KOP};font-size:32px;line-height:1.15;font-weight:700;letter-spacing:-0.015em;color:${KLEUR.indigo}">${c.opnieuw ? "Je checklist is bijgewerkt" : "Je checklist is opgeslagen"}</p>
${p(`${c.door ? `${esc(c.door)} heeft` : "Je hebt"} de ${esc(CHECKLIST_NAAM)} bij het basiscontract voor ${esc(c.bedrijf.trim())} ${c.opnieuw ? "bijgewerkt" : "ingevuld"}: ${c.beantwoord} van ${c.totaal} onderdelen beantwoord.`, "margin-bottom:0")}`, `${heldAchtergrond(c.basis, HUIS)};border-radius:27px 27px 0 0`);
  const romp = vak(`${p(`Beste ${esc(c.aanhef?.trim() || "relatie")},`)}
${p(c.pdf ? "In de bijlage staat de checklist als pdf, met alle antwoorden. Bewaar hem bij het contract; de datums van afronding kun je later aanvullen via de knop hieronder." : "Via de knop hieronder zie je de checklist terug en kun je hem aanvullen, bijvoorbeeld met de datums van afronding.")}
${ruimte(6)}
${knop("Bekijk of vul aan", c.link, KLEUR.indigo, 300)}
${ruimte(34)}
${scheiding}
${ruimte(28)}
${afzenderKaart(c.afzender, HUIS)}
${ruimte(30)}
${linkAlsTekst(c.link)}`);
  return omhulsel({
    basis: c.basis,
    titel: `${CHECKLIST_NAAM} bij contract ${c.nummer}`,
    preheader: `${c.beantwoord} van ${c.totaal} onderdelen beantwoord. ${c.pdf ? "De checklist zit als pdf in de bijlage." : ""}`.trim(),
    kaart: kaart + romp,
    contact: c.contact,
    certificaten: c.certificaten,
  });
}
