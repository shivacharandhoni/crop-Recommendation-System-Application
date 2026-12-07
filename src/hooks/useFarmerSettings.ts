import { useEffect, useState } from "react";
import type { UiLanguage } from "@/lib/farmerLocale";
import { hasPreferenceConsent } from "@/lib/cookieConsent";

const languageKey = "crop-recommendation-ui-language";
const countryKey = "crop-recommendation-country";
// A new key prevents a previously auto-detected OS theme from being mistaken for an explicit user choice.
const themeKey = "crop-recommendation-theme-choice";

export function useFarmerSettings() {
  const [language, setLanguageState] = useState<UiLanguage>(() => {
    if (!hasPreferenceConsent()) return "en";
    const value = localStorage.getItem(languageKey);
    return value === "hi" || value === "te" || value === "hr" || value === "fr" || value === "de" || value === "it" || value === "es" ? value : "en";
  });
  const [country, setCountryState] = useState(() => hasPreferenceConsent() ? localStorage.getItem(countryKey) || "IN" : "IN");
  const [dark, setDark] = useState(() => {
    const saved = hasPreferenceConsent() ? localStorage.getItem(themeKey) : null;
    return saved === "dark";
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.lang = language;
  }, [dark, language]);
  useEffect(() => {
    const onLanguage = (event: Event) => {
      const code = (event as CustomEvent<string>).detail;
      if (code === "en" || code === "hi" || code === "te" || code === "hr" || code === "fr" || code === "de" || code === "it" || code === "es") setLanguageState(code);
    };
    const onCountry = (event: Event) => { const code = (event as CustomEvent<string>).detail; if (code) setCountryState(code); };
    const onTheme = (event: Event) => setDark((event as CustomEvent<boolean>).detail);
    window.addEventListener("crop:language-changed", onLanguage);
    window.addEventListener("crop:country-changed", onCountry);
    window.addEventListener("crop:theme-changed", onTheme);
    return () => {
      window.removeEventListener("crop:language-changed", onLanguage);
      window.removeEventListener("crop:country-changed", onCountry);
      window.removeEventListener("crop:theme-changed", onTheme);
    };
  }, []);
  useEffect(() => {
    const syncPreferenceStorage = () => {
      if (hasPreferenceConsent()) {
        localStorage.setItem(languageKey, language); localStorage.setItem(countryKey, country); localStorage.setItem(themeKey, dark ? "dark" : "light");
      } else {
        localStorage.removeItem(languageKey); localStorage.removeItem(countryKey); localStorage.removeItem(themeKey);
      }
    };
    window.addEventListener("crop:consent-changed", syncPreferenceStorage);
    return () => window.removeEventListener("crop:consent-changed", syncPreferenceStorage);
  }, [language, country, dark]);
  const chooseDark = (value: boolean) => { if (hasPreferenceConsent()) localStorage.setItem(themeKey, value ? "dark" : "light"); setDark(value); window.dispatchEvent(new CustomEvent("crop:theme-changed", { detail: value })); };
  const setLanguage = (value: UiLanguage) => { setLanguageState(value); if (hasPreferenceConsent()) localStorage.setItem(languageKey, value); window.dispatchEvent(new CustomEvent("crop:language-changed", { detail: value })); };
  const setCountry = (value: string) => { setCountryState(value); if (hasPreferenceConsent()) localStorage.setItem(countryKey, value); window.dispatchEvent(new CustomEvent("crop:country-changed", { detail: value })); };
  return { language, setLanguage, country, setCountry, dark, setDark: chooseDark };
}
