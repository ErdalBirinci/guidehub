/**
 * Centralised environment access. Secrets are read lazily on the server only.
 * Nothing here is imported by client components.
 */
function optional(name: string, fallback = ""): string {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
}

export const env = {
  get appUrl() {
    return optional("APP_URL", "http://127.0.0.1:3000").replace(/\/$/, "");
  },
  get sessionSecret() {
    const secret = optional("SESSION_SECRET");
    if (!secret) throw new Error("SESSION_SECRET is not configured");
    return secret;
  },
  get fileUrlSecret() {
    return optional("FILE_URL_SECRET", optional("SESSION_SECRET"));
  },
  get resendApiKey() {
    return optional("RESEND_API_KEY");
  },
  get emailFrom() {
    return optional("EMAIL_FROM", "GuideHub <no-reply@guidehub.fi>");
  },
  get stripeSecretKey() {
    return optional("STRIPE_SECRET_KEY");
  },
  get stripeWebhookSecret() {
    return optional("STRIPE_WEBHOOK_SECRET");
  },
  get billingEnabled() {
    return Boolean(process.env.STRIPE_SECRET_KEY);
  },
  get listingModeration() {
    return optional("LISTING_MODERATION", "false") === "true";
  },
  get guideVerificationRequiredForListing() {
    return optional("GUIDE_VERIFICATION_REQUIRED_FOR_LISTING", "false") === "true";
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get emailConfigured() {
    return Boolean(process.env.RESEND_API_KEY);
  },
};

export const DEMO_EMAIL_DOMAIN = "demo.guidehub.fi";
