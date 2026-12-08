"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LuChevronDown, LuChevronUp, LuChevronRight, LuMail, LuPhone, LuSearch, LuUsers } from "react-icons/lu";
import { isKlantStatus, KLANT_STATUS, relatief, type Klant, type KlantStatus } from "@/lib/klanten";
import { noteerBel } from "@/lib/belAfloop";
import { filterKlantenlijst, KLANT_STATUSSEN, sorteerKlantenlijst, stamkaartVolledigheid, type LijstSortering } from "@/lib/stamkaart";
import { ConcernChip, Eigenaar, StatusPill } from "@/components/admin/klantenbord/bits";
import { aantalWerkgevers, concerns, inklappen, werkgeversTekst, werkgeverTelling } from "@/lib/concern";

/**
 * De klantenlijst: alleen echte klanten (akkoord, inrichten, klant), zoeken,
 * een kolom als filter, gestopte klanten op verzoek, sorteren per kolom. Een
 * rij opent de stamkaart. Het aantal staat naast het zoekveld, zoals op het
 * bord; wat op het bord blijft (leads, gesprekken, offertes) wordt genoemd.
 */
export default function KlantenLijst({ klanten, vandaag, beginQ, beginStatus, opHetBord, hoofdNamen }: {
  klanten: Klant[]; vandaag: string; beginQ: string; beginStatus: string; opHetBord: number;
  /** De naam van elk hoofdbedrijf waar een klant onder hangt (0066), ook als dat hoofdbedrijf zelf niet in de lijst staat. */
  hoofdNamen: Record<string, string>;
}) {
  const router = useRouter();
  const [q, setQ] = useState(beginQ);
  const [status, setStatus] = useState<KlantStatus | "alle">(isKlantStatus(beginStatus) && (KLANT_STATUSSEN.includes(beginStatus) || beginStatus === "inactief") ? beginStatus : "alle");
  const [inactief, setInactief] = useState(beginStatus === "inactief");
  const [sorteer, setSorteer] = useState<LijstSortering>("bedrijf");
  const [oplopend, setOplopend] = useState(true);

  // De zoekvraag en het filter in de URL, zodat een link naar de lijst hetzelfde toont; `null` als state, anders ziet Next hem niet.
  const zetUrl = (nq: string, ns: KlantStatus | "alle") => {
    const url = new URL(window.location.href);
    if (nq.trim()) url.searchParams.set("q", nq.trim());
    else url.searchParams.delete("q");
    if (ns !== "alle") url.searchParams.set("status", ns);
    else url.searchParams.delete("status");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  };

  // Werkgevers, geen kaarten (0066): een concern met drie bv's is één klant.
  const telling = useMemo(() => werkgeverTelling(klanten), [klanten]);
  const actief = useMemo(() => aantalWerkgevers(klanten.filter((k) => k.status !== "inactief")), [klanten]);
  const concernVan = useMemo(() => concerns(klanten), [klanten]);

  const rijen = useMemo(() => sorteerKlantenlijst(filterKlantenlijst(klanten, { q, status, inactief }), sorteer, oplopend), [klanten, q, status, inactief, sorteer, oplopend]);
  const gefilterd = Boolean(q.trim()) || status !== "alle";
  // Per werkgever één rij (het hoofdbedrijf); de bv's klap je uit. Wie zoekt, ziet elke bv die past.
  const [uitgeklapt, setUitgeklapt] = useState<Set<string>>(new Set());
  const wisselUitgeklapt = (w: string) => setUitgeklapt((oud) => {
    const nieuw = new Set(oud);
    if (!nieuw.delete(w)) nieuw.add(w);
    return nieuw;
  });
  const zichtbaar = useMemo(() => inklappen(rijen, uitgeklapt, Boolean(q.trim())), [rijen, uitgeklapt, q]);

  const kop = (key: LijstSortering, label: string, extra = "") => {
    const aan = sorteer === key;
    return (
      <th className={`px-4 py-3 ${extra}`} aria-sort={aan ? (oplopend ? "ascending" : "descending") : undefined}>
        <button
          type="button"
          onClick={() => {
            if (aan) setOplopend(!oplopend);
            else {
              setSorteer(key);
              setOplopend(key !== "laatste" && key !== "volledig");
            }
          }}
          className={`inline-flex items-center gap-1 whitespace-nowrap text-[11.5px] font-bold uppercase tracking-[0.08em] ${aan ? "text-[#312e82]" : "text-black/45 hover:text-[#312e82]"}`}
        >
          {label}
          {aan && (oplopend ? <LuChevronUp className="text-[12px]" /> : <LuChevronDown className="text-[12px]" />)}
        </button>
      </th>
    );
  };

  return (
    <section className="acard overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] px-4 py-3 sm:px-6">
        <label className="relative min-w-[200px] flex-1 sm:max-w-[320px]">
          <LuSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] text-black/35" />
          <input
            id="kl-zoek"
            className="ainput !py-2 !pl-9 !text-[14px]"
            value={q}
            onChange={(e) => { setQ(e.target.value); zetUrl(e.target.value, status); }}
            placeholder="Zoek op bedrijf, naam, plaats, KvK of telefoon"
            aria-label="Zoek in de klantenlijst"
          />
        </label>
        <nav className="flex flex-wrap gap-1.5" aria-label="Status">
          {([["alle", "Alle", actief], ...KLANT_STATUS.filter((s) => KLANT_STATUSSEN.includes(s.key)).map((s) => [s.key, s.label, telling[s.key]] as const)] as [KlantStatus | "alle", string, number][]).map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              onClick={() => { setStatus(key); zetUrl(q, key); }}
              aria-pressed={status === key}
              className={`apill !py-1.5 text-[13px] ${status === key ? "bg-[#312e82] text-white" : "bg-black/[0.04] text-black/60 hover:bg-black/[0.07]"}`}
            >
              {label}
              <span className={status === key ? "text-white/70" : "text-black/35"}>{n}</span>
            </button>
          ))}
          <label className={`apill cursor-pointer !py-1.5 text-[13px] ${status === "inactief" || inactief ? "bg-black/[0.08] text-[#1c1a4e]" : "bg-black/[0.04] text-black/60 hover:bg-black/[0.07]"}`}>
            <input
              type="checkbox"
              className="accent-[#312e82]"
              checked={status === "inactief" || inactief}
              onChange={(e) => {
                if (status === "inactief") { setStatus("alle"); setInactief(false); zetUrl(q, "alle"); }
                else setInactief(e.target.checked);
              }}
            />
            Ook gestopt <span className="text-black/35">{telling.inactief}</span>
          </label>
        </nav>
        <span className="ml-auto text-[12.5px] text-black/45" aria-live="polite">
          <span data-klanten-aantal title="Een werkgever met meerdere bv's telt één keer">{gefilterd ? `${aantalWerkgevers(rijen)} van ${aantalWerkgevers(klanten)}` : werkgeversTekst(aantalWerkgevers(rijen), rijen.length, ["klant", "klanten"])}</span>
          {opHetBord > 0 && !gefilterd && (
            <>
              {" · "}
              <Link href="/admin/klantenbord" className="font-semibold text-[#312e82] hover:underline" title="Leads, gesprekken en openstaande offertes staan op het bord">{opHetBord} op het bord</Link>
            </>
          )}
        </span>
      </div>

      {rijen.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef0ff] text-[22px] text-[#312e82]"><LuUsers /></span>
          <p className="text-[15px] font-semibold text-[#1c1a4e]">{klanten.length === 0 ? "Nog geen klanten" : "Niets gevonden met deze zoekvraag of dit filter"}</p>
          {klanten.length === 0 && (
            <p className="max-w-[460px] text-[13.5px] text-black/50">
              Hier komt een klant zodra zijn kaart op het bord op Akkoord, Inrichten of Klant staat{opHetBord > 0 ? `; ${opHetBord} ${opHetBord === 1 ? "lead of gesprek staat" : "leads en gesprekken staan"} nog op het bord` : ""}. Importeer je klantlijst of sleep een kaart verder.
            </p>
          )}
        </div>
      ) : (
        // `relative`: wat er absoluut in staat blijft binnen de rij, zodat de pagina op een telefoon niet breder wordt dan het scherm.
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[1040px] text-[13.5px]">
            <thead>
              <tr className="border-b border-black/[0.06] text-left">
                {kop("bedrijf", "Bedrijf", "min-w-[260px] pl-6")}
                {kop("status", "Status")}
                {kop("contact", "Contactpersoon")}
                <th className="px-4 py-3 text-[11.5px] font-bold uppercase tracking-[0.08em] text-black/45">Telefoon</th>
                <th className="px-4 py-3 text-[11.5px] font-bold uppercase tracking-[0.08em] text-black/45">E-mail</th>
                {kop("casemanager", "Bij React2u")}
                {kop("laatste", "Laatste activiteit")}
                {kop("volledig", "Stamkaart")}
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {zichtbaar.map(({ kaart: k, bvs, kind }) => {
                const v = stamkaartVolledigheid(k);
                const w = k.hoofd_id || k.id;
                const isOpen = uitgeklapt.has(w);
                const plaats = k.bezoek_plaats || k.post_plaats;
                const concern = concernVan.get(k.hoofd_id || k.id);
                return (
                  <tr
                    key={k.id}
                    data-klant={k.id}
                    onClick={() => router.push(`/admin/klanten/${k.id}`)}
                    className={`cursor-pointer border-b border-black/[0.05] align-top last:border-b-0 hover:bg-[#f7f7fc] ${kind ? "bg-[#f4fbfc]/60" : ""}`}
                  >
                    <td className={`px-4 py-3 ${kind ? "pl-11" : "pl-6"}`}>
                      <Link href={`/admin/klanten/${k.id}`} onClick={(e) => e.stopPropagation()} className="block font-semibold text-[#1c1a4e] hover:text-[#312e82] hover:underline">{k.bedrijf}</Link>
                      {(plaats || k.kvk) && (
                        <span className="mt-0.5 block text-[12.5px] text-black/45">{[plaats, k.kvk ? `KvK ${k.kvk}` : ""].filter(Boolean).join(" · ")}</span>
                      )}
                      {concern && <span className="mt-1 block"><ConcernChip hoofd={!k.hoofd_id} naam={hoofdNamen[concern.hoofdId] || concern.hoofd?.bedrijf || k.bedrijf} aantal={concern.leden.length} klein /></span>}
                      {bvs.length > 0 && !q.trim() && (
                        <button
                          type="button"
                          data-bvs-toggle={w}
                          aria-expanded={isOpen}
                          onClick={(e) => { e.stopPropagation(); wisselUitgeklapt(w); }}
                          className="mt-1 inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[12px] font-semibold text-[#0b6477] hover:bg-[#e0f4f7]"
                        >
                          {isOpen ? <LuChevronDown className="text-[13px]" /> : <LuChevronRight className="text-[13px]" />}
                          {isOpen ? `Verberg ${bvs.length === 1 ? "de bv" : `de ${bvs.length} bv's`}` : `Toon ${bvs.length === 1 ? "de bv" : `de ${bvs.length} bv's`}`}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3"><StatusPill status={k.status} klein /></td>
                    <td className="px-4 py-3 text-black/70">
                      {k.contactpersoon ? <span className="block">{k.contactpersoon}</span> : <span className="text-black/30">–</span>}
                      {k.contact_functie && <span className="block text-[12.5px] text-black/45">{k.contact_functie}</span>}
                    </td>
                    <td className="px-4 py-3">
                      {k.telefoon ? (
                        <a href={`tel:${k.telefoon.replace(/\s/g, "")}`} onClick={(e) => { e.stopPropagation(); noteerBel({ id: k.id, bedrijf: k.bedrijf, naam: k.contactpersoon }); }} className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-[#e75387] hover:underline">
                          <LuPhone className="text-[12px]" />{k.telefoon}
                        </a>
                      ) : <span className="text-black/30">–</span>}
                    </td>
                    <td className="px-4 py-3">
                      {k.email ? (
                        <a href={`mailto:${k.email}`} onClick={(e) => e.stopPropagation()} className="inline-flex max-w-[220px] items-center gap-1.5 text-[#e75387] hover:underline">
                          <LuMail className="shrink-0 text-[12px]" /><span className="truncate">{k.email}</span>
                        </a>
                      ) : <span className="text-black/30">–</span>}
                    </td>
                    <td className="px-4 py-3 text-black/70">
                      <span className="flex items-center gap-2">
                        <Eigenaar naam={k.casemanager || k.eigenaar} />
                        <span className="min-w-0">
                          {k.casemanager ? <span className="block truncate">{k.casemanager}</span> : k.eigenaar ? <span className="block truncate">{k.eigenaar}</span> : <span className="text-black/30">–</span>}
                          {k.casemanager && k.eigenaar && k.eigenaar !== k.casemanager && <span className="block truncate text-[12px] text-black/45">sales: {k.eigenaar}</span>}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-black/60">
                      {k.laatste_contact_op ? (
                        <>
                          <span className="block text-[12.5px] font-semibold text-black/45">{relatief(k.laatste_contact_op, vandaag)}</span>
                          <span className="block max-w-[240px] truncate" title={k.laatste_contact || ""}>{k.laatste_contact}</span>
                        </>
                      ) : (
                        <span className="block text-[12.5px] text-black/40">bijgewerkt {relatief(k.updated_at.slice(0, 10), vandaag)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2" title={v.ontbreekt.length ? `Ontbreekt: ${v.ontbreekt.join(", ")}` : "Stamkaart compleet"}>
                        <span className="h-1.5 w-14 overflow-hidden rounded-full bg-black/[0.07]" aria-hidden="true">
                          <span className="block h-full rounded-full" style={{ width: `${(v.ingevuld / v.totaal) * 100}%`, background: v.ingevuld === v.totaal ? "#0a7a4b" : v.ingevuld >= v.totaal / 2 ? "#b86e00" : "#e0356b" }} />
                        </span>
                        <span className="text-[12px] tabular-nums text-black/50">{v.ingevuld}/{v.totaal}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex text-black/30"><LuChevronRight className="text-[18px]" /></span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
