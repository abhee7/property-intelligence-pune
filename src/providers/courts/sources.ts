export interface CourtSource {
  id: "ecourts-official" | "njdg" | "ecourtsindia";
  name: string;
  access: string;
  cost: string;
  can: string[];
  cannot: string[];
  docsUrl: string;
}

export const COURT_SOURCES: CourtSource[] = [
  {
    id: "ecourts-official",
    name: "eCourts services portal (ecourts.gov.in)",
    access: "Public web portal; every case-status search needs a captcha. There is no public API. An access request to the eCourts project is needed for programmatic use.",
    cost: "Free",
    can: ["Look up a case by CNR or party name by hand, on the official site"],
    cannot: ["Be called by this app (captcha, no API)", "Be scraped or have its captcha bypassed"],
    docsUrl: "https://services.ecourts.gov.in/ecourtindia_v6/",
  },
  {
    id: "njdg",
    name: "National Judicial Data Grid (NJDG)",
    access: "Public dashboards with aggregate pendency and disposal statistics.",
    cost: "Free",
    can: ["Show court-wide pending and disposed case counts"],
    cannot: ["Say anything about one property or one party", "Be used as evidence of a dispute on a property"],
    docsUrl: "https://njdg.ecourts.gov.in/",
  },
  {
    id: "ecourtsindia",
    name: "eCourtsIndia partner API (third party)",
    access: "API key in ECOURTS_API_KEY. Searches run only when a reviewer clicks Search; a reviewer then links a case to a property by hand.",
    cost: "Billed per call (about ₹0.60 per search, ₹1.50 per case detail)",
    can: ["Search live case records by party or text", "Fetch a case with hearings and orders"],
    cannot: ["Match a person to a case automatically; similar names are only candidates", "Run for free"],
    docsUrl: "https://ecourtsindia.com/",
  },
];
