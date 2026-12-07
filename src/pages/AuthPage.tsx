import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Eye, EyeOff, Leaf, Loader2, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import TurnstileWidget from "@/components/TurnstileWidget";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useFarmerSettings } from "@/hooks/useFarmerSettings";
import { t, UI_LANGUAGES } from "@/lib/farmerLocale";

type Screen = "login" | "signup" | "verify" | "forgot" | "reset";
const captchaEnabled = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);
const passwordSymbols = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";

function authRedirect(path: string) {
  const configuredSite = import.meta.env.VITE_SITE_URL?.trim();
  try {
    const site = new URL(configuredSite || window.location.origin);
    const isLocal = site.hostname === "localhost" || site.hostname === "127.0.0.1";
    if (site.protocol === "https:" || isLocal) return new URL(path, site.origin).toString();
  } catch { /* Use the current app origin if the optional public URL is invalid. */ }
  return new URL(path, window.location.origin).toString();
}
const signupCopy: Record<string, Record<string, string>> = {
  en: { show: "Show password", hide: "Hide password", strength: "Password strength", weak: "Weak", fair: "Fair", good: "Good", strong: "Strong", match: "Passwords match.", length: "At least 12 characters", lower: "A lowercase letter", upper: "An uppercase letter", number: "A number", symbol: "A symbol", missing: "Add the missing requirement:", mismatch: "The passwords do not match yet.", provider: "Supabase also checks password rules on its server. The project policy must be configured to match these requirements." },
  hi: { show: "पासवर्ड दिखाएँ", hide: "पासवर्ड छिपाएँ", strength: "पासवर्ड की मज़बूती", weak: "कमज़ोर", fair: "ठीक", good: "अच्छा", strong: "मज़बूत", match: "दोनों पासवर्ड मेल खाते हैं।", length: "कम से कम 12 अक्षर", lower: "एक छोटा अक्षर", upper: "एक बड़ा अक्षर", number: "एक अंक", symbol: "एक चिन्ह", missing: "यह शर्त पूरी करें:", mismatch: "दोनों पासवर्ड अभी मेल नहीं खाते।", provider: "Supabase सर्वर पर भी पासवर्ड की जाँच करता है। प्रोजेक्ट की नीति में ये शर्तें सेट होनी चाहिए।" },
  te: { show: "పాస్‌వర్డ్ చూపించండి", hide: "పాస్‌వర్డ్ దాచండి", strength: "పాస్‌వర్డ్ బలం", weak: "బలహీనం", fair: "సరే", good: "మంచిది", strong: "బలమైనది", match: "రెండు పాస్‌వర్డ్‌లు సరిపోలాయి.", length: "కనీసం 12 అక్షరాలు", lower: "ఒక చిన్న అక్షరం", upper: "ఒక పెద్ద అక్షరం", number: "ఒక అంకె", symbol: "ఒక గుర్తు", missing: "ఈ అవసరాన్ని పూర్తి చేయండి:", mismatch: "రెండు పాస్‌వర్డ్‌లు ఇంకా సరిపోలలేదు.", provider: "Supabase సర్వర్‌లో కూడా పాస్‌వర్డ్‌ను తనిఖీ చేస్తుంది. ప్రాజెక్ట్ విధానంలో ఈ అవసరాలను సెట్ చేయాలి." },
};

function safeReturnTo(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/account";
  return value;
}

function genericAuthError(error: unknown, language: ReturnType<typeof useFarmerSettings>["language"]) {
  const message = error && typeof error === "object" && "message" in error ? String(error.message) : "";
  const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 0;
  if (status === 429 || /rate limit|too many requests|too many attempts/i.test(message)) return t(language, "authRateLimited");
  if (/weakpassword|weak password|password.*(requirement|too short|character|symbol|digit)/i.test(message)) return t(language, "authProviderWeakPassword");
  if (/failed to fetch|network|fetch failed/i.test(message)) return t(language, "authNetworkError");
  return t(language, "authGenericError");
}

export default function AuthPage() {
  const auth = useAuth();
  const settings = useFarmerSettings();
  const tr = (key: string) => t(settings.language, key);
  const location = useLocation();
  const navigate = useNavigate();
  const returnTo = useMemo(() => safeReturnTo(new URLSearchParams(location.search).get("returnTo")), [location.search]);
  const initialScreen: Screen = new URLSearchParams(location.search).get("mode") === "recovery" || window.location.hash.includes("type=recovery") ? "reset" : "login";
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const copy = signupCopy[settings.language] ?? signupCopy.en;
  const passwordRules = [
    { key: "length", label: copy.length, valid: password.length >= 12 },
    { key: "lower", label: copy.lower, valid: /[a-z]/.test(password) },
    { key: "upper", label: copy.upper, valid: /[A-Z]/.test(password) },
    { key: "number", label: copy.number, valid: /[0-9]/.test(password) },
    { key: "symbol", label: copy.symbol, valid: [...passwordSymbols].some((symbol) => password.includes(symbol)) },
  ];
  const strength = passwordRules.filter((rule) => rule.valid).length;
  const strengthName = strength <= 1 ? copy.weak : strength <= 2 ? copy.fair : strength <= 4 ? copy.good : copy.strong;
  const passwordValid = strength === passwordRules.length;
  const signupScreen = screen === "signup";

  useEffect(() => {
    if (auth.verified && screen === "login") navigate(returnTo, { replace: true });
  }, [auth.verified, screen, navigate, returnTo]);

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const code = new URLSearchParams(location.search).get("error_code") ?? hashParams.get("error_code");
    if (code === "otp_expired" || code === "access_denied") {
      setScreen("login"); setError(tr("authExpiredLink"));
    }
  }, [location.search]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") { setScreen("reset"); setFeedback(""); setError(""); }
    });
    return () => subscription.unsubscribe();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(""); setFeedback("");
    const normalizedEmail = email.trim().toLowerCase();
    if (screen !== "reset" && screen !== "signup" && !normalizedEmail) { setError(tr("authEmailRequired")); return; }
    if (captchaEnabled && !captchaToken) { setError(tr("authCaptchaRequired")); return; }
    if ((screen === "signup" || screen === "reset") && !passwordValid) {
      const missing = passwordRules.filter((rule) => !rule.valid).map((rule) => rule.label);
      setError(`${copy.missing} ${missing.join(", ")}.`); return;
    }
    if ((screen === "signup" || screen === "reset") && password !== confirmPassword) { setError(copy.mismatch); return; }
    setBusy(true);
    try {
      const captcha = captchaToken ? { captchaToken } : {};
      if (screen === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({ email: normalizedEmail, password, options: { emailRedirectTo: authRedirect("/account"), ...captcha } });
        if (authError) throw authError;
        setPassword(""); setConfirmPassword("");
        if (data.session?.user.email_confirmed_at) navigate(returnTo, { replace: true });
        else { setScreen("verify"); setFeedback(tr("authCheckInbox")); }
      } else if (screen === "login") {
        const { data, error: authError } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password, options: captcha });
        if (authError) throw authError;
        if (!data.user.email_confirmed_at || data.user.is_anonymous) {
          await supabase.auth.signOut();
          setScreen("verify"); setFeedback(tr("authVerificationRequired"));
        } else navigate(returnTo, { replace: true });
      } else if (screen === "verify") {
        const { error: authError } = await supabase.auth.resend({ type: "signup", email: normalizedEmail, options: captcha });
        if (authError) throw authError;
        setFeedback(tr("authResendGeneric"));
      } else if (screen === "forgot") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, { redirectTo: authRedirect("/auth?mode=recovery"), ...captcha });
        if (authError) throw authError;
        setFeedback(tr("authRecoveryGeneric"));
      } else {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setFeedback(tr("authPasswordUpdated")); setPassword(""); setConfirmPassword(""); setScreen("login");
      }
    } catch (caught) { setError(genericAuthError(caught, settings.language)); }
    finally {
      if (screen === "signup" || screen === "reset") { setPassword(""); setConfirmPassword(""); }
      setBusy(false); setCaptchaToken("");
      if (captchaEnabled) window.turnstile?.reset();
    }
  };

  const title = screen === "signup" ? tr("authCreateTitle") : screen === "verify" ? tr("authVerifyTitle") : screen === "forgot" ? tr("authForgotTitle") : screen === "reset" ? tr("authResetTitle") : tr("authLoginTitle");
  const submitLabel = screen === "signup" ? tr("authCreate") : screen === "verify" ? tr("authResend") : screen === "forgot" ? tr("authSendReset") : screen === "reset" ? tr("authUpdatePassword") : tr("authSignIn");

  if (!auth.configured) return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-5"><section className="w-full rounded-3xl border bg-card p-7 shadow-sm"><h1 className="text-2xl font-bold">{tr("authUnavailableTitle")}</h1><p className="mt-3 text-muted-foreground">{tr("authLocalOnly")}</p><Link className="mt-5 inline-block text-emerald-800 underline" to="/">{tr("backHome")}</Link></section></main>;

  return <main className={`${signupScreen ? "signup-page" : "sky-gradient"} relative min-h-screen px-4 py-6 sm:px-6 sm:py-10`}>
    {signupScreen && <div className="signup-garden fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <svg className="signup-landscape" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
          <defs><linearGradient id="garden-sky" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#124d39"/><stop offset="1" stopColor="#3c8151"/></linearGradient><linearGradient id="garden-field" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#86b75a"/><stop offset="1" stopColor="#326b43"/></linearGradient></defs>
          <rect width="1600" height="1000" fill="url(#garden-sky)"/><circle cx="1240" cy="190" r="105" fill="#edc66c" opacity=".95"/><circle cx="1240" cy="190" r="150" fill="#edc66c" opacity=".16"/>
          <path d="M0 500 Q300 360 620 490 T1220 440 T1800 480 V1000 H0Z" fill="#245e42"/><path d="M0 620 Q400 430 770 590 T1450 550 T1800 580 V1000 H0Z" fill="url(#garden-field)"/>
          <g fill="none" stroke="#d5df8a" strokeWidth="8" opacity=".65"><path d="M-80 1050 Q260 680 570 550"/><path d="M160 1060 Q420 700 690 555"/><path d="M430 1080 Q620 730 810 560"/><path d="M720 1080 Q830 720 980 550"/><path d="M1010 1080 Q1050 700 1200 540"/><path d="M1300 1080 Q1280 690 1450 510"/><path d="M1570 1080 Q1510 680 1700 480"/></g>
          <g className="signup-plants" stroke="#d5e89a" strokeWidth="7" fill="none" strokeLinecap="round"><path d="M260 640v-155m0 77q-65-18-67-62 54 6 67 62m0-25q56-17 64-62-51 3-64 62"/><path d="M1330 605v-190m0 96q-65-18-67-62 54 6 67 62m0-25q56-17 64-62-51 3-64 62"/></g>
        </svg>
      </div>}
    <div className={`relative z-10 mx-auto ${signupScreen ? "max-w-md" : "max-w-md"}`}>
      <div className={signupScreen ? "min-w-0" : ""}>
      <div className="flex items-center justify-between gap-3"><Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200"><ArrowLeft className="h-4 w-4" />{tr("backHome")}</Link><button type="button" aria-label={`${tr("theme")}: ${settings.dark ? tr("dark") : tr("light")}`} aria-pressed={settings.dark} onClick={() => settings.setDark(!settings.dark)} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-700">{settings.dark ? <Sun className="h-5 w-5"/> : <Moon className="h-5 w-5"/>}</button></div>
      <section className={`${signupScreen ? "mt-3 lg:mt-5" : "mt-5"} rounded-3xl border border-stone-200 bg-card p-6 shadow-lg sm:p-8`}>
        <div className="mb-5 flex items-center gap-3"><span className="rounded-xl bg-emerald-800 p-3 text-white"><Leaf className="h-5 w-5" /></span><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-800">Crop Recommendation System</p><h1 className="text-2xl font-bold">{title}</h1></div></div>
        <label className="mb-5 block text-sm">{tr("language")}<select className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3" value={settings.language} onChange={(event) => settings.setLanguage(event.target.value as typeof settings.language)}>{UI_LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.native}</option>)}</select></label>
        {auth.verified && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{tr("authAlreadySignedIn")} <Link className="underline" to="/account">{tr("accountTitle")}</Link></p>}
        {feedback && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{feedback}</p>}
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          {screen !== "reset" && <label className="block text-sm font-semibold">{tr("authEmail")}<input className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 font-normal" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
          {(screen === "signup" || screen === "login" || screen === "reset") && <div><label className="block text-sm font-semibold" htmlFor="auth-password">{tr("authPassword")}</label><div className="relative mt-1"><input id="auth-password" aria-describedby={screen === "signup" || screen === "reset" ? "auth-password-help" : undefined} className="min-h-12 w-full rounded-xl border bg-background px-3 pr-14 font-normal" type={showPassword ? "text" : "password"} autoComplete={screen === "login" ? "current-password" : "new-password"} required value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} /><button type="button" aria-label={showPassword ? copy.hide : copy.show} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)} className="absolute right-1 top-1 flex min-h-10 min-w-11 items-center justify-center rounded-lg text-emerald-900 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-800 dark:text-emerald-200 dark:hover:bg-emerald-950">{showPassword ? <EyeOff className="h-5 w-5"/> : <Eye className="h-5 w-5"/>}</button></div>
            {(screen === "signup" || screen === "reset") && <div className="mt-3 rounded-xl border bg-background p-3"><div className="mb-2 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{copy.strength}</span><span className="text-xs font-bold" aria-live="polite">{password ? strengthName : copy.weak}</span></div><div className="flex gap-1" role="progressbar" aria-label={copy.strength} aria-valuemin={0} aria-valuemax={5} aria-valuenow={strength}>{passwordRules.map((rule, index) => <span key={rule.key} className={`h-1.5 flex-1 rounded-full ${index < strength ? strength <= 2 ? "bg-amber-500" : strength <= 4 ? "bg-lime-600" : "bg-emerald-700" : "bg-muted"}`}/>)}</div><p id="auth-password-help" className="mt-2 text-xs leading-5 text-muted-foreground">{copy.provider}</p><ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">{passwordRules.map((rule) => <li key={rule.key} className={`flex items-center gap-1.5 ${rule.valid ? "text-emerald-800 dark:text-emerald-300" : "text-muted-foreground"}`}><Check aria-hidden="true" className={`h-3.5 w-3.5 ${rule.valid ? "opacity-100" : "opacity-25"}`}/>{rule.label}</li>)}</ul></div>}</div>}
          {(screen === "signup" || screen === "reset") && <div><label className="block text-sm font-semibold" htmlFor="auth-confirm-password">{tr("authConfirmPassword")}</label><div className="relative mt-1"><input id="auth-confirm-password" className="min-h-12 w-full rounded-xl border bg-background px-3 pr-14 font-normal" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" required value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setError(""); }} /><button type="button" aria-label={showConfirmPassword ? copy.hide : copy.show} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword((value) => !value)} className="absolute right-1 top-1 flex min-h-10 min-w-11 items-center justify-center rounded-lg text-emerald-900 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-800 dark:text-emerald-200 dark:hover:bg-emerald-950">{showConfirmPassword ? <EyeOff className="h-5 w-5"/> : <Eye className="h-5 w-5"/>}</button></div>{confirmPassword && <p className={`mt-1 text-xs ${password === confirmPassword ? "text-emerald-800 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`} aria-live="polite">{password === confirmPassword ? copy.match : copy.mismatch}</p>}</div>}
          <TurnstileWidget onToken={setCaptchaToken} />
          <Button type="submit" className="min-h-12 w-full bg-emerald-800 text-base font-bold hover:bg-emerald-900" disabled={busy || (captchaEnabled && !captchaToken)}>{busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{tr("loading")}</> : submitLabel}</Button>
        </form>
        <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {screen === "login" && <><button type="button" className="min-h-10 text-emerald-900 underline" onClick={() => { setScreen("signup"); setError(""); setFeedback(""); }}>{tr("authCreateLink")}</button><button type="button" className="min-h-10 text-emerald-900 underline" onClick={() => { setScreen("forgot"); setError(""); setFeedback(""); }}>{tr("authForgotLink")}</button><button type="button" className="min-h-10 text-emerald-900 underline" onClick={() => { setScreen("verify"); setError(""); setFeedback(""); }}>{tr("authResendLink")}</button></>}
          {screen !== "login" && <button type="button" className="min-h-10 text-emerald-900 underline" onClick={() => { setScreen("login"); setError(""); setFeedback(""); }}>{tr("authBackToLogin")}</button>}
        </div>
        <p className="mt-5 text-xs leading-5 text-muted-foreground">{tr("authVerifiedNotice")}</p>
      </section>
      </div>
    </div>
  </main>;
}
