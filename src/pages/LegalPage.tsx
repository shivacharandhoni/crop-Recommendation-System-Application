import { Link, useLocation } from "react-router-dom";
import SiteFooter from "@/components/SiteFooter";
import { useFarmerSettings } from "@/hooks/useFarmerSettings";
import { t } from "@/lib/farmerLocale";

export default function LegalPage() {
  const { pathname } = useLocation();
  const { language } = useFarmerSettings();
  const isAbout = pathname === "/about";
  const isPrivacy = pathname === "/privacy";
  const tr = (key: string) => t(language, key);
  return <div className="min-h-screen bg-background text-foreground"><main className="mx-auto min-h-[75vh] max-w-3xl px-5 py-10 sm:py-16"><Link className="text-sm font-semibold text-emerald-800 underline" to="/">{tr("backHome")}</Link>
    <h1 className="mt-6 text-3xl font-extrabold">{isAbout ? tr("about") : isPrivacy ? tr("privacyPage") : tr("terms")}</h1>
    {isAbout ? <div className="mt-5 space-y-4 leading-7 text-muted-foreground"><p>{tr("aboutBody")}</p><p>{tr("aboutLimit")}</p></div>
      : isPrivacy ? <div className="mt-5 space-y-4 leading-7 text-muted-foreground"><p>{tr("privacyBody")}</p><p>{tr("privacyStorage")}</p><p>{tr("privacyCloud")}</p><p>{tr("privacyContact")}</p></div>
        : <div className="mt-5 space-y-4 leading-7 text-muted-foreground"><p>{tr("termsBody")}</p><p>{tr("termsAdvice")}</p><p>{tr("termsLiability")}</p></div>}
    <p className="mt-8 rounded-xl bg-muted p-4 text-sm">{tr("legalLanguageNote")}</p>
  </main><SiteFooter /></div>;
}
