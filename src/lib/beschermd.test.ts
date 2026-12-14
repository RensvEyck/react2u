import { describe, expect, it } from "vitest";
import { beschermdDoor, hostVan, maakBescherming, nooitBenaderenLijst, normaalAdres, type BeschermdRij } from "./beschermd";

const rijen: BeschermdRij[] = [
  { bron: "klantenbord", sleutel: "bakkerij de korenaar", email: "fatima@korenaar.nl", domein: "korenaar.nl" },
  { bron: "klantenbord", sleutel: null, email: null, domein: "korenaar-bakkers.nl" },
  { bron: "bellijst", sleutel: "fietsenmaker peters", email: "Piet+werk@Gmail.com", domein: null },
  { bron: "offerte", sleutel: "bv", email: "jan@acme.nl", domein: "acme.nl" },
];
const b = maakBescherming(rijen);

describe("bestaande relaties herkennen", () => {
  it("op e-mailadres, ook met hoofdletters en plus-tag", () => {
    expect(beschermdDoor(b, { email: "PIET@gmail.com" })).toMatchObject({ bron: "bellijst", waarop: "e-mailadres" });
    expect(beschermdDoor(b, { email: "piet+nieuws@gmail.com" })).toMatchObject({ waarop: "e-mailadres" });
  });

  it("een ander gmail-adres is niet beschermd: gratis maildiensten tellen alleen als adres", () => {
    expect(beschermdDoor(b, { email: "kees@gmail.com" })).toBeNull();
  });

  it("op domein, ook subdomeinen, maar geen domein dat er alleen op lijkt", () => {
    expect(beschermdDoor(b, { email: "inkoop@korenaar.nl" })).toMatchObject({ bron: "klantenbord", waarop: "domein", waarde: "korenaar.nl" });
    expect(beschermdDoor(b, { email: "x@mail.korenaar.nl" })).toMatchObject({ waarde: "korenaar.nl" });
    expect(beschermdDoor(b, { email: "x@nietkorenaar.nl" })).toBeNull();
    expect(beschermdDoor(b, { website: "https://www.korenaar-bakkers.nl/contact" })).toMatchObject({ waarop: "domein" });
  });

  it("op bedrijfsnaam, met rechtsvorm en accenten zoals het klantenbord", () => {
    expect(beschermdDoor(b, { bedrijf: "Bakkerij de Korenaar B.V." })).toMatchObject({ bron: "klantenbord", waarop: "bedrijfsnaam" });
    expect(beschermdDoor(b, { bedrijf: "Fietsenmaker Péters" })).toMatchObject({ bron: "bellijst" });
    expect(beschermdDoor(b, { bedrijf: "Bakkerij Anders" })).toBeNull();
  });

  it("een te korte sleutel herkent niets", () => {
    expect(beschermdDoor(b, { bedrijf: "B.V." })).toBeNull();
  });

  it("niets opgegeven: niet beschermd", () => {
    expect(beschermdDoor(b, {})).toBeNull();
  });
});

describe("hulpjes", () => {
  it("normaalAdres en hostVan", () => {
    expect(normaalAdres("Jan Jansen <Jan+X@Acme.NL>")).toBe("jan@acme.nl");
    expect(normaalAdres("geen adres")).toBeNull();
    expect(hostVan("https://WWW.Acme.nl:8080/pad?q=1")).toBe("acme.nl");
    expect(hostVan("jan@sub.acme.nl")).toBe("sub.acme.nl");
    expect(hostVan("onzin")).toBeNull();
  });
});

describe("lijst voor Sellbird", () => {
  it("eerst domeinen, dan losse adressen die niet al onder een domein vallen", () => {
    expect(nooitBenaderenLijst(rijen)).toEqual(["acme.nl", "korenaar-bakkers.nl", "korenaar.nl", "piet@gmail.com"]);
  });
  it("leeg blijft leeg", () => {
    expect(nooitBenaderenLijst([])).toEqual([]);
  });
});

describe("een punt aan het eind van een adres of domein", () => {
  it("valt weg, zodat de lijst alleen geldige regels bevat", () => {
    expect(normaalAdres("Jan@Bakker.nl.")).toBe("jan@bakker.nl");
    expect(hostVan("jan@bakker.nl.")).toBe("bakker.nl");
    expect(nooitBenaderenLijst([{ bron: "klantenbord", sleutel: null, email: "jan@gmail.com.", domein: null }])).toEqual(["jan@gmail.com"]);
  });
});
