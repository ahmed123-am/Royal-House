import { handleError, json, listOrders, requireAdmin } from "../../lib/order-store.mjs";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, { error: "الصفحة غير موجودة" }, 405);
  }
  try {
    requireAdmin(req);
    const orders = await listOrders();
    return json(res, orders.map(({ id, created, details, status, notice, photoPath }) => ({
      id, created, details, status, notice, hasPhoto: Boolean(photoPath),
    })));
  } catch (error) {
    return handleError(res, error);
  }
}
