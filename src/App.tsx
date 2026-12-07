import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import CropDiseaseDetector from "./pages/CropDiseaseDetector";
import NotFound from "./pages/NotFound";
import FarmerChatWidget from "@/components/FarmerChatWidget";
import { AuthProvider } from "@/contexts/AuthContext";
import VerifiedRoute from "@/components/VerifiedRoute";
import ScrollRestoration from "@/components/ScrollRestoration";
import CookieConsent from "@/components/CookieConsent";
import AuthPage from "@/pages/AuthPage";
import AccountPage from "@/pages/AccountPage";
import LegalPage from "@/pages/LegalPage";
import { useAuth } from "@/contexts/AuthContext";

const queryClient = new QueryClient();

const App = () => (
  <AuthProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollRestoration />
          <Routes>
            <Route path="/" element={<VerifiedRoute><Dashboard /></VerifiedRoute>} />
            <Route path="/assistant" element={<Navigate to="/" replace />} />
            <Route path="/crop-disease" element={<VerifiedRoute><CropDiseaseDetector /></VerifiedRoute>} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/account" element={<VerifiedRoute><AccountPage /></VerifiedRoute>} />
            <Route path="/about" element={<LegalPage />} />
            <Route path="/privacy" element={<LegalPage />} />
            <Route path="/terms" element={<LegalPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          <AuthenticatedChatWidget />
          <CookieConsent />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </AuthProvider>
);

export default App;

function AuthenticatedChatWidget() {
  const auth = useAuth();
  return auth.verified ? <FarmerChatWidget /> : null;
}
