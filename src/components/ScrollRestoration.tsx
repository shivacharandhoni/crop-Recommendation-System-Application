import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export default function ScrollRestoration() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const { user } = useAuth();
  const key = `crop-scroll:${user?.id ?? "local"}:${pathname}`;
  useEffect(() => {
    const saved = sessionStorage.getItem(key);
    if (navigationType === "POP" && saved) requestAnimationFrame(() => window.scrollTo(0, Number(saved)));
    else window.scrollTo(0, 0);
    const remember = () => sessionStorage.setItem(key, String(window.scrollY));
    window.addEventListener("scroll", remember, { passive: true });
    return () => { remember(); window.removeEventListener("scroll", remember); };
  }, [key, navigationType]);
  return null;
}
