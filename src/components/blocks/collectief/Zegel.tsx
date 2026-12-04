import { NAVY, TEAL } from "../Gedeeld";

/**
 * Het zegel van de belofte: een ring met tekst die langzaam draait (stil bij
 * prefers-reduced-motion, zie globals.css), met het getal in het midden. Puur
 * decoratie: de belofte staat als tekst in de kop ernaast.
 */
export function Zegel({ ring = "BINNEN VIJF WERKDAGEN • OPENBAAR GEMETEN • ", getal = "5", onder = "WERKDAGEN", size = 168, className = "" }: {
  ring?: string; getal?: string; onder?: string; size?: number; className?: string;
}) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} aria-hidden className={`bc-zegel ${className}`} style={{ filter: "drop-shadow(0 20px 30px rgba(50,46,131,0.25))" }}>
      <circle cx="100" cy="100" r="98" fill="#ffffff" />
      <circle cx="100" cy="100" r="62" fill={NAVY} />
      <g className="bc-zegel-ring">
        <defs>
          <path id="bc-zegel-pad" d="M100,100 m-80,0 a80,80 0 1,1 160,0 a80,80 0 1,1 -160,0" />
        </defs>
        <text fontSize="13" fontWeight="700" letterSpacing="2.2" fill={TEAL} style={{ fontFamily: "var(--font-dm-sans), system-ui, sans-serif" }}>
          <textPath href="#bc-zegel-pad">{ring}</textPath>
        </text>
      </g>
      <text x="100" y="109" textAnchor="middle" fontSize="60" fontWeight="800" fill="#ffffff" style={{ fontFamily: "var(--font-outfit), var(--font-dm-sans), sans-serif", letterSpacing: "-2px" }}>{getal}</text>
      <text x="100" y="131" textAnchor="middle" fontSize="10.5" fontWeight="700" letterSpacing="1.6" fill="rgba(255,255,255,0.85)" style={{ fontFamily: "var(--font-dm-sans), system-ui, sans-serif" }}>{onder}</text>
    </svg>
  );
}
