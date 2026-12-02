import { handleError, json, readBody, readOrder, requireAdmin, saveOrder, fail } from "../../../lib/order-store.mjs";

const states = new Set(["جديد", "تم التواصل", "قيد التنفيذ", "مكتمل", "ملغي"]);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, { error: "الصفحة غير موجودة" }, 405);
  }
  try {
    requireAdmin(req);
    const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
    if (!/^RH-[A-F0-9]{8}$/.test(id || "")) throw fail(404, "الطلب غير موجود");
    const status = (await readBody(req, 100)).toString("utf8").trim();
    if (!states.has(status)) throw fail(400, "حالة غير صالحة");
    const order = await readOrder("orders/records/" + id + ".json");
    if (!order) throw fail(404, "الطلب غير موجود");
    order.status = status;
    await saveOrder(order);
    return json(res, { ok: true });
  } catch (error) {
    return handleError(res, error);
  }
}
