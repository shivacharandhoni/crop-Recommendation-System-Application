import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Eleven v3 supports these ISO language codes, including Telugu (te).
// Do not default unsupported languages to an English voice.
const ELEVEN_V3_LANGUAGES = new Set(
  "af ar hy as ast az be bn bs bg my yue ca ceb ny hr cs da nl en et fil fi fr gl ka de el gu ha he hi hu is id ga it ja jv kn kk ky ko lv ln lt lb mk ms ml mt zh mi mr mn ne no oc or ps fa pl pt pa ro sr sd sk sl so es sw sv tg ta te th tr uk ur uz vi cy yo".split(" "),
);
const VOICE_MAP: Record<string, string> = {
  en: "JBFqnCBsd6RMkjVDRZzb", // George
};
const MULTILINGUAL_VOICE_ID = "pFZP5JQG7iQjIQuC4Bku"; // Lily, used with an explicit language code

function jsonError(error: string, status: number) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") return jsonError("Method not allowed", 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
    const accessToken = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!supabaseUrl || !publishableKey || !accessToken) return jsonError("Sign in to use spoken replies.", 401);
    const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}` },
    });
    const user = authResponse.ok ? await authResponse.json() : null;
    if (!user?.id || !user.email_confirmed_at || user.is_anonymous) return jsonError("A verified account is required for spoken replies.", 401);

    const body = await req.json();
    const text = body?.text;
    const language = body?.language;
    if (typeof text !== "string" || !text.trim() || text.length > 1000) return jsonError("Reply text must be between 1 and 1000 characters.", 400);
    if (typeof language !== "string" || !ELEVEN_V3_LANGUAGES.has(language)) return jsonError("This speech provider does not support the selected language. The reply remains available as text.", 422);

    const ELEVENLABS_API_KEY = Deno.env.get("ELEVENLABS_API_KEY");
    if (!ELEVENLABS_API_KEY) return jsonError("Multilingual speech is not configured yet.", 503);

    // Reuse the verified-user per-minute AI limit to bound provider usage.
    const rateResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_ai_request`, {
      method: "POST",
      headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_kind: "chat" }),
    });
    if (!rateResponse.ok) return jsonError(rateResponse.status === 401 || rateResponse.status === 403 ? "Sign in again to use spoken replies." : "Speech is being used quickly. Wait a minute and try again.", rateResponse.status === 401 || rateResponse.status === 403 ? 401 : 429);

    const voiceId = VOICE_MAP[language] ?? MULTILINGUAL_VOICE_ID;

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: text.trim(),
          model_id: "eleven_v3",
          language_code: language,
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
      }
    );

    if (!response.ok) {
      console.error("ElevenLabs TTS request failed with status", response.status);
      return jsonError("The selected language voice is unavailable right now. The written reply is still available.", 502);
    }

    const audioBuffer = await response.arrayBuffer();

    return new Response(audioBuffer, {
      headers: {
        ...corsHeaders,
        "Content-Type": "audio/mpeg",
      },
    });
  } catch (error) {
    console.error("TTS request failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("Could not create speech right now. The written reply is still available.", 500);
  }
});
