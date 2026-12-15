"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { consentFor, STATISTIEK } from "./CookieBanner";
import { GEMETEN_SECTIES, GEZIEN_MS, genoegGezien } from "@/lib/secties";

/**
 * Meldt aan /api/track dat een gemeten sectie (lib/secties.ts) echt in beeld
 * was: onafgebroken {@link GEZIEN_MS} lang voor de helft zichtbaar, of de helft
 * van het scherm vullend. Wie er voorbij scrolt, telt niet. Eén melding per
 * sectie per paginabezoek; net als de VisitTracker zonder cookies, met de
 * keuze "Statistiek" erbij.
 *
 * Het blok kan later in de pagina verschijnen (streaming, client-side
 * navigatie): daarom wordt een paar seconden gezocht tot het er is.
 */
const DREMPELS = Array.from({ length: 21 }, (_, i) => i / 20);

export default function SectieTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || typeof IntersectionObserver === "undefined") return;
    const gemeld = new Set<string>();
    const wachten = new Map<string, number>();
    const bekeken = new Set<Element>();

    const melden = (sectie: string) => {
      fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sectie, path: pathname, consent: consentFor(STATISTIEK) }),
        keepalive: true,
      }).catch(() => {
        // Stil: statistiek mag nooit een foutmelding bij een bezoeker opleveren.
      });
    };

    const kijker = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const id = e.target.id;
        if (gemeld.has(id)) continue;
        const inBeeld = genoegGezien({ ratio: e.intersectionRatio, zichtbaar: e.intersectionRect.height, scherm: window.innerHeight });
        if (inBeeld && !wachten.has(id)) {
          wachten.set(id, window.setTimeout(() => {
            wachten.delete(id);
            gemeld.add(id);
            kijker.unobserve(e.target);
            melden(id);
          }, GEZIEN_MS));
        } else if (!inBeeld && wachten.has(id)) {
          window.clearTimeout(wachten.get(id));
          wachten.delete(id);
        }
      }
    }, { threshold: DREMPELS });

    const zoek = () => {
      for (const id of GEMETEN_SECTIES) {
        const el = document.getElementById(id);
        if (el && !bekeken.has(el)) {
          bekeken.add(el);
          kijker.observe(el);
        }
      }
      return bekeken.size >= GEMETEN_SECTIES.length;
    };
    let pogingen = 0;
    const zoeker = zoek() ? null : window.setInterval(() => {
      if (zoek() || ++pogingen >= 10) window.clearInterval(zoeker!);
    }, 400);

    return () => {
      if (zoeker) window.clearInterval(zoeker);
      for (const t of wachten.values()) window.clearTimeout(t);
      kijker.disconnect();
    };
  }, [pathname]);

  return null;
}
