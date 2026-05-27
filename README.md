# EasyNote MVP

EasyNote is a one-input productivity app:
- If text looks like a dated task/event, EasyNote creates a Google Calendar event and stores it.
- If text looks like a quick note, EasyNote stores it as a note.

## Stack
- Next.js App Router + TypeScript
- Tailwind CSS
- Supabase (Auth + Postgres + RLS)
- Google OAuth + Google Calendar API
- OpenAI Structured Outputs (JSON schema)

## 1) Install

```bash
npm install
```

## 2) Environment variables

Copy `.env.example` to `.env.local` and fill values:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
OPENAI_API_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_WHATSAPP_FROM=
REMINDER_PROVIDER=twilio
DIALOG360_API_KEY=
DIALOG360_BASE_URL=https://waba-v2.360dialog.io
REMINDER_CRON_SECRET=
REMINDER_WEBHOOK_SECRET=
APP_BASE_URL=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_PRICE_ID_STARTER=
STRIPE_PRICE_ID_PRO=
STRIPE_TRIAL_DAYS=0
```

## 3) Supabase setup

Run SQL from:

- `supabase/schema.sql`

In Supabase Auth:
- Enable Google provider.
- Use the callback URL: `http://localhost:3000/auth/callback` (plus your production URL callback).
- Ensure Google OAuth consent includes Calendar access when requested.

## 4) Run

```bash
npm run dev
```

Open:
- `http://localhost:3000/login`

## Pages

- `/login`
- `/dashboard`
- `/welcome`
- `/notes`
- `/calendar`
- `/settings`
- `/reminders`

## API routes

- `POST /api/parse-input`
- `POST /api/create-note`
- `POST /api/create-calendar-item`
- `POST /api/create-task`
- `PATCH /api/calendar-item/complete`
- `DELETE /api/note`
- `POST /api/note/notify`
- `DELETE /api/calendar-item`
- `GET /api/settings/notifications`
- `POST /api/settings/notifications`
- `POST /api/reminders/dispatch`
- `POST /api/reminders/status`
- `GET /api/google-calendars`
- `GET /api/google-tasklists`
- `POST /api/calendar/conflicts`
- `POST /api/billing/stripe-checkout`
- `POST /api/billing/stripe-webhook`

`POST /api/parse-input` accepts:
- `text` (required)
- `language_hint` (optional, e.g. `en`, `fr`, `es`, `pt`)

## File map (where everything goes)

- `app/layout.tsx` root app layout
- `app/page.tsx` redirects to login/dashboard
- `app/login/page.tsx` login page
- `app/login/login-form.tsx` Google login client UI
- `app/auth/callback/route.ts` Supabase OAuth callback exchange
- `app/dashboard/page.tsx` dashboard page shell
- `app/welcome/page.tsx` post-login welcome splash page
- `app/welcome/welcome-client.tsx` animated typewriter welcome UI + redirect
- `app/dashboard/dashboard-client.tsx` capture input + event/note actions
- `app/notes/page.tsx` notes page
- `app/notes/notes-client.tsx` notes list client actions
- `app/calendar/page.tsx` calendar page
- `app/calendar/calendar-client.tsx` calendar item actions
- `app/settings/page.tsx` settings page
- `app/reminders/page.tsx` reminder history timeline page
- `app/settings/settings-client.tsx` settings client actions
- `app/api/parse-input/route.ts` parse user text via OpenAI structured JSON
- `app/api/create-note/route.ts` create note in Supabase
- `app/api/create-calendar-item/route.ts` create Supabase event + Google Calendar insert
- `app/api/create-task/route.ts` create Supabase task + Google Tasks insert
- `app/api/calendar-item/complete/route.ts` mark event complete
- `app/api/note/route.ts` delete note
- `app/api/note/notify/route.ts` send note immediately via configured WhatsApp channel
- `app/api/calendar-item/route.ts` delete app event and optional Google event
- `app/api/settings/notifications/route.ts` user reminder channel + phone settings
- `app/api/reminders/dispatch/route.ts` secure reminder dispatcher for WhatsApp
- `app/api/reminders/status/route.ts` delivery status webhook (Twilio now, provider-ready)
- `app/api/google-calendars/route.ts` list user Google calendars for destination selection
- `app/api/google-tasklists/route.ts` list user Google task lists for task destination
- `app/api/calendar/conflicts/route.ts` checks scheduling conflicts before event creation
- `app/api/billing/stripe-checkout/route.ts` creates a Stripe-hosted subscription checkout URL
- `app/api/billing/stripe-webhook/route.ts` handles Stripe events and syncs subscription status
- `app/api/auth/signout/route.ts` server signout endpoint
- `components/top-nav.tsx` top app navigation
- `components/app-shell.tsx` shared page shell
- `components/empty-state.tsx` reusable empty-state card
- `lib/env.ts` environment variable loader
- `lib/constants.ts` app constants
- `lib/types.ts` shared TypeScript types
- `lib/date.ts` display/date helper functions
- `lib/data.ts` server data fetch helpers
- `lib/auth.ts` route auth guard helper
- `lib/ai-parser.ts` OpenAI Structured Outputs parser + normalization rules
- `lib/google-calendar.ts` Google Calendar insert/delete helpers
- `lib/google-tasks.ts` Google Tasks list/insert helpers
- `lib/notifications.ts` reminder channel helpers + provider abstraction (Twilio default, 360dialog-ready)
- `lib/billing.ts` plan tier resolver helpers
- `lib/supabase/client.ts` browser Supabase client
- `lib/supabase/server.ts` server Supabase client
- `lib/supabase/middleware.ts` auth session refresh helper
- `lib/supabase/admin.ts` optional service-role Supabase client
- `proxy.ts` Next proxy middleware for session refresh (Next.js 16 convention)
- `supabase/schema.sql` DB tables + RLS policies
- `supabase/schema.sql` also includes `task_items` for Google Tasks tracking
- `tailwind.config.ts` Tailwind setup
- `postcss.config.mjs` PostCSS setup
- `tsconfig.json` TypeScript config
- `next.config.ts` Next config
- `app/globals.css` global styles
- `.env.example` env template
- `package.json` scripts and dependencies

## WhatsApp reminders

EasyNote supports reminder channels:
- `google` (default): Google Calendar popup reminder only
- `whatsapp`: Google Calendar + Twilio WhatsApp reminder

Messaging provider switching:
- Set `REMINDER_PROVIDER=twilio` for current production flow.
- When ready, switch to `REMINDER_PROVIDER=dialog360` and configure `DIALOG360_API_KEY`.
- Delivery rows store provider + external message ID so migration does not require route rewrites.

Set your default in `/settings` and add phone numbers in E.164 format (`+15551234567`).

Dispatch due reminders with:

```bash
curl -X POST "http://localhost:3000/api/reminders/dispatch" ^
  -H "Authorization: Bearer YOUR_REMINDER_CRON_SECRET"
```

Run this endpoint every minute using a scheduler (for example cron, GitHub Actions, or your hosting platform cron jobs).

## Calendar destination and conflict detection

- Dashboard lets users pick which Google Calendar receives a new event.
- Before creating an event, EasyNote checks overlap conflicts on the selected calendar.
- If conflict exists, user gets a prompt to continue or cancel.

## Stripe subscription checkout

- Landing page plan buttons call `POST /api/billing/stripe-checkout` with `plan` set to `starter` or `pro`.
- Checkout uses `STRIPE_PRICE_ID_STARTER` for Starter (`$20`) and `STRIPE_PRICE_ID_PRO` for Pro (`$35`).
- Optional trial still works through `STRIPE_TRIAL_DAYS` (set to `0` to disable).
- Webhook endpoint (`POST /api/billing/stripe-webhook`) tracks active subscription state in Supabase.
- Configure webhook in Stripe Dashboard:
  - Endpoint URL: `https://your-domain.com/api/billing/stripe-webhook`
  - Events: `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`
  - Copy signing secret into `STRIPE_WEBHOOK_SECRET`.

Configure Twilio status callbacks:
- Set `APP_BASE_URL` to your public app URL (for local dev use a tunnel URL).
- Set `REMINDER_WEBHOOK_SECRET` to a random secret.
- EasyNote will attach a `StatusCallback` URL automatically when sending reminders.
- Twilio callback updates reminder status (`queued`, `sent`, `delivered`, `failed`, `undelivered`) and schedules retries for failures.
