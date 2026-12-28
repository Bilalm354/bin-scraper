/**
 * Public pages at /bins/<slug>, one per council with working reminders.
 * Written by hand, not read from the database, so nothing about a household
 * can reach a public page. Browser code imports this, so keep the large council
 * registry out of it. Add an entry when a council goes live.
 */
export interface CouncilPage {
  slug: string;
  /** Everyday place name, as people search for it. */
  place: string;
  /** The council's full name. */
  council: string;
  /** Bins and bags the texts name. Homes can have a different mix. */
  bins: string[];
}

export const COUNCIL_PAGES: CouncilPage[] = [
  {
    slug: "boston",
    place: "Boston",
    council: "Boston Borough Council",
    bins: [
      "Green refuse bin",
      "Blue recycling bin",
      "Purple-lidded paper and card bin",
      "Food waste caddy",
    ],
  },
  {
    slug: "city-of-bristol",
    place: "Bristol",
    council: "Bristol City Council",
    bins: [
      "Black wheelie bin",
      "Black recycling box",
      "Blue recycling bag",
      "Red recycling bag",
      "Brown food waste bin",
    ],
  },
  {
    slug: "bury",
    place: "Bury",
    council: "Bury Council",
    bins: ["Grey bin", "Blue bin", "Green bin", "Brown bin"],
  },
  {
    slug: "camden",
    place: "Camden",
    council: "Camden Council",
    bins: ["Rubbish", "Recycling", "Food waste"],
  },
  {
    slug: "croydon",
    place: "Croydon",
    council: "Croydon Council",
    bins: [
      "General rubbish",
      "Paper and card",
      "Glass, plastics, cans and cartons",
      "Food waste",
    ],
  },
  {
    slug: "leicester",
    place: "Leicester",
    council: "Leicester City Council",
    bins: ["Refuse", "Recycling"],
  },
  {
    slug: "mole-valley",
    place: "Mole Valley",
    council: "Mole Valley District Council",
    bins: [
      "Refuse (black bin)",
      "Recycling (green bin)",
      "Garden waste (brown lid)",
      "Food waste",
    ],
  },
  {
    slug: "north-lincolnshire",
    place: "North Lincolnshire",
    council: "North Lincolnshire Council",
    bins: [
      "General waste bin",
      "Plastic and cardboard bin",
      "Brown garden waste bin",
    ],
  },
  {
    slug: "north-northamptonshire",
    place: "North Northamptonshire",
    council: "North Northamptonshire Council",
    bins: ["General waste", "Recycling", "Garden waste"],
  },
  {
    slug: "pembrokeshire",
    place: "Pembrokeshire",
    council: "Pembrokeshire County Council",
    bins: [
      "Black or grey bags",
      "Blue box (paper)",
      "Blue bag (card)",
      "Red bag (metal, plastic and cartons)",
      "Green box (glass)",
      "Green food waste caddy",
    ],
  },
  {
    slug: "rochdale",
    place: "Rochdale",
    council: "Rochdale Borough Council",
    bins: [
      "General waste",
      "Paper and cardboard",
      "Glass and bottles",
      "Food and garden",
    ],
  },
  {
    slug: "south-oxfordshire",
    place: "South Oxfordshire",
    council: "South Oxfordshire District Council",
    bins: [
      "Grey bin",
      "Green bin",
      "Food bin",
      "Garden waste bin",
      "Textiles",
      "Small electrical items",
    ],
  },
  {
    slug: "st-helens",
    place: "St Helens",
    council: "St Helens Borough Council",
    bins: ["General waste", "Recycling"],
  },
  {
    slug: "west-suffolk",
    place: "West Suffolk",
    council: "West Suffolk Council",
    bins: ["Black bin", "Blue bin", "Green bin", "Food bin"],
  },
];

export function getCouncilPage(
  slug: string | null | undefined
): CouncilPage | null {
  return COUNCIL_PAGES.find((c) => c.slug === slug) ?? null;
}
