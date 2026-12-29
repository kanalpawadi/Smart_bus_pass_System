// Stands in for Razorpay's checkout.js in the local demo. No money moves.
window.Razorpay = class {
  constructor(options) {
    this.options = options;
    this.listeners = {};
  }
  on(event, callback) {
    this.listeners[event] = callback;
  }
  open() {
    const { amount, order_id, handler, modal } = this.options;
    const origin = "__ORIGIN__";
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Simulated payment");
    dialog.style.cssText = "margin:auto;border:0;border-radius:12px;padding:24px;max-width:320px;font-family:system-ui;color:#111;background:#fff";
    dialog.innerHTML = `
      <p style="margin:0 0 4px;font-weight:600">Simulated payment</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555">Local demo. No money is charged.</p>
      <p style="margin:0 0 16px;font-size:24px;font-weight:700">₹${(amount / 100).toFixed(2)}</p>
      <div style="display:grid;gap:8px">
        <button data-act="pay" style="padding:10px;border-radius:8px;border:0;background:#106549;color:#fff;font-weight:600">Pay</button>
        <button data-act="fail" style="padding:10px;border-radius:8px;border:1px solid #ccc;background:#fff;color:#111">Simulate a failed payment</button>
        <button data-act="close" style="padding:10px;border-radius:8px;border:1px solid #ccc;background:#fff;color:#111">Cancel</button>
      </div>`;
    const close = () => { dialog.close(); dialog.remove(); };
    const post = (path) => fetch(`${origin}/local/${path}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ order_id }),
    }).then((r) => r.json());
    dialog.addEventListener("cancel", (e) => { e.preventDefault(); close(); modal?.ondismiss?.(); });
    dialog.addEventListener("click", async (e) => {
      const act = e.target.dataset?.act;
      if (act === "pay") { const paid = await post("pay"); close(); handler(paid); }
      if (act === "fail") { await post("fail"); this.listeners["payment.failed"]?.({ error: { description: "Simulated failure" } }); }
      if (act === "close") { close(); modal?.ondismiss?.(); }
    });
    document.body.append(dialog);
    dialog.showModal();
  }
};
