// Online payment gateways. Cash on Delivery always works.
// JazzCash / Easypaisa / card switch on automatically once their merchant keys are put in .env.
// The gateway calls below are a starting point: test them in each provider's sandbox
// with your merchant account before going live.

import { createHmac, createCipheriv } from "node:crypto";
import { config } from "./config.js";

export function enabledPaymentMethods() {
  return {
    cod: true,
    jazzcash: !!(config.jazzcash.merchantId && config.jazzcash.password && config.jazzcash.salt),
    easypaisa: !!(config.easypaisa.storeId && config.easypaisa.hashKey),
    card: !!(config.card.provider && config.card.key),
  };
}

const stamp = (d) => d.toISOString().replace(/[-:T]/g, "").slice(0, 14);

/**
 * Data the browser needs to send the customer to the gateway's hosted payment page.
 * Returns { method: "POST", url, fields } or null for Cash on Delivery.
 */
export function startPayment(order) {
  const enabled = enabledPaymentMethods();
  if (order.payment_method === "cod") return null;
  if (!enabled[order.payment_method]) {
    const e = new Error("This payment method is not switched on yet. Please choose Cash on Delivery.");
    e.status = 400;
    throw e;
  }
  const returnUrl = `${config.publicUrl}/order/${order.number}`;

  if (order.payment_method === "jazzcash") {
    const now = new Date();
    const fields = {
      pp_Version: "1.1",
      pp_TxnType: "MWALLET",
      pp_Language: "EN",
      pp_MerchantID: config.jazzcash.merchantId,
      pp_Password: config.jazzcash.password,
      pp_TxnRefNo: "T" + order.number.replace(/\D/g, "") + stamp(now).slice(8),
      pp_Amount: String(order.total * 100), // paisa
      pp_TxnCurrency: "PKR",
      pp_TxnDateTime: stamp(now),
      pp_BillReference: order.number,
      pp_Description: `Nazrova order ${order.number}`,
      pp_TxnExpiryDateTime: stamp(new Date(now.getTime() + 864e5)),
      pp_ReturnURL: returnUrl,
    };
    // Secure hash: integrity salt + all non-empty pp_ values sorted by key, joined with "&"
    const values = Object.keys(fields).sort().map((k) => fields[k]).filter((v) => v !== "");
    fields.pp_SecureHash = createHmac("sha256", config.jazzcash.salt)
      .update([config.jazzcash.salt, ...values].join("&")).digest("hex").toUpperCase();
    return { method: "POST", url: config.jazzcash.url, fields };
  }

  if (order.payment_method === "easypaisa") {
    const fields = {
      storeId: config.easypaisa.storeId,
      amount: order.total.toFixed(1),
      postBackURL: returnUrl,
      orderRefNum: order.number,
      paymentMethod: "MA_PAYMENT_METHOD",
    };
    const plain = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join("&");
    const cipher = createCipheriv("aes-128-ecb", Buffer.from(config.easypaisa.hashKey.slice(0, 16)), null);
    fields.merchantHashedReq = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]).toString("base64");
    return { method: "POST", url: config.easypaisa.url, fields };
  }

  // card: connect your provider's hosted checkout here (e.g. a bank's IPG or a payment aggregator)
  const e = new Error("Card payments need your provider's checkout to be connected in backend/src/lib/payments.js");
  e.status = 501;
  throw e;
}
