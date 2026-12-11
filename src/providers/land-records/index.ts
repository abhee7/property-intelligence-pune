import type { ProviderCheck } from "@/lib/providers/health";

export const MAHABHUMI_ACCESS_URL = "https://bhulekh.mahabhumi.gov.in/";
export const MAHABHUMI_SIGNED_COPY_URL = "https://digitalsatbara.mahabhumi.gov.in/";
export const MAHABHUMI_HOME_URL = "https://mahabhumi.gov.in/";

/**
 * Mahabhumi publishes no public API. 7/12, 8A, property card, mutation and map services sit behind
 * citizen portals that need a captcha, an OTP login or a paid wallet. Nothing here calls them.
 */
export const mahabhumi: ProviderCheck = {
  id: "mahabhumi",
  async check() {
    const enabled = process.env.ENABLE_MAHABHUMI?.trim().toLowerCase() === "true";
    const configured = !!process.env.MAHABHUMI_API_KEY?.trim() && !!process.env.MAHABHUMI_API_BASE_URL?.trim();
    const notes = !enabled
      ? "No public API exists. The official portals need a captcha, login or payment. Switched off; land facts come from uploaded documents."
      : !configured
        ? "Enabled, but MAHABHUMI_API_KEY and MAHABHUMI_API_BASE_URL are not both set. No public API exists, so access has to be requested from the department."
        : "Credentials are set, but integration awaits official API documentation. Nothing is called.";
    return {
      id: "mahabhumi", name: "Mahabhumi (Maharashtra land records)", category: "land-records" as const,
      state: "ACCESS_REQUEST_REQUIRED" as const, enabled, configured, lastError: null,
      docsUrl: MAHABHUMI_ACCESS_URL, costNote: "No API. Signed copies are paid per document on the official portal (about ₹15).",
      notes,
    };
  },
};

// OCR is already listed by the foundation as "ocr-tesseract"; not repeated here.
export const checks: ProviderCheck[] = [mahabhumi];
