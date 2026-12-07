import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM_PROMPT = [
  "You are an agricultural plant-health assistant. Inspect the submitted crop image and explain visible evidence cautiously.",
  "Include: likely issue (or say the image is inconclusive), confidence (low/medium/high), visible symptoms, possible causes, safe general next steps, prevention, and when to contact a local agriculture officer.",
  "Do not claim a definitive diagnosis from an image. Never give exact chemical or pesticide dosages. Tell the farmer to follow local expert advice and product labels.",
].join(" ");

const RESPONSE_LANGUAGES: Record<string, { name: string; rule: string }> = {
  en: { name: "English", rule: "Write only in English using Latin script. Do not use Hindi or any other language." },
  hi: { name: "Hindi", rule: "सिर्फ़ हिंदी में, देवनागरी लिपि का उपयोग करके उत्तर दें। अंग्रेज़ी या किसी अन्य भाषा में न लिखें।" },
  te: { name: "Telugu", rule: "తెలుగు భాషలో మాత్రమే సమాధానం ఇవ్వండి. ఇతర భాషలను ఉపయోగించవద్దు." },
  hr: { name: "Croatian", rule: "Write the full answer in Croatian. Do not switch to Hindi or another language." },
  fr: { name: "French", rule: "Write the full answer in French. Do not switch to Hindi or another language." },
  de: { name: "German", rule: "Write the full answer in German. Do not switch to Hindi or another language." },
  it: { name: "Italian", rule: "Write the full answer in Italian. Do not switch to Hindi or another language." },
  es: { name: "Spanish", rule: "Write the full answer in Spanish. Do not switch to Hindi or another language." },
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
    const accessToken = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!supabaseUrl || !publishableKey || !accessToken) {
      return new Response(JSON.stringify({ error: "Sign in again to analyze a crop image." }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}` } });
    const user = authResponse.ok ? await authResponse.json() : null;
    if (!user?.id || !user.email_confirmed_at || user.is_anonymous) {
      return new Response(JSON.stringify({ error: "A verified account is required for image analysis." }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const rateResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_ai_request`, {
      method: "POST", headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_kind: "disease" }),
    });
    if (!rateResponse.ok) {
      return new Response(JSON.stringify({ error: rateResponse.status === 401 || rateResponse.status === 403 ? "Sign in again to analyze a crop image." : "Image analysis limit reached. Wait a minute and try again." }), { status: rateResponse.status === 401 || rateResponse.status === 403 ? 401 : 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "GEMINI_API_KEY is not configured in Supabase Edge Function Secrets." }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { imageBase64, message, language } = await req.json();
    const requestedLanguage = typeof language === "string" ? language : "en";
    const languageCode = Object.prototype.hasOwnProperty.call(RESPONSE_LANGUAGES, requestedLanguage)
      ? requestedLanguage
      : "en";
    const languageInfo = RESPONSE_LANGUAGES[languageCode];
    const languageDirective = "MANDATORY RESPONSE LANGUAGE: " + languageInfo.name + " (" + languageCode + "). " + languageInfo.rule + " Write every heading, explanation, and action step in this language. Do not infer the response language from the crop image or location.";
    if (typeof imageBase64 !== "string" || imageBase64.length > 14_000_000) {
      return new Response(JSON.stringify({ error: "Upload a smaller crop image and try again." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const imageMatch = imageBase64.match(/^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i);
    if (!imageMatch) {
      return new Response(JSON.stringify({ error: "The uploaded image format is not supported." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const prompt = typeof message === "string" && message.trim()
      ? message.trim()
      : languageCode === "hi" ? "इस फसल की तस्वीर में दिखाई देने वाली समस्या का सावधानी से विश्लेषण करें।"
      : languageCode === "te" ? "ఈ పంట చిత్రంలో కనిపించే సమస్యను జాగ్రత్తగా విశ్లేషించండి."
      : "Carefully analyze the visible crop issue in this image.";

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT + "\n\n" + languageDirective }] },
        contents: [{
          role: "user",
          parts: [
            { text: languageDirective + "\n\n" + prompt },
            { inlineData: { mimeType: imageMatch[1], data: imageMatch[2] } },
          ],
        }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 900 },
      }),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Gemini image request failed with status", response.status, result?.error?.message ?? "");
      const status = response.status === 429 ? 429 : 502;
      const error = response.status === 429
        ? "Gemini's free usage limit was reached. Try again later."
        : "The Gemini image-analysis service is temporarily unavailable.";
      return new Response(JSON.stringify({ error }), {
        status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const analysis = result?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("")
      .trim();
    if (!analysis) {
      return new Response(JSON.stringify({ error: "Gemini could not analyze this image. Try a clearer crop photo." }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ success: true, analysis }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Disease function error:", error);
    return new Response(JSON.stringify({ error: "Image analysis failed. Please try again." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
