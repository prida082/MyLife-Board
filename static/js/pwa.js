/* LifeHub — ลงทะเบียน Service Worker สำหรับโหมด PWA (เงียบ ๆ ไม่รบกวนถ้าไม่รองรับ) */
"use strict";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/static/sw.js").catch(() => {});
  });
}
