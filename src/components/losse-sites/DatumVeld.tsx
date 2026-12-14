"use client";
import { useId, useRef, useState } from "react";

/*
 * Een datum in drie vakken: dag, maand en jaar, groot en met cijfers van
 * gelijke breedte. Na twee cijfers springt de cursor door; backspace in een
 * leeg vak gaat terug; een geplakte datum ("5-10-2026", "2026-10-05") vult
 * alle drie. Naar buiten alleen een geldige datum als "JJJJ-MM-DD", of "" als
 * hij (nog) niet compleet is. Vervangt de datumkiezer van de browser, die in
 * elke browser anders oogt en op een telefoon een draaiwiel van drie jaar is.
 */

type Delen = { d: string; m: string; j: string };

function uitIso(iso: string): Delen {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? { d: m[3], m: m[2], j: m[1] } : { d: "", m: "", j: "" };
}

function naarIso({ d, m, j }: Delen): string {
  if (!/^\d{4}$/.test(j) || !d || !m) return "";
  const iso = `${j}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const t = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(+t) && t.toISOString().slice(0, 10) === iso ? iso : "";
}

/** Een geplakte of getypte hele datum herkennen. */
function leesDatum(tekst: string): Delen | null {
  const t = tekst.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return { d: m[3].padStart(2, "0"), m: m[2].padStart(2, "0"), j: m[1] };
  m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/.exec(t);
  if (m) return { d: m[1].padStart(2, "0"), m: m[2].padStart(2, "0"), j: m[3] };
  return null;
}

export default function DatumVeld({ label, waarde, onChange, hint, className = "" }: {
  label: React.ReactNode;
  waarde: string;
  onChange: (iso: string) => void;
  hint?: React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const [delen, setDelen] = useState<Delen>(() => uitIso(waarde));
  // Komt er van buiten een andere datum binnen ("Vandaag", een voorbeelddatum), dan nemen de vakken die over.
  const [vorige, setVorige] = useState(waarde);
  if (waarde !== vorige) {
    setVorige(waarde);
    if (waarde !== naarIso(delen)) setDelen(uitIso(waarde));
  }
  const refs = { d: useRef<HTMLInputElement>(null), m: useRef<HTMLInputElement>(null), j: useRef<HTMLInputElement>(null) };

  const zet = (nieuw: Delen) => {
    setDelen(nieuw);
    const iso = naarIso(nieuw);
    if (iso !== waarde) { setVorige(iso); onChange(iso); }
  };

  const typ = (k: keyof Delen, ruw: string) => {
    const hele = leesDatum(ruw);
    if (hele) { zet(hele); refs.j.current?.focus(); return; }
    const cijfers = ruw.replace(/\D/g, "").slice(0, k === "j" ? 4 : 2);
    zet({ ...delen, [k]: cijfers });
    // Door naar het volgende vak zodra dit vak vol is (of niet meer anders kan: dag 4 tot 9, maand 2 tot 9).
    const vol = k === "j" ? false : cijfers.length === 2 || (k === "d" ? Number(cijfers) > 3 : Number(cijfers) > 1);
    if (vol) (k === "d" ? refs.m : refs.j).current?.select();
  };

  const toets = (k: keyof Delen) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !delen[k] && k !== "d") { e.preventDefault(); (k === "j" ? refs.m : refs.d).current?.focus(); }
    if ((e.key === "-" || e.key === "/" || e.key === ".") && k !== "j") { e.preventDefault(); (k === "d" ? refs.m : refs.j).current?.select(); }
  };

  const vak = (k: keyof Delen, naam: string, plaats: string, breed: string) => (
    <input ref={refs[k]} id={`${id}-${k}`} aria-label={naam} inputMode="numeric" autoComplete="off" placeholder={plaats} value={delen[k]}
      onChange={(e) => typ(k, e.target.value)} onKeyDown={toets(k)} onFocus={(e) => e.target.select()}
      onPaste={(e) => { const hele = leesDatum(e.clipboardData.getData("text")); if (hele) { e.preventDefault(); zet(hele); } }}
      maxLength={10} className={breed} />
  );

  return (
    <fieldset className={`m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0 ${className}`} aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="mb-2.5 p-0 text-[15px] font-semibold" style={{ color: "var(--ls-inkt)" }}>{label}</legend>
      <div className="ls-datum" onClick={(e) => { if (e.target === e.currentTarget) refs[!delen.d ? "d" : !delen.m ? "m" : "j"].current?.focus(); }}>
        {vak("d", "Dag", "dd", "w-[2.5ch]")}
        <span aria-hidden className="ls-datum-streep">–</span>
        {vak("m", "Maand", "mm", "w-[2.7ch]")}
        <span aria-hidden className="ls-datum-streep">–</span>
        {vak("j", "Jaar", "jjjj", "w-[4.3ch]")}
      </div>
      {hint && <div id={`${id}-hint`} className="text-[14px] leading-[1.5]" style={{ color: "var(--ls-grijs)" }}>{hint}</div>}
    </fieldset>
  );
}
