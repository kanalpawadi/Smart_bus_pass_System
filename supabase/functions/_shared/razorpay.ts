export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
}

export type CreateRazorpayOrder = (input: { amount: number; receipt: string; applicationId: string }) => Promise<RazorpayOrder>;

export function razorpayOrders(keyId: string, keySecret: string): CreateRazorpayOrder {
  return async ({ amount, receipt, applicationId }) => {
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount, currency: "INR", receipt, notes: { application_id: applicationId } }),
    });
    if (!res.ok) throw new Error(`Razorpay order failed (${res.status}): ${await res.text()}`);
    return await res.json();
  };
}

export async function hmacHex(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signatureMatches(message: string, secret: string, signature: string): Promise<boolean> {
  const expected = await hmacHex(message, secret);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
