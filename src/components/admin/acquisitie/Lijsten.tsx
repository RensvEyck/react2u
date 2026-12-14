"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { faseLabel, isFase } from "@/lib/acquisitie";
import { exporteerVoorSellbird, importeerLijst, maakBedrijf, nooitBenaderenBestand } from "@/app/admin/acquisitieActions";

export type LijstBedrijf = {
  id: string; naam: string; plaats: string | null; branche: string | null; bron: string; created_at: string;
  contacten: number; bruikbaar: number; afgemeld: number; fase: string | null;
  /** Waarom dit bedrijf nooit benaderd wordt (staat al bij React2u), of null. */
  beschermd: string | null;
};

const BRON_LABEL: Record<string, string> = { sellbird: "Acquisitieprogramma", import: "Import", handmatig: "Handmatig" };

type Melding = { ok: boolean; tekst: string } | null;

function MeldingRegel({ m }: { m: Melding }) {
  if (!m) return null;
  return <p role={m.ok ? "status" : "alert"} className={`whitespace-pre-line text-[13px] ${m.ok ? "text-[#0a7a4b]" : "text-[#b0204f]"}`}>{m.tekst}</p>;
}

/**
 * Bedrijven klaarzetten voor Sellbird: een CSV importeren of er een met de hand
 * toevoegen, filteren op branche, plaats en bron, aanvinken en exporteren als
 * CSV in het formaat van `sellbird import`.
 */
export default function Lijsten({ bedrijven }: { bedrijven: LijstBedrijf[] }) {
  const router = useRouter();
  const [bezig, start] = useTransition();
  const [melding, setMelding] = useState<Melding>(null);
  const [zoek, setZoek] = useState("");
  const [branche, setBranche] = useState("");
  const [plaats, setPlaats] = useState("");
  const [bron, setBron] = useState("");
  const [alleenNieuw, setAlleenNieuw] = useState(false);
  const [gekozen, setGekozen] = useState<Set<string>>(new Set());
  const [importBranche, setImportBranche] = useState("");
  const bestand = useRef<HTMLInputElement>(null);
  const handForm = useRef<HTMLFormElement>(null);

  const uniek = (k: "branche" | "plaats") => [...new Set(bedrijven.map((b) => b[k]).filter((x): x is string => Boolean(x)))].sort((a, b) => a.localeCompare(b, "nl"));
  const branches = useMemo(() => uniek("branche"), [bedrijven]); // eslint-disable-line react-hooks/exhaustive-deps
  const plaatsen = useMemo(() => uniek("plaats"), [bedrijven]); // eslint-disable-line react-hooks/exhaustive-deps

  const zichtbaar = bedrijven.filter((b) => {
    if (branche && b.branche !== branche) return false;
    if (plaats && b.plaats !== plaats) return false;
    if (bron && b.bron !== bron) return false;
    if (alleenNieuw && b.fase) return false;
    if (zoek && !b.naam.toLowerCase().includes(zoek.toLowerCase())) return false;
    return true;
  });
  const kiesbaar = zichtbaar.filter((b) => !b.beschermd);
  const alleGekozen = kiesbaar.length > 0 && kiesbaar.every((b) => gekozen.has(b.id));

  const wissel = (id: string) => setGekozen((g) => { const n = new Set(g); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const wisselAlles = () => setGekozen((g) => {
    const n = new Set(g);
    if (alleGekozen) kiesbaar.forEach((b) => n.delete(b.id)); else kiesbaar.forEach((b) => n.add(b.id));
    return n;
  });

  const importeer = () => {
    const f = bestand.current?.files?.[0];
    if (!f) { setMelding({ ok: false, tekst: "Kies eerst een CSV-bestand." }); return; }
    if (f.size > 3_000_000) { setMelding({ ok: false, tekst: "Het bestand is te groot (max. 3 MB)." }); return; }
    start(async () => {
      const r = await importeerLijst(await f.text(), importBranche || null);
      if (!r.ok) { setMelding({ ok: false, tekst: [r.fout, ...(r.problemen || []).slice(1, 6)].join("\n") }); return; }
      const extra = r.problemen.length ? `\nLet op:\n${r.problemen.slice(0, 6).join("\n")}` : "";
      const besch = r.beschermd ? ` ${r.beschermd} overgeslagen omdat ze al bij React2u staan (klantenbord, offerte, contract, ...).` : "";
      setMelding({ ok: true, tekst: `${r.bedrijven} nieuwe bedrijven, ${r.contacten} contacten. ${r.bestaand} bedrijven stonden er al.${besch}${extra}` });
      if (bestand.current) bestand.current.value = "";
      router.refresh();
    });
  };

  const voegToe = (fd: FormData) =>
    start(async () => {
      const r = await maakBedrijf(fd);
      setMelding(r.ok ? { ok: true, tekst: "Bedrijf toegevoegd." } : { ok: false, tekst: r.fout });
      if (r.ok) { handForm.current?.reset(); router.refresh(); }
    });

  const exporteer = () =>
    start(async () => {
      const r = await exporteerVoorSellbird([...gekozen]);
      if (!r.ok) { setMelding({ ok: false, tekst: r.fout }); return; }
      if (!r.aantal) { setMelding({ ok: false, tekst: `Geen bruikbare contacten in deze selectie (zonder e-mailadres, afgemeld, gewist${r.beschermd ? " of bestaande relatie" : ""}).` }); return; }
      // UTF-8 met BOM, zodat Excel de tekens goed toont; Sellbird leest het ook zo.
      const url = URL.createObjectURL(new Blob(["﻿", r.csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `sellbird-import-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      const delen = [`${r.aantal} contacten geëxporteerd.`];
      if (r.overgeslagen) delen.push(`${r.overgeslagen} overgeslagen (afgemeld, gewist, dubbel of zonder geldig adres).`);
      if (r.beschermd) delen.push(`${r.beschermd} niet meegenomen: bestaande relatie (klantenbord, offerte, contract, ...).`);
      if (r.zonderContact) delen.push(`${r.zonderContact} bedrijven hebben nog geen contactpersoon.`);
      setMelding({ ok: true, tekst: `${delen.join(" ")}\nImporteer het bestand met: sellbird import <bestand>.csv` });
    });

  const downloadNooit = () =>
    start(async () => {
      const r = await nooitBenaderenBestand();
      if (!r.ok) { setMelding({ ok: false, tekst: r.fout }); return; }
      const url = URL.createObjectURL(new Blob([r.tekst], { type: "text/plain;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "sellbird-nooit-benaderen.txt";
      a.click();
      URL.revokeObjectURL(url);
      setMelding({ ok: true, tekst: `${r.aantal} domeinen en adressen. Zet ze in het acquisitieprogramma op de blokkadelijst:\nxargs -n1 sellbird suppressions add < sellbird-nooit-benaderen.txt` });
    });

  return (
    <div className="space-y-6">
      <section className="acard flex flex-wrap items-center gap-3 p-5" aria-labelledby="kop-nooit">
        <div className="mr-auto max-w-[640px]">
          <h2 id="kop-nooit" className="text-[15px] font-bold text-[#1c1a4e]">Nooit benaderen</h2>
          <p className="text-[13px] text-black/55">
            Alles van het klantenbord, offertes, brochures, contracten, onboardings en partners. Niet de bellijst: die mag het acquisitieprogramma wel mailen. Het beheer exporteert ze nooit; het programma moet ze ook op de blokkadelijst hebben. Dat gaat automatisch als het script uit docs/sellbird.md draait, of met dit bestand.
          </p>
        </div>
        <button type="button" className="abtn-ghost" onClick={downloadNooit} disabled={bezig}>Lijst downloaden</button>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="acard space-y-3 p-5" aria-labelledby="kop-import">
          <h2 id="kop-import" className="text-[15px] font-bold text-[#1c1a4e]">Lijst importeren</h2>
          <p className="text-[13px] text-black/55">
            CSV met in elk geval de kolom <b>bedrijf</b>. Optioneel: website, kvk, plaats, branche, naam, functie, e-mail, telefoon. Scheidingsteken komma, puntkomma of tab.
          </p>
          <input ref={bestand} type="file" accept=".csv,text/csv,text/plain" className="block w-full text-[13px]" aria-label="CSV-bestand" />
          <label className="block">
            <span className="alabel">Branche (als de lijst die niet heeft)</span>
            <input className="ainput" value={importBranche} onChange={(e) => setImportBranche(e.target.value)} placeholder="bijv. Thuiszorg" maxLength={120} />
          </label>
          <button type="button" className="abtn" onClick={importeer} disabled={bezig}>{bezig ? "Bezig…" : "Importeren"}</button>
        </section>

        <section className="acard p-5" aria-labelledby="kop-hand">
          <h2 id="kop-hand" className="mb-3 text-[15px] font-bold text-[#1c1a4e]">Bedrijf toevoegen</h2>
          <form ref={handForm} action={voegToe} className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className="alabel">Bedrijfsnaam *</span><input name="naam" className="ainput" required maxLength={200} /></label>
            <label className="block"><span className="alabel">Plaats</span><input name="plaats" className="ainput" maxLength={120} /></label>
            <label className="block"><span className="alabel">Branche</span><input name="branche" className="ainput" maxLength={120} list="acq-branches" /></label>
            <label className="block sm:col-span-2"><span className="alabel">Website</span><input name="website" className="ainput" maxLength={200} /></label>
            <label className="block"><span className="alabel">Contactpersoon</span><input name="contact" className="ainput" maxLength={200} /></label>
            <label className="block"><span className="alabel">Functie</span><input name="functie" className="ainput" maxLength={200} /></label>
            <label className="block sm:col-span-2"><span className="alabel">E-mail</span><input name="email" type="email" className="ainput" maxLength={254} /></label>
            <div className="sm:col-span-2"><button className="abtn" disabled={bezig}>Toevoegen</button></div>
            <datalist id="acq-branches">{branches.map((b) => <option key={b} value={b} />)}</datalist>
          </form>
        </section>
      </div>

      <MeldingRegel m={melding} />

      <section className="acard p-5" aria-labelledby="kop-bedrijven">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <h2 id="kop-bedrijven" className="mr-auto text-[15px] font-bold text-[#1c1a4e]">Bedrijven ({zichtbaar.length})</h2>
          <input className="ainput w-44" placeholder="Zoek op naam" value={zoek} onChange={(e) => setZoek(e.target.value)} aria-label="Zoek op naam" />
          <select className="ainput w-40" value={branche} onChange={(e) => setBranche(e.target.value)} aria-label="Branche">
            <option value="">Alle branches</option>
            {branches.map((b) => <option key={b}>{b}</option>)}
          </select>
          <select className="ainput w-36" value={plaats} onChange={(e) => setPlaats(e.target.value)} aria-label="Plaats">
            <option value="">Alle plaatsen</option>
            {plaatsen.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select className="ainput w-36" value={bron} onChange={(e) => setBron(e.target.value)} aria-label="Bron">
            <option value="">Alle bronnen</option>
            {Object.entries(BRON_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-[13px] text-black/60">
            <input type="checkbox" checked={alleenNieuw} onChange={(e) => setAlleenNieuw(e.target.checked)} /> Nog niet op het bord
          </label>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-3">
          <button type="button" className="abtn" onClick={exporteer} disabled={bezig || gekozen.size === 0}>
            Exporteer {gekozen.size || ""} voor het acquisitieprogramma
          </button>
          {gekozen.size > 0 && <button type="button" className="text-[13px] font-semibold text-black/50 hover:underline" onClick={() => setGekozen(new Set())}>Selectie wissen</button>}
        </div>

        {zichtbaar.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-black/55">{bedrijven.length ? "Geen bedrijven met deze filters." : "Nog geen bedrijven. Importeer een lijst of voeg er een toe."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13.5px]">
              <thead>
                <tr className="border-b border-black/10 text-left text-[12px] uppercase tracking-wide text-black/45">
                  <th className="w-8 py-2"><input type="checkbox" checked={alleGekozen} onChange={wisselAlles} aria-label="Alles kiezen" /></th>
                  <th className="py-2 pr-3 font-semibold">Bedrijf</th>
                  <th className="px-2 py-2 font-semibold">Plaats</th>
                  <th className="px-2 py-2 font-semibold">Branche</th>
                  <th className="px-2 py-2 font-semibold">Contacten</th>
                  <th className="px-2 py-2 font-semibold">Bron</th>
                  <th className="px-2 py-2 font-semibold">Fase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06]">
                {zichtbaar.slice(0, 1000).map((b) => (
                  <tr key={b.id} className={gekozen.has(b.id) ? "bg-[#312e82]/[0.04]" : undefined}>
                    <td className="py-2"><input type="checkbox" checked={!b.beschermd && gekozen.has(b.id)} disabled={Boolean(b.beschermd)} onChange={() => wissel(b.id)} aria-label={`Kies ${b.naam}`} /></td>
                    <td className="py-2 pr-3 font-semibold text-[#1c1a4e]">
                      {b.naam}
                      {b.beschermd && <span title={b.beschermd} className="ml-2 rounded-full bg-[#eda100]/15 px-2 py-0.5 text-[11.5px] font-semibold text-[#8a5d00]">Bestaande relatie, nooit benaderen</span>}
                    </td>
                    <td className="px-2 py-2 text-black/60">{b.plaats || "–"}</td>
                    <td className="px-2 py-2 text-black/60">{b.branche || "–"}</td>
                    <td className="px-2 py-2 tabular-nums text-black/60">
                      {b.bruikbaar}/{b.contacten}
                      {b.afgemeld > 0 && <span className="ml-1 text-[12px] text-[#b0204f]">({b.afgemeld} afgemeld)</span>}
                    </td>
                    <td className="px-2 py-2 text-black/60">{BRON_LABEL[b.bron] ?? b.bron}</td>
                    <td className="px-2 py-2 text-black/60">{b.fase && isFase(b.fase) ? faseLabel(b.fase) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {zichtbaar.length > 1000 && <p className="mt-2 text-[12.5px] text-black/45">De eerste 1000 van {zichtbaar.length} getoond. Verfijn met de filters.</p>}
          </div>
        )}
        <p className="mt-4 text-[12.5px] text-black/45">
          Contacten: bruikbaar voor export / totaal. Een lead ontstaat zodra het acquisitieprogramma het contact heeft (lead.created) en staat dan op het <Link href="/admin/acquisitie" className="underline">bord</Link>.
        </p>
      </section>
    </div>
  );
}
