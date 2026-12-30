/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** "razorpay" takes real payments. Anything else shows the dummy checkout. */
  readonly VITE_PAYMENTS?: string;
  /** Only the local demo sets this, to use its simulated checkout. */
  readonly VITE_RAZORPAY_CHECKOUT_URL?: string;
}
