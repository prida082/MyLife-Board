/* LifeHub — Service Worker สำหรับโหมด PWA
 * กลยุทธ์:
 *  - /api/**        → ผ่านตรง ไม่แคช (ข้อมูลส่วนตัวต่อเซสชัน ต้องสดเสมอ)
 *  - หน้า HTML      → network-first, ออฟไลน์ค่อยโชว์ offline.html
 *  - /static/**     → stale-while-revalidate (ตอบจากแคชทันที + อัปเดตเบื้องหลัง)
 * แก้โค้ดแอปแล้วอัปเดตไม่ไป? เพิ่มเลขเวอร์ชัน CACHE ด้านล่าง
 */
"use strict";

const CACHE = "lifehub-v1";
const OFFLINE_URL = "/static/offline.html";

/* ไฟล์ที่ต้องมีในแคชตั้งแต่ติดตั้ง */
const PRECACHE = [
  OFFLINE_URL,
  "/static/icons/icon-192.png",
  "/static/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // POST/PUT ฝากเครือข่ายล้วน

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // แหล่งภายนอกปล่อยผ่าน

  // API — ห้ามแคชข้อมูลส่วนตัว
  if (url.pathname.startsWith("/api/")) return;

  // การเปิดหน้าเอกสาร (พิมพ์ URL / รีเฟรช) — ลองเน็ตก่อน ตกลงใช้ offline.html
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() =>
        caches.match(OFFLINE_URL).then((hit) => hit || new Response("offline", { status: 503 }))
      )
    );
    return;
  }

  // แอสเซตคงที่ — ตอบจากแคชทันที พร้อมดึงใหม่เก็บทับเบื้องหลัง
  event.respondWith(
    caches.match(req).then((hit) => {
      const refresh = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit); // ออฟไลน์และไม่เคยแคชไว้ → ใช้ของเดิมถ้ามี
      return hit || refresh;
    })
  );
});
