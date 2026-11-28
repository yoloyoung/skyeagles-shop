declare global {
    interface Window {
      gtag?: (...args: unknown[]) => void;
    }
  }
  
  export function trackGoogleAdsPurchase(orderTotal: number, transactionId?: string) {
    if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  
    window.gtag("event", "conversion", {
      send_to: "AW-18601279316/BUzxCLjDrcEdENT-46VF",
      value: Number(orderTotal) || 1.0,
      currency: "UAH",
      transaction_id: transactionId || `${Date.now()}`,
    });
  }