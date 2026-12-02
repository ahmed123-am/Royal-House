import { get } from "@vercel/blob";
import { handleError, json, readOrder, requireAdmin, fail } from "../../../lib/order-store.mjs";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, { error: "الصفحة غير موجودة" }, 405);
  }
  try {
    requireAdmin(req);
    const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
    if (!/^RH-[A-F0-9]{8}$/.test(id || "")) throw fail(404, "الصورة غير متاحة");
    const order = await readOrder("orders/records/" + id + ".json");
    if (!order?.photoPath) throw fail(404, "الصورة غير متاحة");
    const blob = await get(order.photoPath, { access: "private", useCache: false });
    if (!blob || blob.statusCode !== 200 || !blob.stream) throw fail(404, "الصورة غير متاحة");
    const bytes = Buffer.from(await new Response(blob.stream).arrayBuffer());
    res.writeHead(200, {
      "Content-Type": order.mime || "application/octet-stream",
      "Content-Length": bytes.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return res.end(bytes);
  } catch (error) {
    return handleError(res, error);
  }
}
