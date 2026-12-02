import { json } from "../lib/order-store.mjs";

const settings = {
  phone: "01061533348",
  wallet: "01061533348",
  instapay: "01061533348",
  readyProducts: [],
};

export default function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, { error: "الصفحة غير موجودة" }, 405);
  }
  return json(res, settings);
}
