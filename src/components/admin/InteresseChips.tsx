import type { ComponentType } from "react";
import { LuArrowRightLeft, LuEuro, LuMessageSquareText } from "react-icons/lu";
import type { InteresseKey, InteresseSignaal } from "@/lib/interesse";
import { datumLang } from "@/lib/offertes";

/**
 * De interesse van een lead als chips: welke sleutelpagina's hij bekeek
 * (lib/interesse.ts). Dezelfde chips op het bord, in het zijpaneel, in de
 * bellijst, in het Postvak IN en op Bezoek → Klanten; de tooltip zegt hoe
 * vaak en wanneer voor het laatst. Een gewone component zonder hooks, dus
 * bruikbaar in server- én clientcomponenten.
 */
export const INTERESSE_ICOON: Record<InteresseKey, ComponentType<{ className?: string }>> = {
  contact: LuMessageSquareText,
  prijzen: LuEuro,
  overstappen: LuArrowRightLeft,
};

export const INTERESSE_KLEUR: Record<InteresseKey, string> = {
  contact: "bg-[#eef0ff] text-[#312e82]",
  prijzen: "bg-[#fff4e5] text-[#b86e00]",
  overstappen: "bg-[#e6f7f4] text-[#0a7a4b]",
};

export function interesseTitel(s: InteresseSignaal): string {
  const keer = s.aantal === 1 ? "één keer bekeken" : `${s.aantal}× bekeken`;
  return `${s.label}: ${keer}, ${s.aantal === 1 ? "op" : "laatst"} ${datumLang(s.laatste)} · ${s.paden.join(", ")}`;
}

export default function InteresseChips({ signalen, maat = "m", className = "" }: { signalen: InteresseSignaal[]; maat?: "s" | "m"; className?: string }) {
  if (!signalen.length) return null;
  const klein = maat === "s";
  return (
    <ul className={`flex flex-wrap items-center gap-1 ${className}`} aria-label="Interesse: bekeken sleutelpagina's">
      {signalen.map((s) => {
        const Icoon = INTERESSE_ICOON[s.key];
        return (
          <li
            key={s.key}
            data-interesse={s.key}
            title={interesseTitel(s)}
            className={`inline-flex items-center gap-1 rounded-full font-semibold ${INTERESSE_KLEUR[s.key]} ${klein ? "px-1.5 py-px text-[10.5px]" : "px-2 py-0.5 text-[11.5px]"}`}
          >
            <Icoon className={klein ? "text-[10px]" : "text-[11px]"} />
            {s.label}
            {s.aantal > 1 && <span className="opacity-70 tabular-nums">{s.aantal}×</span>}
          </li>
        );
      })}
    </ul>
  );
}
