# Crop Recommendation System

**Project:** Shivacharan Dhoni (`shivacharandhoni`)

Crop Recommendation System combines a crop-planning dashboard, crop-yield machine-learning model, fertilizer guidance, a crop-disease scan, and a compact agricultural chatbot.

## Features

- Dashboard that ranks eight crops using soil, season, and climate details
- Full-page, muted aerial farm video background with a static poster fallback for reduced-motion settings
- Public dashboard browsing without sign-in; authenticated use of recommendations, disease scanning, chat, and farmer workspace tools
- Random Forest yield estimates for the crop shortlist
- Fertilizer starting guidance based on NPK and soil pH
- Crop image disease scan through the included Supabase Edge Function
- Floating agricultural chatbot with selectable text language, microphone input, and multilingual spoken replies
- Non-English audio playback through authenticated ElevenLabs speech, with readable text retained if audio is unavailable
- Training dataset, preprocessing code, model training scripts, and saved model artifacts
- Docker Compose setup for the React frontend and Python prediction API

Non-English speech uses ElevenLabs `eleven_v3`, which supports 70+ documented languages, not every language in the chatbot selector. Only replies the farmer chooses to hear (or enables through auto-speak) are sent to the provider. The speech function requires a verified account, limits text to 1,000 characters, and shares the existing per-user chat request limit. Configure `ELEVENLABS_API_KEY` in Supabase Edge Function Secrets; never put it in frontend `.env` or a `VITE_` variable. Unsupported languages or provider failures leave the reply as text and do not switch it to an English voice.
