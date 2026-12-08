// Test-only Stripe.js boundary double; no card inputs, Stripe API or real credentials.
window.Stripe = function () {
  let clientSecret;
  return {
    createToken() {}, createPaymentMethod() {}, confirmCardPayment() {}, _registerWrapper() {}, registerAppInfo() {},
    elements(options) {
      clientSecret = options.clientSecret;
      const listeners = new Map();
      const element = {
        on(name, callback) { listeners.set(name, callback); if (name === "ready") setTimeout(() => callback(element), 10); },
        off(name) { listeners.delete(name); },
        mount(node) { const label = document.createElement("p"); label.textContent = "Controlled Stripe Payment Element (no real card data)"; label.setAttribute("role", "status"); node.appendChild(label); },
        destroy() {}, unmount() {}, update() {},
      };
      return { create() { return element; }, getElement() { return element; }, submit: async () => ({}), update() {}, on() {}, off() {} };
    },
    async confirmPayment() {
      if (!clientSecret) throw new Error("No test secret");
      const meta = await fetch("/api/__checkout/current", { credentials: "same-origin" });
      const { paymentId } = await meta.json();
      const result = await (await fetch("/api/__checkout/stripe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId }) })).json();
      if (result.result === "declined") return { error: { type: "card_error" } };
      if (result.result === "network") throw new Error("Controlled network failure");
      if (result.result === "requires_action") return { paymentIntent: { status: "requires_action" } };
      return { paymentIntent: { status: "succeeded" } };
    },
  };
};
