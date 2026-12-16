import { LuArrowRightLeft, LuMessageCircleQuestion, LuScale, LuShieldAlert, LuSignpost } from "react-icons/lu";
import type { LosseSite, SiteIcoon } from "@/lib/losseSites";

const ICONEN: Record<SiteIcoon, typeof LuScale> = {
  schild: LuShieldAlert,
  wegwijzer: LuSignpost,
  vraag: LuMessageCircleQuestion,
  weegschaal: LuScale,
  overstap: LuArrowRightLeft,
};

/** Het teken van een site: een afgerond vlak in de kleur van de site met zijn icoon. */
export function Teken({ site, maat = 40 }: { site: LosseSite; maat?: number }) {
  const Icoon = ICONEN[site.icoon];
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-[32%]" style={{ width: maat, height: maat, background: site.kleur }}>
      <Icoon size={Math.round(maat * 0.52)} color="#ffffff" strokeWidth={2.2} />
    </span>
  );
}

/**
 * Het woordmerk, in Outfit zoals het logo van React2u: "loonsanctie" in
 * indigo, "check" in de kleur van de site, ".nl" gedempt. Zo is de naam het
 * merk, en blijft hij uitspreekbaar.
 */
export function Woordmerk({ site, groot = false, licht = false }: { site: LosseSite; groot?: boolean; licht?: boolean }) {
  const [eerste, tweede] = site.woord;
  return (
    <span className={`ls-kop inline-flex items-center gap-2.5 tracking-[-0.01em] ${groot ? "text-[23px]" : "text-[18.5px] sm:text-[20px] md:text-[21px]"}`}>
      <Teken site={site} maat={groot ? 40 : 34} />
      <span className="leading-none">
        <span style={{ color: licht ? "#ffffff" : "var(--ls-inkt)" }}>{eerste}</span>
        <span style={{ color: licht ? "#ffffff" : site.kleur }}>{tweede}</span>
        <span className="font-medium" style={{ color: licht ? "rgba(255,255,255,.7)" : "var(--ls-grijs)" }}>.nl</span>
      </span>
    </span>
  );
}
