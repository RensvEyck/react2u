import Link from "next/link";
import { requirePerm } from "@/lib/admin";
import {
  saveContactSettings, saveDocumentsSettings, saveCertificatesSettings, saveMaintenanceSettings,
  saveTrackingSettings, saveTarievenSettings, saveBelofteSettings } from "@/app/admin/actions";
import { CONTACT_FALLBACK, type ContactInfo } from "@/lib/content";
import { normalizeDocs, normalizeCertificates } from "@/lib/nav";
import { normalizeMaintenance, MAINTENANCE_DEFAULT_MESSAGE } from "@/lib/maintenance";
import { normalizeTracking } from "@/lib/tracking";
import { normalizeTarieven } from "@/lib/tarieven";
import { BELOFTE_WERKDAGEN, normalizeBelofte } from "@/lib/collectief";
import ListEditor from "@/components/admin/ListEditor";
import TestMail from "@/components/admin/TestMail";
import { domeinStatus, mailStatus, type DomeinStatus } from "@/lib/mail";
import { LuCheck, LuX, LuMail } from "react-icons/lu";

const FIELDS: { name: keyof ContactInfo; label: string }[] = [
  { name: "phoneDisplay", label: "Telefoonnummer (weergave)" },
  { name: "phone", label: "Telefoonnummer (tel:-links, zonder spaties)" },
  { name: "email", label: "E-mailadres" },
  { name: "addressLine1", label: "Adresregel 1" },
  { name: "addressLine2", label: "Adresregel 2" },
  { name: "kvk", label: "KVK-nummer" },
  { name: "btw", label: "BTW-nummer" },
  { name: "iban", label: "IBAN" },
];

export default async function SettingsAdmin() {
  const { sb, admin } = await requirePerm("instellingen");
  const [{ data }, { data: docsData }, { data: certsData }, { data: maintenanceData }, { data: trackingData }, { data: tarievenData }, { data: belofteData }] = await Promise.all([
    sb.from("site_settings").select("value").eq("key", "contact").maybeSingle(),
    sb.from("site_settings").select("value").eq("key", "documents").maybeSingle(),
    sb.from("site_settings").select("value").eq("key", "certificates").maybeSingle(),
    sb.from("site_settings").select("value").eq("key", "maintenance").maybeSingle(),
    sb.from("site_settings").select("value").eq("key", "tracking").maybeSingle(),
    sb.from("site_settings").select("value").eq("key", "tarieven").maybeSingle(),
    sb.from("site_settings").select("value").eq("key", "belofte").maybeSingle(),
  ]);
  const contact = { ...CONTACT_FALLBACK, ...((data?.value as Partial<ContactInfo>) || {}) };
  const docs = normalizeDocs(docsData?.value);
  const certificates = normalizeCertificates(certsData?.value);
  const maintenance = normalizeMaintenance(maintenanceData?.value);
  const tracking = normalizeTracking(trackingData?.value);
  const tarieven = normalizeTarieven(tarievenData?.value);
  const belofte = normalizeBelofte(belofteData?.value);
  const ipinfoAan = Boolean(process.env.IPINFO_TOKEN);
  const mail = mailStatus();
  const domein = await domeinStatus();
  return (
    <div className="max-w-[720px] space-y-6">
      <div>
        <h1 className="font-heading text-[26px] font-bold text-[#312e82]">Instellingen</h1>
        <p className="text-[14.5px] text-black/50">Onderhoudsmodus, e-mail, privacy, tarievenjaar, en de gegevens die site-breed in de header en footer staan.</p>
      </div>

      <form action={saveMaintenanceSettings} id="onderhoud" className="acard scroll-mt-24 p-6">
        <div className="mb-1 flex items-center justify-between gap-3">
          <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Onderhoudsmodus</h2>
          {maintenance.enabled ? (
            <span className="apill bg-[#fff4e5] text-[#c77700]">Aan — site is dicht</span>
          ) : (
            <span className="apill bg-[#e6f7f4] text-[#0e9f8a]">Uit — site is bereikbaar</span>
          )}
        </div>
        <p className="mb-4 text-[13px] text-black/45">
          Staat hij aan, dan zien bezoekers op elke pagina een onderhoudsmelding met jullie telefoonnummer en
          e-mailadres. Zoekmachines krijgen te horen dat het tijdelijk is, dus de site verliest zijn plek in Google
          niet. Ingelogde beheerders zien de site gewoon — controleer het daarom in een privévenster. Het kan tot een
          halve minuut duren voordat de wijziging overal zichtbaar is.
        </p>
        <label className="alabel">Bericht voor bezoekers (optioneel)</label>
        <textarea
          className="ainput"
          name="message"
          rows={3}
          defaultValue={maintenance.message}
          placeholder={MAINTENANCE_DEFAULT_MESSAGE}
        />
        <div className="mt-5 flex items-center justify-between">
          <label className="flex items-center gap-2.5 text-[14px] font-medium text-black/70">
            <input type="checkbox" name="enabled" defaultChecked={maintenance.enabled} className="h-4 w-4 accent-[#e75387]" />
            Website in onderhoud
          </label>
          <button className="abtn">Opslaan</button>
        </div>
      </form>

      <MailKaart mail={mail} domein={domein} email={admin.email} />

      <form action={saveTrackingSettings} id="privacy" className="acard scroll-mt-24 p-6">
        <div className="mb-1 flex items-center justify-between gap-3">
          <h2 className="font-heading text-[16px] font-bold text-[#312e82]">Bedrijfsherkenning en privacy</h2>
          {tracking.bedrijfsherkenning === "altijd" ? (
            <span className="apill bg-[#fff4e5] text-[#c77700]">Gerechtvaardigd belang</span>
          ) : (
            <span className="apill bg-[#e6f7f4] text-[#0e9f8a]">Alleen na toestemming</span>
          )}
        </div>
        <p className="mb-4 text-[13px] text-black/45">
          Om een bezoek vanaf een bedrijfsnetwerk tot dat bedrijf te herleiden gaat het IP-adres naar ipinfo.io.
          Daar is een grondslag voor nodig. Bezoek tellen gebeurt altijd, zonder cookies en zonder IP-adres.
          {!ipinfoAan && <> Op dit moment staat <code className="font-mono">IPINFO_TOKEN</code> niet in Vercel; herkenning werkt dan alleen via het eigen domein van een bedrijf (reverse DNS).</>}
        </p>
        <div className="grid gap-3">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-black/[0.08] p-4 has-[:checked]:border-[#312e82] has-[:checked]:bg-[#fafafd]">
            <input type="radio" name="bedrijfsherkenning" value="toestemming" defaultChecked={tracking.bedrijfsherkenning === "toestemming"} className="mt-1 accent-[#312e82]" />
            <span className="text-[14px] text-black/75">
              <strong className="block text-[#1c1a4e]">Alleen na toestemming (standaard)</strong>
              De cookiemelding vraagt om &ldquo;Statistiek&rdquo;. Zonder vinkje wordt het bezoek geteld zonder bedrijf en gaat het IP-adres nergens heen. Veilig, maar je ziet minder bedrijven.
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-black/[0.08] p-4 has-[:checked]:border-[#312e82] has-[:checked]:bg-[#fafafd]">
            <input type="radio" name="bedrijfsherkenning" value="altijd" defaultChecked={tracking.bedrijfsherkenning === "altijd"} className="mt-1 accent-[#312e82]" />
            <span className="text-[14px] text-black/75">
              <strong className="block text-[#1c1a4e]">Altijd, op grond van gerechtvaardigd belang</strong>
              Herkenning staat aan tenzij een bezoeker &ldquo;Statistiek&rdquo; uitzet. Kies dit alleen als de privacyverklaring (PDF) de afweging bevat: welk belang, dat alleen de organisatie wordt vastgelegd en nooit een persoon, dat het IP-adres niet wordt bewaard, en hoe iemand bezwaar maakt. Een voorstel voor die tekst staat in CONTEXT.md onder <em>Bewaartermijnen en privacy</em>.
            </span>
          </label>
        </div>
        <div className="mt-5 flex justify-end">
          <button className="abtn">Opslaan</button>
        </div>
      </form>

      <form action={saveTarievenSettings} id="tarieven" className="acard scroll-mt-24 p-6">
        <h2 className="mb-1 font-heading text-[16px] font-bold text-[#312e82]">Tarievenjaar</h2>
        <p className="mb-4 text-[13px] text-black/45">
          De tariefblokken op de site (Verzuimabonnementen, Werkgevers) zetten dit jaar in hun bovenkopje en tonen de geldigheid eronder.
          Per 1 januari hoef je hier alleen het jaar aan te passen en in de blokken de bedragen. Leeg laten betekent: het huidige kalenderjaar.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="alabel">Jaar</label>
            <input className="ainput" name="jaar" inputMode="numeric" pattern="20[0-9]{2}" defaultValue={tarieven.jaar} />
          </div>
          <div>
            <label className="alabel">Geldig tot en met</label>
            <input className="ainput" name="geldigTot" defaultValue={tarieven.geldigTot} placeholder={`31 december ${tarieven.jaar}`} />
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <button className="abtn">Opslaan</button>
        </div>
      </form>

      <form action={saveBelofteSettings} id="belofte" className="acard scroll-mt-24 p-6">
        <h2 className="mb-1 font-heading text-[16px] font-bold text-[#312e82]">Belofte: gemeten wachttijd</h2>
        <p className="mb-4 text-[13px] text-black/45">
          De pagina <em>Snel een bedrijfsarts</em> belooft een eerste spreekuur binnen {BELOFTE_WERKDAGEN} werkdagen en toont daarnaast de gemeten wachttijd.
          Vul elke maand het gemiddelde in: de werkdagen tussen de ziekmelding bij de casemanager en het eerste spreekuur, over alle eerste spreekuren van die maand.
          Leeg laten betekent: nog geen meting, de pagina zegt dan dat de eerste meting volgt.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="alabel">Gemiddelde wachttijd (werkdagen)</label>
            <input className="ainput" name="wachttijd" inputMode="decimal" pattern="[0-9]{1,2}([,.][0-9])?" defaultValue={belofte.wachttijd} placeholder="3,4" />
          </div>
          <div>
            <label className="alabel">Periode</label>
            <input className="ainput" name="periode" defaultValue={belofte.periode} placeholder="januari 2027" maxLength={60} />
          </div>
          <div>
            <label className="alabel">Aantal eerste spreekuren</label>
            <input className="ainput" name="aantal" inputMode="numeric" pattern="[0-9]{1,5}" defaultValue={belofte.aantal} placeholder="27" />
          </div>
        </div>
        {belofte.geschiedenis.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-[13px] font-bold text-[#312e82]">De maanden ervoor</p>
            <ul className="grid gap-1 text-[13px] text-black/60 sm:grid-cols-2">
              {[...belofte.geschiedenis].reverse().map((m) => (
                <li key={m.periode}>{m.periode}: {m.wachttijd} werkdagen{m.aantal ? ` over ${m.aantal} spreekuren` : ""}</li>
              ))}
            </ul>
            <p className="mt-2 text-[12.5px] text-black/45">Sla je een nieuwe periode op, dan schuift de huidige maand hierheen; dezelfde periode opnieuw opslaan verbetert alleen de cijfers.</p>
          </div>
        )}
        <div className="mt-5 flex justify-end">
          <button className="abtn">Opslaan</button>
        </div>
      </form>

      <form action={saveContactSettings} className="acard p-6">
        <h2 className="mb-4 font-heading text-[16px] font-bold text-[#312e82]">Contactgegevens</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.name}>
              <label className="alabel">{f.label}</label>
              <input className="ainput" name={f.name} defaultValue={contact[f.name]} />
            </div>
          ))}
        </div>
        <div className="mt-5 flex justify-end">
          <button className="abtn">Opslaan</button>
        </div>
      </form>

      <form action={saveDocumentsSettings} className="acard p-6">
        <h2 className="mb-1 font-heading text-[16px] font-bold text-[#312e82]">Documenten (footer)</h2>
        <p className="mb-4 text-[13px] text-black/45">
          Verschijnen als links onderaan elke pagina. Nieuw PDF? Upload het via{" "}
          <Link href="/admin/media" className="font-semibold text-[#e75387] hover:underline">Media</Link> en kies de URL hier.
        </p>
        <ListEditor
          initial={docs}
          fields={[
            { name: "label", label: "Naam", placeholder: "Algemene voorwaarden" },
            { name: "href", label: "Link naar het document", placeholder: "https://…/document.pdf", media: true },
          ]}
          addLabel="Document toevoegen"
          emptyLabel="Nog geen documenten."
        />
        <div className="mt-5 flex justify-end">
          <button className="abtn">Opslaan</button>
        </div>
      </form>

      <form action={saveCertificatesSettings} className="acard p-6">
        <h2 className="mb-1 font-heading text-[16px] font-bold text-[#312e82]">Certificaten &amp; keurmerken</h2>
        <p className="mb-4 text-[13px] text-black/45">
          Deze lijst bepaalt welke keurmerken op de site staan: onderaan elke pagina, bij <em>Waarom React2u</em> op de
          dienstpagina&apos;s, op Over React2u en Certificeringen, en op de offerte-, brochure- en onboardingpagina. Haal je
          hier een regel weg, dan verdwijnt het keurmerk overal; voeg je er een toe, dan staat het er meteen.
          SBCA, ISO 9001, ISO 27001, ISO 27701 en OVAL herkent de site aan de omschrijving en krijgen vanzelf hun logo;
          zet het certificaat zelf (de PDF) bij <em>Link</em>. Voor een ander keurmerk upload je het logo eerst via{" "}
          <Link href="/admin/media" className="font-semibold text-[#e75387] hover:underline">Media</Link>{" "}
          en kies je het bij <em>Logo</em>; zonder logo verschijnt de omschrijving als tekst.
        </p>
        <ListEditor
          initial={certificates}
          fields={[
            { name: "image", label: "Logo (alleen nodig voor een keurmerk dat de site niet kent; een afbeelding, geen PDF)", placeholder: "https://…/logo.png", media: true, preview: true, alleenAfbeeldingen: true },
            { name: "alt", label: "Omschrijving (de naam van het certificaat, bijvoorbeeld ISO 9001)", placeholder: "ISO 9001" },
            { name: "href", label: "Link naar het certificaat (optioneel, meestal een PDF)", placeholder: "https://…/certificaat.pdf", media: true },
          ]}
          addLabel="Certificaat toevoegen"
          emptyLabel="Nog geen certificaten."
        />
        <div className="mt-5 flex justify-end">
          <button className="abtn">Opslaan</button>
        </div>
      </form>
    </div>
  );
}

/* ---------- e-mail ---------- */

function Regel({ ok, label, children }: { ok: boolean | null; label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[220px_1fr] sm:gap-4">
      <dt className="flex items-center gap-2 text-[13.5px] font-medium text-black/55">
        {ok === null ? <span className="h-[14px] w-[14px]" /> : ok
          ? <LuCheck className="shrink-0 text-[14px] text-[#0e9f8a]" aria-label="in orde" />
          : <LuX className="shrink-0 text-[14px] text-[#e0356b]" aria-label="ontbreekt" />}
        {label}
      </dt>
      <dd className="text-[13.5px] text-[#1c1a4e]">{children}</dd>
    </div>
  );
}

const code = "rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[12px]";

function MailKaart({ mail, domein, email }: { mail: ReturnType<typeof mailStatus>; domein: DomeinStatus; email: string }) {
  const aan = mail.sleutel && Boolean(mail.afzender);
  const domeinOk = domein.soort === "geverifieerd";
  const domeinFout = domein.soort === "wacht" || domein.soort === "ontbreekt";
  const pill = !aan
    ? { tekst: "Staat uit", cls: "bg-[#fff4e5] text-[#c77700]" }
    : domeinFout
      ? { tekst: "Domein nog niet geverifieerd", cls: "bg-[#fff4e5] text-[#c77700]" }
      : { tekst: "Staat aan", cls: "bg-[#e6f7f4] text-[#0e9f8a]" };

  return (
    <section id="email" className="acard scroll-mt-24 p-6">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-heading text-[16px] font-bold text-[#312e82]">
          <LuMail className="text-[15px]" /> E-mail
        </h2>
        <span className={`apill ${pill.cls}`}>{pill.tekst}</span>
      </div>
      <p className="mb-3 text-[13px] text-black/45">
        Het systeem mailt zelf: een melding bij elk nieuw bericht, elke sollicitatie en offerteaanvraag, en de
        uitnodigingen en wachtwoordlinks voor collega&apos;s. Dat gaat via Resend, namens react2u.nl. Staat het uit,
        dan komt alles nog steeds binnen in het Postvak IN, maar krijgt niemand een mail.
      </p>

      <dl className="divide-y divide-black/[0.05] border-y border-black/[0.05]">
        <Regel ok={mail.sleutel} label="Koppeling met Resend">
          {mail.sleutel ? "De sleutel staat in Vercel." : <><code className={code}>RESEND_API_KEY</code> ontbreekt in Vercel.</>}
        </Regel>
        <Regel ok={Boolean(mail.afzender)} label="Afzender">
          {mail.afzender ?? <><code className={code}>NOTIFY_FROM</code> ontbreekt, bijvoorbeeld <code className={code}>React2u &lt;noreply@react2u.nl&gt;</code>.</>}
        </Regel>
        <Regel ok={domein.soort === "onbekend" ? null : domeinOk} label="Domein bij Resend">
          {domein.soort === "geverifieerd" && <>{domein.domein} is geverifieerd.</>}
          {domein.soort === "wacht" && <>{domein.domein} is toegevoegd maar nog niet geverifieerd (status: {domein.status}). Controleer de DNS-records die Resend toont.</>}
          {domein.soort === "ontbreekt" && <>{domein.domein} staat niet bij Resend. Voeg het toe onder Domains, anders weigert Resend elke mail.</>}
          {domein.soort === "onbekend" && (aan
            ? "Niet te zien met deze sleutel (alleen verzendrecht). De testmail geeft uitsluitsel."
            : "Volgt zodra de koppeling staat.")}
        </Regel>
        <Regel ok={mail.meldingenNaar.length > 0} label="Meldingen naar">
          {mail.meldingenNaar.length
            ? mail.meldingenNaar.join(", ")
            : <><code className={code}>NOTIFY_TO</code> ontbreekt: meldingen bij berichten en sollicitaties gaan nergens heen.</>}
        </Regel>
        <Regel ok={mail.offertesNaar.length > 0} label="Offertes en terugbelverzoeken">
          {mail.offertesNaar.join(", ")}
        </Regel>
      </dl>

      {!aan && (
        <ol className="mt-4 list-decimal space-y-1.5 rounded-xl bg-[#fafafd] py-4 pl-9 pr-4 text-[13px] text-black/60">
          <li>Maak een account op resend.com en voeg onder <em>Domains</em> het domein <strong>react2u.nl</strong> toe (regio Ireland).</li>
          <li>Zet de DNS-records die Resend toont bij react2u.nl in Vercel (<em>Domains</em>). Die raken de bestaande mail van Microsoft 365 niet.</li>
          <li>Maak onder <em>API Keys</em> een sleutel en zet die in Vercel als <code className={code}>RESEND_API_KEY</code>, met <code className={code}>NOTIFY_FROM</code> en <code className={code}>NOTIFY_TO</code>. Daarna opnieuw deployen en hier een testmail sturen.</li>
        </ol>
      )}

      <div className="mt-4">
        <TestMail aan={aan} email={email} />
      </div>
    </section>
  );
}
