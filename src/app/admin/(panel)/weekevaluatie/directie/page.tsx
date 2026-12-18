import Link from "next/link";
import {
  LuArrowLeft, LuBriefcaseBusiness, LuChevronLeft, LuChevronRight, LuCircleCheck, LuCircleDashed, LuInfo, LuTrendingDown, LuTrendingUp,
  LuTriangleAlert, LuUserCog,
} from "react-icons/lu";
import { requirePerm } from "@/lib/admin";
import { datumOver } from "@/lib/offertes";
import { plusWeken } from "@/lib/uren";
import {
  cijferTekst, DIRECTIE_ROLLEN, keuzeLabel, kwartaalLabel, kwartaalSleutel, kwartaalVanDatum, leesKwartaal, maandKort, openWeken, plusKwartalen,
  schalenVoor, trend, trendTekst, vraag, VRAGENSET_LABEL, weekKort, weekTitel, wekenInKwartaal, zelfdeKwartaal,
  type Antwoorden, type DirectieRol, type Keuze, type Kwartaal, type Tekstvraag,
} from "@/lib/weekevaluatie";
import type { Tafelpunt, VertrouwenPunt } from "@/lib/weekevaluatieDirectie";
import { haalDirectie, type Collega } from "@/lib/weekevaluatieDb";
import { weekevaluatieRollenOpslaan } from "@/app/admin/weekevaluatieActions";
import { MigratieNodig } from "@/components/admin/Kerncijfer";
import { KLEUR, Staven } from "@/components/admin/Grafiek";

/**
 * De directie in de weekevaluatie (0077, recht `omzet`): de algemeen en de
 * commercieel directeur naast elkaar, als de agenda van het overleg met de
 * bestuurder. Bovenaan wat er op tafel hoort (lib/weekevaluatieDirectie.ts,
 * `opTafel`), dan de laatste week naast elkaar, de twee spiegels (het team
 * volgens de algemeen directeur naast het team zelf, het vertrouwen in de
 * pijplijn naast wat er tekende), het logboek met besluiten en gesprekken,
 * de markt, de maandstellingen en de terugblik. Onderaan wie welke rol heeft.
 * ?kwartaal=2026-Q4 kiest het kwartaal.
 */

const ROL_KORT: Record<DirectieRol, string> = { algemeen_directeur: "Algemeen", commercieel_directeur: "Commercieel" };

export default async function Directie({ searchParams }: { searchParams: Promise<{ kwartaal?: string }> }) {
  const { sb } = await requirePerm("omzet");
  const vandaag = datumOver(0);
  const nu = kwartaalVanDatum(vandaag);
  const k = leesKwartaal((await searchParams).kwartaal) ?? nu;
  const d = await haalDirectie(sb, k, vandaag);
  const scherm = kwartaalSleutel(k);

  if (!d) {
    return (
      <div className="space-y-6">
        <Kop k={k} nu={nu} />
        <MigratieNodig bestand="0044_weekevaluatie.sql" wat="De directiepagina heeft de weekevaluaties nodig." />
      </div>
    );
  }
  if (!d.o.rollenAan) {
    return (
      <div className="space-y-6">
        <Kop k={k} nu={nu} />
        <MigratieNodig bestand="0077_weekevaluatie_directie.sql" wat="Wie de algemeen en wie de commercieel directeur is, staat in een nieuwe tabel." />
      </div>
    );
  }

  const { ad, cd } = d;
  if (!ad && !cd) {
    return (
      <div className="space-y-6">
        <Kop k={k} nu={nu} />
        <section className="acard flex flex-col items-center px-8 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef0ff] text-[22px] text-[#312e82]"><LuBriefcaseBusiness /></span>
          <h2 className="mt-4 font-heading text-[20px] font-bold text-[#312e82]">Wie is de directie?</h2>
          <p className="mt-1.5 max-w-[520px] text-[14.5px] text-black/50">
            Kies wie de algemeen en wie de commercieel directeur is. Zij krijgen vanaf de open weken hun eigen vragen: acht cijfers over hun rol en
            het team of de verkoop, met ernaast wat het systeem van de week weet. Hier zie je ze daarna naast elkaar.
          </p>
          <div className="mt-6 w-full max-w-[560px] text-left"><Rollen d={d} scherm={scherm} /></div>
        </section>
      </div>
    );
  }

  const leden = [ad, cd].filter((x): x is Collega => Boolean(x));
  // De week om naast elkaar te zetten: de laatste die iemand van de directie invulde, anders deze week.
  const [vorige, deze] = openWeken(vandaag);
  const ingevuld = (w: string) => leden.some((l) => l.evaluaties.some((e) => e.week === w));
  const wekenNu = d.o.verstreken;
  const week = [...wekenNu].reverse().find(ingevuld) ?? (wekenNu.includes(deze) ? deze : wekenNu.at(-1) ?? deze);

  return (
    <div className="space-y-6">
      <Kop k={k} nu={nu} />

      <OpTafel punten={d.tafel} k={k} />

      <section aria-labelledby="week-kop">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="week-kop" className="font-heading text-[18px] font-bold text-[#312e82]">{weekTitel(week)}</h2>
          <p className="text-[12.5px] text-black/40">{week === deze || week === vorige ? "Nog aan te passen tot en met de zondag erna." : "Gesloten week."} Pijltje: verschil met de week ervoor.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {DIRECTIE_ROLLEN.map((rol) => {
            const c = rol === "algemeen_directeur" ? ad : cd;
            return <LidWeek key={rol} rol={rol} c={c} week={week} />;
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="acard p-6" aria-labelledby="beeld-kop" id="spiegel-team">
          <h2 id="beeld-kop" className="font-heading text-[16px] font-bold text-[#312e82]">Het team, volgens {ad ? voornaam(ad.naam) : "de algemeen directeur"}</h2>
          <p className="mb-4 text-[12.5px] text-black/40">Haar of zijn inschatting naast het gemiddelde weekcijfer dat het team zichzelf gaf, zonder de directie.</p>
          {!ad ? (
            <p className="text-[13.5px] text-black/45">Er is geen algemeen directeur gekozen.</p>
          ) : d.beeld.every((p) => p.beeld === null) ? (
            <p className="text-[13.5px] text-black/45">Nog geen inschatting van het team in {kwartaalLabel(k, true)}.</p>
          ) : (
            <Staven
              titel={`Het team volgens ${ad.naam} naast het team zelf, ${kwartaalLabel(k)}`}
              reeksen={[
                { key: "beeld", label: `Inschatting ${voornaam(ad.naam)}`, kleur: KLEUR.violet },
                { key: "team", label: "Het team zelf", kleur: KLEUR.aqua },
              ]}
              punten={d.beeld.map((p) => ({ key: p.week, label: weekKort(p.week).replace("wk ", ""), titel: `${weekTitel(p.week)}${p.n ? ` · ${p.n} van het team vulden in` : ""}`, waarden: { beeld: p.beeld ?? 0, team: p.team ?? 0 } }))}
              gestapeld={false}
              formaat={(n) => cijferTekst(n)}
              minTop={10}
              hoogte={150}
            />
          )}
        </section>

        <section className="acard p-6" aria-labelledby="pijplijn-kop" id="spiegel-pijplijn">
          <h2 id="pijplijn-kop" className="font-heading text-[16px] font-bold text-[#312e82]">Vertrouwen en wat er tekende</h2>
          <p className="mb-4 text-[12.5px] text-black/40">Het vertrouwen van {cd ? voornaam(cd.naam) : "de commercieel directeur"} in de pijplijn per week, met eronder de offertes die die week getekend werden.</p>
          {!cd ? (
            <p className="text-[13.5px] text-black/45">Er is geen commercieel directeur gekozen.</p>
          ) : !d.verkoopAan ? (
            <p className="text-[13.5px] text-black/45">Zonder het recht om offertes te lezen staat hier alleen het vertrouwen.</p>
          ) : d.pijplijn.every((p) => p.vertrouwen === null) ? (
            <p className="text-[13.5px] text-black/45">Nog geen vertrouwen ingevuld in {kwartaalLabel(k, true)}.</p>
          ) : (
            <Vertrouwen punten={d.pijplijn} naam={cd.naam} />
          )}
        </section>
      </div>

      <Logboek d={d} />

      {cd && (d.markt.themas.length > 0 || d.markt.zinnen.length > 0) && (
        <section className="acard p-6" aria-labelledby="markt-kop">
          <h2 id="markt-kop" className="font-heading text-[16px] font-bold text-[#312e82]">Uit de markt</h2>
          <p className="mb-4 text-[12.5px] text-black/40">Wat {voornaam(cd.naam)} hoorde in {kwartaalLabel(k, true)}: hoe vaak elk thema terugkwam, en de zinnen erbij. De basis voor aanbod en prijzen.</p>
          <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Telling lijst={d.markt.themas} leeg="Geen thema's gekozen." />
            <ul className="space-y-2 text-[13.5px] leading-relaxed text-black/65">
              {d.markt.zinnen.slice(0, 6).map((z) => <li key={z.week} className="whitespace-pre-line"><span className="text-black/40">{weekKort(z.week)}:</span> {z.tekst}</li>)}
            </ul>
          </div>
        </section>
      )}

      <Maanden d={d} />

      <Terugblik d={d} k={k} />

      <section className="acard p-6" aria-labelledby="rollen-kop" id="rollen">
        <h2 id="rollen-kop" className="flex items-center gap-2 font-heading text-[16px] font-bold text-[#312e82]"><LuUserCog /> Wie is wie</h2>
        <p className="mb-4 text-[12.5px] text-black/40">Wie een rol heeft, krijgt vanaf de open weken de vragen van die rol. Ingevulde weken blijven zoals ze zijn.</p>
        <Rollen d={d} scherm={scherm} />
      </section>

      <p className="text-[12.5px] text-black/40">
        Wat de directeuren hier schrijven is voor het gesprek, nooit voor beoordeling of salaris. Doelen per persoon leg je vast in het{" "}
        <Link href={`/admin/weekevaluatie/team${zelfdeKwartaal(k, nu) ? "" : `?kwartaal=${scherm}`}`} className="font-semibold text-[#312e82] hover:underline">kwartaaloverzicht van het team</Link>.
      </p>
    </div>
  );
}

const voornaam = (naam: string) => naam.split(/\s+/)[0];

function Kop({ k, nu }: { k: Kwartaal; nu: Kwartaal }) {
  const href = (q: Kwartaal) => (zelfdeKwartaal(q, nu) ? "/admin/weekevaluatie/directie" : `/admin/weekevaluatie/directie?kwartaal=${kwartaalSleutel(q)}`);
  const isNu = zelfdeKwartaal(k, nu);
  const toekomst = k.jaar * 4 + k.kwartaal > nu.jaar * 4 + nu.kwartaal;
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <Link href={`/admin/weekevaluatie/team${isNu ? "" : `?kwartaal=${kwartaalSleutel(k)}`}`} className="mb-1 inline-flex items-center gap-1 text-[13px] font-semibold text-black/45 hover:text-[#312e82]">
          <LuArrowLeft className="text-[13px]" /> Weekevaluaties van het team
        </Link>
        <h1 className="font-heading text-[26px] font-bold text-[#312e82]">De directie</h1>
        <p className="text-[14.5px] text-black/50">De algemeen en de commercieel directeur naast elkaar: wat op tafel hoort, hun beeld naast de feiten, en wat ze schreven.</p>
      </div>
      <nav className="flex items-center gap-1" aria-label="Kwartaal">
        <Link href={href(plusKwartalen(k, -1))} className="abtn-ghost !px-2.5 !py-1.5 text-[13px]" aria-label="Vorig kwartaal"><LuChevronLeft /></Link>
        <span className="min-w-[96px] text-center text-[14px] font-semibold text-[#1c1a4e]" aria-current="page">{kwartaalLabel(k)}{isNu ? <span className="block text-[11px] font-medium text-black/40">dit kwartaal</span> : null}</span>
        <Link href={href(plusKwartalen(k, 1))} className={`abtn-ghost !px-2.5 !py-1.5 text-[13px] ${toekomst || isNu ? "pointer-events-none opacity-50" : ""}`} aria-label="Volgend kwartaal" aria-disabled={toekomst || isNu}><LuChevronRight /></Link>
      </nav>
    </div>
  );
}

/* ---------- op tafel ---------- */

const TOON = {
  "let-op": { icoon: LuTriangleAlert, kleur: "text-[#b25e09]", achter: "bg-[#fff4e5]" },
  info: { icoon: LuInfo, kleur: "text-[#312e82]", achter: "bg-[#eef0ff]" },
  goed: { icoon: LuCircleCheck, kleur: "text-[#0a7a4b]", achter: "bg-[#e3f6ed]" },
} as const;

function OpTafel({ punten, k }: { punten: Tafelpunt[]; k: Kwartaal }) {
  const letOp = punten.filter((p) => p.toon === "let-op").length;
  return (
    <section className="acard p-6" aria-labelledby="tafel-kop" id="op-tafel">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="tafel-kop" className="font-heading text-[18px] font-bold text-[#312e82]">Op tafel</h2>
        <p className="text-[12.5px] text-black/40">
          {letOp ? `${letOp} ${letOp === 1 ? "punt vraagt" : "punten vragen"} aandacht in ${kwartaalLabel(k)}` : `Wat opvalt in ${kwartaalLabel(k)}`}, belangrijkste eerst.
        </p>
      </div>
      {punten.length === 0 ? (
        <p className="text-[13.5px] text-black/45">Nog niets om te bespreken: de directie vulde in dit kwartaal nog niets in.</p>
      ) : (
        <ol className="space-y-2.5">
          {punten.map((p, i) => {
            const t = TOON[p.toon];
            const Icoon = t.icoon;
            return (
              <li key={i} className="flex items-start gap-3">
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${t.achter} ${t.kleur} text-[14px]`}><Icoon /></span>
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-[#1c1a4e]">
                    {p.titel}
                    {p.wie && <span className="ml-2 text-[12px] font-medium text-black/40">{ROL_KORT[p.wie]}</span>}
                  </p>
                  <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-black/60">{p.tekst}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/* ---------- de week naast elkaar ---------- */

/** De open vragen die per rol het meest zeggen, in deze volgorde. */
const KERN: Record<DirectieRol, Tekstvraag[]> = {
  algemeen_directeur: ["besluit", "teamsignaal", "nodig"],
  commercieel_directeur: ["deal", "markt", "nodig"],
};

function LidWeek({ rol, c, week }: { rol: DirectieRol; c: Collega | null; week: string }) {
  if (!c) {
    return (
      <article className="acard flex flex-col justify-center px-6 py-8 text-center">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-black/40">{VRAGENSET_LABEL[rol]}</p>
        <p className="mt-1 text-[14px] text-black/45">Nog niemand gekozen. <a href="#rollen" className="font-semibold text-[#312e82] hover:underline">Kies wie</a>.</p>
      </article>
    );
  }
  const per = new Map(c.evaluaties.map((e) => [e.week, e.antwoorden]));
  const a = per.get(week);
  const ervoor = per.get(plusWeken(week, -1));
  const schalen = schalenVoor(rol, "week").filter((s) => s.sleutel !== "cijfer");
  return (
    <article className="acard overflow-hidden" aria-labelledby={`lid-${rol}-kop`} id={`lid-${rol}`}>
      <div className="flex items-center gap-3 border-b border-black/[0.06] px-6 py-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eef0ff] text-[15px] font-bold text-[#312e82]">{c.naam[0]?.toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <h3 id={`lid-${rol}-kop`} className="truncate font-heading text-[17px] font-bold text-[#1c1a4e]">{c.naam}</h3>
          <p className="text-[12.5px] text-black/45">{VRAGENSET_LABEL[rol]}</p>
        </div>
        {a ? (
          <span className="text-right">
            <span className="block font-heading text-[28px] font-bold leading-none tabular-nums text-[#1c1a4e]">{cijferTekst(a.cijfer)}</span>
            <span className="text-[11px] text-black/40">weekcijfer</span>
          </span>
        ) : (
          <span className="apill gap-1 bg-[#fff4e5] text-[#c77700]"><LuCircleDashed className="text-[11px]" /> nog niet ingevuld</span>
        )}
      </div>
      {a ? (
        <div className="space-y-4 px-6 py-5">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3">
            {schalen.map((s) => {
              const t = trend(a[s.sleutel] ?? null, ervoor?.[s.sleutel] ?? null);
              const waarde = a[s.sleutel];
              return (
                <div key={s.sleutel} className="min-w-0">
                  <dt className="text-[12px] leading-snug text-black/45" title={s.label}>{s.kort}</dt>
                  <dd className="flex items-baseline gap-1.5">
                    <span className={`text-[17px] font-bold tabular-nums ${typeof waarde === "number" && waarde <= 4 ? "text-[#b25e09]" : "text-[#1c1a4e]"}`}>{cijferTekst(waarde)}</span>
                    {t !== null && t !== 0 && (
                      <span className={`inline-flex items-center gap-0.5 text-[11.5px] font-semibold tabular-nums ${t > 0 ? "text-[#0a7a4b]" : "text-[#b25e09]"}`}>
                        {t > 0 ? <LuTrendingUp className="text-[11px]" /> : <LuTrendingDown className="text-[11px]" />}{trendTekst(t)}
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <Kern rol={rol} a={a} />
        </div>
      ) : (
        <p className="px-6 py-5 text-[13.5px] text-black/45">{voornaam(c.naam)} vulde {weekKort(week)} nog niet in.</p>
      )}
    </article>
  );
}

function Kern({ rol, a }: { rol: DirectieRol; a: Antwoorden }) {
  const met = KERN[rol].filter((k) => a[k]);
  if (!met.length) return <p className="text-[13px] text-black/40">Alleen cijfers, geen tekst.</p>;
  return (
    <div className="space-y-3">
      {met.map((k) => {
        const v = vraag(k);
        return (
          <div key={k}>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-black/45">{v.kort}</p>
            {v.keuzes && a[v.keuzes]?.length ? <p className="text-[12.5px] text-[#312e82]">{a[v.keuzes]!.map((x) => keuzeLabel(v.keuzes!, x)).join(" · ")}</p> : null}
            <p className="mt-0.5 whitespace-pre-line text-[14px] leading-relaxed text-[#1c1a4e]">{a[k]}</p>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- vertrouwen en wat tekende ---------- */

function Vertrouwen({ punten, naam }: { punten: VertrouwenPunt[]; naam: string }) {
  const totaal = punten.reduce((s, p) => s + p.getekend, 0);
  return (
    <figure className="space-y-2">
      <div className="flex gap-3">
        <div className="relative h-[150px] w-6 shrink-0 text-right text-[11px] tabular-nums text-black/35" aria-hidden>
          {[10, 5, 0].map((v) => <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - v / 10) * 100}%` }}>{v}</span>)}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-0 h-[150px]" aria-hidden>
            {[10, 5, 0].map((v) => <div key={v} className={`absolute inset-x-0 border-t ${v === 0 ? "border-black/15" : "border-dashed border-black/[0.07]"}`} style={{ top: `${(1 - v / 10) * 100}%` }} />)}
          </div>
          <div
            className="relative flex h-[150px] items-end gap-1"
            role="img"
            aria-label={`Vertrouwen van ${naam} in de pijplijn en getekende offertes per week: ${punten.map((p) => `${weekKort(p.week)} ${p.vertrouwen ?? "niet ingevuld"}, ${p.getekend} getekend`).join("; ")}`}
          >
            {punten.map((p) => (
              <div key={p.week} className="flex h-full flex-1 items-end justify-center" title={`${weekTitel(p.week)}: vertrouwen ${p.vertrouwen ?? "niet ingevuld"}, ${p.getekend} getekend`}>
                {p.vertrouwen !== null ? (
                  <div className={`w-full max-w-[22px] rounded-t-[5px] ${p.vertrouwen <= 4 ? "bg-[#eda100]" : "bg-[#6250d6]"}`} style={{ height: `${p.vertrouwen * 10}%` }} />
                ) : (
                  <div className="mb-[-1px] h-[2px] w-[10px] rounded-full bg-black/15" />
                )}
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1" aria-hidden>
            {punten.map((p) => (
              <div key={p.week} className="flex flex-1 justify-center">
                {p.getekend > 0 ? (
                  <span className="flex h-[20px] min-w-[20px] items-center justify-center rounded-full bg-[#1baf7a] px-1 text-[11px] font-bold tabular-nums text-white">{p.getekend}</span>
                ) : (
                  <span className="h-[20px] text-[11px] leading-[20px] text-black/20">·</span>
                )}
              </div>
            ))}
          </div>
          <div className="mt-0.5 flex gap-1 text-[11px] tabular-nums text-black/35" aria-hidden>
            {punten.map((p) => <span key={p.week} className="flex-1 text-center">{weekKort(p.week).replace("wk ", "")}</span>)}
          </div>
        </div>
      </div>
      <figcaption className="flex flex-wrap gap-x-5 gap-y-1 pl-9 text-[12px] text-black/45">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#6250d6]" /> vertrouwen (1–10)</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#1baf7a]" /> offertes getekend</span>
        <span className="tabular-nums">{totaal} getekend in deze weken</span>
      </figcaption>
    </figure>
  );
}

/* ---------- logboek ---------- */

const LOG: Record<DirectieRol, Tekstvraag[]> = {
  algemeen_directeur: ["besluit", "teamsignaal", "knelpunt", "nodig", "volgende_week", "cijfers_toelichting"],
  commercieel_directeur: ["deal", "markt", "knelpunt", "nodig", "volgende_week", "cijfers_toelichting"],
};

function Logboek({ d }: { d: NonNullable<Awaited<ReturnType<typeof haalDirectie>>> }) {
  if (d.log.length === 0) return null;
  const zichtbaar = d.log.slice(0, 3);
  const rest = d.log.slice(3);
  const rij = (w: (typeof d.log)[number]) => (
    <li key={w.week} className="px-6 py-4">
      <p className="mb-2 text-[13px] font-semibold text-[#1c1a4e]">{weekTitel(w.week)}</p>
      <div className="grid gap-4 md:grid-cols-2">
        {DIRECTIE_ROLLEN.map((rol) => {
          const c = rol === "algemeen_directeur" ? d.ad : d.cd;
          const a = rol === "algemeen_directeur" ? w.ad : w.cd;
          const met = a ? LOG[rol].filter((k) => a[k]) : [];
          return (
            <div key={rol} className="min-w-0 rounded-xl bg-[#fafafd] px-4 py-3">
              <p className="mb-1 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-black/40">{c ? voornaam(c.naam) : VRAGENSET_LABEL[rol]}</p>
              {!a ? (
                <p className="text-[13px] text-black/35">Niet ingevuld.</p>
              ) : met.length === 0 ? (
                <p className="text-[13px] text-black/35">Alleen cijfers.</p>
              ) : (
                <dl className="space-y-1.5">
                  {met.map((k) => {
                    const v = vraag(k);
                    return (
                      <div key={k}>
                        <dt className="text-[12px] font-semibold text-[#312e82]">
                          {v.kort}
                          {v.keuzes && a[v.keuzes]?.length ? <span className="ml-1.5 font-normal text-black/45">{a[v.keuzes]!.map((x) => keuzeLabel(v.keuzes!, x)).join(" · ")}</span> : null}
                        </dt>
                        <dd className="whitespace-pre-line text-[13.5px] leading-relaxed text-[#1c1a4e]">{a[k]}</dd>
                      </div>
                    );
                  })}
                </dl>
              )}
            </div>
          );
        })}
      </div>
    </li>
  );
  return (
    <section className="acard overflow-hidden" aria-labelledby="log-kop" id="logboek">
      <div className="border-b border-black/[0.06] px-6 py-4">
        <h2 id="log-kop" className="font-heading text-[16px] font-bold text-[#312e82]">Logboek</h2>
        <p className="text-[12.5px] text-black/40">Besluiten, gesprekken en wat nodig is, per week naast elkaar, nieuwste eerst.</p>
      </div>
      <ol className="divide-y divide-black/[0.05]">{zichtbaar.map(rij)}</ol>
      {rest.length > 0 && (
        <details className="group/log border-t border-black/[0.06]">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-6 py-3.5 text-[13.5px] font-semibold text-[#312e82] hover:bg-[#fafafd] [&::-webkit-details-marker]:hidden">
            <span className="group-open/log:hidden">Eerdere weken ({rest.length})</span>
            <span className="hidden group-open/log:inline">Verberg de eerdere weken</span>
          </summary>
          <ol className="divide-y divide-black/[0.05] border-t border-black/[0.06]">{rest.map(rij)}</ol>
        </details>
      )}
    </section>
  );
}

/* ---------- per maand ---------- */

function Maanden({ d }: { d: NonNullable<Awaited<ReturnType<typeof haalDirectie>>> }) {
  const { maanden, rijen } = d.maanden;
  const heeft = rijen.some((r) => [...(r.ad ?? []), ...(r.cd ?? [])].some((x) => x !== null));
  const cel = (w: number | null | undefined, i: number) => (
    <td key={i} className={`px-1.5 py-1.5 text-right ${w !== null && w !== undefined && w <= 5 ? "font-semibold text-[#b25e09]" : "text-[#1c1a4e]"}`}>{w === undefined ? "" : cijferTekst(w)}</td>
  );
  return (
    <section className="acard p-6" aria-labelledby="maand-kop">
      <h2 id="maand-kop" className="font-heading text-[16px] font-bold text-[#312e82]">Samen, ruimte en richting, per maand</h2>
      <p className="mb-4 text-[12.5px] text-black/40">De stellingen uit de laatste week van elke maand, 1 is helemaal niet mee eens. Een 5 of lager is oranje.</p>
      {!heeft ? (
        <p className="text-[13.5px] text-black/45">Nog geen maandvragen in dit kwartaal. Die staan in de laatste week van elke maand.</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[520px] text-[13.5px]">
            <thead className="text-[11.5px] text-black/40">
              <tr>
                <th className="py-1 pr-3 text-left font-semibold" rowSpan={2}><span className="sr-only">Stelling</span></th>
                <th className="border-l border-black/[0.06] px-1.5 pb-1 text-center font-semibold" colSpan={maanden.length}>{d.ad ? voornaam(d.ad.naam) : "Algemeen"}</th>
                <th className="border-l border-black/[0.06] px-1.5 pb-1 text-center font-semibold" colSpan={maanden.length}>{d.cd ? voornaam(d.cd.naam) : "Commercieel"}</th>
              </tr>
              <tr className="border-b border-black/[0.06] uppercase tracking-[0.06em]">
                {[0, 1].flatMap((z) => maanden.map((m, i) => <th key={`${z}-${m}`} className={`px-1.5 py-1 text-right font-semibold ${i === 0 ? "border-l border-black/[0.06]" : ""}`}>{maandKort(m)}</th>))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rijen.map((r) => (
                <tr key={r.sleutel} className="border-b border-black/[0.04]">
                  <td className="py-1.5 pr-3 text-black/65" title={r.label}>{r.kort}</td>
                  {maanden.map((_, i) => cel(r.ad ? r.ad[i] : undefined, i))}
                  {maanden.map((_, i) => cel(r.cd ? r.cd[i] : undefined, i + 10))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ---------- terugblik ---------- */

function Terugblik({ d, k }: { d: NonNullable<Awaited<ReturnType<typeof haalDirectie>>>; k: Kwartaal }) {
  const { ad, cd } = d.terugblik;
  const laatste = wekenInKwartaal(k).slice(-1)[0];
  return (
    <section className="acard p-6" aria-labelledby="terugblik-kop" id="terugblik">
      <h2 id="terugblik-kop" className="font-heading text-[16px] font-bold text-[#312e82]">Koers en risico&apos;s</h2>
      <p className="mb-4 text-[12.5px] text-black/40">De terugblik uit de laatste week van het kwartaal ({weekTitel(laatste)}).</p>
      {!ad && !cd ? (
        <p className="text-[13.5px] text-black/45">Nog geen terugblik in dit kwartaal.</p>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            {DIRECTIE_ROLLEN.map((rol) => {
              const a = rol === "algemeen_directeur" ? ad : cd;
              const c = rol === "algemeen_directeur" ? d.ad : d.cd;
              return (
                <div key={rol} className="rounded-2xl bg-[#fafafd] px-4 py-4">
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-black/40">{c ? voornaam(c.naam) : VRAGENSET_LABEL[rol]}</p>
                  {!a ? (
                    <p className="mt-1 text-[13px] text-black/35">Nog niet ingevuld.</p>
                  ) : (
                    <>
                      <div className="mt-2 flex gap-6">
                        {(["koers", "blijven"] as const).map((s) => (
                          <p key={s}>
                            <span className={`block font-heading text-[22px] font-bold tabular-nums ${typeof a[s] === "number" && a[s]! <= 5 ? "text-[#b25e09]" : "text-[#1c1a4e]"}`}>{cijferTekst(a[s])}</span>
                            <span className="text-[11.5px] text-black/45">{vraag(s).kort.toLowerCase()}</span>
                          </p>
                        ))}
                      </div>
                      <dl className="mt-3 space-y-2">
                        {(["risico", rol === "algemeen_directeur" ? "teamgroei" : "marktkeuze", "blijven_waarom", "kwartaal_anders"] as Tekstvraag[]).filter((s) => a[s]).map((s) => {
                          const v = vraag(s);
                          return (
                            <div key={s}>
                              <dt className="text-[12px] font-semibold text-[#312e82]">
                                {v.kort}
                                {v.keuzes && a[v.keuzes]?.length ? <span className="ml-1.5 font-normal text-black/45">{a[v.keuzes]!.map((x) => keuzeLabel(v.keuzes!, x)).join(" · ")}</span> : null}
                              </dt>
                              <dd className="whitespace-pre-line text-[13.5px] leading-relaxed text-[#1c1a4e]">{a[s]}</dd>
                            </div>
                          );
                        })}
                      </dl>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          {d.risicos.length > 0 && (
            <div>
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-black/45">Risico&apos;s, geteld</p>
              <Telling lijst={d.risicos} leeg="" />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Telling({ lijst, leeg }: { lijst: (Keuze & { aantal: number })[]; leeg: string }) {
  const max = Math.max(1, ...lijst.map((x) => x.aantal));
  if (lijst.length === 0) return <p className="text-[13.5px] text-black/40">{leeg}</p>;
  return (
    <ul className="space-y-2">
      {lijst.map((x) => (
        <li key={x.sleutel}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13.5px]">
            <span className="font-medium text-[#1c1a4e]">{x.label}</span>
            <span className="tabular-nums text-black/50">{x.aantal}×</span>
          </div>
          <div className="h-2 rounded-full bg-black/[0.05]"><div className="h-full rounded-full bg-[#6250d6]" style={{ width: `${(x.aantal / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/* ---------- wie is wie ---------- */

function Rollen({ d, scherm }: { d: NonNullable<Awaited<ReturnType<typeof haalDirectie>>>; scherm: string }) {
  const huidig = (rol: DirectieRol) => d.kandidaten.find((c) => c.vragenset === rol)?.d.user_id ?? "";
  return (
    <form action={weekevaluatieRollenOpslaan} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="scherm" value={scherm} />
      {DIRECTIE_ROLLEN.map((rol) => (
        <label key={rol} className="block">
          <span className="alabel">{VRAGENSET_LABEL[rol]}</span>
          <select name={rol} defaultValue={huidig(rol)} className="ainput !py-2 text-[14px]">
            <option value="">Niemand</option>
            {d.kandidaten.map((c) => <option key={c.d.user_id} value={c.d.user_id}>{c.naam} ({c.d.email})</option>)}
          </select>
        </label>
      ))}
      <button className="abtn !py-2 text-[13.5px]">Bewaren</button>
    </form>
  );
}
