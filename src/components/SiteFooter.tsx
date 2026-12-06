import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useFarmerSettings } from "@/hooks/useFarmerSettings";
import { t } from "@/lib/farmerLocale";

export default function SiteFooter() {
  const auth = useAuth();
  const { language } = useFarmerSettings();
  const tr = (key: string) => t(language, key);
  const manageCookies = () => window.dispatchEvent(new Event("crop:manage-cookies"));
  return <footer className="mt-10 border-t border-stone-200 bg-card px-5 py-7 text-sm text-muted-foreground">
    <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="font-semibold text-foreground">Crop Recommendation System</p><p className="mt-1 text-xs">{tr("footerCredit")}</p></div>
      <nav aria-label={tr("footerNav")} className="flex flex-wrap gap-x-5 gap-y-2">
        <Link className="underline underline-offset-4" to="/about">{tr("about")}</Link>
        <Link className="underline underline-offset-4" to="/privacy">{tr("privacyPage")}</Link>
        <Link className="underline underline-offset-4" to="/terms">{tr("terms")}</Link>
        {auth.verified ? <Link className="underline underline-offset-4" to="/account">{tr("accountTitle")}</Link> : <Link className="underline underline-offset-4" to="/auth">{tr("authSignIn")}</Link>}
        <button type="button" className="min-h-10 underline underline-offset-4" onClick={manageCookies}>{tr("manageCookies")}</button>
      </nav>
    </div>
  </footer>;
}
