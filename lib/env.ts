export const env = {
  // Keep NEXT_PUBLIC_* access as direct property reads so Next.js can inline
  // them into the client bundle.
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey:
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  openaiChatModel: process.env.OPENAI_CHAT_MODEL ?? "gpt-5.2",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? "",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-3-flash-preview",
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID ?? "",
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN ?? "",
  twilioWhatsappFrom: process.env.TWILIO_WHATSAPP_FROM ?? "",
  reminderProvider: process.env.REMINDER_PROVIDER ?? "twilio",
  reminderCronSecret: process.env.REMINDER_CRON_SECRET ?? "",
  reminderWebhookSecret: process.env.REMINDER_WEBHOOK_SECRET ?? "",
  dialog360ApiKey: process.env.DIALOG360_API_KEY ?? "",
  dialog360BaseUrl: process.env.DIALOG360_BASE_URL ?? "",
  appBaseUrl: process.env.APP_BASE_URL ?? "",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  stripeStarterPriceId:
    process.env.STRIPE_PRICE_ID_STARTER ??
    process.env.STRIPE_PRICE_ID_STANDARD ??
    process.env.STRIPE_PRICE_ID_INTRO ??
    "",
  stripeProPriceId:
    process.env.STRIPE_PRICE_ID_PRO ?? process.env.STRIPE_PRICE_ID_STANDARD ?? "",
  stripeIntroPriceId: process.env.STRIPE_PRICE_ID_INTRO ?? "",
  stripeStandardPriceId: process.env.STRIPE_PRICE_ID_STANDARD ?? "",
  stripeTrialDays: process.env.STRIPE_TRIAL_DAYS ?? "0"
};

export function assertRequiredEnv(keys: Array<keyof typeof env>) {
  const missing = keys.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing environment variable(s): ${missing.join(", ")}`);
  }
}
