import Link from "next/link";
import { requirePerm } from "@/lib/admin";
import { toggleMessageRead, setApplicationStatus, addLeadFromInbox, deleteMessage, deleteApplication, bulkInbox } from "@/app/admin/actions";
import InboxBulkBar from "@/components/admin/InboxBulkBar";
import { daysLeft, isExpired } from "@/lib/retention";
import ConfirmButton from "@/components/admin/ConfirmButton";
import StatusSelect from "@/components/admin/StatusSelect";
import type { Application, ContactMessage } from "@/lib/types";
import {
  LuMail, LuMailOpen, LuPhone, LuPhoneCall, LuFileText, LuInbox, LuUsers, LuMessageSquare, LuTrash2,
  LuReply, LuHourglass, LuHandshake, LuFilePenLine, LuCompass,
} from "react-icons/lu";
import { herkomstLabel } from "@/lib/herkomst";
import InteresseChips from "@/components/admin/InteresseChips";
import { interesseNaastFormulier, type InteresseSignaal } from "@/lib/interesse";
import { interessePerBericht } from "@/lib/interesseDb";

// Het formulier waar de vinkjes in de kaarten naar verwijzen; zie InboxBulkBar.
const BULK_FORM = "inbox-bulk";

const STATUS_OPTIONS: [string, string][] = [
  ["nieuw", "Nieuw"],
  ["gebeld", "Gebeld"],
  ["gesprek", "Gesprek"],
  ["aanbod", "Aanbod"],
  ["aangenomen", "Aangenomen"],
  ["afgewezen", "Afgewezen"],
];

const FILTERS = [
  { key: "alles", label: "Alles" },
  { key: "ongelezen", label: "Ongelezen" },
  { key: "berichten", label: "Berichten" },
  { key: "sollicitaties", label: "Sollicitaties" },
  { key: "verlopen", label: "Bewaartermijn verstreken" },
] as const;

type Filter = (typeof FILTERS)[number]["key"];

// Eén stroom uit twee tabellen. "Onbehandeld" is per soort anders gedefinieerd:
// een bericht is ongelezen tot je het aanvinkt, een sollicitatie tot je de
// status van "nieuw" af haalt.
type InboxItem =
  | { kind: "bericht"; id: string; at: string; unread: boolean; msg: ContactMessage }
  | { kind: "sollicitatie"; id: string; at: string; unread: boolean; app: Application };

function fmt(d: string) {
  return new Date(d).toLocaleString("nl-NL", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export default async function InboxAdmin({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const { filter: raw } = await searchParams;
  const filter: Filter = FILTERS.some((f) => f.key === raw) ? (raw as Filter) : "alles";

  const { sb, admin } = await requirePerm("postvak");
  const kanOffertes = admin.permissions.includes("bellijst");
  const [msgsMetPartner, appsRes, leadsRes] = await Promise.all([
    // Met de partner erbij (migratie 0022); zonder die migratie kent PostgREST
    // de koppeling niet en lezen we hieronder de berichten zonder.
    sb.from("contact_messages").select("*, partner:partners(kantoor, code)").order("created_at", { ascending: false }),
    sb.from("applications").select("*").order("created_at", { ascending: false }),
    // Alleen de herkomst — genoeg om per kaart te weten of hij al op de bellijst staat.
    sb.from("leads").select("source_id").not("source_id", "is", null),
  ]);
  const msgsRes = msgsMetPartner.error
    ? await sb.from("contact_messages").select("*").order("created_at", { ascending: false })
    : msgsMetPartner;
  // Interesse (lib/interesse.ts): wat de afzender die dag op de site bekeek, via de hash op het bericht (0071); de laatste negentig dagen.
  const sinds90 = new Date(new Date().getTime() - 90 * 86_400_000).toISOString();
  const interesse = await interessePerBericht(sb, ((msgsRes.data as ContactMessage[] | null) || []).filter((m) => m.created_at >= sinds90)).catch(() => ({} as Record<string, InteresseSignaal[]>));
  const onList = new Set(
    ((leadsRes.data as { source_id: string }[]) || []).map((l) => l.source_id)
  );

  const items: InboxItem[] = [
    ...(((msgsRes.data as ContactMessage[]) || []).map((m) => ({
      kind: "bericht" as const, id: m.id, at: m.created_at, unread: !m.read, msg: m,
    }))),
    ...(((appsRes.data as Application[]) || []).map((a) => ({
      kind: "sollicitatie" as const, id: a.id, at: a.created_at, unread: a.status === "nieuw", app: a,
    }))),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));

  const counts = {
    alles: items.length,
    ongelezen: items.filter((i) => i.unread).length,
    berichten: items.filter((i) => i.kind === "bericht").length,
    sollicitaties: items.filter((i) => i.kind === "sollicitatie").length,
    verlopen: items.filter((i) => i.kind === "sollicitatie" && isExpired(i.app)).length,
  };

  const shown = items.filter((i) =>
    filter === "ongelezen" ? i.unread :
    filter === "berichten" ? i.kind === "bericht" :
    filter === "sollicitaties" ? i.kind === "sollicitatie" :
    filter === "verlopen" ? i.kind === "sollicitatie" && isExpired(i.app) :
    true
  );
  const here = filter === "alles" ? "/admin/postvak-in" : `/admin/postvak-in?filter=${filter}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-[26px] font-bold text-[#312e82]">Postvak IN</h1>
        <p className="text-[14.5px] text-black/50">
          Alles wat via de website binnenkomt — contactberichten en sollicitaties — op volgorde van binnenkomst.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.filter((f) => f.key !== "verlopen" || counts.verlopen > 0 || filter === "verlopen").map((f) => {
          const active = f.key === filter;
          return (
            <Link
              key={f.key}
              href={f.key === "alles" ? "/admin/postvak-in" : `/admin/postvak-in?filter=${f.key}`}
              className={`rounded-full border px-4 py-1.5 text-[13.5px] font-semibold transition ${
                active
                  ? "border-[#312e82] bg-[#312e82] text-white"
                  : "border-black/12 bg-white text-[#312e82] hover:border-[#312e82]"
              }`}
            >
              {f.label}
              <span className={`ml-2 text-[12px] ${active ? "text-white/60" : "text-black/35"}`}>
                {counts[f.key]}
              </span>
            </Link>
          );
        })}
      </div>

      {counts.verlopen > 0 && filter !== "verlopen" && (
        <Link
          href="/admin/postvak-in?filter=verlopen"
          className="flex items-center gap-3 rounded-2xl border border-[#c77700]/20 bg-[#fff8ec] px-5 py-3.5 text-[14px] text-[#1c1a4e] transition hover:border-[#c77700]/40"
        >
          <LuHourglass className="shrink-0 text-[17px] text-[#c77700]" />
          <span className="flex-1">
            <strong>{counts.verlopen} {counts.verlopen === 1 ? "sollicitatie is" : "sollicitaties zijn"}</strong> over de
            bewaartermijn. Selecteer ze en verwijder ze in één keer, cv inbegrepen.
          </span>
          <span className="shrink-0 font-semibold text-[#c77700]">Bekijken →</span>
        </Link>
      )}

      {filter === "verlopen" && counts.verlopen > 0 && (
        <p className="-mt-2 text-[13px] text-black/45">
          Afgeronde sollicitaties (afgewezen of aangenomen) acht weken na binnenkomst, openstaande na drie maanden —
          volgens de richtlijn van de Autoriteit Persoonsgegevens. Vink ze aan en kies Verwijderen.
        </p>
      )}

      {shown.length === 0 && (
        <div className="acard px-6 py-12 text-center">
          <LuInbox className="mx-auto text-[28px] text-black/20" />
          <p className="mt-3 text-[14.5px] text-black/45">
            {filter === "ongelezen" ? "Niets meer te behandelen — alles is bijgewerkt." : "Nog niets ontvangen."}
          </p>
        </div>
      )}

      <div className="space-y-3">
        {shown.map((item) =>
          item.kind === "bericht" ? (
            <MessageCard key={`m-${item.id}`} m={item.msg} onList={onList.has(item.id)} kanOffertes={kanOffertes} interesse={interesse[item.id] || []} />
          ) : (
            <ApplicationCard key={`a-${item.id}`} a={item.app} onList={onList.has(item.id)} />
          )
        )}
      </div>

      <form id={BULK_FORM} action={bulkInbox}>
        <input type="hidden" name="terug" value={here} />
        <InboxBulkBar />
      </form>
    </div>
  );
}

function Select({ value, label }: { value: string; label: string }) {
  return (
    <input
      type="checkbox"
      name="sel"
      value={value}
      form={BULK_FORM}
      aria-label={label}
      className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[#e75387]"
    />
  );
}

/** Bewaartermijn: verstreken, of bijna. Pas vanaf twee weken van tevoren, anders is het ruis. */
function Retention({ a }: { a: Application }) {
  if (isExpired(a)) {
    return (
      <span className="apill bg-[#fff4e5] !text-[11.5px] text-[#c77700]" title="Over de bewaartermijn — verwijderen, cv inbegrepen">
        <LuHourglass className="text-[11px]" /> Bewaartermijn verstreken
      </span>
    );
  }
  const left = daysLeft(a);
  if (left !== null && left <= 14) {
    return <span className="apill bg-black/[0.04] !text-[11.5px] text-black/45">Nog {left} dag{left === 1 ? "" : "en"} te bewaren</span>;
  }
  return null;
}

/**
 * Kwam de aanvraag via de aanmeldlink van een partner? Dan hoort hij bij die
 * partner (vergoeding, kopie van de offerte). Een code zonder actieve partner
 * staat er ook, zodat je kunt nagaan waar hij vandaan komt.
 */
function PartnerTag({ m }: { m: ContactMessage }) {
  if (m.partner && m.partner_id) {
    return (
      <Link href={`/admin/partners/${m.partner_id}`} className="apill bg-[#fdeef4] text-[#c2185b] hover:underline" title={`Partnercode ${m.partner.code}`}>
        <LuHandshake className="text-[12px]" /> Via {m.partner.kantoor}
      </Link>
    );
  }
  if (m.partner_code) {
    return <span className="apill bg-black/[0.04] text-black/50" title="Code uit een aanmeldlink, zonder actieve partner">Partnercode {m.partner_code}</span>;
  }
  return null;
}

/**
 * Hoe de afzender ons vond (migratie 0047): wat hij zelf koos in het formulier,
 * met in de tooltip de pagina waarop het bezoek begon en wat de browser zag.
 * Zonder antwoord (belbalk, oudere berichten) alleen de landingspagina, als die er is.
 */
function HerkomstTag({ m }: { m: ContactMessage }) {
  const label = herkomstLabel(m.herkomst);
  if (!label && !m.landingspagina) return null;
  const uitleg = [m.landingspagina ? `Kwam binnen op ${m.landingspagina}` : "", m.bron ? `De browser zag: ${m.bron}` : ""].filter(Boolean).join(" · ");
  return (
    <span className="apill bg-[#e6f7f4] text-[#0e7a6a]" title={uitleg || undefined}>
      <LuCompass className="text-[12px]" /> {label ? `Via ${label}` : `Kwam binnen op ${m.landingspagina}`}
    </span>
  );
}

/** Kwam de inzending via de Engelse site (/en)? Dan verwacht de afzender een antwoord in het Engels. */
function TaalTag({ lang }: { lang?: "nl" | "en" }) {
  if (lang !== "en") return null;
  return (
    <span className="apill bg-[#e6f0fb] text-[#1d5fa8]" title="Binnengekomen via de Engelse site (/en); antwoord in het Engels" lang="en">
      EN
    </span>
  );
}

function TypeTag({ kind }: { kind: "bericht" | "sollicitatie" }) {
  return kind === "bericht" ? (
    <span className="apill bg-[#fff4e5] text-[#c77700]">
      <LuMessageSquare className="text-[12px]" /> Bericht
    </span>
  ) : (
    <span className="apill bg-[#eef0ff] text-[#312e82]">
      <LuUsers className="text-[12px]" /> Sollicitatie
    </span>
  );
}

/**
 * Zet deze inzending op de bellijst, of laat zien dat dat al gebeurd is.
 *
 * Staat hij er eenmaal op, dan verdwijnt de knop. Twee keer indrukken kán geen
 * kwaad — de unieke index op `source_id` vangt het af — maar een knop die er
 * nog staat suggereert dat er nog iets te doen valt.
 */
function CallListButton({
  kind, id, onList,
}: { kind: "bericht" | "sollicitatie"; id: string; onList: boolean }) {
  if (onList)
    return (
      <Link href="/admin/bellijst" className="apill bg-[#e6f7f4] text-[#0e9f8a] hover:underline">
        <LuPhoneCall className="text-[12px]" /> Staat op de bellijst
      </Link>
    );
  return (
    <form action={addLeadFromInbox.bind(null, kind, id)}>
      <button className="abtn-ghost !py-1.5 text-[13px]">
        <LuPhoneCall className="text-[13px]" /> Op bellijst
      </button>
    </form>
  );
}

function MessageCard({ m, onList, kanOffertes, interesse }: { m: ContactMessage; onList: boolean; kanOffertes: boolean; interesse: InteresseSignaal[] }) {
  return (
    <div id={`bericht-${m.id}`} className={`acard p-6 ${m.read ? "opacity-75" : "border-l-[3px] border-l-[#e75387]"}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
        <Select value={`bericht:${m.id}`} label={`Selecteer bericht van ${m.name}`} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {!m.read && <span className="h-2 w-2 shrink-0 rounded-full bg-[#e75387]" />}
            <TypeTag kind="bericht" />
            <TaalTag lang={m.lang} />
            <PartnerTag m={m} />
            <HerkomstTag m={m} />
            <p className="text-[15.5px] font-bold text-[#1c1a4e]">{m.subject || "(geen onderwerp)"}</p>
          </div>
          <p className="mt-1 text-[13px] text-black/45">
            {m.name} ·{" "}
            <a href={`mailto:${m.email}`} className="font-medium text-[#e75387] hover:underline">{m.email}</a>
            {m.phone && (
              <>
                {" · "}
                <a href={`tel:${m.phone.replace(/\s/g, "")}`} className="font-semibold text-[#e75387] hover:underline">
                  {m.phone}
                </a>
              </>
            )}{" "}
            · {fmt(m.created_at)}
          </p>
          {/* Wat de afzender die dag nog meer bekeek: de prijzen, overstappen (lib/interesse.ts). */}
          {interesse.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-black/55" data-bericht-interesse>
              <span>{interesseNaastFormulier(interesse) || "Die dag op de site:"}</span>
              <InteresseChips signalen={interesse} maat="s" />
            </div>
          )}
        </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject || "je bericht aan React2u"}`)}`}
            className="abtn-ghost !py-1.5 text-[13px]"
          >
            <LuReply className="text-[13px]" /> Beantwoorden
          </a>
          <CallListButton kind="bericht" id={m.id} onList={onList} />
          {/* Een offerteaanvraag (submitOfferte): meteen een offerte maken, met klant en aansluiting al ingevuld. */}
          {kanOffertes && /^offerteaanvraag/i.test(m.subject || "") && (
            <Link href={`/admin/offertes/nieuw?bericht=${m.id}`} className="abtn-ghost !py-1.5 text-[13px]">
              <LuFilePenLine className="text-[13px]" /> Offerte maken
            </Link>
          )}
          <ConfirmButton
            action={deleteMessage.bind(null, m.id)}
            message={`Bericht van ${m.name} definitief verwijderen? Dit kan niet ongedaan worden gemaakt.`}
            className="rounded-lg p-2 text-black/40 hover:bg-[#fdeef4] hover:text-[#e0356b]"
          >
            <LuTrash2 className="text-[15px]" />
          </ConfirmButton>
          <form action={toggleMessageRead.bind(null, m.id, !m.read)}>
            <button className="abtn-ghost !py-1.5 text-[13px]">
              {m.read ? <><LuMail className="text-[13px]" /> Markeer ongelezen</> : <><LuMailOpen className="text-[13px]" /> Markeer gelezen</>}
            </button>
          </form>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-black/70">{m.message}</p>
    </div>
  );
}

function ApplicationCard({ a, onList }: { a: Application; onList: boolean }) {
  return (
    <div id={`sollicitatie-${a.id}`} className={`acard p-6 ${a.status === "nieuw" ? "border-l-[3px] border-l-[#312e82]" : "opacity-75"}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <Select value={`sollicitatie:${a.id}`} label={`Selecteer sollicitatie van ${a.name}`} />
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#eef0ff] text-[16px] font-bold text-[#312e82]">
            {(a.name[0] || "?").toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <TypeTag kind="sollicitatie" />
              <TaalTag lang={a.lang} />
              <p className="text-[16px] font-bold text-[#1c1a4e]">{a.name}</p>
              <Retention a={a} />
            </div>
            <p className="mt-1 text-[13px] text-black/45">
              {a.talentpool ? `Talentpool: ${a.vacancy_title || "functie"}` : a.vacancy_title || "Open sollicitatie"} · {fmt(a.created_at)}
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-[13.5px]">
              <a
                href={`mailto:${a.email}?subject=${encodeURIComponent(`Je sollicitatie${a.vacancy_title ? ` als ${a.vacancy_title}` : ""} bij React2u`)}`}
                className="flex items-center gap-1.5 font-medium text-[#e75387] hover:underline"
              >
                <LuMail className="text-[13px]" /> {a.email}
              </a>
              {a.phone && (
                <a href={`tel:${a.phone}`} className="flex items-center gap-1.5 font-medium text-[#e75387] hover:underline">
                  <LuPhone className="text-[13px]" /> {a.phone}
                </a>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <CallListButton kind="sollicitatie" id={a.id} onList={onList} />
          {a.cv_path && (
            <a href={`/admin/cv?path=${encodeURIComponent(a.cv_path)}`} target="_blank" className="abtn-ghost !py-1.5 text-[13px]">
              <LuFileText className="text-[13px]" /> CV bekijken
            </a>
          )}
          <StatusSelect action={setApplicationStatus.bind(null, a.id)} current={a.status === "in_behandeling" ? "gebeld" : a.status} options={STATUS_OPTIONS} />
          <ConfirmButton
            action={deleteApplication.bind(null, a.id)}
            message={`Sollicitatie van ${a.name} definitief verwijderen, inclusief het cv? Dit kan niet ongedaan worden gemaakt.`}
            className="rounded-lg p-2 text-black/40 hover:bg-[#fdeef4] hover:text-[#e0356b]"
          >
            <LuTrash2 className="text-[15px]" />
          </ConfirmButton>
        </div>
      </div>
      {a.motivation && (
        <p className="mt-4 whitespace-pre-line rounded-xl bg-[#fafafd] p-4 text-[14px] leading-relaxed text-black/70">
          {a.motivation}
        </p>
      )}
    </div>
  );
}
