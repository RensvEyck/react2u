"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Houdt de activiteitenfeed live: elke 30 seconden opnieuw ophalen zolang het
 * tabblad zichtbaar is, en meteen als je terugkomt. Simpeler en zuiniger dan
 * een open verbinding, en zonder dat de anon-sleutel realtime-rechten nodig heeft.
 */
export default function Verversen({ seconden = 30 }: { seconden?: number }) {
  const router = useRouter();
  const [laatst, setLaatst] = useState(() => new Date());
  useEffect(() => {
    const ververs = () => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      setLaatst(new Date());
    };
    const t = setInterval(ververs, seconden * 1000);
    document.addEventListener("visibilitychange", ververs);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", ververs);
    };
  }, [router, seconden]);
  return (
    <p className="flex items-center gap-1.5 text-[12.5px] text-black/45" aria-live="off" suppressHydrationWarning>
      <span className="h-2 w-2 animate-pulse rounded-full bg-[#1baf7a]" aria-hidden="true" />
      Live · bijgewerkt om {laatst.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" })}
    </p>
  );
}
