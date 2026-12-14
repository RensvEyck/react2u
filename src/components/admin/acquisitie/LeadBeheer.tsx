"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SEGMENTEN, FASES, type Fase, type LeadVolledig } from "@/lib/acquisitie";
import { bewaarBedrijf, bewaarContact, bewaarLead, voegNotitieToe, zetEigenaar, zetFase, type Resultaat } from "@/app/admin/acquisitieActions";
import type { Teamlid } from "@/lib/acquisitieDb";

/**
 * De bewerkbare delen van een leadpagina: fase, eigenaar, opvolging en
 * campagne, een notitie in de tijdlijn, en de gegevens van bedrijf en contact.
 * Elke wijziging gaat meteen naar de server en ververst de pagina, zodat de
 * tijdlijn eronder klopt.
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

export function ContactForm({ lead }: { lead: LeadVolledig }) {
  const { bezig, melding, doe } = useActie();
  const c = lead.contact;
  if (!c) return <section className="acard p-5 text-[14px] text-black/50">Geen contactpersoon bij deze lead.</section>;
  if (c.gewist_at) {
    return (
      <section className="acard p-5">
        <h2 className="text-[15px] font-bold text-[#1c1a4e]">Contactpersoon</h2>
        <p className="mt-2 text-[14px] text-black/55">De persoonsgegevens zijn gewist op {new Date(c.gewist_at).toLocaleDateString("nl-NL")}. Het adres staat op de blokkadelijst, zodat Sellbird deze persoon hier niet opnieuw aanmaakt.</p>
      </section>
    );
  }
  return (
    <form
      className="acard space-y-3 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        doe(() => bewaarContact(c.id, lead.id, fd), "Contact bewaard.");
      }}
    >
      <h2 className="text-[15px] font-bold text-[#1c1a4e]">Contactpersoon</h2>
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
      <div className="flex items-center gap-3"><button className="abtn" disabled={bezig}>Bewaren</button><Melding m={melding} /></div>
    </form>
  );
}
