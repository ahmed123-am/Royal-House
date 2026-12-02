import { get, list, put } from "@vercel/blob";
import { timingSafeEqual } from "node:crypto";

export const ORDER_PREFIX = "orders/records/";
const PRIVATE = { access: "private" };

export function fail(status, message) {
  return Object.assign(new Error(message), { status });
}

export function json(res, data, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(data));
}

export function handleError(res, error) {
  const status = Number(error?.status) || 500;
  if (status >= 500) console.error("ROYAL HOUSE API error:", error);
  json(res, { error: status >= 500 ? "تعذّر تنفيذ الطلب" : error.message }, status);
}

export function checkOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return;
  const host = req.headers.host;
  try {
    if (new URL(origin).host !== host) throw fail(403, "طلب غير مسموح");
  } catch (error) {
    if (error.status) throw error;
    throw fail(403, "طلب غير مسموح");
  }
}

export function requireAdmin(req) {
  const expected = process.env.RH_ADMIN_KEY || "";
  if (!expected) throw fail(503, "لوحة الإدارة غير مهيّأة");
  const auth = req.headers.authorization || "";
  const actual = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw fail(401, "مفتاح الدخول غير صحيح");
  }
}

export async function readBody(req, maxBytes) {
  if (req.body !== undefined && req.body !== null) {
    const data = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body));
    if (data.length > maxBytes) throw fail(413, "حجم البيانات أكبر من المسموح");
    return data;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw fail(413, "حجم البيانات أكبر من المسموح");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function readOrder(pathname) {
  const blob = await get(pathname, { ...PRIVATE, useCache: false });
  if (!blob || blob.statusCode !== 200 || !blob.stream) return null;
  return JSON.parse(await new Response(blob.stream).text());
}

export async function saveOrder(order) {
  return put(
    ORDER_PREFIX + order.id + ".json",
    JSON.stringify(order),
    {
      ...PRIVATE,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json; charset=utf-8",
      cacheControlMaxAge: 60,
    },
  );
}

export async function listOrders() {
  const records = [];
  let cursor;
  do {
    const page = await list({ ...PRIVATE, prefix: ORDER_PREFIX, limit: 1000, cursor });
    const orders = await Promise.all(
      page.blobs
        .filter((blob) => blob.pathname.endsWith(".json"))
        .map((blob) => readOrder(blob.pathname)),
    );
    records.push(...orders.filter(Boolean));
    cursor = page.cursor || undefined;
  } while (cursor);
  return records.sort((a, b) => b.created.localeCompare(a.created));
}
