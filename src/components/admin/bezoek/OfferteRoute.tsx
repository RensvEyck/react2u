import Link from "next/link";
import type { ComponentType } from "react";
import {
  LuBell, LuCheck, LuEye, LuFilePenLine, LuFileText, LuGlobe, LuListChecks, LuMail, LuMousePointerClick, LuPhone, LuSend, LuX,
} from "react-icons/lu";
import { duurTekst, type Route, type Stap, type StapSoort } from "@/lib/klantBezoek";
import { datumLang, momentLang } from "@/lib/offertes";

/**
 * De route naar de offerte, als één verticale lijn met drie fasen: wat de
 * klant op de site deed (met hoe lang hij op elke pagina bleef), de aanvraag,
 * en de offerte van opstellen tot handtekening, met wat de klant tussendoor
 * nog bekeek. Links van de lijn wie de stap zette: de klant (roze) of wij
 * (indigo). Tussen twee stappen staat hoe lang het duurde.
 */

const ICOON: Record<StapSoort, ComponentType<{ className?: string }>> = {
  binnenkomst: LuGlobe, pagina: LuFileText, klik: LuPhone, aanvraag: LuSend, sessie: LuMousePointerClick,
  aangemaakt: LuFilePenLine, verstuurd: LuMail, herinnering: LuBell, bekeken: LuEye, gekozen: LuListChecks, getekend: LuCheck, afgewezen: LuX,
};

const FASE: Record<StapSoort, "site" | "aanvraag" | "offerte"> = {
  binnenkomst: "site", pagina: "site", klik: "site", aanvraag: "aanvraag", sessie: "offerte",
  aangemaakt: "offerte", verstuurd: "offerte", herinnering: "offerte", bekeken: "offerte", gekozen: "offerte", getekend: "offerte", afgewezen: "offerte",
};

const FASE_LABEL = { site: "Op de site", aanvraag: "De aanvraag", offerte: "De offerte" } as const;

function kleur(s: Stap): string {
  if (s.soort === "getekend") return "bg-[#e6f7f4] text-[#0e9f8a] ring-[#0e9f8a]/30";
  if (s.soort === "afgewezen") return "bg-[#fdeef4] text-[#e0356b] ring-[#e0356b]/30";
  if (s.soort === "aanvraag") return "bg-[#e75387] text-white ring-[#e75387]/30";
  if (s.door === "wij") return "bg-[#eef0ff] text-[#312e82] ring-[#312e82]/20";
  return "bg-white text-[#e0356b] ring-[#e75387]/40";
}

function Chip({ label, waarde, accent }: { label: string; waarde: string; accent?: boolean }) {
  return (
    <span className={`inline-flex items-baseline gap-1.5 rounded-full px-2.5 py-1 text-[12px] ${accent ? "bg-[#e6f7f4] text-[#0a7a4b]" : "bg-black/[0.04] text-black/60"}`}>
      <span className="text-black/45">{label}</span>
      <strong className={`font-semibold ${accent ? "" : "text-[#1c1a4e]"}`}>{waarde}</strong>
    </span>
  );
}

export default function OfferteRoute({ route }: { route: Route }) {
  const { offerte: o, samenvatting: sv, stappen } = route;
  const uitkomst = sv.uitkomst?.soort === "getekend" ? "getekend" : sv.uitkomst?.soort === "afgewezen" ? "afgewezen" : o ? (o.status === "verstuurd" ? (o.bekeken_at ? "bekeken, nog niet getekend" : "verstuurd, nog niet geopend") : o.status) : "nog geen offerte";
  return (
    <article className="acard p-4 sm:p-5" data-route={o?.id || "aanvraag"}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-[16px] font-bold text-[#312e82]">
            {o ? (
              <Link href={`/admin/offertes/${o.id}`} className="hover:underline">Offerte {o.nummer}</Link>
            ) : "Aanvraag zonder offerte"}
            <span className={`ml-2 inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${sv.uitkomst?.soort === "getekend" ? "bg-[#e6f7f4] text-[#0a7a4b]" : sv.uitkomst?.soort === "afgewezen" ? "bg-[#fdeef4] text-[#e0356b]" : "bg-black/[0.05] text-black/55"}`}>{uitkomst}</span>
          </h3>
          <p className="mt-0.5 text-[12.5px] text-black/45">
            {sv.eersteBezoek ? `Begon ${datumLang(sv.eersteBezoek)}` : "Geen bezoek gevonden"}
            {sv.uitkomst ? ` · ${sv.uitkomst.soort} ${datumLang(sv.uitkomst.moment)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sv.doorlooptijd && <Chip label={sv.uitkomst ? "doorlooptijd" : "loopt al"} waarde={sv.doorlooptijd} accent={sv.uitkomst?.soort === "getekend"} />}
          {sv.paginasVoorAanvraag > 0 && <Chip label="pagina's vóór de aanvraag" waarde={String(sv.paginasVoorAanvraag)} />}
          {o?.aantal_bekeken ? <Chip label="offerte geopend" waarde={`${o.aantal_bekeken}×`} /> : null}
        </div>
      </header>

      {stappen.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-black/10 px-4 py-4 text-center text-[13px] text-black/45">Geen stappen bekend.</p>
      ) : (
        <ol className="mt-4" aria-label="Stappen van bezoek tot offerte">
          {stappen.map((s, i) => {
            const Icoon = ICOON[s.soort];
            const fase = FASE[s.soort];
            const nieuweFase = i === 0 || FASE[stappen[i - 1].soort] !== fase;
            const laatste = i === stappen.length - 1;
            return (
              <li key={s.key} className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-x-3" data-stap={s.soort}>
                {!laatste && <span className="absolute left-[13px] top-7 h-[calc(100%-28px)] w-px bg-black/10" aria-hidden />}
                <span className={`relative z-10 mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-[13px] ring-1 ${kleur(s)}`} aria-hidden>
                  {s.soort === "klik" && s.titel.includes("mail") ? <LuMail /> : <Icoon />}
                </span>
                <div className={`min-w-0 ${laatste ? "pb-1" : "pb-4"}`}>
                  {nieuweFase && <p className="mb-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-black/35">{FASE_LABEL[fase]}</p>}
                  {s.na && <p className="mb-1 text-[11.5px] text-black/40">{s.na}</p>}
                  <p className="text-[13.5px] leading-snug text-[#1c1a4e]">
                    <span className={s.soort === "pagina" ? "font-medium" : "font-semibold"}>{s.titel}</span>
                    {s.detail && <span className="text-black/55"> · {s.detail}</span>}
                    {(s.soort === "pagina" || s.soort === "binnenkomst") && s.duur !== null ? (
                      <span className="text-black/45"> · bleef {duurTekst(s.duur)}</span>
                    ) : null}
                  </p>
                  <p className="text-[12px] text-black/40">
                    {momentLang(s.moment)}
                    {s.path && s.soort !== "sessie" ? <> · <span className="font-mono text-[11px]">{s.path}</span></> : null}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
}
