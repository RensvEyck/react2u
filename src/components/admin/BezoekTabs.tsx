import Tabs from "./Tabs";

/** Tabs bovenaan de bezoekschermen. `warm` toont hoeveel warme bedrijven er zijn, `klanten` hoeveel klanten bezoek hebben (0071). */
export default function BezoekTabs({ active, warm, klanten }: { active: "overzicht" | "bedrijven" | "klanten"; warm?: number; klanten?: number }) {
  return (
    <Tabs
      label="Bezoek-onderdelen"
      active={active}
      tabs={[
        { key: "overzicht", label: "Overzicht", href: "/admin/bezoek" },
        { key: "bedrijven", label: "Bedrijven", href: "/admin/bezoek/bedrijven", badge: warm },
        { key: "klanten", label: "Klanten", href: "/admin/bezoek/klanten", badge: klanten },
      ]}
    />
  );
}
