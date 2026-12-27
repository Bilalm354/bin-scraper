/**
 * Holiday changes and collection frequencies shown on /bins/<slug>.
 *
 * Every line is copied by hand from the council's own site, linked in `source`.
 * Never fill this in from `upcoming_collections`: most councils have a single
 * address in the database, so its dates are one household's schedule.
 *
 * Holiday changes disappear by themselves after `showUntil`. Update them when
 * the council publishes the next ones, and set `checkedOn` to the day you read
 * the page.
 */
export interface HolidayChange {
  /** Usual collection date, YYYY-MM-DD. */
  usual: string;
  /** New collection date, YYYY-MM-DD. */
  revised: string;
  /** Last possible new date, when the council gives a range. */
  revisedTo?: string;
  /** Only these bins move. Left out when every bin does. */
  bins?: string;
}

export interface HolidayTable {
  /** Part of the council the table covers. Left out when it covers all of it. */
  area?: string;
  changes: HolidayChange[];
}

export interface CouncilHolidays {
  title: string;
  tables: HolidayTable[];
  notes: string[];
  source: string;
  checkedOn: string;
  /** Last day this is worth showing, YYYY-MM-DD. */
  showUntil: string;
}

export interface CouncilFacts {
  /** The council's page for looking up a collection day. */
  checkUrl: string;
  frequencies?: {
    rows: { bin: string; howOften: string }[];
    /** Set when the council's bins are not all listed. */
    partial?: boolean;
    source: string;
    checkedOn: string;
  };
  /** Time bins must be out by, in the council's words. */
  outBy?: string;
  holidays?: CouncilHolidays;
}

const CHRISTMAS = "Christmas and New Year changes";
const CHECKED = "2026-12-25";

/** Croydon, South Oxfordshire and West Suffolk each publish these same dates. */
const DELAYED_UNTIL_18_JANUARY: HolidayChange[] = [
  { usual: "2026-12-25", revised: "2026-12-29" },
  { usual: "2026-12-28", revised: "2026-12-30" },
  { usual: "2026-12-29", revised: "2026-12-31" },
  { usual: "2026-12-30", revised: "2027-01-02" },
  { usual: "2026-12-31", revised: "2027-01-04" },
  { usual: "2027-01-01", revised: "2027-01-05" },
  { usual: "2027-01-04", revised: "2027-01-06" },
  { usual: "2027-01-05", revised: "2027-01-07" },
  { usual: "2027-01-06", revised: "2027-01-08" },
  { usual: "2027-01-07", revised: "2027-01-09" },
  { usual: "2027-01-08", revised: "2027-01-11" },
  { usual: "2027-01-11", revised: "2027-01-12" },
  { usual: "2027-01-12", revised: "2027-01-13" },
  { usual: "2027-01-13", revised: "2027-01-14" },
  { usual: "2027-01-14", revised: "2027-01-15" },
  { usual: "2027-01-15", revised: "2027-01-16" },
];

export const COUNCIL_FACTS: Record<string, CouncilFacts> = {
  boston: {
    checkUrl: "https://www.boston.gov.uk/findwastecollections",
    outBy: "5:30am",
    holidays: {
      title: CHRISTMAS,
      tables: [
        {
          changes: [
            {
              usual: "2026-12-25",
              revised: "2026-12-28",
              bins: "Green bin or black sacks",
            },
            {
              usual: "2026-12-28",
              revised: "2026-12-29",
              revisedTo: "2027-01-02",
              bins: "Purple or purple-lidded bin",
            },
          ],
        },
      ],
      notes: [
        "Food caddy collections have moved for some homes too. Check your own dates with the council.",
      ],
      source: "https://www.boston.gov.uk/article/21671/Bin-Collection-Calendar",
      checkedOn: CHECKED,
      showUntil: "2027-01-02",
    },
  },
  "city-of-bristol": {
    checkUrl:
      "https://bristolwastecompany.co.uk/household/bins-and-recycling-collection-days/",
    frequencies: {
      rows: [
        { bin: "Recycling", howOften: "Weekly" },
        { bin: "General waste", howOften: "Every 2 weeks" },
      ],
      partial: true,
      source:
        "https://bristolwastecompany.co.uk/household/bins-and-recycling-collection-days/",
      checkedOn: CHECKED,
    },
    holidays: {
      title: CHRISTMAS,
      tables: [],
      notes: [
        "Your bin day changes for a few weeks. Check your new dates on the collection calendar.",
        "Paid garden waste collections are paused from 21 December and restart on 25 January.",
      ],
      source: "https://bristolwastecompany.co.uk/household/festive/",
      checkedOn: CHECKED,
      showUntil: "2027-01-24",
    },
  },
  bury: {
    checkUrl:
      "https://www.bury.gov.uk/waste-and-recycling/bin-collection-days-and-alerts",
    frequencies: {
      rows: [
        { bin: "Grey, general waste", howOften: "Every 3 weeks" },
        { bin: "Green, paper and card", howOften: "Every 3 weeks" },
        { bin: "Blue, mixed recycling", howOften: "Every 3 weeks" },
        { bin: "Brown, garden and food", howOften: "Every 2 weeks" },
      ],
      source:
        "https://www.bury.gov.uk/waste-and-recycling/what-your-council-does-household-waste-bin-collection",
      checkedOn: CHECKED,
    },
    holidays: {
      title: CHRISTMAS,
      tables: [],
      notes: [
        "Grey, green and blue bins have a different date for most homes. Check yours with the council.",
        "Brown bins are not collected from 21 December to 1 January.",
      ],
      source:
        "https://www.bury.gov.uk/waste-and-recycling/bin-collection-days-and-alerts",
      checkedOn: CHECKED,
      showUntil: "2027-01-16",
    },
  },
  camden: {
    checkUrl: "https://www.camden.gov.uk/check-collection-day",
    holidays: {
      title: CHRISTMAS,
      tables: [
        {
          changes: [
            { usual: "2026-12-25", revised: "2026-12-27" },
            { usual: "2027-01-01", revised: "2027-01-02" },
          ],
        },
      ],
      notes: ["Normal days start again on Monday 4 January."],
      source: "https://www.camden.gov.uk/check-collection-day",
      checkedOn: CHECKED,
      showUntil: "2027-01-03",
    },
  },
  croydon: {
    checkUrl:
      "https://service.croydon.gov.uk/wasteservices/w/webpage/bin-day-enter-address",
    outBy: "6am",
    frequencies: {
      rows: [
        { bin: "Rubbish, grey lid", howOften: "Every 2 weeks" },
      ],
      partial: true,
      source:
        "https://www.croydon.gov.uk/rubbish-and-recycling/bins/rubbish-bins/house-rubbish-collections",
      checkedOn: CHECKED,
    },
    holidays: {
      title: CHRISTMAS,
      // The council's page says "Thursday 31 January (New Years Eve)" for 31 December.
      tables: [{ changes: DELAYED_UNTIL_18_JANUARY }],
      notes: ["Normal days start again on Monday 18 January."],
      source:
        "https://www.croydon.gov.uk/rubbish-and-recycling/christmas-and-new-year-rubbish-and-recycling-services",
      checkedOn: CHECKED,
      showUntil: "2027-01-17",
    },
  },
  leicester: {
    checkUrl:
      "https://www.leicester.gov.uk/bins-waste-and-recycling/household-waste-and-recycling-collections",
    outBy: "7am",
    frequencies: {
      rows: [{ bin: "Waste and recycling", howOften: "Weekly" }],
      source:
        "https://www.leicester.gov.uk/bins-waste-and-recycling/household-waste-and-recycling-collections",
      checkedOn: CHECKED,
    },
    holidays: {
      title: CHRISTMAS,
      tables: [
        {
          changes: [
            { usual: "2026-12-22", revised: "2026-12-21" },
            { usual: "2026-12-23", revised: "2026-12-22" },
            { usual: "2026-12-24", revised: "2026-12-23" },
            { usual: "2026-12-25", revised: "2026-12-24" },
            { usual: "2026-12-29", revised: "2026-12-28" },
            { usual: "2026-12-30", revised: "2026-12-29" },
            { usual: "2026-12-31", revised: "2026-12-30" },
            { usual: "2027-01-01", revised: "2026-12-31" },
          ],
        },
      ],
      notes: ["Normal days start again on Tuesday 5 January."],
      source:
        "https://www.leicester.gov.uk/bins-waste-and-recycling/christmas-and-new-year-waste-and-recycling-collections",
      checkedOn: CHECKED,
      showUntil: "2027-01-04",
    },
  },
  "mole-valley": {
    checkUrl: "https://myproperty.molevalley.gov.uk/molevalley/",
    outBy: "6am",
    frequencies: {
      rows: [
        { bin: "Recycling", howOften: "Every 2 weeks" },
        { bin: "Refuse", howOften: "Every 2 weeks" },
        { bin: "Food waste", howOften: "Weekly" },
      ],
      partial: true,
      source:
        "https://www.molevalley.gov.uk/bins-recycling/calendar-collection-day/",
      checkedOn: "2026-12-27",
    },
    holidays: {
      title: "Christmas and New Year",
      tables: [],
      notes: [
        "No changes. The council's calendar shows collections on their usual days.",
      ],
      source:
        "https://www.molevalley.gov.uk/bins-recycling/calendar-collection-day/",
      checkedOn: "2026-12-27",
      showUntil: "2027-01-03",
    },
  },
  "north-lincolnshire": {
    checkUrl:
      "https://www.northlincs.gov.uk/bins-waste-and-recycling/bin-and-box-collection-dates/",
    outBy: "7am",
    frequencies: {
      rows: [
        { bin: "Green or grey, general waste", howOften: "Every 2 weeks" },
        { bin: "Burgundy, recycling", howOften: "Every 2 weeks" },
        { bin: "Brown, garden and food", howOften: "Weekly" },
      ],
      source: "https://www.northlincs.gov.uk/bins-waste-and-recycling/simply-recycling/",
      checkedOn: CHECKED,
    },
    holidays: {
      title: CHRISTMAS,
      tables: [],
      notes: [
        "Dates may change over bank holidays. Look up your address with the council: bank holiday weeks are marked with a star.",
      ],
      source:
        "https://www.northlincs.gov.uk/bins-waste-and-recycling/bin-and-box-collection-dates/",
      checkedOn: CHECKED,
      showUntil: "2027-01-16",
    },
  },
  "north-northamptonshire": {
    checkUrl: "https://www.northnorthants.gov.uk/bins/bin-collection-day",
    frequencies: {
      rows: [
        { bin: "Garden waste (paid)", howOften: "Every 2 weeks" },
      ],
      partial: true,
      source: "https://www.northnorthants.gov.uk/bins/garden-waste",
      checkedOn: CHECKED,
    },
    holidays: {
      title: CHRISTMAS,
      tables: [
        {
          area: "Corby, East Northamptonshire and Kettering",
          changes: [
            { usual: "2026-12-21", revised: "2026-12-19" },
            { usual: "2026-12-22", revised: "2026-12-21" },
            { usual: "2026-12-23", revised: "2026-12-22" },
            { usual: "2026-12-24", revised: "2026-12-23" },
            { usual: "2026-12-25", revised: "2026-12-24" },
            { usual: "2027-01-01", revised: "2027-01-02" },
          ],
        },
        {
          area: "Wellingborough",
          changes: [
            { usual: "2026-12-22", revised: "2026-12-21" },
            { usual: "2026-12-23", revised: "2026-12-22" },
            { usual: "2026-12-24", revised: "2026-12-23" },
            { usual: "2026-12-25", revised: "2026-12-24" },
            { usual: "2026-12-29", revised: "2026-12-28" },
            { usual: "2026-12-30", revised: "2026-12-29" },
            { usual: "2026-12-31", revised: "2026-12-30" },
            { usual: "2027-01-01", revised: "2026-12-31" },
          ],
        },
      ],
      notes: ["Garden waste collections start again on Monday 4 January."],
      source: "https://www.northnorthants.gov.uk/christmas/bin-service-over-christmas",
      checkedOn: CHECKED,
      showUntil: "2027-01-03",
    },
  },
  pembrokeshire: {
    checkUrl:
      "https://www.pembrokeshire.gov.uk/waste-collections/waste-calendar-lookup",
    holidays: {
      title: CHRISTMAS,
      tables: [],
      notes: [
        "Look up your address on the council's calendar. Any change to your usual day is in red with a star.",
      ],
      source:
        "https://www.pembrokeshire.gov.uk/waste-collections/waste-calendar-lookup",
      checkedOn: CHECKED,
      showUntil: "2027-01-16",
    },
  },
  rochdale: {
    checkUrl: "https://www.rochdale.gov.uk/bins-recycling/bins-collected",
    outBy: "7am",
    holidays: {
      title: CHRISTMAS,
      tables: [
        {
          changes: [
            { usual: "2026-12-25", revised: "2026-12-28" },
            { usual: "2027-01-01", revised: "2027-01-04" },
          ],
        },
      ],
      notes: [],
      source:
        "https://www.rochdale.gov.uk/news/article/707/changes-to-council-services-for-christmas-and-new-year",
      checkedOn: CHECKED,
      showUntil: "2027-01-04",
    },
  },
  "south-oxfordshire": {
    checkUrl:
      "https://www.southoxon.gov.uk/south-oxfordshire-district-council/recycling-rubbish-and-waste/when-is-your-collection-day/",
    outBy: "6am",
    frequencies: {
      rows: [
        { bin: "Food bin", howOften: "Weekly" },
        { bin: "Green, recycling", howOften: "Every 2 weeks" },
        { bin: "Non-recyclable waste", howOften: "Every 2 weeks" },
      ],
      source:
        "https://www.southoxon.gov.uk/south-oxfordshire-district-council/recycling-rubbish-and-waste/when-is-your-collection-day/",
      checkedOn: CHECKED,
    },
    holidays: {
      title: CHRISTMAS,
      tables: [{ changes: DELAYED_UNTIL_18_JANUARY }],
      notes: [
        "Garden waste is not collected from 25 December to 10 January.",
        "Normal days start again on Monday 18 January.",
      ],
      source:
        "https://www.southoxon.gov.uk/south-oxfordshire-district-council/recycling-rubbish-and-waste/christmaswaste/",
      checkedOn: CHECKED,
      showUntil: "2027-01-17",
    },
  },
  "st-helens": {
    checkUrl:
      "https://www.sthelens.gov.uk/article/3473/Check-your-collection-dates",
    outBy: "6:30am",
    frequencies: {
      rows: [
        { bin: "Brown bin", howOften: "Every 2 weeks" },
        { bin: "Recycling bags, box and food caddy", howOften: "Weekly" },
      ],
      source:
        "https://www.sthelens.gov.uk/article/2825/Recycling-Waste-Service-Standards",
      checkedOn: CHECKED,
    },
    holidays: {
      title: CHRISTMAS,
      tables: [],
      notes: [
        "The council has a Christmas and New Year calendar to download. Check it for your dates.",
      ],
      source:
        "https://www.sthelens.gov.uk/article/3473/Check-your-collection-dates",
      checkedOn: CHECKED,
      showUntil: "2027-01-16",
    },
  },
  "west-suffolk": {
    checkUrl: "https://www.westsuffolk.gov.uk/bins/when-are-my-bins-emptied.cfm",
    outBy: "6am",
    frequencies: {
      rows: [
        { bin: "Food caddy", howOften: "Weekly" },
        { bin: "Black, general waste", howOften: "Every 2 weeks" },
        { bin: "Blue, mixed recycling", howOften: "Every 4 weeks" },
        { bin: "Green lid, paper and card", howOften: "Every 4 weeks" },
        { bin: "Garden waste (paid)", howOften: "Every 2 weeks" },
      ],
      source: "https://www.westsuffolk.gov.uk/bins/when-are-my-bins-emptied.cfm",
      checkedOn: CHECKED,
    },
    holidays: {
      title: CHRISTMAS,
      tables: [{ changes: DELAYED_UNTIL_18_JANUARY }],
      notes: ["Normal days start again on Monday 18 January."],
      source: "https://www.westsuffolk.gov.uk/bins/when-are-my-bins-emptied.cfm",
      checkedOn: CHECKED,
      showUntil: "2027-01-17",
    },
  },
};

/** The council's holiday changes that still matter today, or null. */
export function getCurrentHolidays(
  slug: string,
  todayStr: string
): CouncilHolidays | null {
  const holidays = COUNCIL_FACTS[slug]?.holidays;
  if (!holidays || todayStr > holidays.showUntil) return null;
  const tables = holidays.tables
    .map((table) => ({
      ...table,
      // Keep a row until both its dates have gone, so nobody misses a move.
      changes: table.changes.filter(
        (c) => c.usual >= todayStr || (c.revisedTo ?? c.revised) >= todayStr
      ),
    }))
    .filter((table) => table.changes.length > 0);
  if (tables.length === 0 && holidays.notes.length === 0) return null;
  return { ...holidays, tables };
}
