import Link from "next/link";
import { LuSend, LuActivity, LuChartColumn, LuList, LuDatabase } from "react-icons/lu";
import { FASES, naamUitEmail } from "@/lib/acquisitie";

/** De tabs bovenaan elk scherm van koude acquisitie. */
export function AcquisitieKop({ actief, titel, uitleg, rechts }: { actief: "bord" | "activiteit" | "cijfers" | "lijsten"; titel: string; uitleg?: string; rechts?: React.ReactNode }) {
  const tabs = [
    { key: "bord", label: "Pipeline", href: "/admin/acquisitie", icon: LuSend },
    { key: "activiteit", label: "Activiteit", href: "/admin/acquisitie/activiteit", icon: LuActivity },
    { key: "cijfers", label: "Cijfers", href: "/admin/acquisitie/cijfers", icon: LuChartColumn },
    { key: "lijsten", label: "Lijsten", href: "/admin/acquisitie/lijsten", icon: LuList },
  ] as const;
  return (
    <div className="mb-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-black/40">Koude acquisitie · Sellbird</p>
          <h1 className="font-heading text-[26px] font-bold text-[#312e82]">{titel}</h1>
          {uitleg && <p className="mt-1 max-w-2xl text-[14px] text-black/55">{uitleg}</p>}
        </div>
        {rechts}
      </div>
      <nav className="flex flex-wrap gap-1.5" aria-label="Koude acquisitie">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={actief === t.key ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[13.5px] font-semibold ${actief === t.key ? "bg-[#312e82] text-white" : "bg-black/[0.04] text-black/60 hover:bg-black/[0.07]"}`}
          >
            <t.icon className="text-[14px]" /> {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Melding als migratie 0068 nog niet gedraaid is. */
export function NogNietAan() {
  return (
    <div className="acard flex items-start gap-4 p-6">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef0ff] text-[18px] text-[#312e82]"><LuDatabase /></span>
      <p className="text-[14px] text-black/55">
        Koude acquisitie staat nog niet aan: voer{" "}
        <code className="rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[13px]">supabase/migrations/0068_koude_acquisitie.sql</code> eerst uit in Supabase.
      </p>
    </div>
  );
}

export function FasePil({ fase }: { fase: string }) {
  const f = FASES.find((x) => x.key === fase);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.05] px-2 py-0.5 text-[12px] font-semibold text-black/65">
      <span className="h-2 w-2 rounded-full" style={{ background: f?.kleur ?? "#999" }} />
      {f?.label ?? fase}
    </span>
  );
}

/** Initialen of naam van de eigenaar, uit zijn mailadres. */
export function EigenaarPil({ email, groot }: { email: string | null; groot?: boolean }) {
  if (!email) return null;
  const naam = naamUitEmail(email);
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#312e82] font-bold text-white ${groot ? "h-8 w-8 text-[12px]" : "h-6 w-6 text-[10.5px]"}`}
      title={email}
      aria-label={`Eigenaar ${email}`}
    >
      {naam.slice(0, 2).toUpperCase()}
    </span>
  );
}

/** "3 uur geleden", "gisteren", "12 dec." in Nederlandse tijd. */
export function wanneer(iso: string, nu = new Date()): string {
  const d = new Date(iso);
  const min = Math.round((nu.getTime() - d.getTime()) / 60000);
  if (min < 1) return "zojuist";
  if (min < 60) return `${min} min geleden`;
  if (min < 24 * 60) return `${Math.round(min / 60)} uur geleden`;
  const dag = (x: Date) => x.toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
  const gisteren = new Date(nu.getTime() - 86_400_000);
  if (dag(d) === dag(gisteren)) return "gisteren";
  return d.toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "Europe/Amsterdam" });
}

export function tijdstip(iso: string): string {
  return new Date(iso).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });
}
