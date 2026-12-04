"use client";
import { useEffect, useRef, useState } from "react";
import { LuCheck, LuLoaderCircle, LuTriangleAlert } from "react-icons/lu";
import type { ZetUitkomst } from "@/app/admin/overlegActions";
import { bewaardOm } from "@/lib/overleg";

/**
 * Een veld van de notulen dat zichzelf bewaart (0065): anderhalve seconde na
 * de laatste toetsaanslag, en zodra je het veld verlaat, zonder de pagina te
 * verversen; het overleg gaat gewoon door. In de hoek staat of het bewaard is.
 * Het veld houdt zijn naam, zodat de knop Notulen bewaren alles nog eens in
 * één keer bewaart en het formulier zonder JavaScript gewoon werkt.
 */
type Stand = { soort: "stil" } | { soort: "bezig" } | { soort: "bewaard"; wanneer: string } | { soort: "fout"; tekst: string };

export default function NotulenVeld({
  naam, bewaar, defaultValue, className, ...rest
}: {
  naam: string;
  /** De server action, al gebonden aan het overleg: (naam van het veld, de tekst). */
  bewaar: (naam: string, waarde: string) => Promise<ZetUitkomst>;
  defaultValue?: string | null;
} & Omit<React.ComponentProps<"textarea">, "name" | "defaultValue" | "onBlur" | "onChange">) {
  const [stand, setStand] = useState<Stand>({ soort: "stil" });
  const laatst = useRef((defaultValue ?? "").trim());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beurt = useRef(0);
  const onbewaard = useRef(false);

  const opslaan = async (waarde: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const tekst = waarde.trim();
    if (tekst === laatst.current) {
      onbewaard.current = false;
      return;
    }
    const mijn = ++beurt.current;
    setStand({ soort: "bezig" });
    const uit = await bewaar(naam, waarde);
    // Er is intussen al een nieuwere opslag onderweg: die zegt het laatste woord.
    if (mijn !== beurt.current) return;
    if (uit.ok) {
      laatst.current = tekst;
      onbewaard.current = false;
      setStand({ soort: "bewaard", wanneer: bewaardOm() });
    } else {
      setStand({ soort: "fout", tekst: uit.fout });
    }
  };
  const later = (waarde: string) => {
    onbewaard.current = waarde.trim() !== laatst.current;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void opslaan(waarde), 1500);
  };

  useEffect(() => {
    // Weg van de pagina terwijl er nog iets te bewaren staat: even waarschuwen.
    const weg = (e: BeforeUnloadEvent) => {
      if (onbewaard.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", weg);
    return () => {
      window.removeEventListener("beforeunload", weg);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <div className="relative" data-notulen-veld={naam} data-stand={stand.soort}>
      <textarea
        name={naam}
        defaultValue={defaultValue ?? ""}
        onChange={(e) => later(e.currentTarget.value)}
        onBlur={(e) => void opslaan(e.currentTarget.value)}
        className={className}
        {...rest}
      />
      {stand.soort !== "stil" && (
        <p
          role={stand.soort === "fout" ? "alert" : "status"}
          className={`pointer-events-none absolute right-2 top-1.5 inline-flex max-w-[calc(100%-16px)] items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            stand.soort === "fout" ? "bg-[#fdecec] text-[#b42318]" : stand.soort === "bewaard" ? "bg-[#e3f6ed] text-[#0a7a4b]" : "bg-black/[0.05] text-black/50"
          }`}
        >
          {stand.soort === "bezig" && <><LuLoaderCircle className="animate-spin" aria-hidden /> Bewaren…</>}
          {stand.soort === "bewaard" && <><LuCheck aria-hidden /> {stand.wanneer}</>}
          {stand.soort === "fout" && <><LuTriangleAlert className="shrink-0" aria-hidden /> <span className="truncate">{stand.tekst}</span></>}
        </p>
      )}
    </div>
  );
}
