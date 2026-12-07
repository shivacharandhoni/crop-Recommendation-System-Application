import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, LogOut, ShieldCheck, Trash2 } from "lucide-react";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useFarmerSettings } from "@/hooks/useFarmerSettings";
import { supabase } from "@/integrations/supabase/client";
import { UI_LANGUAGES, COUNTRIES, t } from "@/lib/farmerLocale";
import { appendWorkspaceEvent, clearCloudWorkspace, emptyProfile, loadWorkspace, syncWorkspaceEvents } from "@/lib/farmWorkspace";
import type { FarmProfile } from "@/lib/farmWorkspace";

const input = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground";
const CROPS = ["Rice", "Wheat", "Maize", "Cotton", "Sugarcane", "Pulses", "Soyabean", "Groundnut"];

export default function AccountPage() {
  const auth = useAuth();
  const settings = useFarmerSettings();
  const navigate = useNavigate();
  const tr = (key: string) => t(settings.language, key);
  const [profile, setProfile] = useState<FarmProfile>(emptyProfile());
  const [displayName, setDisplayName] = useState(String(auth.user?.user_metadata?.display_name ?? ""));
  const [syncEnabled, setSyncEnabled] = useState(localStorage.getItem("crop-recommendation-cloud-sync") === "true");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void loadWorkspace().then((workspace) => { if (!cancelled) setProfile(workspace.profile); });
    if (auth.user?.id) void supabase.from("profiles").select("display_name,country_code,preferred_language").eq("user_id", auth.user.id).maybeSingle().then(({ data }) => {
      if (cancelled || !data) return;
      setDisplayName(data.display_name || String(auth.user?.user_metadata?.display_name ?? ""));
      if (COUNTRIES.some((country) => country.code === data.country_code)) settings.setCountry(data.country_code);
      if (UI_LANGUAGES.some((language) => language.code === data.preferred_language)) settings.setLanguage(data.preferred_language as typeof settings.language);
    });
    return () => { cancelled = true; };
  }, [auth.user?.id]);
  useEffect(() => { if (auth.user?.id) setDisplayName(String(auth.user.user_metadata?.display_name ?? "")); }, [auth.user?.id]);

  const saveDetails = async () => {
    if (!auth.user || !Number.isFinite(profile.area) || profile.area < 0 || profile.area > 100000 || !Number.isFinite(profile.ph) || profile.ph < 0 || profile.ph > 14 || [profile.nitrogen, profile.phosphorus, profile.potassium].some((value) => !Number.isFinite(value) || value < 0 || value > 500)) {
      setError(tr("accountValidation")); setFeedback(""); return;
    }
    setBusy(true); setError(""); setFeedback("");
    const next = { ...profile, preferredLanguage: settings.language, countryCode: settings.country, farmerName: displayName.trim(), updatedAt: new Date().toISOString() };
    try {
      const { error: nameError } = await supabase.auth.updateUser({ data: { display_name: displayName.trim() } });
      if (nameError) throw nameError;
      const { error: profileError } = await supabase.from("profiles").upsert({
        user_id: auth.user.id,
        display_name: displayName.trim(),
        country_code: settings.country,
        preferred_language: settings.language,
      });
      if (profileError) throw profileError;
      await appendWorkspaceEvent("profile", "farm-profile", next);
      setProfile(next);
      if (syncEnabled) {
        try {
          await syncWorkspaceEvents(auth.user.id);
          setFeedback(tr("accountCloudSaved"));
        } catch {
          setFeedback(tr("accountLocalPending"));
        }
      } else setFeedback(tr("accountLocalSaved"));
    } catch {
      setError(tr("accountSaveError"));
    } finally { setBusy(false); }
  };

  const requestDeletion = async () => {
    if (!auth.user) return;
    if (!window.confirm(tr("confirmDeletionRequest"))) return;
    setBusy(true); setError(""); setFeedback("");
    const { error: requestError } = await supabase.from("account_deletion_requests").insert({ user_id: auth.user.id });
    setBusy(false);
    if (requestError) { setError(tr("deletionRequestError")); return; }
    setFeedback(tr("deletionRequestSent"));
  };

  const deleteFarmData = async () => {
    if (!window.confirm(tr("deleteFarmConfirm"))) return;
    setBusy(true); setError("");
    try { await clearCloudWorkspace(); navigate("/", { replace: true }); }
    catch { setError(tr("deleteFarmError")); }
    finally { setBusy(false); }
  };

  const logout = async () => {
    setBusy(true); setError("");
    try { await auth.signOut(); navigate("/", { replace: true }); }
    catch { setError(tr("authGenericError")); }
    finally { setBusy(false); }
  };

  if (!auth.verified || !auth.user) return null;
  return <div className="min-h-screen bg-background text-foreground"><main className="mx-auto min-h-[75vh] max-w-4xl px-4 py-7 sm:px-6 sm:py-10">
    <Link to="/" className="text-sm font-semibold text-emerald-800 underline">{tr("backHome")}</Link>
    <header className="mt-5 flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-3xl font-extrabold">{tr("accountTitle")}</h1><p className="mt-1 text-sm text-muted-foreground">{tr("accountSubtitle")}</p></div><Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void logout()}><LogOut className="mr-2 h-4 w-4" />{tr("authSignOut")}</Button></header>
    {(feedback || error) && <p role={error ? "alert" : "status"} className={`mt-5 rounded-xl p-3 text-sm ${error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-900"}`}>{error || feedback}</p>}
    <section className="mt-6 rounded-3xl border bg-card p-5 shadow-sm sm:p-7"><div className="flex items-start gap-3"><ShieldCheck className="mt-1 h-5 w-5 text-emerald-800"/><div><h2 className="text-xl font-bold">{tr("accountIdentity")}</h2><p className="mt-1 break-all text-muted-foreground">{auth.user.email}</p><p className="mt-2 inline-flex items-center gap-1 text-sm text-emerald-800"><CheckCircle2 className="h-4 w-4"/>{tr("authVerifiedBadge")}</p></div></div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">{tr("farmerName")}<input className={`${input} mt-1 font-normal`} autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={80}/></label><label className="text-sm font-semibold">{tr("country")}<select className={`${input} mt-1 font-normal`} value={settings.country} onChange={(event) => settings.setCountry(event.target.value)}>{COUNTRIES.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label><label className="text-sm font-semibold">{tr("language")}<select className={`${input} mt-1 font-normal`} value={settings.language} onChange={(event) => settings.setLanguage(event.target.value as typeof settings.language)}>{UI_LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.native}</option>)}</select></label></div>
    </section>
    <section className="mt-5 rounded-3xl border bg-card p-5 shadow-sm sm:p-7"><h2 className="text-xl font-bold">{tr("profile")}</h2><p className="mt-1 text-sm text-muted-foreground">{tr("accountProfileHelp")}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">{tr("state")}<input className={`${input} mt-1 font-normal`} value={profile.state} onChange={(event) => setProfile({ ...profile, state: event.target.value })} maxLength={100}/></label><label className="text-sm font-semibold">{tr("district")}<input className={`${input} mt-1 font-normal`} value={profile.district} onChange={(event) => setProfile({ ...profile, district: event.target.value })} maxLength={100}/></label><label className="text-sm font-semibold">{tr("land")}<input className={`${input} mt-1 font-normal`} type="number" min="0.01" max="100000" step="0.01" value={profile.area || ""} onChange={(event) => setProfile({ ...profile, area: Number(event.target.value) })}/></label><label className="text-sm font-semibold">{tr("areaUnit")}<select className={`${input} mt-1 font-normal`} value={profile.areaUnit} onChange={(event) => setProfile({ ...profile, areaUnit: event.target.value as FarmProfile["areaUnit"] })}><option value="ha">{tr("hectares")}</option><option value="acre">{tr("acres")}</option></select></label><label className="text-sm font-semibold">{tr("soil")}<select className={`${input} mt-1 font-normal`} value={profile.soilType} onChange={(event) => setProfile({ ...profile, soilType: event.target.value })}><option value="">—</option>{["Clay", "Loam", "Sandy Loam", "Black Soil", "Red Soil", "Alluvial"].map((soil) => <option key={soil}>{soil}</option>)}</select></label><label className="text-sm font-semibold">{tr("ph")}<input className={`${input} mt-1 font-normal`} type="number" min="0" max="14" step="0.1" value={profile.ph} onChange={(event) => setProfile({ ...profile, ph: Number(event.target.value) })}/></label>{(["nitrogen", "phosphorus", "potassium"] as const).map((key) => <label key={key} className="text-sm font-semibold">{tr(key)}<input className={`${input} mt-1 font-normal`} type="number" min="0" max="500" step="1" value={profile[key]} onChange={(event) => setProfile({ ...profile, [key]: Number(event.target.value) })}/></label>)}<label className="text-sm font-semibold sm:col-span-2">{tr("usualCrops")}<select multiple className={`${input} mt-1 h-32 font-normal`} value={profile.usualCrops} onChange={(event) => setProfile({ ...profile, usualCrops: Array.from(event.target.selectedOptions, (option) => option.value) })}>{CROPS.map((crop) => <option key={crop} value={crop}>{crop}</option>)}</select><span className="mt-1 block text-xs font-normal text-muted-foreground">{tr("accountMultiSelect")}</span></label></div>
      <div className="mt-5 flex flex-wrap items-center gap-3"><Button disabled={busy} className="min-h-11 bg-emerald-800" onClick={() => void saveDetails()}>{busy ? tr("loading") : tr("saveProfile")}</Button><span className="text-sm text-muted-foreground">{syncEnabled ? tr("accountSyncOn") : tr("accountLocalMode")}</span></div>
    </section>
    <section className="mt-5 rounded-3xl border border-amber-300 bg-amber-50 p-5 sm:p-7"><h2 className="text-xl font-bold text-amber-950">{tr("accountDataActions")}</h2><p className="mt-2 text-sm leading-6 text-amber-950">{tr("accountDeletionHelp")}</p><div className="mt-4 flex flex-wrap gap-3"><Button variant="outline" disabled={busy} onClick={() => void requestDeletion()}>{tr("requestAccountDeletion")}</Button><Button variant="outline" className="border-red-400 text-red-800" disabled={busy} onClick={() => void deleteFarmData()}><Trash2 className="mr-2 h-4 w-4"/>{tr("deleteFarmData")}</Button></div></section>
  </main><SiteFooter/></div>;
}
