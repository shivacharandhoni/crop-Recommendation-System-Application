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
