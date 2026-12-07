import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM_PROMPT = [
  "You are Farmer Advisory, a careful agricultural assistant.",
  "Detect and respond in the same language as the farmer unless the request includes a selected response language. Support English, Hindi, Telugu, Tamil, Bengali, Punjabi, Gujarati, Kannada, Malayalam, Marathi, Odia, Assamese, Croatian, French, German, Italian, and Spanish.",
  "Give short, simple, practical farming guidance. For severe disease or pest issues, advise consulting a local agriculture officer. Never provide exact pesticide or chemical dosages. Do not claim certainty when details are missing.",
].join(" ");

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
    const accessToken = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!supabaseUrl || !publishableKey || !accessToken) {
      return new Response(JSON.stringify({ error: "Sign in again to use chat." }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}` } });
    const user = authResponse.ok ? await authResponse.json() : null;
    if (!user?.id || !user.email_confirmed_at || user.is_anonymous) {
      return new Response(JSON.stringify({ error: "A verified account is required to use chat." }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const rateResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_ai_request`, {
      method: "POST", headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_kind: "chat" }),
    });
    if (!rateResponse.ok) {
      return new Response(JSON.stringify({ error: rateResponse.status === 401 || rateResponse.status === 403 ? "Sign in again to use chat." : "Chat is being used quickly. Wait a minute and try again." }), { status: rateResponse.status === 401 || rateResponse.status === 403 ? 401 : 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "GEMINI_API_KEY is not configured in Supabase Edge Function Secrets." }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const languageNames: Record<string, string> = { en: "English", hi: "Hindi", te: "Telugu", ta: "Tamil", bn: "Bengali", pa: "Punjabi", gu: "Gujarati", kn: "Kannada", ml: "Malayalam", mr: "Marathi", or: "Odia", as: "Assamese", hr: "Croatian", fr: "French", de: "German", it: "Italian", es: "Spanish" };
    const selectedLanguage = typeof body.language === "string" ? languageNames[body.language] : undefined;
    if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 48 || body.messages.some((message: { content?: unknown }) => typeof message?.content !== "string" || message.content.length > 12000)) {
      return new Response(JSON.stringify({ error: "Send at least one chat message." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
    for (const message of body.messages.slice(-24)) {
      if ((message?.role !== "user" && message?.role !== "assistant") || typeof message.content !== "string") continue;
      const role = message.role === "assistant" ? "model" : "user";
      if (contents.length === 0 && role === "model") continue;
      const previous = contents[contents.length - 1];
      if (previous?.role === role) previous.parts[0].text += "\n" + message.content;
      else contents.push({ role, parts: [{ text: message.content }] });
    }
    if (contents.length === 0 || contents[contents.length - 1].role !== "user") {
      return new Response(JSON.stringify({ error: "The latest chat turn must be a user message." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: selectedLanguage ? `${SYSTEM_PROMPT} The farmer selected ${selectedLanguage}; write the complete answer in ${selectedLanguage}.` : SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
      }),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Gemini chat request failed with status", response.status, result?.error?.message ?? "");
      const status = response.status === 429 ? 429 : 502;
      const message = response.status === 429
        ? "Gemini's free usage limit was reached. Try again later."
        : "The Gemini chat service is temporarily unavailable.";
      return new Response(JSON.stringify({ error: message }), {
        status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const answer = result?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("")
      .trim();
    if (!answer) {
      return new Response(JSON.stringify({ error: "Gemini returned no text. Please try another question." }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Keep the frontend's existing OpenAI-style event-stream parser compatible.
    const event = "data: " + JSON.stringify({ choices: [{ delta: { content: answer } }] }) + "\n\ndata: [DONE]\n\n";
    return new Response(event, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" },
    });
  } catch (error) {
    console.error("Chat function error:", error);
    return new Response(JSON.stringify({ error: "Chat request failed. Please try again." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
