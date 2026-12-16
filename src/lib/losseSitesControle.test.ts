import { describe, expect, it } from "vitest";
import { siteVoorSlug } from "./losseSites";
import { beoordeelApex, beoordeelWww, controleerSite, SITE_KOP, vertaalFout } from "./losseSitesControle";

const site = siteVoorSlug("loonsanctiecheck")!;

describe("live controle van een losse site", () => {
  it("de kale naam werkt alleen met 200 én de kop van deze site", () => {
    expect(beoordeelApex(site, 200, "loonsanctiecheck", null).status).toBe("werkt");
    const parkeer = beoordeelApex(site, 200, null, null);
    expect(parkeer.status).toBe("verkeerd");
    expect(parkeer.status === "verkeerd" && parkeer.uitleg).toMatch(/parkeerpagina/);
    expect(beoordeelApex(site, 200, "verzuimvragen", null).status).toBe("verkeerd");
    const door = beoordeelApex(site, 308, null, "https://react2u.nl/kennis");
    expect(door.status === "verkeerd" && door.uitleg).toContain("react2u.nl/kennis");
  });

  it("www werkt met een doorverwijzing naar de kale naam", () => {
    expect(beoordeelWww(site, 308, "https://loonsanctiecheck.nl/").status).toBe("werkt");
    expect(beoordeelWww(site, 308, "https://loonsanctiecheck.nl").status).toBe("werkt");
    expect(beoordeelWww(site, 308, "https://react2u.nl/").status).toBe("verkeerd");
    expect(beoordeelWww(site, 200, null).status).toBe("verkeerd");
  });

  it("vertaalt netwerkfouten naar wat er nog moet gebeuren", () => {
    expect(vertaalFout(new Error("getaddrinfo ENOTFOUND loonsanctiecheck.nl"))).toMatch(/Theiner/);
    expect(vertaalFout(Object.assign(new Error("fetch failed"), { cause: new Error("unable to verify the first certificate") }))).toMatch(/Vercel/);
    expect(vertaalFout(new Error("The operation was aborted due to timeout"))).toMatch(/zes seconden/);
  });

  it("vraagt apex en www zonder de doorverwijzing te volgen", async () => {
    const gevraagd: { url: string; redirect?: string; method?: string }[] = [];
    const nep = (async (url: string, init?: RequestInit) => {
      gevraagd.push({ url, redirect: init?.redirect, method: init?.method });
      return url.startsWith("https://www.")
        ? new Response(null, { status: 308, headers: { location: "https://loonsanctiecheck.nl/", [SITE_KOP]: "loonsanctiecheck" } })
        : new Response(null, { status: 200, headers: { [SITE_KOP]: "loonsanctiecheck" } });
    }) as unknown as typeof fetch;
    const uit = await controleerSite(site, nep);
    expect(uit.apex.status).toBe("werkt");
    expect(uit.www.status).toBe("werkt");
    expect(gevraagd.map((g) => g.url).sort()).toEqual(["https://loonsanctiecheck.nl/", "https://www.loonsanctiecheck.nl/"]);
    expect(gevraagd.every((g) => g.redirect === "manual" && g.method === "HEAD")).toBe(true);
  });

  it("een domein dat niet bestaat is onbereikbaar, met uitleg", async () => {
    const nep = (async () => { throw new Error("getaddrinfo ENOTFOUND"); }) as unknown as typeof fetch;
    const uit = await controleerSite(site, nep);
    expect(uit.apex.status).toBe("onbereikbaar");
    expect(uit.apex.status === "onbereikbaar" && uit.apex.melding).toMatch(/DNS/);
  });
});
