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
- Floating agricultural chatbot
- Training dataset, preprocessing code, model training scripts, and saved model artifacts
- Docker Compose setup for the React frontend and Python prediction API

## Run and train

See [RUNNING.md](RUNNING.md) for local/Docker run steps and [ml_backend/training/README.md](ml_backend/training/README.md) for the dataset and model training workflow.

## Deploy the public GitHub Pages site

GitHub Pages only hosts the built frontend. It does not run the Python model/weather API in Docker Compose, so a public page needs a separate public API service. This repository includes [render.yaml](render.yaml) for a Docker deployment of the Python API on Render. Create a Render Blueprint from this repository and wait for the API service to finish deploying. Its health endpoint should return JSON at `https://<your-api-service>.onrender.com/api/health`.

In the GitHub repository, open **Settings → Secrets and variables → Actions → Variables** and add:

- `VITE_API_BASE_URL` = the API origin, for example `https://crop-recommendation-api.onrender.com` (no trailing slash)
- `VITE_SUPABASE_URL` = the Supabase project URL, if using the chatbot, disease function, or cloud sync
- `VITE_SUPABASE_PUBLISHABLE_KEY` = the Supabase publishable/anon key, if using those Supabase functions
- `VITE_SITE_URL` = `https://crop.shivacharandhoni.tech` so verification and recovery emails return to your site

Then run the **Deploy Crop Recommendation System** workflow again (or push a commit to `main`). The API origin must be the one shown by the deployed Render service. The Render blueprint allows browser API requests only from `https://crop.shivacharandhoni.tech`; update `CORS_ALLOWED_ORIGINS` in `render.yaml` if the public frontend domain changes. Keep provider secrets such as model keys inside Supabase Edge Function secrets; never add service-role or model-provider keys to GitHub Actions variables prefixed with `VITE_`.

The crop recommendation, yield, and weather endpoints need the deployed Python API. Chat and disease image analysis additionally need the corresponding Supabase Edge Functions deployed and configured. Local Docker Compose continues to proxy `/api` internally and does not need `VITE_API_BASE_URL`.

## Service endpoints

- Frontend: port `8080`
- Python model API: port `5050` during local development; proxied through the frontend in Docker
- `GET /api/health`: model service status
- `GET /api/options`: crop, season, soil, and evaluation metadata
- `POST /api/recommendations`: crop shortlist and fertilizer suggestions
- `POST /api/yield`: Random Forest yield estimate for the selected crop

Recommendations are decision support, not a guarantee of actual yield. Check results with local agronomic guidance and soil tests.


## Farmer workspace features

- Choose a country and one of eight interface languages: English, Hindi, Telugu, Croatian, French, German, Italian, or Spanish. English/Hindi/Telugu have broad main-screen coverage; the other five have core translations and some technical/legal text falls back to English. The chat language selector includes Google's documented Gemini text-language set (over 100 languages); Gemini is asked to respond in the selected language. This does not mean every interface string is translated or that output quality is identical across languages. Speech recognition and playback depend on browser/device language packs and installed voices; unsupported voice features fall back to editable input and readable text.
- The chat has a microphone button, editable speech transcript, selectable chat/speech language, per-reply playback, and optional automatic reply playback. Input and output speech use browser Web Speech APIs: microphone permission, recognition languages, and installed voices vary by device. The chat reports unsupported speech and keeps readable text as the fallback. Browser speech recognition may require internet even when an on-device voice exists.
- Signed-in, verified farmers can create, rename, revisit, and delete their own chats. Chat messages and disease-analysis text explicitly added to a conversation are stored in Supabase under that user and protected by Row Level Security. Chat history is not currently available offline after a page reload; new answers always need internet and the deployed chat function.
- A disease result can be opened as context in a new assistant chat, with short follow-up prompts. Starting a new chat removes that analysis context. The image is sent to the configured Gemini provider for analysis and is not saved by this app; provider processing and retention follow Google's service terms and settings. Analysis is AI guidance, not a confirmed diagnosis.
- Farm profile, costs, saved recommendations, service directory, and crop tasks are held in browser IndexedDB. Use Export in privacy controls to save a JSON copy. Weather snapshots are cached locally; GPS is requested only after the farmer selects “Use device location.” Coordinates from that one request are used for that forecast and cached with it, not saved into the farm profile. Cost estimates have a save state and persist locally.
- The offline app shell is served by the existing PWA service worker. Previously saved profile, advice, costs, service entries, and calendar tasks remain available offline. Local changes are queued in an append-only event log. Optional cloud sync is off until the farmer opts in and signs in with a verified email. The security migration restricts sync and saved conversations to the signed-in verified owner; anonymous sessions cannot access cloud rows. Conflicts resolve by latest event timestamp; ties use the event ID for a deterministic winner. Keep a local export before clearing site data.
- The crop calendar is farmer-authored: select a crop and enter sowing, irrigation, fertilizing, harvest, or other tasks. The app does not generate an unverified local schedule. Browser reminders work only while the app is open and the browser grants notification permission.
- Weather uses the [Open-Meteo Forecast API](https://open-meteo.com/en/docs) and [Geocoding API](https://open-meteo.com/en/docs/geocoding-api). For non-commercial use this setup requires no API key. Forecast calls are made by the Python server; geocoding and forecast errors are shown in the interface, with a saved snapshot shown as stale when available. Weather heads-up rules in this app (40°C maximum or 50 mm daily precipitation) are simple app thresholds, not official alerts. Follow local meteorological and agricultural authorities.
- The nearby-services directory is an editable, local list. The user must enter a provider and the source/verification date. The app does not search for, verify, or invent nearby providers. Phone links and OpenStreetMap search directions are offered only from user-supplied entries.
- Cost comparison uses costs, currency, area, selling price, and model yield estimates entered/selected by the farmer. Results are rough arithmetic and do not account for every tax, loan, loss, transport cost, or market change; they are not a promise of profit.
- Recommendation cards separate heuristic crop-fit factors from the Random Forest yield estimate. Suitability factors are pH, nitrogen, temperature, rainfall, and season; phosphorus, potassium, humidity, and soil type are not inputs to that rule score. The yield model uses its configured feature pipeline. The bundled training data is generated/synthetic, so its estimates are not validated real-world predictions.
- Light mode is the default. A farmer can switch light/dark from the dashboard or sign-in screen; an explicit choice is stored in browser preferences when preference storage is allowed.

## Supabase account, privacy, chat, and disease configuration

The included Supabase values are a project URL and publishable browser key, not a secret API key. Never place a service-role key in a `VITE_` variable or in the frontend image. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from your Supabase project. Set public `VITE_SITE_URL` to the canonical deployed origin so confirmation/recovery emails return to your domain. The Compose build forwards these public settings to the web build.

To enable sign-in and account-backed sync, apply all migrations in `supabase/migrations` to the same project (`npx supabase db push` after linking the CLI, or run them in order in Supabase SQL Editor). In **Authentication → URL Configuration**, set the Site URL and add redirect URLs for each real deployment, such as `http://localhost:8080/**` and `https://your-domain.example/**`. Enable email/password sign-in and email confirmation in **Authentication → Sign In / Providers**. Users must verify email before private farm data sync is available. There is no anonymous sync in this mode.

The `profiles` table stores the farmer's display name, country, and preferred language under the authenticated user ID. Detailed farm workspace data remains in that user's local IndexedDB unless optional verified cloud sync is enabled. `account_deletion_requests` only submits a request for a project administrator; it does not instantly delete a Supabase Auth user. The page explains that data remains until the administrator completes deletion and that provider retention policies may apply. Conversation, profile, and farm event policies require a verified owner. Chat and disease Edge Functions verify the signed-in user and use a server-side per-user limit (20 chat calls and 5 image analyses per minute). Supabase Auth also enforces its own configured rate limits.

For GitHub Pages, add `VITE_TURNSTILE_SITE_KEY` under **Settings → Secrets and variables → Actions → Variables** only if Turnstile is configured. Add the deployed site origin and local origin to Supabase's allowed Auth redirect URLs.

Optional bot verification uses Cloudflare Turnstile. Leave `VITE_TURNSTILE_SITE_KEY` blank to keep it off. To enable it, configure Turnstile in Supabase Authentication's CAPTCHA settings and set its matching public site key in `.env`. The secret key belongs only in Supabase's CAPTCHA configuration, never in Vite variables. If CAPTCHA is enabled in Supabase, configure this site key too so sign-up, sign-in and recovery can submit a token.

Gemini remains server-side in the `GEMINI_API_KEY` Supabase Edge Function secret. The frontend only needs the Supabase project URL and publishable key. Deploy the chat and disease functions separately when their code changes. Restart/rebuild the frontend after changing `.env`. Without Supabase configuration, protected dashboard tools, accounts, chat, and disease analysis are unavailable; the sign-in screen states that setup is required.

Signup includes accessible show/hide controls, live password requirement feedback, confirmation matching, and a lightweight reduced-motion-aware crop illustration. The UI asks for 12+ characters, lowercase, uppercase, a digit, and a symbol; configure the matching server-side password policy in Supabase Authentication settings. The UI alone is not the security boundary. Branded HTML auth templates (plus plain-text reference copies) are in `supabase/templates/`. Copy them into the hosted project's Authentication → Email Templates and configure verified custom SMTP, sender identity, DNS records, and redirect URLs as described in [RUNNING.md](RUNNING.md). Repository templates do not change the hosted sender by themselves, and no SMTP secrets belong in this repository.

The chat and disease-analysis functions are separate integrations. Their function secrets must remain in Supabase Function Secrets, not frontend `.env` variables. Existing conversations created before the ownership migration may have no `user_id`; these legacy rows are not exposed to the new verified-owner interface and should be reviewed/deleted by the project owner if needed.

## Configuration and limitations

There is no required weather API secret. `VITE_SUPABASE_PROJECT_ID` is optional metadata; `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` configure Supabase features. `VITE_TURNSTILE_SITE_KEY` is optional and only used with matching Supabase CAPTCHA configuration. Without Supabase configuration, crop recommendations, yield API, local profile, calendar, offline cache, local directory, cost estimates, and weather still have the described local/server behavior; chatbot and disease analysis need their deployed Supabase functions.

Open-Meteo is the documented external source for the forecast and location lookup. Browser geolocation requires permission and a secure context (localhost is allowed). Chat voice input and output use browser Web Speech APIs. The app checks for a matching installed voice for playback and shows a text fallback; voice recognition language support and microphone permissions vary by browser/device. The interface is translated in eight languages (with varying coverage), while the chat can request a response in Google's documented Gemini text languages. Recognition voices and speech voices are separate capabilities and are not guaranteed in every language on every phone. See [Google's current Gemini language list](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/google-models#language-support) and [MDN's Web Speech API support notes](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API). Synthetic model output and heuristic thresholds must be treated as educational decision support, not agronomic validation.
 (some Updates-1)
