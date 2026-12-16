"use client";
import { useOptimistic, useState, useTransition } from "react";
import { LuArrowRight, LuCheck } from "react-icons/lu";
import type { ZetUitkomst } from "@/app/admin/overlegActions";

/**
 * Een ingebracht punt doorzetten naar het volgende overleg (0076; het team, 16 dec 2026:
 * "onderwerpen die we over 2 weken nog een keer willen bespreken doorzetten"). Zet meteen
 * om en draait terug met een melding als de database nee zegt. Zonder doorzetten blijft
 * een punt bij het overleg waar het besproken is.
 */
export default function DoorzetKnop({ aan, zet, titel }: { aan: boolean; zet: (aan: boolean) => Promise<ZetUitkomst>; titel: string }) {
  const [door, setDoor] = useOptimistic(aan);
  const [bezig, start] = useTransition();
  const [fout, setFout] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1" data-doorzetten={door ? "ja" : "nee"}>
      <button
        type="button"
        aria-pressed={door}
        aria-busy={bezig}
        aria-label={door ? `${titel}: gaat door naar het volgende overleg (klik om terug te draaien)` : `${titel} doorzetten naar het volgende overleg`}
        onClick={() =>
          start(async () => {
            setFout(null);
            setDoor(!door);
            const uit = await zet(!door);
            if (!uit.ok) setFout(uit.fout);
          })
        }
        className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#e75387]/25 ${
          door ? "border-[#312e82] bg-[#312e82] text-white hover:bg-[#28256e]" : "border-black/[0.12] bg-white text-[#312e82] hover:border-[#312e82]"
        }`}
      >
        {door ? <LuCheck aria-hidden strokeWidth={3} /> : <LuArrowRight aria-hidden />}
        {door ? "Gaat door naar volgend overleg" : "Doorzetten"}
      </button>
      {fout && <span role="alert" className="text-[12px] font-medium text-[#b42318]">{fout}</span>}
    </span>
  );
}
