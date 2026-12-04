"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Wie niet notuleert, leest tijdens het overleg mee (0065): de pagina haalt
 * elke halve minuut de notulen opnieuw op. Niet terwijl je zelf iets typt
 * (een punt inbrengen) en niet als het tabblad op de achtergrond staat.
 */
export default function Meelezen({ elkeSeconden = 30 }: { elkeSeconden?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const actief = document.activeElement;
      if (actief && /^(input|textarea|select)$/i.test(actief.tagName)) return;
      router.refresh();
    }, elkeSeconden * 1000);
    return () => clearInterval(t);
  }, [router, elkeSeconden]);
  return null;
}
