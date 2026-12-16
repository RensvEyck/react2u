"use client";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LuCheck, LuPlus } from "react-icons/lu";
import type { ZetUitkomst } from "@/app/admin/overlegActions";

type Persoon = { user_id: string; naam: string };

/**
 * Wie er bij het overleg is, met één klik bij de check-in (0076; het team, 16 dec 2026:
 * "Bij check in krijg ik alleen mijn eigen naam te zien, ik kan dus niks bij Robin, Nadja
 * en Danique invullen"). Vooraan de casemanagers en wie er al is; de andere collega's met
 * het recht overleg achter "Andere collega's". Wie erbij komt, krijgt meteen een veld.
 */
export default function AanwezigKiezer({
  vooraan, anderen, aanwezig, notulist, metCheckin, zet,
}: {
  vooraan: Persoon[];
  anderen: Persoon[];
  aanwezig: string[];
  notulist: string | null;
  /** Wie al een check-in heeft: eraf halen vraagt dan eerst of dat de bedoeling is. */
  metCheckin: string[];
  zet: (userId: string, aanwezig: boolean) => Promise<ZetUitkomst>;
}) {
  const router = useRouter();
  const [ids, wijzig] = useOptimistic(aanwezig, (nu: string[], z: { id: string; aan: boolean }) => (z.aan ? [...new Set([...nu, z.id])] : nu.filter((x) => x !== z.id)));
  const [bezig, start] = useTransition();
  const [fout, setFout] = useState<string | null>(null);

  const klik = (p: Persoon) => {
    const aan = !ids.includes(p.user_id);
    if (!aan && p.user_id === notulist) {
      setFout("De notulist is er altijd bij.");
      return;
    }
    if (!aan && metCheckin.includes(p.user_id) && !window.confirm(`${p.naam} van de aanwezigen halen? De check-in van ${p.naam} gaat dan ook weg.`)) return;
    start(async () => {
      setFout(null);
      wijzig({ id: p.user_id, aan });
      const uit = await zet(p.user_id, aan);
      if (!uit.ok) setFout(uit.fout);
      router.refresh();
    });
  };

  const chip = (p: Persoon) => {
    const aan = ids.includes(p.user_id);
    return (
      <button
        key={p.user_id}
        type="button"
        aria-pressed={aan}
        data-aanwezig={p.naam}
        onClick={() => klik(p)}
        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#e75387]/25 ${
          aan ? "border-[#312e82] bg-[#312e82] text-white" : "border-dashed border-black/[0.18] bg-white text-black/55 hover:border-[#312e82] hover:text-[#312e82]"
        }`}
      >
        {aan ? <LuCheck aria-hidden strokeWidth={3} className="text-[13px]" /> : <LuPlus aria-hidden className="text-[13px]" />}
        {p.naam}
        {p.user_id === notulist && <span className="font-normal opacity-70">· notulist</span>}
      </button>
    );
  };
  // Wie er al is, staat altijd vooraan, ook als die niet bij de casemanagers hoort.
  const extraVooraan = anderen.filter((p) => ids.includes(p.user_id));
  const nogAnderen = anderen.filter((p) => !ids.includes(p.user_id));

  return (
    <div className="mb-3 rounded-[12px] bg-[#f6f5fb] px-3.5 py-3" id="aanwezig-kiezer" aria-busy={bezig}>
      <p className="mb-2 text-[12.5px] font-semibold text-black/55">Wie is er bij? <span className="font-normal text-black/40">Klik een naam aan; dan staat er een veld voor de check-in.</span></p>
      <div className="flex flex-wrap gap-2">
        {[...vooraan, ...extraVooraan].map(chip)}
      </div>
      {nogAnderen.length > 0 && (
        <details className="group/anderen mt-2">
          <summary className="cursor-pointer list-none text-[12.5px] font-semibold text-black/45 hover:text-[#312e82] [&::-webkit-details-marker]:hidden">
            <span className="group-open/anderen:hidden">Andere collega&apos;s ({nogAnderen.length})</span><span className="hidden group-open/anderen:inline">Andere collega&apos;s</span>
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">{nogAnderen.map(chip)}</div>
        </details>
      )}
      {fout && <p role="alert" className="mt-2 text-[12.5px] font-medium text-[#b42318]">{fout}</p>}
    </div>
  );
}
