import type { Session } from "@/lib/companies";
import { duurTekst, paginaDuren, paginaNaam } from "@/lib/klantBezoek";
import { momentLang } from "@/lib/offertes";

/**
 * Alle bezoeken van deze klant, nieuwste eerst, elk open te klappen tot de
 * pagina's op volgorde met hoe lang hij er bleef. Geen JavaScript nodig:
 * details/summary.
 */
export default function Bezoeken({ sessies, open = 0 }: { sessies: Session[]; open?: number }) {
  if (!sessies.length) return null;
  return (
    <ol className="divide-y divide-black/[0.05]">
      {sessies.map((s, i) => {
        const duren = paginaDuren(s);
        const totaal = Date.parse(s.end) - Date.parse(s.start);
        const paden = [...new Set(s.pages.map((p) => p.path))];
        return (
          <li key={`${s.start}-${i}`}>
            <details className="group" open={i < open}>
              <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 text-[13.5px] text-[#1c1a4e] marker:content-none hover:text-[#312e82]">
                <span className="font-semibold">{momentLang(s.start)}</span>
                <span className="text-black/50">
                  {s.pages.length} {s.pages.length === 1 ? "pagina" : "pagina's"}{totaal > 0 ? ` · ${duurTekst(totaal)}` : ""}{s.referrer ? ` · via ${s.referrer}` : ""}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-black/45 group-open:hidden">{paden.slice(0, 4).map(paginaNaam).join(" → ")}{paden.length > 4 ? " → …" : ""}</span>
              </summary>
              <ol className="mb-3 ml-1.5 border-l border-black/10 pl-4">
                {duren.map((p, j) => (
                  <li key={`${p.at}-${j}`} className="relative py-1 text-[13px]">
                    <span className="absolute -left-[21px] top-[11px] h-2 w-2 rounded-full bg-[#312e82]/60" aria-hidden />
                    <span className="font-medium text-[#1c1a4e]">{paginaNaam(p.path)}</span>
                    <span className="text-black/45"> <span className="font-mono text-[11px]">{p.path}</span>{p.duur !== null ? ` · ${duurTekst(p.duur)}` : j === duren.length - 1 ? " · laatste pagina" : ""}</span>
                  </li>
                ))}
              </ol>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
