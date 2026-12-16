import type { NextConfig } from "next";
import { DIENST_REDIRECTS, DOCUMENT_REDIRECTS, GIDS_REDIRECTS, INDEX_REDIRECTS, KENNIS_REDIRECTS, WORDPRESS_REDIRECTS, metSlash } from "./src/lib/redirects";
import { LOSSE_SITE_HOSTS_PATROON } from "./src/lib/losseSites";

/**
 * De doorverwijzingen hieronder gaan over adressen op react2u.nl. Op de vijf
 * losse sites (lib/losseSites.ts) gelden ze niet: daar zou /privacy anders
 * naar de pdf van react2u.nl springen in plaats van naar de eigen pagina.
 */
const OP_REACT2U = { missing: [{ type: "host" as const, value: LOSSE_SITE_HOSTS_PATROON }] };

// Uit de omgeving, zodat een lokale stack (`supabase start`) ook door de CSP
// komt; op Vercel is dat de vaste project-URL. Als origin geparst, zodat een
// spatie, regeleinde of pad in de variabele de header niet kapotmaakt (een
// ongeldige CSP-header raakt elke pagina).
function supabaseOrigin(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "").origin;
  } catch {
    return "https://tumwtappyegkjabtmold.supabase.co";
  }
}
const SUPABASE = supabaseOrigin();

// Cloudflare Turnstile (spamcontrole op de formulieren) is optioneel; alleen
// als de site-sleutel gezet is, mag het widget laden. Zie src/lib/turnstile.ts.
const TURNSTILE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? "https://challenges.cloudflare.com" : "";

// `next dev` draait zijn eigen runtime met eval() (source maps, hot reload);
// de CSP hieronder blokkeerde dat, waardoor lokaal niets interactief werkte.
// Alleen in ontwikkeling; een productiebuild heeft geen eval nodig.
const DEV_EVAL = process.env.NODE_ENV === "development" ? "'unsafe-eval'" : "";

const NOINDEX = { key: "X-Robots-Tag", value: "noindex, nofollow" };

/**
 * Beveiligingsheaders.
 *
 * Bewust géén `script-src` met nonce: dat dwingt dynamische rendering af en
 * sloopt de ISR-cache waar de hele publieke site op draait (`revalidate = 300`).
 * De directives hieronder zijn allemaal statisch en breken niets.
 *
 * Dit is een vangnet, geen oplossing. De echte verdediging tegen XSS is dat
 * inhoud veilig geserialiseerd wordt — zie src/lib/jsonld.ts.
 */
const SECURITY_HEADERS = [
  // Voorkomt dat een geüpload bestand met een verkeerd content-type alsnog als
  // HTML of script wordt uitgevoerd.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Clickjacking: de site hoort nergens in een frame te staan.
  { key: "X-Frame-Options", value: "DENY" },
  // Lekt geen paden of querystrings naar externe sites.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // De site vraagt geen van deze rechten; expliciet dichtzetten scheelt een
  // aanvaller een opening als er ooit vreemde inhoud wordt ingevoegd.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // 'unsafe-inline' is hier onvermijdelijk. Next zet de hydratatiedata in
      // inline scripts (self.__next_f.push), en zonder deze regel valt
      // script-src terug op default-src 'self' — dan blokkeert de browser die
      // scripts en werkt er niets meer: geen menu, geen formulieren, geen
      // inloggen. Precies dat is hier één keer misgegaan.
      //
      // Het alternatief, een nonce per verzoek, dwingt dynamische rendering af
      // en sloopt de ISR-cache waar de publieke site op draait. Die ruil is het
      // niet waard: de echte verdediging tegen XSS is dat inhoud veilig
      // geserialiseerd wordt (src/lib/jsonld.ts). Wat deze CSP wél afdekt staat
      // hieronder — exfiltratie naar vreemde domeinen, gekaapte formulieren,
      // clickjacking en base-tag-injectie.
      `script-src 'self' 'unsafe-inline' ${DEV_EVAL} ${TURNSTILE}`.replace(/\s+/g, " ").trim(),
      `img-src 'self' data: blob: ${SUPABASE} https://media.licdn.com https://*.googleusercontent.com`,
      `connect-src 'self' ${SUPABASE} https://*.supabase.co`,
      // Het Turnstile-widget is een iframe; zonder frame-src valt dat terug op
      // default-src 'self' en wordt het geblokkeerd.
      ...(TURNSTILE ? [`frame-src ${TURNSTILE}`] : []),
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      // Formulieren mogen alleen naar de eigen site posten.
      "form-action 'self'",
      // Geen <base>-injectie die relatieve URL's kan omleiden.
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "upgrade-insecure-requests",
    ].join("; "),
  },
];

/**
 * www → het kale domein. Beide hangen in Vercel aan dit project; zonder deze
 * regel staat de hele site op twee adressen. De canonicals wijzen al naar
 * react2u.nl, maar een redirect is het sterkere signaal voor Google — en een
 * inlogsessie geldt per adres, dus wie via www binnenkomt, is in de admin op
 * react2u.nl niet ingelogd (en andersom).
 */
const WWW_REDIRECT = {
  source: metSlash("/:path*"),
  has: [{ type: "host" as const, value: "www.react2u.nl" }],
  destination: "https://react2u.nl/:path*",
  permanent: true,
};

const nextConfig: NextConfig = {
  // Sollicitaties sturen een cv mee via een server action. Standaard mag zo'n
  // verzoek maar 1 MB zijn; Vercel accepteert maximaal 4,5 MB per verzoek.
  // Vandaar 4 MB per cv (src/lib/cvs.ts) en hier wat ruimte voor de rest.
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  // De pdf van een getekende offerte (lib/offertePdf.tsx) leest zijn lettertypen
  // en de keurmerklogo's van schijf. Dat ziet de bundelaar niet; zonder deze
  // regel ontbreken ze op Vercel. De pdf ontstaat op de klantpagina (bij het
  // tekenen), de downloadroute en het voorbeeld in het beheer.
  outputFileTracingIncludes: {
    // De deelafbeelding van de losse sites (app/(sites)/sites/[site]/bestanden/deelbeeld) tekent in Outfit.
    "/sites/**": ["./src/lib/pdf/fonts/outfit-latin-*.woff"],
    // De handtekening van de bestuurder (lib/offerteOndertekenaar.ts) staat sinds 3 nov 2026 ook in de pdf.
    "/offerte/**": ["./src/lib/pdf/fonts/*.woff", "./public/beeld/keurmerken/*", "./public/beeld/handtekening-rens.png"],
    "/brochure/**": ["./src/lib/pdf/fonts/*.woff", "./public/beeld/keurmerken/*"],
    // Onboarding (0037): de pdf's per document, ook vanuit het voorbeeld in het beheer.
    "/onboarding/**": ["./src/lib/pdf/fonts/*.woff"],
    "/admin/onboardingvoorbeeld/**": ["./src/lib/pdf/fonts/*.woff"],
    // 0038: de getekende machtiging als pdf (de werknemer, de werkgever en het beheer) en de opdracht tot overdracht.
    "/machtiging/**": ["./src/lib/pdf/fonts/*.woff"],
    "/admin/onboarding/**": ["./src/lib/pdf/fonts/*.woff"],
    "/admin/offertevoorbeeld/**": ["./src/lib/pdf/fonts/*.woff", "./public/beeld/keurmerken/*", "./public/beeld/handtekening-rens.png"],
    // Klantevaluatie (0043): de pdf voor de klant, het voorbeeld in het beheer en de bevestiging met de pdf als bijlage.
    "/evaluatie/**": ["./src/lib/pdf/fonts/*.woff"],
    "/admin/evaluatievoorbeeld/**": ["./src/lib/pdf/fonts/*.woff"],
    "/admin/documenten/**": ["./src/lib/pdf/fonts/*.woff"],
    // Contracten (0031): dezelfde bestanden.
    "/contract/**": ["./src/lib/pdf/fonts/*.woff", "./public/beeld/keurmerken/*", "./public/beeld/handtekening-rens.png"],
    "/admin/contractvoorbeeld/**": ["./src/lib/pdf/fonts/*.woff", "./public/beeld/keurmerken/*", "./public/beeld/handtekening-rens.png"],
  },
  images: {
    // Next 16 staat alleen kwaliteiten uit deze lijst toe. 75 is de standaard;
    // 85 is voor de foto's (Beeld): de AI-serie heeft fijne details en werd bij
    // 75 na de her-encodering van de optimizer zichtbaar zacht.
    qualities: [75, 85],
    // AVIF vóór WebP: zelfde kwaliteit, ongeveer de helft van de bytes. Het
    // hoofdbeeld van de startpagina stond op een trage 4G-telefoon pas na
    // 4 seconden in beeld (HALO-scan, november 2026); dit scheelt het meest
    // zonder aan de kwaliteit te komen. Een browser zonder AVIF krijgt WebP.
    formats: ["image/avif", "image/webp"],
  },
  // Next's eigen 308 van `/pad/` naar `/pad` liep vóór de lijst hieronder, en
  // maakte van elke oude URL met schuine streep een keten van twee stappen.
  // Nu accepteert elke vaste regel de streep zelf (metSlash) en haalt de
  // middleware hem voor alle andere adressen af; zie src/middleware.ts.
  skipTrailingSlashRedirect: true,
  // De vaste lijst van de oude WordPress-site staat in src/lib/redirects.ts,
  // zodat de admin kan tonen welke paden al vergeven zijn. Doorverwijzingen die
  // later in de admin worden toegevoegd past de middleware toe — die komt pas
  // ná deze lijst aan de beurt, dus deze wint altijd.
  async redirects() {
    return [
      WWW_REDIRECT,
      ...WORDPRESS_REDIRECTS.map((r) => ({ ...r, ...OP_REACT2U, source: metSlash(r.source), permanent: true })),
      // De juridische documenten: een klassieke 301 naar de PDF.
      ...DOCUMENT_REDIRECTS.map((r) => ({ ...r, ...OP_REACT2U, source: metSlash(r.source), statusCode: 301 })),
      // De zes oude dienstpagina's: een 301 naar hun label.
      ...DIENST_REDIRECTS.map((r) => ({ ...r, ...OP_REACT2U, source: metSlash(r.source), statusCode: 301 })),
      // /index is de homepage onder een tweede adres: een 301 naar /.
      ...INDEX_REDIRECTS.map((r) => ({ ...r, ...OP_REACT2U, source: metSlash(r.source), statusCode: 301 })),
      // Een blogartikel dat een gids is geworden: een 301 naar de gids.
      ...GIDS_REDIRECTS.map((r) => ({ ...r, ...OP_REACT2U, source: metSlash(r.source), statusCode: 301 })),
      // Het blogoverzicht is de kennisbank geworden: een 301 naar /kennis.
      ...KENNIS_REDIRECTS.map((r) => ({ ...r, ...OP_REACT2U, source: metSlash(r.source), statusCode: 301 })),
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // De klantmails over een offerte (lib/offerteMail.ts) laden de lettertypen
      // van de site. Een mailclient is een andere herkomst, en lettertypen van
      // een andere herkomst laden alleen met deze header.
      { source: "/fonts/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
      // Alleen react2u.nl hoort in Google. Het Vercel-adres van productie
      // (react2u.vercel.app) en elke preview-deploy (*.vercel.app) serveren
      // dezelfde pagina's; zonder deze header kon Google ze als dubbele site
      // oppakken. Een preview sluit daarnaast zijn robots.txt (app/robots.ts).
      {
        source: "/:path*",
        has: [{ type: "host", value: ".*\\.vercel\\.app" }],
        headers: [NOINDEX],
      },
      // Het adminpaneel, inclusief de inlogpagina: nooit in Google. Dezelfde
      // regel staat als <meta> in app/admin/layout.tsx; robots.txt laat /admin
      // bewust open, anders ziet een crawler deze header nooit.
      { source: "/admin/:path*", headers: [NOINDEX] },
      // Offertes: nooit in Google, nooit in een gedeelde cache, en de link met
      // het token gaat niet als referrer mee naar andere sites.
      {
        source: "/offerte/:path*",
        headers: [NOINDEX, { key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "private, no-store" }],
      },
      // Brochures (0030): dezelfde regels als offertes.
      {
        source: "/brochure/:path*",
        headers: [NOINDEX, { key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "private, no-store" }],
      },
      // Contracten (0031): dezelfde regels als offertes.
      {
        source: "/contract/:path*",
        headers: [NOINDEX, { key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "private, no-store" }],
      },
      // Onboarding (0037) en de machtiging van een werknemer (0038): dezelfde regels als offertes.
      {
        source: "/onboarding/:path*",
        headers: [NOINDEX, { key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/machtiging/:path*",
        headers: [NOINDEX, { key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "private, no-store" }],
      },
      // Klantevaluaties (0043): dezelfde regels als de onboarding.
      {
        source: "/evaluatie/:path*",
        headers: [NOINDEX, { key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

export default nextConfig;
