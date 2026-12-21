/** ISO 3166-1 alpha-2 codes where all four signals default to denied: EU 27 + EEA (IS, LI, NO) + UK + CH. */
export const CONSENT_DENIED_REGIONS = [
  // EU 27
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  // Rest of the EEA
  "IS", "LI", "NO",
  // United Kingdom (Google uses GB) and Switzerland
  "GB", "CH",
] as const;

export function geoConsentFor(country: string | null): "denied" | "granted" | null {
  const code = country?.trim().toUpperCase();
  if (!code) return null;
  return CONSENT_DENIED_REGIONS.some((region) => region === code) ? "denied" : "granted";
}
