"use client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { LuSearch, LuUserRound, LuCalendar, LuHandHelping, LuMail, LuMapPin } from "react-icons/lu";
import { contactLabel, eersteNaam, FASES, toeTeWijzen, type Fase, type LeadVolledig } from "@/lib/acquisitie";
import { zetEigenaar, zetFase } from "@/app/admin/acquisitieActions";
import type { Teamlid } from "@/lib/acquisitieDb";
import { EigenaarPil, wanneer } from "./bits";

/**
 * Het pipelinebord van koude acquisitie: een kolom per fase, een kaart per
 * bedrijf met zijn contactpersonen erop (0073). Slepen naar een andere kolom
 * zet de fase en komt als fasewijziging in de tijdlijn (zetFase). Bovenaan wat
 * positief reageerde en nog geen eigenaar heeft, met een knop om hem op te pakken.
 */
const MAX_CONTACTEN_OP_KAART = 3;
export default function Bord({ leads: begin, team, ik, ikId, beschermd = {} }: { leads: LeadVolledig[]; team: Teamlid[]; ik: string; ikId: string; /** lead-id → waarom het een bestaande relatie is (0069) */ beschermd?: Record<string, string> }) {
  const [leads, setLeads] = useState(begin);
  const [q, setQ] = useState("");
  const [wie, setWie] = useState("");
  const [campagne, setCampagne] = useState("");
  const [sleept, setSleept] = useState<string | null>(null);
  const [over, setOver] = useState<Fase | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [, start] = useTransition();

  const campagnes = useMemo(() => [...new Set(leads.map((l) => l.campagne).filter(Boolean) as string[])].sort(), [leads]);
  const gefilterd = useMemo(() => {
    const woorden = q.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/\s+/).filter(Boolean);
    return leads.filter((l) => {
      if (wie === "geen" ? l.eigenaar : wie && l.eigenaar_email !== wie) return false;
      if (campagne && l.campagne !== campagne) return false;
      if (!woorden.length) return true;
      const hooi = [l.bedrijf?.naam, ...l.contacten.flatMap((c) => [c.naam, c.email, c.functie]), l.campagne, l.bedrijf?.plaats, l.bedrijf?.branche].join(" ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      return woorden.every((w) => hooi.includes(w));
    });
  }, [leads, q, wie, campagne]);
  const wachtend = leads.filter(toeTeWijzen);

  const verplaats = (id: string, fase: Fase) => {
    const oud = leads.find((l) => l.id === id);
    if (!oud || oud.fase === fase) return;
    setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, fase, laatst_actief: new Date().toISOString() } : l)));
    start(async () => {
      const r = await zetFase(id, fase);
      if (!r.ok) {
        setFout(r.fout);
        setLeads((ls) => ls.map((l) => (l.id === id ? oud : l)));
      }
    });
  };

  const oppakken = (id: string) => {
    const oud = leads.find((l) => l.id === id);
    setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, eigenaar: ikId, eigenaar_email: ik } : l)));
    start(async () => {
      const r = await zetEigenaar(id, ikId);
      if (!r.ok && oud) {
        setFout(r.fout);
        setLeads((ls) => ls.map((l) => (l.id === id ? oud : l)));
      }
    });
  };

  return (
    <div className="space-y-5">
      {fout && (
        <p role="alert" className="rounded-[12px] bg-[#fdeef4] px-4 py-3 text-[14px] text-[#b0204f]">
          {fout} <button type="button" className="ml-2 font-semibold underline" onClick={() => setFout(null)}>Sluiten</button>
        </p>
      )}

      {wachtend.length > 0 && (
        <section className="acard border-[#6250d6]/25 bg-[#f6f4ff] p-5" aria-labelledby="toewijzen-kop">
          <h2 id="toewijzen-kop" className="flex items-center gap-2 text-[15px] font-bold text-[#312e82]">
            <LuHandHelping /> Klaar om toe te wijzen ({wachtend.length})
          </h2>
          <p className="mt-0.5 text-[13px] text-black/55">Positief gereageerd en nog niemand die ze oppakt.</p>
          <ul className="mt-3 flex flex-col gap-2">
            {wachtend.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-white px-3.5 py-2.5">
                <Link href={`/admin/acquisitie/${l.id}`} className="min-w-0">
                  <span className="font-semibold text-[#1c1a4e]">{l.bedrijf?.naam ?? "Onbekend"}</span>
                  {eersteNaam(l.contacten) && <span className="text-black/50"> · {eersteNaam(l.contacten)}</span>}
                  <span className="ml-2 text-[12.5px] text-black/40">{l.positief_at ? wanneer(l.positief_at) : ""}</span>
                </Link>
                <span className="flex items-center gap-2">
                  <select
                    aria-label={`Toewijzen: ${l.bedrijf?.naam}`}
                    className="ainput !w-auto !py-1.5 text-[13px]"
                    defaultValue=""
                    onChange={(e) => {
                      const id = e.target.value;
                      if (!id) return;
                      const lid = team.find((t) => t.user_id === id);
                      setLeads((ls) => ls.map((x) => (x.id === l.id ? { ...x, eigenaar: id, eigenaar_email: lid?.email ?? null } : x)));
                      start(async () => {
                        const r = await zetEigenaar(l.id, id);
                        if (!r.ok) setFout(r.fout);
                      });
                    }}
                  >
                    <option value="">Toewijzen aan…</option>
                    {team.map((t) => <option key={t.user_id} value={t.user_id}>{t.email}</option>)}
                  </select>
                  <button type="button" className="abtn !py-1.5 text-[13px]" onClick={() => oppakken(l.id)}>Ik pak hem op</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <span className="sr-only">Zoeken</span>
          <LuSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black/35" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoek bedrijf, persoon, plaats…" className="ainput !w-64 !pl-9" />
        </label>
        <select value={wie} onChange={(e) => setWie(e.target.value)} className="ainput !w-auto" aria-label="Eigenaar">
          <option value="">Alle eigenaren</option>
          <option value="geen">Zonder eigenaar</option>
          {team.map((t) => <option key={t.user_id} value={t.email}>{t.email === ik ? `Ik (${t.email})` : t.email}</option>)}
        </select>
        {campagnes.length > 0 && (
          <select value={campagne} onChange={(e) => setCampagne(e.target.value)} className="ainput !w-auto" aria-label="Campagne">
            <option value="">Alle campagnes</option>
            {campagnes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <span className="text-[13px] text-black/45">{gefilterd.length} van {leads.length} leads</span>
      </div>

      <div className="relative -mx-2 overflow-x-auto px-2 pb-3">
        <div className="flex gap-3">
          {FASES.map((f) => {
            const kaarten = gefilterd.filter((l) => l.fase === f.key);
            const isOver = over === f.key && sleept;
            return (
              <section
                key={f.key}
                aria-label={`${f.label}, ${kaarten.length} leads`}
                data-fase={f.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (over !== f.key) setOver(f.key);
                }}
                onDragLeave={(e) => {
                  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/plain") || sleept;
                  setOver(null);
                  setSleept(null);
                  if (id) verplaats(id, f.key);
                }}
                className={`flex w-[78vw] shrink-0 flex-col rounded-[16px] border transition-colors sm:w-[260px] ${isOver ? "border-[#312e82] bg-[#eef0ff]/60" : "border-transparent bg-black/[0.035]"}`}
              >
                <header className="px-3.5 pb-2 pt-3.5">
                  <h2 className="flex items-center gap-2 text-[13.5px] font-bold text-[#1c1a4e]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: f.kleur }} />
                    {f.label}
                    <span className="rounded-full bg-white px-2 py-px text-[11.5px] font-bold tabular-nums text-black/50">{kaarten.length}</span>
                  </h2>
                  <p className="mt-0.5 text-[11.5px] text-black/45">{f.uitleg}</p>
                </header>
                <div className="flex min-h-[120px] flex-1 flex-col gap-2 px-2 pb-2">
                  {kaarten.slice(0, 200).map((l) => (
                    <article
                      key={l.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", l.id);
                        e.dataTransfer.effectAllowed = "move";
                        setSleept(l.id);
                      }}
                      onDragEnd={() => setSleept(null)}
                      className={`group rounded-[14px] border border-black/[0.07] bg-white p-3 shadow-[0_1px_2px_rgba(18,16,60,0.04)] transition hover:-translate-y-px hover:shadow-[0_8px_20px_-12px_rgba(18,16,60,0.35)] ${sleept === l.id ? "opacity-40" : ""} ${toeTeWijzen(l) ? "border-l-[3px] border-l-[#6250d6]" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/admin/acquisitie/${l.id}`} className="min-w-0 truncate text-[14px] font-bold leading-tight text-[#1c1a4e] hover:underline">
                          {l.bedrijf?.naam ?? "Onbekend bedrijf"}
                        </Link>
                        <EigenaarPil email={l.eigenaar_email} />
                      </div>
                      {(l.bedrijf?.branche || l.bedrijf?.plaats) && (
                        <p className="mt-1 flex items-center gap-1 truncate text-[12px] text-black/50">
                          <LuMapPin className="shrink-0 text-[11.5px] text-black/35" />
                          {[l.bedrijf?.branche, l.bedrijf?.plaats].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      {l.contacten.length > 0 && (
                        <ul className="mt-1 space-y-0.5" aria-label={`Contactpersonen van ${l.bedrijf?.naam ?? "dit bedrijf"}`}>
                          {l.contacten.slice(0, MAX_CONTACTEN_OP_KAART).map((c) => (
                            <li key={c.id} className="flex items-center gap-1 truncate text-[12.5px] text-black/55" title={!c.gewist_at && c.naam && c.email ? c.email : undefined}>
                              {c.naam || c.gewist_at ? <LuUserRound className="shrink-0 text-[12px] text-black/35" /> : <LuMail className="shrink-0 text-[12px] text-black/35" />}
                              <span className="truncate">{c.gewist_at ? <em>gegevens gewist</em> : contactLabel(c)}</span>
                              {c.opt_out && !c.gewist_at && <span className="shrink-0 rounded-full bg-[#fdeef4] px-1.5 text-[10.5px] font-bold uppercase text-[#b0204f]">afgemeld</span>}
                            </li>
                          ))}
                          {l.contacten.length > MAX_CONTACTEN_OP_KAART && (
                            <li className="pl-4 text-[12px] text-black/45">+ {l.contacten.length - MAX_CONTACTEN_OP_KAART} {l.contacten.length - MAX_CONTACTEN_OP_KAART === 1 ? "contactpersoon" : "contactpersonen"}</li>
                          )}
                        </ul>
                      )}
                      {beschermd[l.id] && (
                        <p title={beschermd[l.id]} className="mt-1.5 rounded-[8px] bg-[#eda100]/12 px-2 py-1 text-[11.5px] font-semibold text-[#8a5d00]">
                          Bestaande relatie: zet in Sellbird op de blokkadelijst
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-black/45">
                        <span title="Laatst actief">{wanneer(l.laatst_actief)}</span>
                        {l.volgende_opvolging && <span className="inline-flex items-center gap-1"><LuCalendar className="text-[11px]" />{l.volgende_opvolging.split("-").reverse().join("-")}</span>}
                        {l.campagne && <span className="truncate">{l.campagne}</span>}
                      </div>
                      {/* Voor toetsenbord en telefoon, waar slepen niet werkt. */}
                      <label className="mt-2 block sm:hidden sm:group-focus-within:block">
                        <span className="sr-only">Fase van {l.bedrijf?.naam}</span>
                        <select value={l.fase} onChange={(e) => verplaats(l.id, e.target.value as Fase)} className="ainput !py-1 text-[12.5px]">
                          {FASES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                        </select>
                      </label>
                    </article>
                  ))}
                  {kaarten.length > 200 && <p className="px-2 text-[12px] text-black/45">En nog {kaarten.length - 200}. Zoek of filter om ze te zien.</p>}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
