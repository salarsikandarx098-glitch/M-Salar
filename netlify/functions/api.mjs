import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

export const config = { path: "/api/*" };

const DEFAULTS = [
  { id: "1", name: "CapCut Pro", cat: "Software & Tools", price: 299, desc: "No Watermark, All Pro Features, Instant Delivery", img: "" },
  { id: "2", name: "Canva Pro", cat: "Software & Tools", price: 299, desc: "All Premium Templates, Pro Features", img: "" },
  { id: "3", name: "Alight Motion Pro", cat: "Software & Tools", price: 249, desc: "No Watermark, 4K Export", img: "" },
  { id: "4", name: "Video Editing Course", cat: "Courses", price: 499, desc: "CapCut + Premiere Full Course Urdu Me", img: "" },
  { id: "5", name: "YouTube Growth Course", cat: "Courses", price: 499, desc: "Channel Grow + Monetization", img: "" },
  { id: "6", name: "Freelancing Course", cat: "Courses", price: 499, desc: "Fiverr + Upwork - Earn in Dollars", img: "" },
  { id: "7", name: "TikTok Growth Course", cat: "Courses", price: 499, desc: "Viral Tricks + Monetization", img: "" },
  { id: "8", name: "AI Tools Bundle", cat: "Accounts & Keys", price: 399, desc: "50+ Premium AI Tools", img: "" },
  { id: "9", name: "8 Ball Pool Guide", cat: "Courses", price: 399, desc: "Pro Tricks & Coins Guide", img: "" },
  { id: "10", name: "Web to App Without Coding", cat: "Web Scripts", price: 399, desc: "Bina Coding Ke Website Se App Banao", img: "" },
];

const store = () => getStore("msalar");
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const secret = () => process.env.TOKEN_SECRET || process.env.ADMIN_PASSWORD || "";

function sign(exp) {
  const p = String(exp);
  return p + "." + crypto.createHmac("sha256", secret()).update(p).digest("hex");
}
function verify(token) {
  if (!token || !secret()) return false;
  const [p, sig] = token.split(".");
  if (!p || !sig) return false;
  const good = crypto.createHmac("sha256", secret()).update(p).digest("hex");
  const a = Buffer.from(sig), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  return Number(p) > Date.now();
}
const isAdmin = (req) => verify((req.headers.get("authorization") || "").replace("Bearer ", ""));

const clean = (s, n) => String(s ?? "").trim().slice(0, n);

async function getProducts(s) {
  let p = await s.get("products", { type: "json" });
  if (!p) { p = DEFAULTS; await s.setJSON("products", p); }
  return p;
}

export default async (req) => {
  const s = store();
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "").replace(/\/+$/, "") || "/";
  const method = req.method;
  let body = {};
  if (method === "POST") { try { body = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); } }

  try {
    // ---------- PUBLIC ----------
    if (method === "GET" && path === "/products") return json(await getProducts(s));

    if (method === "POST" && path === "/orders") {
      const products = await getProducts(s);
      const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
      const customer = clean(body.customer, 80), phone = clean(body.phone, 30), note = clean(body.note, 200);
      if (!customer || !phone || !note || !items.length) return json({ error: "Missing fields" }, 400);

      let total = 0; const names = [];
      for (const it of items) {
        const p = products.find((x) => x.id === String(it.id));
        const qty = Math.min(Math.max(parseInt(it.qty) || 1, 1), 20);
        if (!p) return json({ error: "Product not found" }, 400);
        total += p.price * qty; // price always taken from server
        names.push(qty > 1 ? `${p.name} x ${qty}` : p.name);
      }
      const counter = ((await s.get("counter", { type: "json" })) || 1000) + 1;
      await s.setJSON("counter", counter);
      const order = { id: "MS-" + counter, name: names.join(", "), price: total, customer, phone, note, date: new Date().toISOString() };
      const orders = (await s.get("orders", { type: "json" })) || [];
      orders.unshift(order);
      await s.setJSON("orders", orders.slice(0, 2000));
      return json({ ok: true, id: order.id, total, name: order.name });
    }

    if (method === "POST" && path === "/login") {
      const pass = process.env.ADMIN_PASSWORD;
      if (!pass) return json({ error: "ADMIN_PASSWORD not set on Netlify" }, 500);
      const a = Buffer.from(String(body.password || ""));
      const b = Buffer.from(pass);
      const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
      if (!ok) { await new Promise((r) => setTimeout(r, 1200)); return json({ error: "Wrong password" }, 401); }
      return json({ token: sign(Date.now() + 12 * 3600 * 1000) });
    }

    // ---------- ADMIN ----------
    if (path.startsWith("/admin")) {
      if (!isAdmin(req)) return json({ error: "Unauthorized" }, 401);

      if (method === "GET" && path === "/admin/orders")
        return json((await s.get("orders", { type: "json" })) || []);

      if (method === "POST" && path === "/admin/products") {
        const name = clean(body.name, 80), price = Number(body.price);
        if (!name || !(price > 0)) return json({ error: "Name and price required" }, 400);
        let img = clean(body.img, 500);
        if (img && !/^https?:\/\//i.test(img)) img = "";
        const product = { id: Date.now().toString(), name, cat: clean(body.cat, 40) || "General", price, desc: clean(body.desc, 300), img };
        const products = await getProducts(s);
        products.unshift(product);
        await s.setJSON("products", products);
        return json({ ok: true, product });
      }

      if (method === "DELETE" && path.startsWith("/admin/products/")) {
        const id = decodeURIComponent(path.split("/")[3]);
        const products = (await getProducts(s)).filter((p) => p.id !== id);
        await s.setJSON("products", products);
        return json({ ok: true });
      }

      if (method === "DELETE" && path.startsWith("/admin/orders/")) {
        const id = decodeURIComponent(path.split("/")[3]);
        const orders = ((await s.get("orders", { type: "json" })) || []).filter((o) => o.id !== id);
        await s.setJSON("orders", orders);
        return json({ ok: true });
      }
    }

    return json({ error: "Not found" }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: "Server error" }, 500);
  }
};
