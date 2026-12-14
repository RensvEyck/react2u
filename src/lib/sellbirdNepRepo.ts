import type { Bedrijf, Contact, Lead } from "./acquisitie";
import type { Repo } from "./sellbirdVerwerken";
import type { BeschermdRij } from "./beschermd";

/**
 * Een Repo in het geheugen, alleen voor de tests van de Sellbird-webhook. Doet
 * na wat de database in 0068 afdwingt: uniek event-id, uniek (event, soort) in
 * de tijdlijn.
 */
export function nepRepo() {
  let n = 0;
  const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const nu = () => new Date().toISOString();
  const db = {
    events: new Map<string, { type: string; payload: unknown; verwerkt_at: string | null; fout: string | null }>(),
    bedrijven: [] as Bedrijf[],
    contacten: [] as Contact[],
    leads: [] as Lead[],
    activiteiten: [] as { lead_id: string; contact_id: string | null; soort: string; inhoud: string; op: string; sellbird_event_id: string }[],
    blokkades: new Set<string>(),
    beschermd: [] as BeschermdRij[],
    gezien: new Map<string, { bron: string; aantal: number }>(),
  };
  const repo: Repo = {
    async beschermdeLijst() {
      return db.beschermd;
    },
    async zagBeschermd(r) {
      const oud = db.gezien.get(r.email);
      if (oud) { oud.aantal++; return false; }
      db.gezien.set(r.email, { bron: r.bron, aantal: 1 });
      return true;
    },
    async claim(e) {
      const oud = db.events.get(e.id);
      if (oud) return oud.verwerkt_at ? "dubbel" : "nieuw";
      db.events.set(e.id, { type: e.type, payload: e.payload, verwerkt_at: null, fout: null });
      return "nieuw";
    },
    async markeer(eid, fout) {
      const e = db.events.get(eid);
      if (!e) return;
      if (fout) e.fout = fout;
      else Object.assign(e, { verwerkt_at: nu(), fout: null });
    },
    async geblokkeerd(hash) {
      return db.blokkades.has(hash);
    },
    async zoekContact(sid, email) {
      return db.contacten.find((c) => c.sellbird_id === sid) || (email ? db.contacten.find((c) => c.email?.toLowerCase() === email.toLowerCase()) : undefined) || null;
    },
    async zoekBedrijf(sleutel) {
      return db.bedrijven.find((b) => b.sleutel === sleutel) || null;
    },
    async haalBedrijf(bid) {
      return db.bedrijven.find((b) => b.id === bid) || null;
    },
    async maakBedrijf(b) {
      const r: Bedrijf = { id: id(), kvk: null, notitie: null, created_at: nu(), updated_at: nu(), ...b };
      db.bedrijven.push(r);
      return r;
    },
    async werkBedrijfBij(bid, patch) {
      Object.assign(db.bedrijven.find((b) => b.id === bid)!, patch);
    },
    async maakContact(c) {
      const r: Contact = { id: id(), opt_out: false, opt_out_at: null, gewist_at: null, created_at: nu(), ...c };
      db.contacten.push(r);
      return r;
    },
    async werkContactBij(cid, patch) {
      Object.assign(db.contacten.find((c) => c.id === cid)!, patch);
    },
    async zoekLead(bid) {
      return db.leads.find((l) => l.bedrijf_id === bid) || null;
    },
    async andereContacten(bid, cid) {
      return db.contacten.filter((c) => c.bedrijf_id === bid && c.id !== cid && !c.opt_out && !c.gewist_at).length;
    },
    async maakLead(l) {
      const r: Lead = {
        id: id(), ...l, eigenaar: null, eigenaar_email: null, laatst_actief: nu(), volgende_opvolging: null, positief_at: null, offerte_id: null, created_at: nu(), updated_at: nu(),
      };
      db.leads.push(r);
      return { ...r };
    },
    async werkLeadBij(lid, patch) {
      Object.assign(db.leads.find((l) => l.id === lid)!, patch);
    },
    async voegActiviteitToe(a) {
      if (db.activiteiten.some((x) => x.sellbird_event_id === a.sellbird_event_id && x.soort === a.soort)) return;
      db.activiteiten.push(a);
    },
  };
  return { repo, db };
}
