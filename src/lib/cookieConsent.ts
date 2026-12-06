export const COOKIE_CONSENT_KEY = "crop-recommendation-cookie-consent-v1";
export type ConsentChoice = { essential: true; preferences: boolean; analytics: false; savedAt: string };

export function readConsent(): ConsentChoice | null {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<ConsentChoice>;
    if (value.essential !== true || typeof value.preferences !== "boolean") return null;
    return { essential: true, preferences: value.preferences, analytics: false, savedAt: String(value.savedAt ?? "") };
  } catch { return null; }
}

export function hasPreferenceConsent() { return readConsent()?.preferences === true; }
