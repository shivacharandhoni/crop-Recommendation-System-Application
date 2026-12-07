import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Leaf, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import TurnstileWidget from "@/components/TurnstileWidget";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useFarmerSettings } from "@/hooks/useFarmerSettings";
import { t, UI_LANGUAGES } from "@/lib/farmerLocale";

type Screen = "login" | "signup" | "verify" | "forgot" | "reset";
const captchaEnabled = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);

function safeReturnTo(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/account";
  return value;
}

function genericAuthError(error: unknown, language: ReturnType<typeof useFarmerSettings>["language"]) {
  const message = error && typeof error === "object" && "message" in error ? String(error.message) : "";
  const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 0;
  if (status === 429 || /rate limit|too many requests|too many attempts/i.test(message)) return t(language, "authRateLimited");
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
    if ((screen === "signup" || screen === "login") && password.length < 8) { setError(tr("authPasswordShort")); return; }
    if (screen === "signup" && password !== confirmPassword) { setError(tr("authPasswordMismatch")); return; }
    if (screen === "reset" && (password.length < 8 || password !== confirmPassword)) { setError(password.length < 8 ? tr("authPasswordShort") : tr("authPasswordMismatch")); return; }
    setBusy(true);
    try {
      const captcha = captchaToken ? { captchaToken } : {};
      if (screen === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({ email: normalizedEmail, password, options: { emailRedirectTo: `${window.location.origin}/account`, ...captcha } });
        if (authError) throw authError;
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
        const { error: authError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, { redirectTo: `${window.location.origin}/auth?mode=recovery`, ...captcha });
        if (authError) throw authError;
        setFeedback(tr("authRecoveryGeneric"));
      } else {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setFeedback(tr("authPasswordUpdated")); setPassword(""); setConfirmPassword(""); setScreen("login");
      }
    } catch (caught) { setError(genericAuthError(caught, settings.language)); }
    finally {
      setBusy(false); setCaptchaToken("");
      if (captchaEnabled) window.turnstile?.reset();
    }
  };

  const title = screen === "signup" ? tr("authCreateTitle") : screen === "verify" ? tr("authVerifyTitle") : screen === "forgot" ? tr("authForgotTitle") : screen === "reset" ? tr("authResetTitle") : tr("authLoginTitle");
  const submitLabel = screen === "signup" ? tr("authCreate") : screen === "verify" ? tr("authResend") : screen === "forgot" ? tr("authSendReset") : screen === "reset" ? tr("authUpdatePassword") : tr("authSignIn");

  if (!auth.configured) return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-5"><section className="w-full rounded-3xl border bg-card p-7 shadow-sm"><h1 className="text-2xl font-bold">{tr("authUnavailableTitle")}</h1><p className="mt-3 text-muted-foreground">{tr("authLocalOnly")}</p><Link className="mt-5 inline-block text-emerald-800 underline" to="/">{tr("backHome")}</Link></section></main>;

  return <main className="min-h-screen sky-gradient px-4 py-10">
    <div className="mx-auto max-w-md">
      <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-emerald-900"><ArrowLeft className="h-4 w-4" />{tr("backHome")}</Link>
      <section className="mt-5 rounded-3xl border border-stone-200 bg-card p-6 shadow-lg sm:p-8">
        <div className="mb-5 flex items-center gap-3"><span className="rounded-xl bg-emerald-800 p-3 text-white"><Leaf className="h-5 w-5" /></span><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-800">Crop Recommendation System</p><h1 className="text-2xl font-bold">{title}</h1></div></div>
        <label className="mb-5 block text-sm">{tr("language")}<select className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3" value={settings.language} onChange={(event) => settings.setLanguage(event.target.value as typeof settings.language)}>{UI_LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.native}</option>)}</select></label>
        {auth.verified && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{tr("authAlreadySignedIn")} <Link className="underline" to="/account">{tr("accountTitle")}</Link></p>}
        {feedback && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{feedback}</p>}
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          {screen !== "reset" && <label className="block text-sm font-semibold">{tr("authEmail")}<input className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 font-normal" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
          {(screen === "signup" || screen === "login" || screen === "reset") && <label className="block text-sm font-semibold">{tr("authPassword")}<input className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 font-normal" type="password" autoComplete={screen === "login" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>}
          {(screen === "signup" || screen === "reset") && <label className="block text-sm font-semibold">{tr("authConfirmPassword")}<input className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 font-normal" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>}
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
  </main>;
}
