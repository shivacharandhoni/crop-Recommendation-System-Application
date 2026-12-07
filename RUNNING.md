# Crop Recommendation System — Run Guide

Project credit: **Shivacharan Dhoni (`shivacharandhoni`)**

The React crop dashboard and floating chat run in the frontend. Crop recommendations and yield estimates are served by the Python model API. Disease scan uses the included Supabase Edge Function.

## Local development in VS Code

Use Node.js 20 or newer and Python 3.13 or newer. Keep the Python API and React development server running in two separate VS Code terminals. The Python requirements pin the versions needed by the supplied model artifacts.

### Terminal 1: start the model API

```powershell
cd C:\Users\shiva\Downloads\farmeradvisory-main\ml_backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

The API listens on `http://localhost:5050`.

To reproduce the Random Forest training steps with the bundled dataset, see [the training guide](ml_backend/training/README.md). The core commands are:

```powershell
cd C:\Users\shiva\Downloads\farmeradvisory-main\ml_backend
python training/preprocess.py
python training/train_rf.py
```

### Terminal 2: start the dashboard

```powershell
cd C:\Users\shiva\Downloads\farmeradvisory-main
npm install
npm run dev
```

Open `http://localhost:8080`. Keep both terminals running. The Vite server forwards `/api` requests to the Python API.

If PowerShell blocks virtual-environment activation, open a new terminal and run the API directly with:

```powershell
cd C:\Users\shiva\Downloads\farmeradvisory-main\ml_backend
python -m pip install -r requirements.txt
python app.py
```

## Run both services with Docker

Make sure Docker Desktop is running, then use one VS Code terminal:

```powershell
cd C:\Users\shiva\Downloads\farmeradvisory-main
docker compose up --build -d
```

Open `http://localhost:8080`. The frontend and model API start together. The image names are `crop-recommendation-system:latest` and `crop-recommendation-ml:latest`.

Check status and logs:

```powershell
docker compose ps
docker compose logs -f
```

Stop the app from the same project folder:

```powershell
docker compose down
```

The images stay saved in Docker after stopping. Export the frontend image with:

```powershell
docker save -o crop-recommendation-system-images.tar crop-recommendation-system:latest crop-recommendation-ml:latest
```

## Supabase chat and disease scanning

The chat and disease scan use the existing Supabase functions. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env` before a frontend build. These Vite values are delivered to the browser and must be public/publishable keys; never put a service-role key in the frontend.

The crop/yield archive does not contain a local plant disease model. The first project includes the `supabase/functions/crop-disease-detect` Edge Function, and the disease scan uses that function. Deploy/configure it in the Supabase project referenced by your `.env` for image analysis to work.

### Apply the account/chat security changes to the linked cloud project

From the repository root, with the Supabase CLI logged in and linked to the right project:

```powershell
npx supabase db push --remote
npx supabase functions deploy kisan-chat
npx supabase functions deploy crop-disease-detect
```

If `db push` says it is targeting `127.0.0.1:54322`, stop and use `--remote` as above; that local target requires a local Supabase Docker stack. In Supabase Dashboard → Edge Functions → Secrets, set `GEMINI_API_KEY` to your Gemini key. Keep it there; never add it to `.env`, source files, Docker build arguments, or GitHub `VITE_` variables. The app expects a verified email account. Configure Supabase Auth email/password and email confirmation, then set Site URL plus redirect URLs for `http://localhost:8080/**` and the deployed domain.

The crop image is transmitted to Gemini for inference and is not saved by this app. Gemini/provider processing follows Google's current service terms and retention settings. Only if the farmer chooses “Ask the assistant about this result” is the analysis text stored as a marked context message in that farmer's Supabase chat. A new chat does not include that context. The account deletion button sends a request for an administrator to process; it is not self-service immediate deletion. The app asks for confirmation and explains that Supabase/provider retention rules may still apply.

Chat history requires a network connection and is loaded from the signed-in user's Supabase account; it is not currently cached for offline use. Farm workspace data uses a user-specific local database and may optionally sync through the existing Supabase event table. Browser voice input and speech playback vary by phone/browser; the app reports unavailable recognition/voices and keeps replies readable as text.

## About the predictions

The crop shortlist combines the supplied project's agronomic suitability scoring with Random Forest yield estimates for each crop. The yield forecast is a model estimate in tons per hectare. Results depend on the quality of farm inputs and should be reviewed with local agricultural guidance.

## Supabase setup for accounts, chat, disease analysis, and farm sync

1. Copy `.env.example` to `.env` in the project root and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the Supabase dashboard. These are browser-visible publishable values. Never use a Supabase service-role key in `.env`, Docker build args, or frontend code.
2. Apply all SQL migrations in `supabase/migrations` to the linked cloud project with `npx supabase db push --remote` from the repository root. Without `--remote`, the CLI may target the local database at `127.0.0.1:54322` and fail if the local Supabase Docker stack is stopped.
3. In Supabase Authentication, enable email/password sign-in and email verification. Set the Site URL and add `http://localhost:8080/**` plus your deployed domain as allowed redirect URLs. Farmers must verify email before private cloud sync or account pages are available.
4. Restart `npm run dev`, or rebuild Docker with `docker compose up --build -d`, after changing `.env`.

The optional `VITE_TURNSTILE_SITE_KEY` is only for Cloudflare Turnstile when CAPTCHA is also configured in Supabase Auth; keep the Turnstile secret in Supabase, never in `.env`. Gemini is configured as the `GEMINI_API_KEY` Edge Function secret. Account deletion from the page submits a request for an administrator; it does not instantly remove the Auth account. Saved farm data and costs remain device-local unless verified cloud sync is enabled.

The weather forecast needs no API key for non-commercial use. The server calls Open-Meteo Forecast and Geocoding APIs. Browser speech and notifications vary by device and permission; a task reminder can appear only while the app is open. Profile, advice, cost entries, services, and calendar tasks are stored locally in IndexedDB and remain available offline after the app shell has been cached. See README for forecast rules, data handling, service directory limits, language coverage, sync conflict behavior, and model limitations.

## Supabase Auth email branding and password policy

Branded signup confirmation, password recovery, and email-change HTML templates are in `supabase/templates/`; matching `.txt` files are plain-text copies. The Dashboard template editor uses the HTML body and does not automatically attach these text copies as multipart alternatives. For multipart email, use an Auth Send Email Hook/provider that supports both MIME parts and keep credentials server-side.

`supabase/config.toml` configures the local Supabase CLI stack only; it does not update the hosted project's Dashboard settings. To brand hosted emails:

1. In Supabase Dashboard → **Authentication → Sign In / Providers → Email**, enable email signup and email confirmation.
2. In **Authentication → URL Configuration**, set Site URL to `https://crop.shivacharandhoni.tech`. Add allowed URLs for `http://localhost:8080/account`, `http://localhost:8080/auth?mode=recovery`, and the corresponding production paths. The app redirects signup to `/account` and recovery to `/auth?mode=recovery`.
3. In **Authentication → Email Templates**, paste `confirmation.html` into **Confirm signup** (subject: `Confirm your Crop Recommendation System account`), `recovery.html` into **Reset password** (subject: `Reset your Crop Recommendation System password`), and `email_change.html` into **Change email address** (subject: `Confirm your Crop Recommendation System email change`). Each button uses Supabase's `{{ .ConfirmationURL }}` variable.
4. In **Authentication → Settings / Password Requirements**, set and verify minimum 12 characters, lowercase, uppercase, digit, and symbol requirements. The browser shows guidance; Supabase must enforce the same policy server-side. Enable leaked-password protection if available on your plan.
5. Configure a custom SMTP provider in **Authentication → SMTP Settings** for delivery to public users. Use sender display name **Crop Recommendation System** and a provider-verified sender address on a domain you control. Publish the provider's SPF/DKIM DNS records (and DMARC policy as appropriate) and wait for domain verification. Adding a template alone does not change the visible sender name/address or verify a domain. The built-in Supabase sender is for testing and is restricted.
6. Keep SMTP credentials and provider keys in Supabase Dashboard/server-side settings only. Never put them in `.env`, `VITE_` values, Docker build args, frontend code, or GitHub frontend variables. Turn off provider link tracking/rewriting for auth emails so it cannot alter the one-time Supabase URL.

For local testing, run `npx supabase start` with Docker Desktop running and inspect messages in the local Supabase Mailpit UI. The project's regular `docker compose up` does not start Supabase. Signup/resend/recovery messages in the app advise checking Inbox and Spam/Junk and explain expired links. Email responses avoid revealing whether an address is registered. Passwords are sent only through the existing Supabase Auth flow and are not logged or saved in browser storage.

### Make auth links return to your own domain

Set the public Vite variable `VITE_SITE_URL` to `https://crop.shivacharandhoni.tech` in the deployed build. For GitHub Pages, add it under **GitHub → Settings → Secrets and variables → Actions → Variables**, then rerun the deploy workflow. For Docker/local `.env`, set `VITE_SITE_URL=https://crop.shivacharandhoni.tech`; to test callbacks on your computer, set it to `http://localhost:8080` and rebuild/restart the app. This is a public website origin, not a secret. Signup and recovery links now use it as their callback base.

In the Supabase project actually used by this site, set **Authentication → URL Configuration → Site URL** to `https://crop.shivacharandhoni.tech` and allow these exact redirects: `https://crop.shivacharandhoni.tech/account`, `https://crop.shivacharandhoni.tech/auth?mode=recovery`, `http://localhost:8080/account`, and `http://localhost:8080/auth?mode=recovery` if local testing is needed. Save settings and create a new signup email to verify the change; old emails keep their original link.

The supplied screenshots show `farmeradvisory.lovable.app` and a sender at `auth.lovable-app.email`. That means the email was generated by the Lovable-hosted app/project; changing this repository cannot change that already-sent message or the Lovable app's settings. Open `https://crop.shivacharandhoni.tech` and create a fresh signup after deploying this build and verifying its Vite Supabase URL points to your own Supabase project. The sender name/address is separate: configure a verified custom SMTP sender in that project's Supabase Dashboard as described above.
