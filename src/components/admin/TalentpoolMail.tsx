"use client";
import { useActionState, useState } from "react";
import { mailTalentpool, type TalentpoolMailState } from "@/app/admin/actions";
import { groetVoor } from "@/lib/kandidaatMail";
import { LuCircleAlert, LuCircleCheck, LuLoaderCircle, LuSend } from "react-icons/lu";

const IDLE: TalentpoolMailState = { status: "idle" };
/** De grijze strook onder de kop van het talentpoolpaneel. */
const STROOK = "border-t border-black/[0.06] bg-[#fafafd] px-6 py-5";

/**
 * De knop "Mail N mensen dat de plek weer open is" op een weer geopende
 * vacature, met de mail ernaast zoals de eerste ontvanger hem krijgt. De tekst
 * is het vaste sjabloon "plek_open" (lib/kandidaatMail.ts): wie iets persoonlijks
 * wil zeggen, mailt één kandidaat vanuit Sollicitaties. Eén keer bevestigen,
 * en nog eens drukken mailt niemand dubbel (lib/talentpool.ts `teMailen`).
 *
 * Blijft staan zolang er iemand wacht, ook als iedereen al gemaild is
 * (`aantal` 0): na het versturen ververst de pagina, en zo blijft de melding
 * "Verstuurd naar …" zichtbaar in plaats van met de knop te verdwijnen. Zonder
 * melding en zonder iemand om te mailen toont hij niets: dat zegt de uitleg
 * erboven al.
 */
export default function TalentpoolMail({
  vacancyId, aantal, afzender, voorbeeld,
}: {
  vacancyId: string;
  /** Hoeveel mensen sinds deze opening nog geen bericht kregen. */
  aantal: number;
  /** Voornaam van wie is ingelogd, als standaard onder de mail. */
  afzender: string;
  /** De mail aan de eerste ontvanger, zonder groet: die volgt de naam hierboven. */
  voorbeeld: { aan: string; taal: "nl" | "en"; onderwerp: string; alineas: string[] };
}) {
  const [state, action, pending] = useActionState(mailTalentpool.bind(null, vacancyId), IDLE);
  const [naam, setNaam] = useState(afzender);
  const mensen = aantal === 1 ? "1 persoon" : `${aantal} mensen`;

  if (aantal === 0) {
    if (state.status !== "ok") return null;
    return (
      <div className={STROOK}>
        <p role="status" className="flex items-start gap-2.5 rounded-xl bg-[#e6f7f4] px-4 py-3 text-[13.5px] text-[#0b6b5d]">
          <LuCircleCheck className="mt-0.5 shrink-0 text-[15px]" />
          <span>
            Verstuurd naar {state.verstuurd === 1 ? "1 persoon" : `${state.verstuurd} mensen`}. Iedereen in de talentpool heeft nu bericht; elke
            mail staat in het logboek van de sollicitatie.
          </span>
        </p>
      </div>
    );
  }

  return (
    <div className={STROOK}>
      <form
        action={action}
        onSubmit={(e) => {
          if (!window.confirm(`De mail "${voorbeeld.onderwerp}" gaat nu naar ${mensen} uit de talentpool. Versturen?`)) e.preventDefault();
        }}
        className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="talentpool-afzender" className="alabel">Ondertekend door</label>
            <input id="talentpool-afzender" name="afzender" className="ainput max-w-[260px]" value={naam}
              onChange={(e) => setNaam(e.target.value)} maxLength={80} />
            <p className="mt-1.5 text-[12.5px] text-black/45">Antwoorden komen bij jou binnen.</p>
          </div>
          <button className="abtn" disabled={pending}>
            {pending ? <LuLoaderCircle className="animate-spin" /> : <LuSend />}
            {pending ? "Bezig met versturen…" : `Mail ${mensen} dat de plek weer open is`}
          </button>
          {state.status === "ok" && (
            <p role="status" className="flex items-start gap-2.5 rounded-xl bg-[#e6f7f4] px-4 py-3 text-[13.5px] text-[#0b6b5d]">
              <LuCircleCheck className="mt-0.5 shrink-0 text-[15px]" />
              <span>
                Verstuurd naar {state.verstuurd === 1 ? "1 persoon" : `${state.verstuurd} mensen`}. Elke mail staat in het logboek van de sollicitatie.
                {state.mislukt > 0 && ` ${state.mislukt} ${state.mislukt === 1 ? "mail ging" : "mails gingen"} niet weg: druk nog een keer om het opnieuw te proberen.`}
              </span>
            </p>
          )}
          {state.status === "fout" && (
            <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-[#fdeef4] px-4 py-3 text-[13.5px] text-[#b4234f]">
              <LuCircleAlert className="mt-0.5 shrink-0 text-[15px]" />
              <span>{state.melding}</span>
            </p>
          )}
        </div>

        <figure className="m-0 overflow-hidden rounded-[14px] border border-black/[0.07] bg-white">
          <figcaption className="border-b border-black/[0.06] bg-[#fafafd] px-4 py-3 text-[12.5px] text-black/50">
            <span className="block">Aan: {voorbeeld.aan}{aantal > 1 && ` (en ${aantal === 2 ? "1 ander" : `${aantal - 1} anderen`}, elk met de eigen naam en taal)`}</span>
            <span className="mt-0.5 block font-semibold text-[#1c1a4e]">{voorbeeld.onderwerp}</span>
          </figcaption>
          <div className="space-y-2.5 px-4 py-4 text-[13.5px] leading-[1.55] text-black/70">
            {voorbeeld.alineas.map((a, i) => <p key={i}>{a}</p>)}
            <p className="whitespace-pre-line text-black/55">{groetVoor(voorbeeld.taal, naam).join("\n")}</p>
          </div>
        </figure>
      </form>
    </div>
  );
}
