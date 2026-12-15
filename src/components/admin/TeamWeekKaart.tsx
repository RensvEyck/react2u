import Link from "next/link";
import { LuArrowRight, LuCalendarCheck, LuCheck } from "react-icons/lu";
import { kwartaalSleutel, kwartaalVanWeek, sluitOp, weekBereikDag, type Kwartaal } from "@/lib/weekevaluatie";
import { weekBereik, weekNummer } from "@/lib/uren";
import type { TeamPersoon, TeamWeek } from "@/lib/weekevaluatieDb";

/**
 * Wie de weekevaluatie invulde (Rens, 15 dec 2026: "superadmin moeten het
 * makkelijker kunnen inzien"): op het dashboard van wie het kwartaaloverzicht
 * mag zien, per open week wie invulde en wie nog niet. Vorige week eerst: dat
 * is de week waar je naar vraagt, en hij is nog tot en met zondag te
 * wijzigen. Elke naam springt naar de collega in het kwartaaloverzicht.
 */

const KORT = new Intl.DateTimeFormat("nl-NL", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });
const LANG = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });

const naarCollega = (k: Kwartaal, userId: string) => `/admin/weekevaluatie/team?kwartaal=${kwartaalSleutel(k)}#collega-${userId}`;

/** Vrijdag, zaterdag of zondag: de herinnering van deze week is dan al verstuurd. */
const naVrijdag = (vandaag: string) => {
  const dag = new Date(`${vandaag}T00:00:00Z`).getUTCDay();
  return dag === 0 || dag >= 5;
};

export default function TeamWeekKaart({ weken, vandaag }: { weken: TeamWeek[]; vandaag: string }) {
  return (
    <section className="acard overflow-hidden" id="weekevaluatie-team" aria-labelledby="weekevaluatie-team-kop">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-6 py-4">
        <h2 id="weekevaluatie-team-kop" className="flex items-center gap-2 font-heading text-[16px] font-bold text-[#312e82]">
          <LuCalendarCheck className="text-[16px] text-black/35" /> Weekevaluaties van het team
        </h2>
        <Link href="/admin/weekevaluatie/team" className="flex items-center gap-1 text-[13px] font-semibold text-[#e75387] hover:underline">
          Kwartaaloverzicht <LuArrowRight className="text-[13px]" />
        </Link>
      </div>
      <div className="divide-y divide-black/[0.05]">
        {weken.map((w, i) => (
          <WeekRij key={w.week} w={w} vorige={i === 0} vandaag={vandaag} />
        ))}
      </div>
    </section>
  );
}

function WeekRij({ w, vorige, vandaag }: { w: TeamWeek; vorige: boolean; vandaag: string }) {
  const k = kwartaalVanWeek(w.week);
  const n = w.ingevuld.length;
  const totaal = n + w.nogNiet.length;
  const compleet = totaal > 0 && w.nogNiet.length === 0;
  // Deze week vóór vrijdag: wie nog niet invulde is niet te laat, dus geen rij namen.
  const wachten = !vorige && n === 0 && !naVrijdag(vandaag);
  const nr = weekNummer(w.week).week;
  return (
    <div className="grid gap-x-6 gap-y-3 px-6 py-4 sm:grid-cols-[minmax(170px,210px)_1fr]" data-week={w.week}>
      <div>
        <p className="text-[11.5px] font-bold uppercase tracking-[0.07em] text-black/35">{vorige ? "Vorige week" : "Deze week"}</p>
        <p className="text-[14.5px] font-semibold text-[#1c1a4e]">Week {nr} <span className="font-normal text-black/45">· {weekBereik(w.week)}</span></p>
        <div className="mt-1.5 flex items-center gap-2.5">
          <span className={`text-[13px] font-semibold tabular-nums ${compleet ? "text-[#0e9f8a]" : "text-black/60"}`}>{n} van {totaal}</span>
          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-black/[0.06]" aria-hidden>
            <span className={`block h-full rounded-full ${compleet ? "bg-[#0e9f8a]" : "bg-[#312e82]/70"}`} style={{ width: `${totaal ? (n / totaal) * 100 : 0}%` }} />
          </span>
        </div>
      </div>
      <div className="min-w-0 self-center">
        {totaal === 0 ? (
          <p className="text-[13.5px] text-black/45">Niemand hoefde deze week in te vullen.</p>
        ) : wachten ? (
          <p className="text-[13.5px] text-black/45">Nog niemand. De herinnering gaat vrijdagmiddag uit.</p>
        ) : (
          <>
            <ul className="flex flex-wrap gap-1.5" aria-label={`Week ${nr}`}>
              {w.ingevuld.map((p) => <Naam key={p.user_id} p={p} k={k} />)}
              {w.nogNiet.map((p) => <Naam key={p.user_id} p={p} k={k} />)}
            </ul>
            {w.nogNiet.length > 0 && (
              <p className="mt-2 text-[12.5px] text-black/40">
                {vorige
                  ? `Wie nog niet invulde, kan dat tot en met zondag ${weekBereikDag(sluitOp(w.week))}.`
                  : "Wie nog niet invulde, heeft er de rest van deze week en volgende week voor."}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Naam({ p, k }: { p: TeamPersoon; k: Kwartaal }) {
  const ingevuld = p.op !== null;
  return (
    <li>
      <Link
        href={naarCollega(k, p.user_id)}
        title={ingevuld ? `Ingevuld op ${LANG.format(new Date(p.op!))}` : "Nog niet ingevuld"}
        className={`apill gap-1.5 transition hover:ring-1 ${ingevuld ? "bg-[#e6f7f4] text-[#0b7f6f] hover:ring-[#0e9f8a]/40" : "bg-black/[0.045] text-black/50 hover:ring-black/15"}`}
      >
        {ingevuld ? <LuCheck className="text-[12px]" aria-hidden /> : <span className="h-[7px] w-[7px] rounded-full border border-current opacity-70" aria-hidden />}
        <span className="font-semibold">{p.naam}</span>
        {ingevuld ? <span className="font-normal opacity-70"><span className="sr-only">ingevuld op </span>{KORT.format(new Date(p.op!))}</span> : <span className="sr-only">, nog niet ingevuld</span>}
      </Link>
    </li>
  );
}
