import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: Record<string, unknown>) => string;
      reset: (widgetId?: string) => void;
      remove?: (widgetId: string) => void;
    };
  }
}

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;

export default function TurnstileWidget({ onToken }: { onToken: (token: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!siteKey || !host.current) return;
    let cancelled = false;
    const mount = () => {
      if (cancelled || !host.current || !window.turnstile || widget.current) return;
      try {
        widget.current = window.turnstile.render(host.current, {
          sitekey: siteKey,
          theme: "auto",
          tabindex: 0,
          callback: (token: string) => onToken(token),
          "expired-callback": () => onToken(""),
          "error-callback": () => { onToken(""); setFailed(true); },
        });
      } catch { setFailed(true); }
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-crop-turnstile="true"]');
    if (window.turnstile) mount();
    else if (existing) existing.addEventListener("load", mount, { once: true });
    else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.cropTurnstile = "true";
      script.onload = mount;
      script.onerror = () => setFailed(true);
      document.head.appendChild(script);
    }
    return () => {
      cancelled = true;
      if (widget.current && window.turnstile?.remove) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [onToken]);

  if (!siteKey) return null;
  return <div className="space-y-1" aria-label="Bot protection">
    <div ref={host} />
    {failed && <p role="alert" className="text-sm text-red-700">Bot verification could not load. Check the connection or try again later.</p>}
    <p className="text-xs text-muted-foreground">A bot check appears only when this site and Supabase are configured with Cloudflare Turnstile.</p>
  </div>;
}
