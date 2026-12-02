import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { checkOrigin, fail, handleError, json, readBody, saveOrder } from "../lib/order-store.mjs";

const MAX_PHOTO = 4 * 1024 * 1024;
const MAX_REQUEST = 4.25 * 1024 * 1024;
const fields = [
  "type", "name", "phone", "second", "city", "area", "address",
  "measure", "width", "height", "notes", "reference", "product",
];

function phoneOK(value) {
  return /^[+0-9٠-٩ ()-]{7,25}$/.test(value)
    && value.replace(/[^0-9٠-٩]/g, "").length >= 7;
}

function validImage(bytes) {
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "image/png";
  return "";
}

async function notify(order) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return "غير مفعّل";
  try {
    const response = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chat,
        text: "طلب " + order.details.type + " جديد في ROYAL HOUSE — " + order.id,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok && (await response.json()).ok) return "تم الإرسال";
  } catch (error) {
    console.error("Telegram notification failed:", error);
  }
  return "تعذّر الإرسال";
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, { error: "الصفحة غير موجودة" }, 405);
  }
  try {
    checkOrigin(req);
    const contentType = req.headers["content-type"] || "";
    if (!contentType.startsWith("multipart/form-data")) throw fail(400, "صيغة الطلب غير صحيحة");
    const raw = await readBody(req, MAX_REQUEST);
    const form = await new Response(raw, { headers: { "Content-Type": contentType } }).formData();
    const details = {};
    for (const field of fields) {
      const value = form.get(field) ?? "";
      if (typeof value !== "string" || value.length > 1800) throw fail(400, "راجع بيانات الطلب");
      details[field] = value.trim();
    }
    if (details.type === "استفسار") {
      if (!details.name || !details.notes) throw fail(400, "اكتب الاسم والرسالة");
    } else if (!["جاهز", "تفصيل"].includes(details.type)
      || ["name", "phone", "city", "area", "address"].some((field) => !details[field])) {
      throw fail(400, "كمّل بيانات التواصل والعنوان");
    }
    if (!phoneOK(details.phone) || (details.second && !phoneOK(details.second))) {
      throw fail(400, "راجع رقم الموبايل");
    }
    if (details.reference && !/^(?:[1-9]|1[0-3])$/.test(details.reference)) {
      throw fail(400, "مرجع غير صحيح");
    }
    if (details.type === "جاهز" && !details.product) throw fail(400, "اختار الستارة المطلوبة");
    if (details.type === "تفصيل" && !["زيارة", "معروف"].includes(details.measure)) {
      throw fail(400, "اختار طريقة القياس");
    }
    if (details.type === "تفصيل" && details.measure === "معروف"
      && ![details.width, details.height].every((value) => Number.isFinite(+value) && +value > 0)) {
      throw fail(400, "راجع المقاس بالسنتيمتر");
    }

    const id = "RH-" + randomUUID().slice(0, 8).toUpperCase();
    let photoPath = "";
    let mime = "";
    const file = form.get("image");
    if (file && typeof file.arrayBuffer === "function" && file.size) {
      if (file.size > MAX_PHOTO) throw fail(413, "الحد الأقصى للصورة ٤ ميجابايت");
      const picture = Buffer.from(await file.arrayBuffer());
      mime = validImage(picture);
      if (!mime) throw fail(400, "اختر صورة JPG أو PNG");
      const extension = mime === "image/jpeg" ? "jpg" : "png";
      const blob = await put("orders/photos/" + id + "." + extension, picture, {
        access: "private",
        addRandomSuffix: false,
        contentType: mime,
        cacheControlMaxAge: 60,
      });
      photoPath = blob.pathname;
    }

    const order = {
      id,
      created: new Date().toISOString(),
      details,
      status: "جديد",
      notice: "قيد الإرسال",
      photoPath,
      mime,
    };
    order.notice = process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID ? "قيد الإرسال" : "غير مفعّل";
    await saveOrder(order);
    if (order.notice === "قيد الإرسال") {
      order.notice = await notify(order);
      await saveOrder(order);
    }
    return json(res, { id }, 201);
  } catch (error) {
    return handleError(res, error);
  }
}

