const CHECKOUT_URL = import.meta.env.VITE_RAZORPAY_CHECKOUT_URL || "https://checkout.razorpay.com/v1/checkout.js";

/** Off until Razorpay is set up: students then use the dummy checkout. */
export const razorpayOn = import.meta.env.VITE_PAYMENTS === "razorpay";

export interface RazorpayResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface RazorpayOptions {
  key: string; amount: number; currency: string; name: string; description: string; order_id: string;
  prefill?: { name?: string; email?: string; contact?: string };
  handler: (response: RazorpayResponse) => void;
  modal: { ondismiss: () => void };
}
declare global {
  interface Window { Razorpay?: new (options: RazorpayOptions) => { open: () => void } }
}

let loading: Promise<void> | null = null;
function loadCheckout(): Promise<void> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CHECKOUT_URL;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null; // allow another try
      script.remove();
      reject(new Error("Could not load the payment window. Check your connection and try again."));
    };
    document.head.append(script);
  });
  return loading;
}

/** Opens the payment window. Resolves with the payment, or null if the student closed it. */
export async function pay(options: Omit<RazorpayOptions, "handler" | "modal">): Promise<RazorpayResponse | null> {
  await loadCheckout();
  return new Promise((resolve) => {
    new window.Razorpay!({ ...options, handler: resolve, modal: { ondismiss: () => resolve(null) } }).open();
  });
}
