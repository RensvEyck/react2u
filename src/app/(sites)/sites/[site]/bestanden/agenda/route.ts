import { CONTACT_FALLBACK, getSetting, type ContactInfo } from "@/lib/content";
import { agendaHulp, REACT2U } from "@/lib/losseSites";
import { naarIcs, parseDatum } from "@/lib/poortwachter";
import { telefoonInTaal } from "@/lib/taal";
import type { SiteParams } from "../_statisch";

/**
 * Het agendabestand van de planner op poortwachterwijzer.nl, zoals
 * /kennis/poortwachter-planner/agenda.ics op react2u.nl; de links erin wijzen
 * naar de gids op react2u.nl. Elke afspraak sluit af met "Hulp bij deze stap?
 * React2u, 085 …" (het nummer uit Instellingen), zodat het erbij staat op de
 * dag dat de termijn speelt. Op de andere sites bestaat dit adres niet.
 */
export async function GET(req: Request, { params }: SiteParams) {
  if ((await params).site !== "poortwachterwijzer") return new Response("Niet gevonden", { status: 404 });
  const datum = parseDatum(new URL(req.url).searchParams.get("datum"));
  if (!datum) return new Response("Geef een datum mee als ?datum=JJJJ-MM-DD.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const iso = datum.toISOString().slice(0, 10);
  const contact = { ...CONTACT_FALLBACK, ...((await getSetting<ContactInfo>("contact").catch(() => null)) || {}) };
  return new Response(naarIcs(datum, REACT2U, agendaHulp(telefoonInTaal(contact.phoneDisplay, "nl"))), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="poortwachter-${iso}.ics"`,
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}
