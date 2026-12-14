"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LuChevronDown, LuMail, LuPhone, LuPlus, LuUserRound } from "react-icons/lu";
import { contactLabel, SEGMENTEN, FASES, type Contact, type Fase, type LeadVolledig } from "@/lib/acquisitie";
import { bewaarBedrijf, bewaarContact, bewaarLead, voegContactToe, voegNotitieToe, zetEigenaar, zetFase, type Resultaat } from "@/app/admin/acquisitieActions";
import type { Teamlid } from "@/lib/acquisitieDb";

/**
 * De bewerkbare delen van een leadpagina: fase, eigenaar, opvolging en
 * campagne, een notitie in de tijdlijn, de gegevens van het bedrijf en van elke
 * contactpersoon (0073: één kaart per bedrijf, dus meerdere contacten). Elke
 * wijziging gaat meteen naar de server en ververst de pagina, zodat de tijdlijn
 * eronder klopt.
 */

function useActie() {
  const router = useRouter();
  const [bezig, start] = useTransition();
  const [melding, setMelding] = useState<{ ok: boolean; tekst: string } | null>(null);
  const doe = (f: () => Promise<Resultaat>, ok = "Bewaard.") =>
    start(async () => {
      const r = await f();
      setMelding(r.ok ? { ok: true, tekst: ok } : { ok: false, tekst: r.fout });
      if (r.ok) router.refresh();
    });
  return { bezig, melding, doe };
}

function Melding({ m }: { m: { ok: boolean; tekst: string } | null }) {
  if (!m) return null;
  return <p role={m.ok ? "status" : "alert"} className={`text-[13px] ${m.ok ? "text-[#0a7a4b]" : "text-[#b0204f]"}`}>{m.tekst}</p>;
}

export function LeadStatus({ lead, team, ik, ikId }: { lead: LeadVolledig; team: Teamlid[]; ik: string; ikId: string }) {
  const { bezig, melding, doe } = useActie();
  return (
    <section className="acard space-y-4 p-5" aria-label="Status van de lead">
      <div>
        <p className="alabel">Fase</p>
        <div className="flex flex-wrap gap-1.5">
          {FASES.map((f) => (
            <button
              key={f.key}
              type="button"
              disabled={bezig}
              aria-pressed={lead.fase === f.key}
              onClick={() => doe(() => zetFase(lead.id, f.key as Fase), `Fase: ${f.label}.`)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold ${lead.fase === f.key ? "bg-[#312e82] text-white" : "bg-black/[0.05] text-black/60 hover:bg-black/[0.08]"}`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: f.kleur }} /> {f.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="alabel">Eigenaar</span>
          <select
            className="ainput"
            value={lead.eigenaar ?? ""}
            disabled={bezig}
            onChange={(e) => doe(() => zetEigenaar(lead.id, e.target.value || null), "Eigenaar bewaard.")}
          >
            <option value="">Nog niemand</option>
            {team.map((t) => <option key={t.user_id} value={t.user_id}>{t.email}</option>)}
            {lead.eigenaar && !team.some((t) => t.user_id === lead.eigenaar) && <option value={lead.eigenaar}>{lead.eigenaar_email ?? "Oud-collega"}</option>}
          </select>
          {!lead.eigenaar && (
            <button type="button" className="mt-1.5 text-[12.5px] font-semibold text-[#e75387] hover:underline" onClick={() => doe(() => zetEigenaar(lead.id, ikId), "Je bent nu eigenaar.")} disabled={bezig}>
              Ik pak hem op ({ik})
            </button>
          )}
        </label>
        <label className="block">
          <span className="alabel">Volgende opvolging</span>
          <input
            type="date"
            className="ainput"
            defaultValue={lead.volgende_opvolging ?? ""}
            onBlur={(e) => e.target.value !== (lead.volgende_opvolging ?? "") && doe(() => bewaarLead(lead.id, { volgende_opvolging: e.target.value || null }))}
          />
        </label>
        <label className="block">
          <span className="alabel">Campagne / doelgroep</span>
          <input
            className="ainput"
            defaultValue={lead.campagne ?? ""}
            maxLength={200}
            onBlur={(e) => e.target.value.trim() !== (lead.campagne ?? "") && doe(() => bewaarLead(lead.id, { campagne: e.target.value }))}
          />
        </label>
      </div>
      <Melding m={melding} />
    </section>
  );
}

export function NotitieForm({ leadId }: { leadId: string }) {
  const { bezig, melding, doe } = useActie();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      className="acard space-y-3 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        doe(async () => {
          const r = await voegNotitieToe(leadId, fd);
          if (r.ok) ref.current?.reset();
          return r;
        }, "Toegevoegd aan de tijdlijn.");
      }}
    >
      <label className="block">
        <span className="alabel">Notitie toevoegen</span>
        <textarea
          name="notitie"
          rows={3}
          maxLength={5000}
          required
          className="ainput"
          placeholder="Wat is er besproken, wat is de volgende stap?"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ref.current?.requestSubmit();
          }}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <select name="soort" className="ainput !w-auto text-[13px]" aria-label="Soort">
          <option value="notitie">Notitie</option>
          <option value="mail_verstuurd">Mail verstuurd (zelf)</option>
        </select>
        <button className="abtn" disabled={bezig}>Toevoegen</button>
        <Melding m={melding} />
      </div>
    </form>
  );
}

export function BedrijfForm({ lead }: { lead: LeadVolledig }) {
  const { bezig, melding, doe } = useActie();
  const b = lead.bedrijf;
  if (!b) return null;
  return (
    <form
      className="acard space-y-3 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        doe(() => bewaarBedrijf(b.id, lead.id, fd), "Bedrijf bewaard.");
      }}
    >
      <h2 className="text-[15px] font-bold text-[#1c1a4e]">Bedrijf</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="alabel">Naam</span><input name="naam" required maxLength={200} defaultValue={b.naam} className="ainput" /></label>
        <label className="block"><span className="alabel">Website</span><input name="website" maxLength={200} defaultValue={b.website ?? ""} className="ainput" /></label>
        <label className="block"><span className="alabel">KvK (optioneel)</span><input name="kvk" inputMode="numeric" maxLength={12} defaultValue={b.kvk ?? ""} className="ainput" /></label>
        <label className="block"><span className="alabel">Plaats</span><input name="plaats" maxLength={120} defaultValue={b.plaats ?? ""} className="ainput" /></label>
        <label className="block"><span className="alabel">Branche</span><input name="branche" maxLength={120} defaultValue={b.branche ?? ""} className="ainput" /></label>
        <label className="block">
          <span className="alabel">Bord</span>
          <select name="segment" defaultValue={b.segment ?? "mkb"} className="ainput">
            {SEGMENTEN.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <p className="self-end pb-2 text-[13px] text-black/50 sm:col-span-2">Bron: {b.bron === "sellbird" ? "Sellbird" : b.bron === "import" ? "import" : "handmatig"}</p>
      </div>
      <label className="block"><span className="alabel">Notitie bij het bedrijf</span><textarea name="notitie" rows={2} maxLength={5000} defaultValue={b.notitie ?? ""} className="ainput" /></label>
      <div className="flex items-center gap-3"><button className="abtn" disabled={bezig}>Bewaren</button><Melding m={melding} /></div>
    </form>
  );
}

/**
 * Alle contactpersonen van het bedrijf, elk open te klappen om te bewerken, en
 * een regel om er een bij te zetten. Eén contact staat meteen open; bij meer
 * zie je eerst wie het zijn.
 */
export function ContactenBeheer({ lead }: { lead: LeadVolledig }) {
  const b = lead.bedrijf;
  const contacten = lead.contacten;
  return (
    <section className="acard space-y-2 p-5" aria-labelledby="contacten-kop">
      <h2 id="contacten-kop" className="text-[15px] font-bold text-[#1c1a4e]">
        {contacten.length === 1 ? "Contactpersoon" : `Contactpersonen (${contacten.length})`}
      </h2>
      {contacten.length === 0 && <p className="text-[14px] text-black/50">Nog geen contactpersoon bij dit bedrijf.</p>}
      {contacten.map((c) => (
        <details key={c.id} open={contacten.length === 1} className="group rounded-[12px] border border-black/[0.07] bg-white open:border-[#312e82]/30">
          <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3.5 py-2.5 text-[14px] [&::-webkit-details-marker]:hidden">
            <LuUserRound className="shrink-0 text-black/35" />
            <span className="min-w-0 flex-1 truncate">
              <span className="font-semibold text-[#1c1a4e]">{c.gewist_at ? <em className="font-normal text-black/50">gegevens gewist</em> : contactLabel(c)}</span>
              {!c.gewist_at && c.naam && c.email && <span className="text-black/45"> · {c.email}</span>}
            </span>
            {c.opt_out && !c.gewist_at && <span className="shrink-0 rounded-full bg-[#fdeef4] px-2 py-0.5 text-[10.5px] font-bold uppercase text-[#b0204f]">afgemeld</span>}
            <LuChevronDown className="shrink-0 text-black/35 transition group-open:rotate-180" />
          </summary>
          <div className="border-t border-black/[0.06] px-3.5 pb-3.5 pt-3">
            {c.gewist_at ? (
              <p className="text-[13.5px] text-black/55">De persoonsgegevens zijn gewist op {new Date(c.gewist_at).toLocaleDateString("nl-NL")}. Het adres staat op de blokkadelijst, zodat Sellbird deze persoon hier niet opnieuw aanmaakt.</p>
            ) : (
              <ContactForm contact={c} leadId={lead.id} />
            )}
          </div>
        </details>
      ))}
      {b && (
        <details className="group rounded-[12px] border border-dashed border-black/[0.12]">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-[13.5px] font-semibold text-[#312e82] [&::-webkit-details-marker]:hidden">
            <LuPlus /> Contactpersoon toevoegen
          </summary>
          <div className="border-t border-black/[0.06] px-3.5 pb-3.5 pt-3">
            <NieuwContactForm bedrijfId={b.id} leadId={lead.id} />
          </div>
        </details>
      )}
    </section>
  );
}

export function ContactForm({ contact: c, leadId }: { contact: Contact; leadId: string }) {
  const { bezig, melding, doe } = useActie();
  return (
    <form
      className="space-y-3"
      aria-label={`Gegevens van ${c.naam || c.email || "contactpersoon"}`}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        doe(() => bewaarContact(c.id, leadId, fd), "Contact bewaard.");
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="alabel">Naam</span><input name="naam" maxLength={200} defaultValue={c.naam ?? ""} className="ainput" /></label>
        <label className="block"><span className="alabel">Functie</span><input name="functie" maxLength={200} defaultValue={c.functie ?? ""} className="ainput" /></label>
        <label className="block"><span className="alabel">E-mail</span><input name="email" type="email" maxLength={254} defaultValue={c.email ?? ""} className="ainput" /></label>
        <label className="block"><span className="alabel">Telefoon</span><input name="telefoon" maxLength={40} defaultValue={c.telefoon ?? ""} className="ainput" /></label>
        <label className="block sm:col-span-2"><span className="alabel">LinkedIn</span><input name="linkedin_url" maxLength={300} defaultValue={c.linkedin_url ?? ""} className="ainput" /></label>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
        <label className="inline-flex items-center gap-2"><input type="checkbox" name="email_geverifieerd" defaultChecked={c.email_geverifieerd} /> E-mail geverifieerd</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" name="opt_out" defaultChecked={c.opt_out} /> Afgemeld (opt-out): nooit meer in een export</label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="abtn" disabled={bezig}>Bewaren</button>
        {!c.gewist_at && c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#e75387] hover:underline"><LuMail />Mailen</a>}
        {!c.gewist_at && c.telefoon && <a href={`tel:${c.telefoon.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#e75387] hover:underline"><LuPhone />{c.telefoon}</a>}
        <Melding m={melding} />
      </div>
    </form>
  );
}

function NieuwContactForm({ bedrijfId, leadId }: { bedrijfId: string; leadId: string }) {
  const { bezig, melding, doe } = useActie();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      className="space-y-3"
      aria-label="Nieuwe contactpersoon"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        doe(async () => {
          const r = await voegContactToe(bedrijfId, leadId, fd);
          if (r.ok) ref.current?.reset();
          return r;
        }, "Contactpersoon toegevoegd.");
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="alabel">Naam</span><input name="naam" maxLength={200} className="ainput" placeholder="Voor- en achternaam" /></label>
        <label className="block"><span className="alabel">Functie</span><input name="functie" maxLength={200} className="ainput" placeholder="HR-manager, directeur…" /></label>
        <label className="block"><span className="alabel">E-mail</span><input name="email" type="email" maxLength={254} className="ainput" /></label>
        <label className="block"><span className="alabel">Telefoon</span><input name="telefoon" maxLength={40} className="ainput" /></label>
      </div>
      <p className="text-[12.5px] text-black/45">Een nieuw contact gaat mee in de volgende export naar Sellbird; wat Sellbird daarna over deze persoon meldt, komt op deze kaart.</p>
      <div className="flex items-center gap-3"><button className="abtn" disabled={bezig}>Toevoegen</button><Melding m={melding} /></div>
    </form>
  );
}
