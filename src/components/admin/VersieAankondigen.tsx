"use client";
import { useActionState, useState } from "react";
import { kondigVersieAan, type AankondigenState } from "@/app/admin/contractActions";
import { controleerVanaf, standaardVanaf, VERSIE_TERMIJN } from "@/lib/contractVersies";
import { datumLang } from "@/lib/offertes";
import { LuCircleCheck, LuCircleX, LuEye, LuFileDown, LuSend, LuTriangleAlert } from "react-icons/lu";

/** Een getekend contract dat de nieuwe tekst kan krijgen. */
export type Kandidaat = {
  id: string;
  bedrijf: string;
  nummer: string;
  /** De versie van de tekst die er nu geldt ("november 2026"). */
  versie: string;
  getekendOp: string;
  getekendDoor: string;
  /** Waar de mail heen gaat; leeg als er geen adres bekend is. */
  aan: string | null;
};

/**
 * De nieuwe standaardtekst aankondigen bij getekende contracten (0064, artikel
 * 8.4): welke contracten, vanaf wanneer (ten minste 30 dagen, tenzij de wet
 * eerder eist), en de toelichting die in de mail en de pdf komt. Met een
 * voorbeeld van de mail en de pdf voor het eerste gekozen contract. Verstuurt
 * per contract; wat er per contract gebeurde komt onder de knop.
 */
export default function VersieAankondigen({ kandidaten, versie, vandaag, toelichting: begin, voorkeur = [] }: {
  kandidaten: Kandidaat[];
  /** De versie van de nieuwe tekst ("december 2026"). */
  versie: string;
  vandaag: string;
  /** Het begin van de toelichting (standaardToelichting()). */
  toelichting: string;
  /** Vooraf aangevinkt (vanuit één contract); anders alle contracten met een e-mailadres. */
  voorkeur?: string[];
}) {
  const [state, action, bezig] = useActionState<AankondigenState, FormData>(kondigVersieAan, null);
  const [gekozen, setGekozen] = useState<Set<string>>(
    () => new Set(voorkeur.length ? voorkeur : kandidaten.filter((k) => k.aan).map((k) => k.id)),
  );
  const [vanaf, setVanaf] = useState(standaardVanaf(vandaag));
  const [wettelijk, setWettelijk] = useState(false);
  const [toelichting, setToelichting] = useState(begin);

  const datumFout = controleerVanaf(vanaf, wettelijk, vandaag);
  const te = kandidaten.filter((k) => gekozen.has(k.id) && k.aan);
  const eerste = te[0];
  const voorbeeld = (id: string, wat: "" | "/mail") =>
    `/admin/contractvoorbeeld/${id}/versie${wat}?vanaf=${encodeURIComponent(vanaf)}&toelichting=${encodeURIComponent(toelichting)}`;
  const wissel = (id: string) => setGekozen((g) => { const n = new Set(g); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const alles = kandidaten.filter((k) => k.aan).every((k) => gekozen.has(k.id));

  return (
    <form
      action={action}
      className="space-y-5"
      onSubmit={(e) => {
        if (!window.confirm(`De tekst van ${versie} aankondigen bij ${te.length} ${te.length === 1 ? "contract" : "contracten"}? Elke klant krijgt nu een mail met de nieuwe tekst als pdf; de tekst geldt vanaf ${datumLang(vanaf)}.`)) e.preventDefault();
      }}
    >
      <fieldset className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <legend className="alabel">Bij welke contracten</legend>
          <button
            type="button"
            className="text-[12.5px] font-semibold text-black/45 hover:text-[#312e82]"
            onClick={() => setGekozen(alles ? new Set() : new Set(kandidaten.filter((k) => k.aan).map((k) => k.id)))}
          >
            {alles ? "Niets kiezen" : "Alles kiezen"}
          </button>
        </div>
        <ul className="divide-y divide-black/[0.06] rounded-[14px] border border-black/[0.07]">
          {kandidaten.map((k) => (
            <li key={k.id}>
              <label className={`flex cursor-pointer items-start gap-3 px-4 py-3 text-[13.5px] ${k.aan ? "" : "opacity-60"}`}>
                <input
                  type="checkbox"
                  name="ids"
                  value={k.id}
                  checked={Boolean(k.aan) && gekozen.has(k.id)}
                  disabled={!k.aan}
                  onChange={() => wissel(k.id)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#312e82]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-[#1c1a4e]">{k.bedrijf} <span className="font-mono text-[12px] font-normal text-black/45">{k.nummer}</span></span>
                  <span className="block text-[12.5px] text-black/50">
                    Tekst van {k.versie}, getekend {datumLang(k.getekendOp)} door {k.getekendDoor}.{" "}
                    {k.aan ? <>Mail naar <span className="text-[#1c1a4e]">{k.aan}</span></> : <span className="text-[#b25e09]">Geen e-mailadres bekend</span>}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
        <div>
          <label className="alabel" htmlFor="va-vanaf">Geldt vanaf</label>
          <input id="va-vanaf" className="ainput" name="vanaf" type="date" value={vanaf} min={vandaag} onChange={(e) => setVanaf(e.target.value)} required />
        </div>
        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-start gap-2.5 text-[13.5px] text-[#1c1a4e]">
            <input type="checkbox" name="wettelijk" value="1" checked={wettelijk} onChange={(e) => setWettelijk(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#312e82]" />
            <span>
              De wet- of regelgeving schrijft een eerdere datum voor
              <span className="block text-[12.5px] text-black/45">Anders ligt de ingangsdatum ten minste {VERSIE_TERMIJN} dagen na vandaag (artikel 8.4): standaard {datumLang(standaardVanaf(vandaag))}.</span>
            </span>
          </label>
        </div>
      </div>
      {datumFout && <p role="alert" className="flex items-start gap-2 rounded-[10px] bg-[#fff4e5] px-3 py-2 text-[13.5px] text-[#7a4a06]"><LuTriangleAlert className="mt-0.5 shrink-0" /> {datumFout}</p>}

      <div>
        <label className="alabel" htmlFor="va-toelichting">Toelichting: wat er verandert en waarom</label>
        <textarea id="va-toelichting" className="ainput min-h-[150px]" name="toelichting" value={toelichting} onChange={(e) => setToelichting(e.target.value)} maxLength={5000} required />
        <p className="mt-1.5 text-[12.5px] text-black/45">
          Komt in de mail en op de omslag van de pdf. Daaromheen zet het systeem het beding (artikel 8.4), de ingangsdatum, de weg naar bezwaar en je ondertekening; de hele nieuwe tekst gaat als pdf mee.
        </p>
      </div>

      {eerste && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-black/45">Voorbeeld voor {eerste.bedrijf}:</span>
          <a href={voorbeeld(eerste.id, "/mail")} target="_blank" rel="noopener" className="abtn-ghost !py-1.5 text-[13px]"><LuEye /> De mail</a>
          <a href={voorbeeld(eerste.id, "")} target="_blank" rel="noopener" className="abtn-ghost !py-1.5 text-[13px]"><LuFileDown /> De pdf</a>
        </div>
      )}

      {state?.fout && <p role="alert" className="rounded-[10px] bg-[#fdecea] px-3 py-2 text-[13.5px] text-[#b42318]">{state.fout}</p>}
      {state?.uitkomst && (
        <ul role="status" className="divide-y divide-black/[0.06] rounded-[14px] border border-black/[0.07] text-[13.5px]">
          {state.uitkomst.map((u) => (
            <li key={u.id} className="flex items-start gap-2.5 px-4 py-2.5">
              {u.ok ? <LuCircleCheck className="mt-0.5 shrink-0 text-[#0a7a4b]" /> : <LuCircleX className="mt-0.5 shrink-0 text-[#b42318]" />}
              <span>
                <span className="font-semibold text-[#1c1a4e]">{u.bedrijf}</span>{u.nummer ? <span className="ml-1.5 font-mono text-[12px] text-black/45">{u.nummer}</span> : null}
                <span className="block text-black/55">{u.melding}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <button className="abtn" disabled={bezig || !te.length || Boolean(datumFout)}>
        <LuSend /> {bezig ? "Versturen…" : `Aankondigen en mailen${te.length ? ` (${te.length})` : ""}`}
      </button>
    </form>
  );
}
