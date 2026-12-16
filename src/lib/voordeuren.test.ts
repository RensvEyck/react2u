import { describe, expect, it } from "vitest";
import { GIDSEN } from "./gidsen";
import { HULPMIDDELEN } from "./kennis";
import {
  VOORDEUREN, VOORDEUR_REDIRECTS, beoordeel, controleerVoordeur, voordeurBestemming, voordeurBij,
  voordeurHosts, voordeurRegel, voordeurVoor,
} from "./voordeuren";

/*
 * De vijf voordeuren (ADR 0007): domeinnamen die elk naar één pagina op
 * react2u.nl sturen. Deze test bewaakt dat elke naam bestaat, dat elke
 * bestemming een echte pagina is, dat alleen een naam die al op zijn eigen
 * hulpmiddel landt permanent is, en dat de regel ook de www.-variant pakt.
 */

const past = (regel: { has: { value: string }[] }, host: string) => new RegExp(`^${regel.has[0].value}$`).test(host);

describe("de vijf voordeuren", () => {
  it("zijn de vijf namen van Theiner, elk één keer, zonder www. en in kleine letters", () => {
    expect(VOORDEUREN.map((v) => v.host).sort()).toEqual([
      "arbodienstoverstappen.nl", "arbodienstvergelijken.nl", "loonsanctiecheck.nl", "poortwachterwijzer.nl", "verzuimvragen.nl",
    ]);
    expect(new Set(VOORDEUREN.map((v) => v.host)).size).toBe(VOORDEUREN.length);
    for (const v of VOORDEUREN) {
      expect(v.host).toBe(v.host.toLowerCase());
      expect(v.host.startsWith("www.")).toBe(false);
      expect(v.belofte.length).toBeGreaterThan(10);
    }
  });

  it("sturen elk naar een pagina die bestaat: de kennisbank, een hulpmiddel of een gids", () => {
    const bestaat = new Set([
      "/kennis",
      ...HULPMIDDELEN.map((h) => `/kennis/${h.slug}`),
      ...GIDSEN.map((g) => `/${g.slug}`),
    ]);
    for (const v of VOORDEUREN) expect(bestaat.has(v.doel), `${v.host} → ${v.doel}`).toBe(true);
  });

  it("zijn alleen permanent als de naam al op zijn eigen hulpmiddel landt", () => {
    const hulpmiddelen = new Set(HULPMIDDELEN.map((h) => `/kennis/${h.slug}`));
    for (const v of VOORDEUREN) expect(v.definitief, v.host).toBe(hulpmiddelen.has(v.doel));
    expect(VOORDEUREN.filter((v) => v.definitief).map((v) => v.host).sort()).toEqual(["loonsanctiecheck.nl", "poortwachterwijzer.nl"]);
  });

  it("maken een regel die de naam met en zonder www. pakt, en niets anders", () => {
    const r = voordeurRegel(voordeurVoor("loonsanctiecheck.nl")!);
    expect(r.source).toBe("/:path*");
    expect(r.has).toEqual([{ type: "host", value: "(www\\.)?loonsanctiecheck\\.nl" }]);
    expect(past(r, "loonsanctiecheck.nl")).toBe(true);
    expect(past(r, "www.loonsanctiecheck.nl")).toBe(true);
    expect(past(r, "loonsanctiecheckxnl")).toBe(false);
    expect(past(r, "react2u.nl")).toBe(false);
    expect(past(r, "oud.loonsanctiecheck.nl")).toBe(false);
    expect(VOORDEUR_REDIRECTS).toHaveLength(VOORDEUREN.length);
  });

  it("sturen naar react2u.nl met de meting erbij, en de statuscode volgt uit definitief", () => {
    const check = voordeurVoor("loonsanctiecheck.nl")!;
    expect(voordeurBestemming(check)).toBe("https://react2u.nl/kennis/loonsanctie-check?utm_source=loonsanctiecheck.nl&utm_medium=voordeur");
    expect(voordeurRegel(check).permanent).toBe(true);
    const vragen = voordeurVoor("www.verzuimvragen.nl")!;
    expect(vragen.host).toBe("verzuimvragen.nl");
    expect(voordeurRegel(vragen).permanent).toBe(false);
    expect(voordeurVoor("react2u.nl")).toBeNull();
  });

  it("kennen hun hulpmiddel en alle hostnamen voor Vercel", () => {
    expect(voordeurBij("/kennis/poortwachter-planner")?.host).toBe("poortwachterwijzer.nl");
    expect(voordeurBij("/kennis/checklist-poortwachterdossier")).toBeNull();
    expect(voordeurHosts()).toHaveLength(10);
    expect(voordeurHosts()).toContain("www.arbodienstoverstappen.nl");
  });
});

describe("de controle in het beheer", () => {
  const check = voordeurVoor("loonsanctiecheck.nl")!;

  it("noemt een 307 of 308 naar de bestemming werkend, en alles anders verkeerd", () => {
    expect(beoordeel(check, 308, voordeurBestemming(check))).toMatchObject({ status: "werkt", code: 308 });
    expect(beoordeel(check, 307, "https://react2u.nl/kennis/loonsanctie-check")).toMatchObject({ status: "werkt" });
    expect(beoordeel(check, 308, "https://react2u.nl/")).toMatchObject({ status: "verkeerd", code: 308 });
    expect(beoordeel(check, 200, null)).toMatchObject({ status: "verkeerd", code: 200 });
    expect(beoordeel(check, 301, voordeurBestemming(check))).toMatchObject({ status: "verkeerd", code: 301 });
  });

  it("vraagt het de voordeur zelf met een HEAD zonder de doorverwijzing te volgen", async () => {
    const gezien: { url: string; init: RequestInit }[] = [];
    const nep = (async (url: string | URL | Request, init?: RequestInit) => {
      gezien.push({ url: String(url), init: init! });
      return new Response(null, { status: 308, headers: { location: voordeurBestemming(check) } });
    }) as typeof fetch;
    expect(await controleerVoordeur(check, nep)).toMatchObject({ status: "werkt", code: 308 });
    expect(gezien[0].url).toBe("https://loonsanctiecheck.nl/");
    expect(gezien[0].init).toMatchObject({ method: "HEAD", redirect: "manual" });
  });

  it("legt een DNS-fout en een certificaatfout uit in gewone taal", async () => {
    const dns = (async () => { throw new Error("getaddrinfo ENOTFOUND loonsanctiecheck.nl"); }) as typeof fetch;
    expect(await controleerVoordeur(check, dns)).toMatchObject({ status: "onbereikbaar", melding: expect.stringContaining("DNS") });
    const cert = (async () => { throw new Error("unable to verify the first certificate"); }) as typeof fetch;
    expect(await controleerVoordeur(check, cert)).toMatchObject({ status: "onbereikbaar", melding: expect.stringContaining("certificaat") });
  });
});

describe("een www-naam die eerst naar de kale naam gaat", () => {
  it("werkt ook, via de kale naam", () => {
    const www = { ...voordeurVoor("loonsanctiecheck.nl")!, host: "www.loonsanctiecheck.nl" };
    expect(beoordeel(www, 308, "https://loonsanctiecheck.nl/")).toMatchObject({ status: "werkt", via: "loonsanctiecheck.nl" });
    expect(beoordeel(www, 308, "https://react2u.nl/kennis/loonsanctie-check?utm_source=www.loonsanctiecheck.nl&utm_medium=voordeur")).toMatchObject({ status: "werkt" });
    expect(beoordeel(www, 308, "https://hostnet.nl/")).toMatchObject({ status: "verkeerd" });
  });
});
