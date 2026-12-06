import { useEffect, useState } from "react";
import { useFarmerSettings } from "@/hooks/useFarmerSettings";
import { t } from "@/lib/farmerLocale";
import { COOKIE_CONSENT_KEY, readConsent } from "@/lib/cookieConsent";
import type { ConsentChoice } from "@/lib/cookieConsent";

export default function CookieConsent() {
  const { language } = useFarmerSettings();
  const tr = (key: string) => t(language, key);
  const [choice, setChoice] = useState<ConsentChoice | null>(() => readConsent());
  const [customizing, setCustomizing] = useState(false);
  const [preferences, setPreferences] = useState(false);

  const save = (allowPreferences: boolean) => {
    const next: ConsentChoice = { essential: true, preferences: allowPreferences, analytics: false, savedAt: new Date().toISOString() };
    localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(next));
    setChoice(next); setCustomizing(false);
    window.dispatchEvent(new CustomEvent("crop:consent-changed", { detail: next }));
  };

  useEffect(() => {
    const open = () => { setPreferences(readConsent()?.preferences ?? false); setCustomizing(true); };
    window.addEventListener("crop:manage-cookies", open);
    return () => window.removeEventListener("crop:manage-cookies", open);
  }, []);

  if (choice && !customizing) return null;
  return <>
    {customizing && <div className="fixed inset-0 z-[100] grid place-items-end bg-black/50 p-3 sm:place-items-center" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCustomizing(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="cookie-settings-title" className="w-full max-w-lg rounded-3xl bg-background p-5 shadow-2xl sm:p-7">
        <h2 id="cookie-settings-title" className="text-xl font-bold text-foreground">{tr("cookieCustomizeTitle")}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{tr("cookieExplain")}</p>
        <div className="mt-5 space-y-3">
          <div className="rounded-xl border p-4"><div className="flex justify-between gap-4"><strong>{tr("cookieEssential")}</strong><span className="text-sm font-semibold text-emerald-800">{tr("cookieAlwaysOn")}</span></div><p className="mt-1 text-sm text-muted-foreground">{tr("cookieEssentialDetails")}</p></div>
          <label className="block rounded-xl border p-4"><span className="flex items-center justify-between gap-4"><strong>{tr("cookiePreferences")}</strong><input type="checkbox" checked={preferences} onChange={(event) => setPreferences(event.target.checked)} aria-label={tr("cookiePreferences")}/></span><span className="mt-1 block text-sm text-muted-foreground">{tr("cookiePreferencesDetails")}</span></label>
          <div className="rounded-xl border p-4"><div className="flex justify-between gap-4"><strong>{tr("cookieAnalytics")}</strong><span className="text-sm text-muted-foreground">{tr("cookieNotConfigured")}</span></div><p className="mt-1 text-sm text-muted-foreground">{tr("cookieAnalyticsDetails")}</p></div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => save(false)} className="min-h-11 rounded-xl border px-4 font-semibold">{tr("cookieReject")}</button><button type="button" onClick={() => save(preferences)} className="min-h-11 rounded-xl bg-emerald-800 px-4 font-semibold text-white">{tr("cookieSaveChoices")}</button></div>
      </section>
    </div>}
    {!choice && !customizing && <section role="dialog" aria-modal="false" aria-labelledby="cookie-title" className="fixed inset-x-3 bottom-3 z-[90] mx-auto max-w-4xl rounded-3xl border border-stone-200 bg-background p-5 shadow-2xl sm:inset-x-6 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="max-w-2xl"><h2 id="cookie-title" className="text-lg font-bold text-foreground">{tr("cookieTitle")}</h2><p className="mt-1 text-sm leading-5 text-muted-foreground">{tr("cookieSummary")}</p></div><div className="grid grid-cols-1 gap-2 sm:min-w-[360px] sm:grid-cols-3"><button type="button" onClick={() => save(true)} className="min-h-11 rounded-xl bg-emerald-800 px-3 font-bold text-white">{tr("cookieAccept")}</button><button type="button" onClick={() => save(false)} className="min-h-11 rounded-xl border px-3 font-semibold">{tr("cookieReject")}</button><button type="button" onClick={() => { setPreferences(readConsent()?.preferences ?? false); setCustomizing(true); }} className="min-h-11 rounded-xl border px-3 font-semibold">{tr("cookieCustomize")}</button></div></div>
    </section>}
  </>;
}
