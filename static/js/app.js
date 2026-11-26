/* LifeHub — ตรรกะฝั่งหน้าบ้านทั้งหมด (SPA, สองภาษา TH/EN) */
"use strict";

/* ---------- utilities ---------- */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function fmtMoney(n) {
  try {
    return new Intl.NumberFormat(langLocale(), {
      style: "currency",
      currency: state.profile.currency || "THB",
      maximumFractionDigits: 2,
    }).format(n ?? 0);
  } catch {
    return Number(n ?? 0).toLocaleString();
  }
}

async function api(path, opts = {}) {
  const init = { method: opts.method || "GET" };
  if (opts.body !== undefined) {
    if (opts.body instanceof FormData) {
      init.body = opts.body; // แนบไฟล์ — ให้เบราว์เซอร์ตั้ง Content-Type multipart เอง
    } else {
      init.headers = { "Content-Type": "application/json" };
      init.body = JSON.stringify(opts.body);
    }
  }
  const res = await fetch(path, init);
  if (res.status === 401) {
    window.location.href = "/login"; // เซสชันหมดอายุ → กลับไปหน้าเข้าสู่ระบบ
    throw new Error("unauthorized");
  }
  const json = await res.json().catch(() => ({ ok: false, error: t("conn_error") }));
  if (!res.ok || !json.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json.data;
}

/* ---------- state ---------- */

const state = {
  user: null,
  profile: {},
  txType: "expense",
  finMode: "month",    // month | year (หน้าการเงิน)
  taskFilter: "all",
  weekOffset: 0,
  schedMode: "week",   // week | month
  monthCursor: "",     // YYYY-MM (โหมดเดือน)
  charts: {},
  communityTab: "friends",
  settingsTab: "profile",
  chat: { peer: null, lastId: 0, readUpto: 0 },
  selectedGroup: null,
  groupDetail: null,
  dashWidgets: [],
  blockedUsers: [],
  dashWidgetsEdit: false,
  draggingWidgetId: null,
  editingWidgetId: null,
  dashTasks: [],   // ข้อมูลล่าสุดสำหรับวิดเจ็ต upcoming/tasks
  dashEvents: [],
  dashLinks: [],
  dashLinksEdit: false,
  // ไฟล์แนบที่เลือกไว้แต่ยังไม่อัปโหลด (ต่อท้ายหลังบันทึกงาน)
  pendingTaskFiles: [],
  editTaskAttachments: [],   // ไฟล์แนบเดิมของงานส่วนตัวที่กำลังแก้ไข
  pendingGtaskFiles: [],
  editGtaskAttachments: [],  // ไฟล์แนบเดิมของงานกลุ่มที่กำลังแก้ไข
};

// เทมเพลตลิงก์พร้อมใช้บนแดชบอร์ด (กดเดียวเพิ่มได้)
const LINK_TEMPLATES = [
  { name: "Google News", url: "https://news.google.com", icon: "/static/vendor/favicons/google-news.png" },
  { name: "YouTube", url: "https://www.youtube.com", icon: "/static/vendor/favicons/youtube.png" },
  { name: "Gmail", url: "https://mail.google.com", icon: "/static/vendor/favicons/gmail.png" },
  { name: "GitHub", url: "https://github.com", icon: "/static/vendor/favicons/github.png" },
  { name: "Facebook", url: "https://www.facebook.com", icon: "/static/vendor/favicons/facebook.png" },
  { name: "ChatGPT", url: "https://chatgpt.com", icon: "/static/vendor/favicons/chatgpt.png" },
  { name: "Wikipedia", url: "https://www.wikipedia.org", icon: "/static/vendor/favicons/wikipedia.png" },
  { name: "Google", url: "https://www.google.com", icon: "/static/vendor/favicons/google.png" },
];

const STAGES = [
  { key: "created", labelKey: "stage_created", color: "#94a3b8" },
  { key: "in_progress", labelKey: "stage_in_progress", color: "#f59e0b" },
  { key: "done", labelKey: "stage_done", color: "#10b981" },
  { key: "testing", labelKey: "stage_testing", color: "#0ea5e9" },
  { key: "final", labelKey: "stage_final", color: "#8b5cf6" },
];

const ACCENTS = {
  indigo:  { main: "#6366f1", hover: "#4f46e5", soft: "rgba(99,102,241,.14)",  text: "#4f46e5", dark: "#a5b4fc" },
  emerald: { main: "#10b981", hover: "#059669", soft: "rgba(16,185,129,.14)",  text: "#059669", dark: "#6ee7b7" },
  rose:    { main: "#f43f5e", hover: "#e11d48", soft: "rgba(244,63,94,.14)",   text: "#e11d48", dark: "#fda4af" },
  amber:   { main: "#f59e0b", hover: "#d97706", soft: "rgba(245,158,11,.16)",  text: "#b45309", dark: "#fcd34d" },
  sky:     { main: "#0ea5e9", hover: "#0284c7", soft: "rgba(14,165,233,.14)",  text: "#0284c7", dark: "#7dd3fc" },
  violet:  { main: "#8b5cf6", hover: "#7c3aed", soft: "rgba(139,92,246,.14)",  text: "#7c3aed", dark: "#c4b5fd" },
};

const PALETTE = ["#6366f1", "#f43f5e", "#10b981", "#f59e0b", "#0ea5e9", "#8b5cf6", "#14b8a6", "#ec4899", "#84cc16", "#f97316"];

/* ---------- toast & browser notification ---------- */

function toast(msg, kind = "", ms = 4000) {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $("#toasts").appendChild(el);
  setTimeout(() => {
    el.style.transition = "opacity .3s";
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 300);
  }, ms);
}

/* ยืนยันด้วย SweetAlert2 (แทน confirm() ของเบราว์เซอร์) — คืน Promise<boolean> */
function confirmDialog(title, { confirmText = t("delete"), icon = "warning" } = {}) {
  return Swal.fire({
    title,
    icon,
    showCancelButton: true,
    reverseButtons: true,
    confirmButtonText: confirmText,
    cancelButtonText: t("cancel"),
    confirmButtonColor: "#ef4444",
  }).then((r) => r.isConfirmed);
}

/* ---------- avatar (รูปโปรไฟล์ — ไม่มีรูป fallback เป็น emoji ตามเดิม) ---------- */

function avatarHTML(uid, emoji, image, imgCls = "w-9 h-9", emojiCls = "") {
  if (image) {
    return `<span data-emoji="${esc(emoji || "🙂")}" data-emoji-cls="${esc(emojiCls)}">
      <img src="/api/users/${uid}/avatar" class="${imgCls}" alt=""
        onerror="avatarImgFallback(this)"></span>`;
  }
  return `<span class="${emojiCls}">${esc(emoji || "🙂")}</span>`;
}

/* รูปโหลดไม่สำเร็จ (ไฟล์หาย/404) → แทนด้วย emoji เดิมของผู้ใช้ */
function avatarImgFallback(img) {
  const wrap = img.parentElement;
  if (!wrap) return;
  wrap.innerHTML = `<span class="${wrap.dataset.emojiCls || ""}">${esc(wrap.dataset.emoji || "🙂")}</span>`;
}

function renderOwnAvatar() {
  const uid = state.user?.id;
  const p = state.profile;
  $("#dash-avatar").innerHTML = avatarHTML(uid, p.avatar, p.avatar_image, "w-14 h-14 rounded-full");
  $("#sidebar-avatar").innerHTML = avatarHTML(uid, p.avatar, p.avatar_image, "w-7 h-7 rounded-full");
}

function notifyBrowser(title, body) {
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body });
    }
  } catch { /* เบราว์เซอร์บางตัวไม่รองรับ */ }
}

/* ---------- theme & accent ---------- */

function applyTheme(theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

function applyAccent(name) {
  const a = ACCENTS[name] || ACCENTS.indigo;
  const r = document.documentElement.style;
  r.setProperty("--accent", a.main);
  r.setProperty("--accent-hover", a.hover);
  r.setProperty("--accent-soft", a.soft);
  r.setProperty("--accent-text", a.text);
  r.setProperty("--accent-text-dark", a.dark);
}

/* ---------- router ---------- */

const VIEW_LOADERS = { dashboard: loadDashboard, finance: loadFinance, schedule: loadSchedule,
  todo: loadTodo, portfolio: loadPortfolio, settings: loadSettings, community: loadCommunity };

function showView(name) {
  $$(".view").forEach((v) => v.classList.remove("active"));
  $(`#view-${name}`).classList.add("active");
  $$(".nav-item[data-view]").forEach((b) =>
    b.classList.toggle("active", b.dataset.view === name));
  // การ์ดชื่อผู้ใช้คือทางเข้าหน้าตั้งค่า — ไฮไลต์เมื่ออยู่หน้านั้น
  $("#sidebar-user")?.classList.toggle("active", name === "settings");
  closeSidebar();
  if (VIEW_LOADERS[name]) VIEW_LOADERS[name]().catch((e) => toast(e.message, "info"));
}

/* ---------- mobile sidebar ---------- */

function openSidebar() {
  $("#sidebar").classList.remove("-translate-x-full");
  $("#sidebar-backdrop").classList.remove("hidden");
}
function closeSidebar() {
  $("#sidebar").classList.add("-translate-x-full");
  $("#sidebar-backdrop").classList.add("hidden");
}

/* ---------- ภาษา ---------- */

function currentLang() { return CURRENT_LANG; }

async function setAppLang(next) {
  // เปลี่ยนภาษาทั้งแอป (ใช้จากหน้าตั้งค่า — หน้า login มีปุ่มของตัวเอง)
  setLang(next);
  setCookieLang(next);
  document.title = t("doc_title");
  markLangPick(next);
  updateNotifUI();
  // บันทึกค่าต่อผู้ใช้ (ถ้าล็อกอินอยู่) และวาดมุมมองปัจจุบันใหม่
  try {
    if (state.user) {
      state.profile = await api("/api/profile", { method: "PUT", body: { lang: next } });
    }
  } catch { /* บันทึกไม่ได้ก็ยังใช้ cookie ต่อ */ }
  toast(t("toast_lang_saved"), "success", 1500);
  const active = $$(".view").find((v) => v.classList.contains("active"));
  if (active) {
    const name = active.id.replace("view-", "");
    if (VIEW_LOADERS[name]) VIEW_LOADERS[name]().catch(() => {});
  }
}

/* ============================================================
   แดชบอร์ด
============================================================ */

async function loadDashboard() {
  const p = state.profile;
  renderOwnAvatar();
  $("#dash-greeting").textContent = t("hello");
  $("#dash-name").textContent = p.profile_name || "…";
  document.title = t("doc_title");
  $("#dash-date").textContent = fmtDate(new Date(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const [summary, tasks, events] = await Promise.all([
    api("/api/finance/summary"),
    api("/api/tasks"),
    api("/api/events/upcoming"),
  ]);

  $("#stat-balance").textContent = fmtMoney(summary.total_balance);
  const pending = tasks.filter((x) => !x.done).length;
  $("#stat-tasks").textContent = t("stat_tasks_fmt", { n: pending });

  const today = todayStr();
  const todayEvents = events.filter((e) => e.date === today);
  $("#stat-events").textContent = t("stat_events_fmt", { n: todayEvents.length });

  // กิจกรรมถัดไปในวันนี้
  const now = new Date();
  const next = events.find((e) => {
    if (!e.start_time) return e.date === today;
    return new Date(`${e.date}T${e.start_time}:00`) >= now;
  });
  if (next) {
    $("#dash-next-event").classList.remove("hidden");
    const time = next.start_time ? ` ${next.start_time}` : "";
    $("#dash-next-event-text").textContent = `${next.title}${time}`;
  } else {
    $("#dash-next-event").classList.add("hidden");
  }

  // เก็บข้อมูลล่าสุดไว้ให้วิดเจ็ต upcoming/tasks วาด แล้ววาดทุกวิดเจ็ตตาม layout ของผู้ใช้
  state.dashTasks = tasks;
  state.dashEvents = events;
  renderDashWidgets();
}

/* ---------- วิดเจ็ตของฉัน (เพิ่ม/ลบ/ปรับขนาดการ์ดได้) ---------- */

const WIDGET_TYPES = {
  weather: {
    titleKey: "weather_title", defSize: "m",
    loadData: () => loadWeather(),
    innerHTML: `
      <div class="flex items-center justify-between mb-3">
        <h2 class="font-semibold" data-i18n="weather_title">🌤️ สภาพอากาศ</h2>
        <span id="weather-source" class="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 opacity-70"></span>
      </div>
      <div class="flex items-center gap-6 flex-wrap">
        <div id="weather-emoji" class="text-6xl">⛅</div>
        <div>
          <div class="text-4xl font-bold"><span id="weather-temp">--</span>°C</div>
          <div id="weather-desc" class="opacity-70">…</div>
          <div id="weather-city" class="text-sm opacity-50"></div>
        </div>
        <div class="text-sm space-y-1 opacity-80 ml-auto">
          <div>🌡️ <span data-i18n="weather_feels">รู้สึกเหมือน</span> <b id="weather-feels">--</b>°C</div>
          <div>💧 <span data-i18n="weather_humidity">ความชื้น</span> <b id="weather-humidity">--</b>%</div>
          <div>💨 <span data-i18n="weather_wind">ลม</span> <b id="weather-wind">--</b> <span data-i18n="weather_wind_unit">กม./ชม.</span></div>
          <div>🌧️ <span data-i18n="weather_rain">โอกาสฝน</span> <b id="weather-rain">--</b>%</div>
        </div>
      </div>`,
  },
  market: {
    titleKey: "market_title", defSize: "s",
    loadData: () => loadMarket(),
    innerHTML: `
      <div class="flex items-center justify-between mb-3">
        <h2 class="font-semibold" data-i18n="market_title">💹 อัตราแลกเปลี่ยน</h2>
        <span id="market-source" class="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 opacity-70"></span>
      </div>
      <ul id="market-list" class="space-y-2 text-sm">…</ul>`,
  },
  news: {
    titleKey: "news_title", defSize: "m",
    loadData: () => loadNews(),
    innerHTML: `
      <div class="flex items-center justify-between mb-3">
        <h2 class="font-semibold" data-i18n="news_title">📰 ข่าวล่าสุด</h2>
        <span id="news-source" class="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 opacity-70"></span>
      </div>
      <ul id="news-list" class="space-y-3 text-sm">…</ul>`,
  },
  upcoming: {
    titleKey: "upcoming_title", defSize: "s",
    loadData: () => renderUpcoming($("#dash-upcoming"), state.dashEvents || []),
    innerHTML: `
      <h2 class="font-semibold mb-3" data-i18n="upcoming_title">⏰ กิจกรรมที่กำลังจะมาถึง</h2>
      <ul id="dash-upcoming" class="space-y-2 text-sm">…</ul>`,
  },
  tasks: {
    titleKey: "dash_tasks_title", defSize: "s",
    loadData: () => renderMiniTasks($("#dash-tasks"), state.dashTasks || []),
    innerHTML: `
      <h2 class="font-semibold mb-3" data-i18n="dash_tasks_title">✅ งานที่ต้องทำ</h2>
      <ul id="dash-tasks" class="space-y-2 text-sm">…</ul>`,
  },
  links: {
    titleKey: "dash_links_title", defSize: "l",
    loadData: () => loadLinks(),
    innerHTML: `
      <div class="flex items-center justify-between mb-3">
        <h2 class="font-semibold" data-i18n="dash_links_title">🔗 ลิงก์ของฉัน</h2>
        <button id="links-edit" class="text-xs px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:border-accent transition" data-i18n="dash_links_edit">✏️ แก้ไข</button>
      </div>
      <div id="dash-links" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2"></div>
      <div id="dash-links-edit" class="hidden mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
        <form id="link-add-form" class="flex flex-wrap gap-2 items-center">
          <input type="text" id="link-name" class="input flex-1 min-w-[10rem] text-sm" data-i18n-ph="dash_links_name_ph" placeholder="ชื่อ (เช่น Google News)" maxlength="60" />
          <input type="text" id="link-url" class="input flex-[2] min-w-[14rem] text-sm" data-i18n-ph="dash_links_url_ph" placeholder="ลิงก์ (เช่น news.google.com)" maxlength="500" />
          <button type="submit" class="btn-accent px-4 py-2 rounded-xl font-semibold text-sm whitespace-nowrap" data-i18n="dash_links_add_btn">＋ เพิ่ม</button>
        </form>
        <div>
          <div class="text-xs opacity-50 mb-1.5" data-i18n="dash_links_templates">เทมเพลตพร้อมใช้ — กดเพื่อเพิ่มทันที</div>
          <div id="link-templates" class="flex flex-wrap gap-1.5"></div>
        </div>
      </div>`,
  },
};

function widgetControlsHTML(w, first, last) {
  const sizes = ["s", "m", "l"];
  const cls = "text-xs px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700";
  return `<div class="flex items-center gap-1.5 mb-3 pb-3 border-b border-slate-100 dark:border-slate-800 flex-wrap">
    <button type="button" data-wup class="${cls} ${first ? "invisible" : "hover:border-accent"}" title="${esc(t("widget_move_up"))}">▲</button>
    <button type="button" data-wdown class="${cls} ${last ? "invisible" : "hover:border-accent"}" title="${esc(t("widget_move_down"))}">▼</button>
    <span class="text-[11px] opacity-50 mr-1">${esc(t("widget_size"))}</span>
    ${sizes.map((sz) => `
      <button type="button" data-wsize="${sz}" class="text-[11px] px-2 py-1 rounded-full border ${w.size === sz
        ? "border-accent accent-text font-bold bg-white dark:bg-slate-900"
        : "border-slate-200 dark:border-slate-700 opacity-70 hover:border-accent"}">${esc(t("widget_size_" + sz))}</button>`).join("")}
    ${(w.widget_key === "custom" || w.widget_key === "feed") ? `<button type="button" data-wedit class="${cls} hover:border-accent">${esc(t("widget_edit_content"))}</button>` : ""}
    <button type="button" data-wdel class="ml-auto text-[11px] px-2 py-1 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300 hover:brightness-95">${esc(t("delete"))}</button>
  </div>`;
}

function feedWidgetInnerHTML(w) {
  return `<h2 class="font-semibold mb-2">📰 ${esc(w.custom_title)}</h2>
    <div id="feed-body-${w.id}" class="space-y-1 text-sm">
      <div class="text-xs opacity-40">${esc(t("widget_feed_loading"))}</div>
    </div>`;
}

async function loadWidgetFeed(id) {
  const bodyEl = $(`#feed-body-${id}`);
  if (!bodyEl) return;
  try {
    const data = await api(`/api/widget-feed/${id}`);
    bodyEl.innerHTML = data.items?.length
      ? data.items.map((it) => `
        <div class="border-b border-slate-100 dark:border-slate-700 py-1.5 last:border-0">
          <a href="${esc(it.link)}" target="_blank" rel="noopener" class="hover:accent-text break-words">${esc(it.title)}</a>
          ${it.published ? `<div class="text-[10px] opacity-50 mt-0.5">${esc(it.published.slice(0, 16).replace("T", " "))}</div>` : ""}
        </div>`).join("")
      : `<div class="text-xs opacity-40">${esc(t("widget_feed_empty"))}</div>`;
  } catch (e) {
    bodyEl.innerHTML = `<div class="text-xs text-rose-500">${esc(t("widget_feed_error"))}</div>`;
  }
}

function customWidgetInnerHTML(w) {
  const bodyHTML = w.custom_body
    ? esc(w.custom_body)
    : `<span class="opacity-40">${esc(t("widget_empty_body"))}</span>`;
  return `<h2 class="font-semibold mb-2">📝 ${esc(w.custom_title)}</h2>
    <div class="text-sm whitespace-pre-wrap">${bodyHTML}</div>`;
}

function customWidgetEditHTML(w) {
  const isFeed = w.widget_key === "feed";
  return `<h2 class="font-semibold mb-2">${isFeed ? "📰" : "📝"} ${esc(t("widget_edit_content"))}</h2>
    <input type="text" id="widget-edit-title" class="input text-sm mb-2" value="${esc(w.custom_title)}" maxlength="60" />
    <label class="text-xs opacity-50 mb-1 block">${isFeed ? esc(t("widget_feed_url_label")) : esc(t("attach_section"))}</label>
    <textarea id="widget-edit-body" rows="${isFeed ? 2 : 5}" class="input text-sm mb-2" maxlength="${isFeed ? 500 : 2000}">${esc(w.custom_body)}</textarea>
    <div class="flex gap-2">
      <button type="button" data-wsave class="btn-accent px-3 py-1.5 rounded-xl text-sm font-semibold">${esc(t("btn_save_changes"))}</button>
      <button type="button" data-wcancel class="px-3 py-1.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700">${esc(t("cancel"))}</button>
    </div>`;
}

async function renderDashWidgets() {
  try {
    state.dashWidgets = await api("/api/dashboard/widgets");
  } catch {
    state.dashWidgets = [];
  }
  const el = $("#dash-widgets");
  const present = new Set(state.dashWidgets.map((w) => w.widget_key));
  const editing = state.editingWidgetId;

  el.innerHTML = state.dashWidgets.length
    ? state.dashWidgets.map((w, idx) => {
        const isCustom = w.widget_key === "custom";
        const isFeed = w.widget_key === "feed";
        let inner;
        if (isFeed) {
          inner = editing === w.id ? customWidgetEditHTML(w) : feedWidgetInnerHTML(w);
        } else if (isCustom) {
          inner = editing === w.id ? customWidgetEditHTML(w) : customWidgetInnerHTML(w);
        } else {
          inner = WIDGET_TYPES[w.widget_key]?.innerHTML || "";
        }
        const span = w.size === "l" ? "lg:col-span-3" : w.size === "m" ? "lg:col-span-2" : "lg:col-span-1";
        const ctrl = state.dashWidgetsEdit
          ? widgetControlsHTML(w, idx === 0, idx === state.dashWidgets.length - 1)
          : "";
        const drag = state.dashWidgetsEdit && editing !== w.id ? " draggable=\"true\"" : "";
        return `<div class="dash-widget bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-100 dark:border-slate-800 ${span}" data-wid="${w.id}"${drag}>${ctrl}${inner}</div>`;
      }).join("")
    : `<div class="col-span-full bg-white dark:bg-slate-900 rounded-2xl p-6 text-center opacity-50 border border-dashed border-slate-300 dark:border-slate-700 text-sm">${esc(t("widget_empty"))}</div>`;

  // แผงเพิ่มวิดเจ็ต — ชนิด fixed ที่ยังไม่ได้ใส่ (โน้ตทำเองใช้ฟอร์ม "สร้างวิดเจ็ตใหม่" แยก)
  const missing = Object.keys(WIDGET_TYPES).filter((k) => !present.has(k));
  $("#widget-add-chips").innerHTML = missing.map((k) =>
    `<button type="button" data-wadd="${k}" class="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-slate-200 dark:border-slate-700 hover:border-accent hover:brightness-95 transition">${esc(t(WIDGET_TYPES[k].titleKey))}</button>`).join("");
  $("#widgets-add").classList.toggle("hidden", !state.dashWidgetsEdit);

  // โหลดข้อมูลเฉพาะวิดเจ็ต fixed + feed ที่แสดงอยู่
  for (const w of state.dashWidgets) {
    if (w.widget_key === "feed") loadWidgetFeed(w.id);
    else WIDGET_TYPES[w.widget_key]?.loadData?.();
  }

  // wiring ปุ่มจัดการ (เลื่อนลำดับ / resize / แก้โน้ต / ลบ / เพิ่ม)
  $$("#dash-widgets [data-wup]").forEach((b) =>
    b.addEventListener("click", () =>
      moveWidget(Number(b.closest("[data-wid]").dataset.wid), -1)));
  $$("#dash-widgets [data-wdown]").forEach((b) =>
    b.addEventListener("click", () =>
      moveWidget(Number(b.closest("[data-wid]").dataset.wid), 1)));
  $$("#dash-widgets [data-wsize]").forEach((b) =>
    b.addEventListener("click", () =>
      resizeWidget(Number(b.closest("[data-wid]").dataset.wid), b.dataset.wsize)));
  $$("#dash-widgets [data-wedit]").forEach((b) =>
    b.addEventListener("click", () => {
      state.editingWidgetId = Number(b.closest("[data-wid]").dataset.wid);
      renderDashWidgets();
    }));
  $$("#dash-widgets [data-wsave]").forEach((b) =>
    b.addEventListener("click", async () => {
      const card = b.closest("[data-wid]");
      try {
        await api(`/api/dashboard/widgets/${card.dataset.wid}`, { method: "PUT", body: {
          custom_title: $("#widget-edit-title").value,
          custom_body: $("#widget-edit-body").value,
        }});
        state.editingWidgetId = null;
        toast(t("toast_saved_short"), "success", 1500);
        renderDashWidgets();
      } catch (e) { toast(e.message, "info"); }
    }));
  $$("#dash-widgets [data-wcancel]").forEach((b) =>
    b.addEventListener("click", () => {
      state.editingWidgetId = null;
      renderDashWidgets();
    }));
  $$("#dash-widgets [data-wdel]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_del_widget")))) return;
      await removeWidget(Number(b.closest("[data-wid]").dataset.wid));
    }));
  $$("#widget-add-chips [data-wadd]").forEach((b) =>
    b.addEventListener("click", () => addWidget(b.dataset.wadd)));

  wireWidgetDragDrop(el);
}

function wireWidgetDragDrop(el) {
  if (!state.dashWidgetsEdit) return;
  Array.from(el.children).forEach((card) => {
    if (!card.dataset.wid) return;
    card.addEventListener("dragstart", (e) => {
      state.draggingWidgetId = Number(card.dataset.wid);
      card.classList.add("dragging");
      try {
        e.dataTransfer.setData("text/plain", card.dataset.wid);
        e.dataTransfer.effectAllowed = "move";
      } catch { /* เบราว์เซอร์บางตัวบล็อก dataTransfer */ }
    });
    card.addEventListener("dragend", () => {
      state.draggingWidgetId = null;
      card.classList.remove("dragging");
      $$("#dash-widgets .drop-target").forEach((c) => c.classList.remove("drop-target"));
    });
    card.addEventListener("dragover", (e) => {
      if (state.draggingWidgetId === null || Number(card.dataset.wid) === state.draggingWidgetId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      card.classList.add("drop-target");
    });
    card.addEventListener("dragleave", () => card.classList.remove("drop-target"));
    card.addEventListener("drop", (e) => {
      e.preventDefault();
      card.classList.remove("drop-target");
      const dragged = state.draggingWidgetId;
      const target = Number(card.dataset.wid);
      if (!dragged || dragged === target) return;
      const ids = state.dashWidgets.map((w) => w.id);
      ids.splice(ids.indexOf(dragged), 1);
      ids.splice(ids.indexOf(target), 0, dragged); // วางก่อนการ์ดปลายทาง
      reorderWidgets(ids);
    });
  });
}

function toggleDashWidgetsEdit() {
  state.dashWidgetsEdit = !state.dashWidgetsEdit;
  state.editingWidgetId = null;
  const btn = $("#widgets-edit");
  btn.dataset.i18n = state.dashWidgetsEdit ? "widget_done" : "widget_manage";
  btn.textContent = t(btn.dataset.i18n);
  renderDashWidgets();
}

async function reorderWidgets(ids) {
  try {
    const rows = await api("/api/dashboard/widgets/reorder", { method: "PUT", body: { order: ids } });
    state.dashWidgets = rows;
    renderDashWidgets();
  } catch (e) { toast(e.message, "info"); }
}

function moveWidget(id, dir) {
  const ids = state.dashWidgets.map((w) => w.id);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  reorderWidgets(ids);
}

async function resizeWidget(id, size) {
  try {
    const saved = await api(`/api/dashboard/widgets/${id}`, { method: "PUT", body: { size } });
    state.dashWidgets = state.dashWidgets.map((w) => (w.id === id ? saved : w));
    renderDashWidgets();
  } catch (e) { toast(e.message, "info"); }
}

async function addWidget(key) {
  try {
    const saved = await api("/api/dashboard/widgets", { method: "POST", body: { widget_key: key } });
    state.dashWidgets.push(saved);
    renderDashWidgets();
    toast(t("toast_widget_added"), "success", 1500);
  } catch (e) { toast(e.message, "info"); }
}

async function removeWidget(id) {
  try {
    await api(`/api/dashboard/widgets/${id}`, { method: "DELETE" });
    state.dashWidgets = state.dashWidgets.filter((w) => w.id !== id);
    toast(t("toast_widget_deleted"), "success", 1500);
    renderDashWidgets();
  } catch (e) { toast(e.message, "info"); }
}

/* ---------- ลิงก์ของฉัน (แดชบอร์ด — เพิ่ม/ลบเองได้) ---------- */

function linkIcon(url) {
  // ไอคอนจากไฟล์ local เฉพาะเทมเพลตที่รู้จัก — ลิงก์อื่นใช้ emoji 🌐 (ไม่เรียกภายนอก)
  const tp = LINK_TEMPLATES.find((t) => t.url === url);
  return tp ? tp.icon : "";
}

async function loadLinks() {
  try {
    state.dashLinks = await api("/api/dashboard/links");
  } catch {
    state.dashLinks = [];
  }
  renderDashLinks();
}

function renderDashLinks() {
  const el = $("#dash-links");
  const links = state.dashLinks;

  // ปุ่มแก้ไขลิงก์ + ฟอร์มเพิ่ม — ผูกที่นี่เพราะการ์ด render แบบไดนามิก (หลัง wire())
  // ใช้ flag กันผูกซ้ำ: renderDashLinks ถูกเรียกบ่อยแต่ element อาจยังเป็น instance เดิม
  const editBtn = $("#links-edit");
  if (editBtn && !editBtn.dataset.wired) {
    editBtn.dataset.wired = "1";
    editBtn.addEventListener("click", toggleDashLinksEdit);
  }
  const addForm = $("#link-add-form");
  if (addForm && !addForm.dataset.wired) {
    addForm.dataset.wired = "1";
    addForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = $("#link-name").value.trim();
      const url = $("#link-url").value.trim();
      if (!name || !url) return;
      await addLink({ name, url });
      $("#link-name").value = "";
      $("#link-url").value = "";
      $("#link-name").focus();
    });
  }

  if (!links.length) {
    el.innerHTML = `<div class="col-span-full text-sm opacity-50 py-3 text-center">${esc(t("dash_links_empty"))}</div>`;
    renderLinkTemplates();
    return;
  }
  el.innerHTML = links.map((l) => {
    const fav = linkIcon(l.url);
    const icon = fav
      ? `<img src="${fav}" class="w-5 h-5 rounded shrink-0" alt="" onerror="this.outerHTML='<span>🌐</span>'" />`
      : `<span class="shrink-0">🌐</span>`;
    const chipInner = `${icon}
        <span class="flex-1 min-w-0 truncate text-sm font-medium">${esc(l.name)}</span>`;
    if (state.dashLinksEdit) {
      return `<div class="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700">
        ${chipInner}
        <button type="button" data-del-link="${l.id}" class="opacity-40 hover:opacity-100 hover:text-rose-500 shrink-0" title="${esc(t("delete"))}">✕</button>
      </div>`;
    }
    return `<a href="${esc(l.url)}" target="_blank" rel="noopener"
      class="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-transparent hover:border-accent hover:brightness-95 transition no-underline text-slate-700 dark:text-slate-200">
      ${chipInner}
    </a>`;
  }).join("");

  Array.from(el.querySelectorAll("[data-del-link]")).forEach((btn) =>
    btn.addEventListener("click", async () => {
      try {
        await api(`/api/dashboard/links/${btn.dataset.delLink}`, { method: "DELETE" });
        state.dashLinks = state.dashLinks.filter((l) => l.id !== Number(btn.dataset.delLink));
        toast(t("toast_link_deleted"), "success", 1500);
        renderDashLinks();
      } catch (e) { toast(e.message, "info"); }
    }));

  renderLinkTemplates();
}

function renderLinkTemplates() {
  const el = $("#link-templates");
  if (!el) return;
  el.innerHTML = LINK_TEMPLATES.map((tp, i) => {
    const dup = state.dashLinks.some((l) => l.url === tp.url);
    return `<button type="button" data-tpl="${i}" ${dup ? "disabled" : ""}
      class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs border ${dup
        ? "border-slate-100 dark:border-slate-800 opacity-30 cursor-not-allowed"
        : "border-slate-200 dark:border-slate-700 hover:border-accent hover:brightness-95 transition"}">
      <img src="${linkIcon(tp.url)}" class="w-3.5 h-3.5 rounded" alt="" onerror="this.outerHTML='<span>🌐</span>'" />
      ${esc(tp.name)}
    </button>`;
  }).join("");
  Array.from(el.querySelectorAll("[data-tpl]")).forEach((btn) =>
    btn.addEventListener("click", () => addLink(LINK_TEMPLATES[Number(btn.dataset.tpl)])));
}

async function addLink({ name, url }) {
  if (state.dashLinks.length >= 12) {
    return toast(t("dash_links_max_fmt", { n: 12 }), "info");
  }
  try {
    const saved = await api("/api/dashboard/links", { method: "POST", body: { name, url } });
    state.dashLinks.push(saved);
    renderDashLinks();
    toast(t("toast_link_added"), "success", 1500);
  } catch (e) { toast(e.message, "info"); }
}

function toggleDashLinksEdit() {
  state.dashLinksEdit = !state.dashLinksEdit;
  const btn = $("#links-edit");
  btn.dataset.i18n = state.dashLinksEdit ? "dash_links_done" : "dash_links_edit";
  btn.textContent = t(btn.dataset.i18n);
  $("#dash-links-edit").classList.toggle("hidden", !state.dashLinksEdit);
  renderDashLinks();
}

function renderUpcoming(el, events) {
  if (!events.length) {
    el.innerHTML = `<li class="opacity-50">${esc(t("no_upcoming_24"))}</li>`;
    return;
  }
  el.innerHTML = events.slice(0, 5).map((e) => {
    const time = e.start_time ? `${e.start_time}` : esc(t("all_day"));
    const dayLabel = e.date === todayStr() ? esc(t("today")) : esc(t("tomorrow"));
    return `<li class="flex justify-between gap-2 items-center">
      <span class="truncate">• ${esc(e.title)}</span>
      <span class="text-xs whitespace-nowrap opacity-60">${dayLabel} ${time}</span>
    </li>`;
  }).join("");
}

function renderMiniTasks(el, tasks) {
  const pending = tasks.filter((x) => !x.done).slice(0, 5);
  if (!pending.length) {
    el.innerHTML = `<li class="opacity-50">${esc(t("dash_all_done"))}</li>`;
    return;
  }
  el.innerHTML = pending.map((x) => `<li>• ${esc(x.title)}</li>`).join("");
}

async function loadWeather() {
  const card = $("#weather-source");
  try {
    const w = await api(`/api/weather?city=${encodeURIComponent(state.profile.city || "Bangkok")}`);
    $("#weather-emoji").textContent = w.emoji;
    $("#weather-temp").textContent = Math.round(w.temperature);
    $("#weather-desc").textContent =
      CURRENT_LANG === "en" && w.description_en ? w.description_en : w.description;
    $("#weather-city").textContent = w.city;
    $("#weather-feels").textContent = Math.round(w.feels_like);
    $("#weather-humidity").textContent = w.humidity;
    $("#weather-wind").textContent = Math.round(w.wind_speed);
    $("#weather-rain").textContent = w.rain_chance;
    card.textContent = w.source === "live" ? t("source_live") : t("source_fallback");
  } catch {
    card.textContent = t("source_offline");
  }
}

async function loadMarket() {
  const el = $("#market-list");
  try {
    const m = await api("/api/market");
    el.innerHTML = m.items.slice(0, 6).map((it) => {
      const name = CURRENT_LANG === "en" ? (it.name_en || it.name) : it.name;
      return `<li class="flex items-center justify-between">
        <span>${it.flag} ${it.code} <span class="opacity-50 text-xs">${esc(name)}</span></span>
        <b>${it.thb_per_unit.toLocaleString("th-TH", { maximumFractionDigits: 4 })} ${esc(t("baht_short"))}</b>
      </li>`;
    }).join("");
    $("#market-source").textContent = m.source === "live" ? t("source_live") : t("source_fallback");
  } catch {
    el.innerHTML = `<li class="opacity-50">${esc(t("source_offline"))}</li>`;
  }
}

async function loadNews() {
  const el = $("#news-list");
  try {
    const n = await api(`/api/news?lang=${CURRENT_LANG}`);
    el.innerHTML = n.items.slice(0, 8).map((item) => {
      const title = item.link
        ? `<a href="${esc(item.link)}" target="_blank" rel="noopener" class="hover:accent-text no-underline">${esc(item.title)}</a>`
        : esc(item.title);
      return `<li class="border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0 last:pb-0">
        <div>${title}</div>
        ${item.source ? `<div class="text-xs opacity-50 mt-0.5">${esc(item.source)}</div>` : ""}
      </li>`;
    }).join("");
    $("#news-source").textContent = n.source === "live" ? "Google News" : t("source_fallback");
  } catch {
    el.innerHTML = `<li class="opacity-50">${esc(t("source_offline"))}</li>`;
  }
}

/* ============================================================
   การเงิน
============================================================ */

async function loadFinance() {
  if (!$("#tx-date").value) $("#tx-date").value = todayStr();
  const yearMode = state.finMode === "year";
  let qs;
  if (yearMode) {
    if (!$("#fin-year").value) $("#fin-year").value = todayStr().slice(0, 4);
    qs = `year=${$("#fin-year").value}`;
  } else {
    if (!$("#fin-month").value) $("#fin-month").value = todayStr().slice(0, 7);
    qs = `month=${$("#fin-month").value}`;
  }

  const [summary, txs] = await Promise.all([
    api(`/api/finance/summary?${qs}`),
    api(`/api/transactions?${qs}`),
  ]);

  $("#fin-income").textContent = fmtMoney(summary.income);
  $("#fin-expense").textContent = fmtMoney(summary.expense);
  $("#fin-balance").textContent = fmtMoney(summary.balance);
  $("#fin-total").textContent = fmtMoney(summary.total_balance);

  // ป้ายการ์ดสรุป: เดือนนี้ / ปีนี้ (สลับผ่าน dataset.i18n ให้สอดคล้องกับ applyI18n)
  [["fin-income-label", "fin_income"], ["fin-expense-label", "fin_expense"], ["fin-saved-label", "fin_saved"]]
    .forEach(([id, key]) => {
      const el = $(`#${id}`);
      el.dataset.i18n = yearMode ? `${key}_year` : key; // โหมดเดือนใช้ key ฐาน (…เดือนนี้)
      el.textContent = t(el.dataset.i18n);
    });
  const chartTitle = $("#chart-month-title");
  chartTitle.dataset.i18n = yearMode ? "chart_month_title_year" : "chart_month_title";
  chartTitle.textContent = t(chartTitle.dataset.i18n);

  populateCategories(summary.categories);
  renderTransactions(txs);
  renderCharts(summary);
}

function setFinanceMode(mode) {
  state.finMode = mode;
  $$("#fin-mode [data-mode]").forEach((b) => {
    const active = b.dataset.mode === mode;
    b.className = `px-4 py-1.5 rounded-full border-2 text-sm ${active
      ? "border-accent accent-text font-semibold bg-white dark:bg-slate-900"
      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 opacity-70"}`;
  });
  $("#fin-month").classList.toggle("hidden", mode !== "month");
  $("#fin-year").classList.toggle("hidden", mode !== "year");
  loadFinance();
}

function populateCategories(cats) {
  const sel = $("#tx-category");
  const list = state.txType === "expense" ? cats.expense : cats.income;
  const prev = sel.value;
  sel.innerHTML = list.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
  if (list.includes(prev)) sel.value = prev;
}

function setTxType(type) {
  state.txType = type;
  $("#tx-type").value = type;
  const expenseBtn = $("#tx-type-expense");
  const incomeBtn = $("#tx-type-income");
  const on = (btn, active) => {
    btn.classList.toggle("border-rose-500", active);
    btn.classList.toggle("bg-rose-50", active);
    btn.classList.toggle("dark:bg-rose-500/10", active);
    btn.classList.toggle("text-rose-600", active);
    btn.classList.toggle("dark:text-rose-400", active);
    btn.classList.toggle("border-transparent", !active);
    btn.classList.toggle("opacity-60", !active);
    btn.classList.toggle("border-emerald-500", type === "income" && active);
    btn.classList.toggle("bg-emerald-50", type === "income" && active);
    btn.classList.toggle("dark:bg-emerald-500/10", type === "income" && active);
    btn.classList.toggle("text-emerald-600", type === "income" && active);
    btn.classList.toggle("dark:text-emerald-400", type === "income" && active);
  };
  on(expenseBtn, type === "expense");
  on(incomeBtn, type === "income");
  // ขอหมวดหมู่ใหม่ตามประเภท
  loadFinance().catch(() => {});
}

function renderTransactions(txs) {
  const tbody = $("#tx-list");
  if (!txs.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center opacity-50">${esc(t(state.finMode === "year" ? "empty_tx_year" : "empty_tx"))}</td></tr>`;
    return;
  }
  tbody.innerHTML = txs.map((x) => {
    const income = x.type === "income";
    return `<tr class="border-b border-slate-100 dark:border-slate-800 last:border-0">
      <td class="py-2 pr-4 whitespace-nowrap">${x.date}</td>
      <td class="py-2 pr-4">
        <span class="px-2 py-0.5 rounded-full text-xs font-semibold ${income ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"}">
          ${income ? esc(t("label_income")) : esc(t("label_expense"))}
        </span>
      </td>
      <td class="py-2 pr-4">${esc(x.category)}</td>
      <td class="py-2 pr-4 opacity-70">${esc(x.note || "—")}</td>
      <td class="py-2 pr-4 text-right font-semibold whitespace-nowrap ${income ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">
        ${income ? "+" : "−"}${fmtMoney(x.amount)}
      </td>
      <td class="py-2 text-right">
        <button data-del="${x.id}" class="opacity-40 hover:opacity-100 hover:text-rose-500 transition" title="${esc(t("delete"))}">🗑</button>
      </td>
    </tr>`;
  }).join("");
  $$("#tx-list [data-del]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_del_tx")))) return;
      try {
        await api(`/api/transactions/${btn.dataset.del}`, { method: "DELETE" });
        toast(t("toast_deleted"), "success");
        loadFinance();
      } catch (e) { toast(e.message, "info"); }
    }));
}

function chartColor() {
  return document.documentElement.classList.contains("dark") ? "#cbd5e1" : "#475569";
}

function renderCharts(summary) {
  if (typeof Chart === "undefined") return;
  Chart.defaults.font.family = '"Noto Sans Thai", sans-serif';
  Chart.defaults.color = chartColor();

  const donutEl = $("#chart-donut");
  const monthlyEl = $("#chart-monthly");

  state.charts.donut?.destroy();
  state.charts.monthly?.destroy();

  const cats = summary.by_category;
  state.charts.donut = new Chart(donutEl, {
    type: "doughnut",
    data: cats.length ? {
      labels: cats.map((c) => c.category),
      datasets: [{
        data: cats.map((c) => c.total),
        backgroundColor: PALETTE.slice(0, cats.length),
        borderWidth: 0,
      }],
    } : {
      labels: [t("label_no_data")],
      datasets: [{ data: [1], backgroundColor: ["rgba(148,163,184,0.25)"], borderWidth: 0 }],
    },
    options: {
      maintainAspectRatio: false,
      cutout: "62%",
      plugins: {
        legend: { position: "right" },
        tooltip: {
          callbacks: { label: (ctx) => ` ${fmtMoney(ctx.parsed)}` },
          enabled: cats.length > 0,
        },
      },
    },
  });

  const months = summary.monthly;
  state.charts.monthly = new Chart(monthlyEl, {
    type: "bar",
    data: {
      labels: months.map((m) => fmtDate(new Date(`${m.m}-15`), { month: "short" })),
      datasets: [
        { label: t("label_income"), data: months.map((m) => m.income), backgroundColor: "#10b981", borderRadius: 6 },
        { label: t("label_expense"), data: months.map((m) => m.expense), backgroundColor: "#f43f5e", borderRadius: 6 },
      ],
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom" },
        tooltip: { callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${fmtMoney(ctx.parsed.y)}` } },
      },
      scales: {
        y: { ticks: { callback: (v) => Number(v).toLocaleString() }, grid: { drawTicks: false } },
        x: { grid: { display: false } },
      },
    },
  });
}

/* ============================================================
   ตารางเวลา
============================================================ */

const CAT_KEYS = {
  class:    { key: "cat_class",   color: "#0ea5e9" },
  work:     { key: "cat_work",    color: "#8b5cf6" },
  personal: { key: "cat_personal", color: "#10b981" },
  general:  { key: "cat_general", color: "#94a3b8" },
};

function weekStartDate(offset) {
  const d = new Date();
  const day = (d.getDay() + 6) % 7; // จันทร์ = 0
  d.setDate(d.getDate() - day + offset * 7);
  d.setHours(0, 0, 0, 0);
  return d;
}

function dsOf(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function loadSchedule() {
  if (state.schedMode === "month") await loadScheduleMonth();
  else await loadScheduleWeek();

  // รายการกิจกรรมที่กำลังจะมาถึง (7 วันข้างหน้า) — แสดงทั้งสองโหมด
  const upcoming = await api(`/api/events?from=${todayStr()}`);
  const limit = new Date(); limit.setDate(limit.getDate() + 7);
  renderUpcomingList($("#schedule-upcoming"), upcoming.filter((e) => e.date <= dsOf(limit)));
}

function ensureMonthCursor() {
  if (!state.monthCursor) state.monthCursor = dsOf(new Date()).slice(0, 7);
}

async function loadScheduleWeek() {
  $("#month-pick").classList.add("hidden");
  $("#week-grid").classList.remove("hidden");
  $("#month-grid").classList.add("hidden");

  const start = weekStartDate(state.weekOffset);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);

  $("#week-label").textContent =
    `${fmtDate(start, { day: "numeric", month: "short" })} – ${fmtDate(end, { day: "numeric", month: "short", year: "numeric" })}`;

  const events = await api(`/api/events?from=${dsOf(start)}&to=${dsOf(end)}`);

  const grid = $("#week-grid");
  const today = todayStr();
  grid.innerHTML = "";
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const ds = dsOf(d);
    const dayEvents = events.filter((e) => e.date === ds);
    const isToday = ds === today;

    const col = document.createElement("div");
    col.className = `week-col rounded-2xl p-3 border cursor-pointer transition ${
      isToday
        ? "border-accent accent-bg-soft bg-white dark:bg-slate-900"
        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700"
    }`;
    col.innerHTML = `
      <div class="text-center mb-2">
        <div class="text-xs opacity-60">${fmtDate(d, { weekday: "short" })}</div>
        <div class="font-bold ${isToday ? "accent-text" : ""}">${d.getDate()}</div>
      </div>
      <div class="space-y-1.5" data-day-events></div>
      <div class="text-center text-lg opacity-0 hover:opacity-40 transition select-none" data-day-add>＋</div>`;

    const evWrap = col.querySelector("[data-day-events]");
    evWrap.innerHTML = dayEvents.length
      ? dayEvents.map((e) => {
          const cat = CAT_KEYS[e.category] || CAT_KEYS.general;
          return `<button data-ev="${e.id}" class="w-full text-left text-[11px] leading-tight rounded-lg px-2 py-1.5 hover:brightness-95 transition"
            style="background:${cat.color}1f;border-left:3px solid ${cat.color}">
            <div class="opacity-70">${esc(e.start_time || t("all_day"))}</div>
            <div class="font-semibold truncate">${esc(e.title)}</div>
          </button>`;
        }).join("")
      : `<div class="text-[11px] opacity-30 text-center py-2">${esc(t("empty_day"))}</div>`;

    evWrap.querySelectorAll("[data-ev]").forEach((btn) =>
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openEventModal(events.find((x) => x.id === Number(btn.dataset.ev)));
      }));
    col.addEventListener("click", () => openEventModal(null, ds));
    grid.appendChild(col);
  }
}

/* ---------- โหมดเดือน: ปฏิทิน 6 แถว × 7 คอลัมน์ (จันทร์–อาทิตย์) ---------- */

async function loadScheduleMonth() {
  ensureMonthCursor();
  $("#week-grid").classList.add("hidden");
  $("#month-grid").classList.remove("hidden");
  $("#month-pick").classList.remove("hidden");
  $("#month-pick").value = state.monthCursor;

  const first = new Date(`${state.monthCursor}-01T00:00:00`);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  $("#week-label").textContent = fmtDate(first, { month: "long", year: "numeric" });

  const events = await api(`/api/events?from=${state.monthCursor}-01&to=${state.monthCursor}-${String(lastDay).padStart(2, "0")}`);

  // เริ่มกริดจากวันจันทร์ของสัปดาห์ที่มีวันแรกของเดือน (6 แถว × 7 วัน)
  const gridStart = new Date(first);
  gridStart.setDate(gridStart.getDate() - ((gridStart.getDay() + 6) % 7));
  const today = todayStr();

  let html = `<div class="grid grid-cols-7 gap-1 mb-1">`;
  for (let i = 0; i < 7; i++) {
    const d = new Date(gridStart);
    d.setDate(d.getDate() + i);
    html += `<div class="text-center text-xs opacity-60 py-1">${fmtDate(d, { weekday: "short" })}</div>`;
  }
  html += `</div><div class="grid grid-cols-7 gap-1">`;

  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(d.getDate() + i);
    const ds = dsOf(d);
    const inMonth = d.getMonth() === first.getMonth();
    const isToday = ds === today;
    const dayEvents = events.filter((e) => e.date === ds);

    const cellCls = isToday
      ? "border-accent accent-bg-soft bg-white dark:bg-slate-900"
      : inMonth
        ? "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700"
        : "border-slate-100 dark:border-slate-800/50 bg-slate-50 dark:bg-slate-900/40 opacity-50";
    html += `<div data-mday="${ds}" class="rounded-xl p-1.5 border min-h-[5rem] cursor-pointer transition ${cellCls}">
      <div class="text-xs font-semibold mb-1 ${isToday ? "accent-text" : ""}">${d.getDate()}</div>
      <div class="space-y-1">
        ${dayEvents.slice(0, 3).map((e) => {
          const cat = CAT_KEYS[e.category] || CAT_KEYS.general;
          return `<button data-mev="${e.id}" class="w-full text-left text-[10px] leading-tight rounded px-1 py-0.5 hover:brightness-95 transition overflow-hidden whitespace-nowrap"
            style="background:${cat.color}1f;border-left:2px solid ${cat.color}"
            title="${esc(e.title)}">${e.start_time ? `<span class="opacity-60">${esc(e.start_time)}</span> ` : ""}${esc(e.title)}</button>`;
        }).join("")}
        ${dayEvents.length > 3 ? `<div class="text-[10px] opacity-50 px-1">${esc(t("more_fmt", { n: dayEvents.length - 3 }))}</div>` : ""}
        ${!dayEvents.length && inMonth ? `<div class="text-[10px] opacity-25 px-1">${esc(t("empty_day"))}</div>` : ""}
      </div>
    </div>`;
  }
  html += `</div>`;
  $("#month-grid").innerHTML = html;

  // คลิกกิจกรรม → แก้ไข / คลิกช่องวัน → เพิ่มกิจกรรมวันนั้น
  $$("#month-grid [data-mev]").forEach((btn) =>
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openEventModal(events.find((x) => x.id === Number(btn.dataset.mev)));
    }));
  $$("#month-grid [data-mday]").forEach((cell) =>
    cell.addEventListener("click", () => openEventModal(null, cell.dataset.mday)));
}

function setSchedMode(mode) {
  state.schedMode = mode;
  $$("#sched-mode [data-mode]").forEach((b) => {
    const active = b.dataset.mode === mode;
    b.className = `px-4 py-1.5 rounded-full border-2 text-sm ${active
      ? "border-accent accent-text font-semibold bg-white dark:bg-slate-900"
      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 opacity-70"}`;
  });
  const todayBtn = $("#week-today");
  todayBtn.dataset.i18n = mode === "month" ? "month_this" : "week_this";
  todayBtn.textContent = t(todayBtn.dataset.i18n);
  if (mode === "month") {
    ensureMonthCursor();
    $("#month-pick").value = state.monthCursor;
  }
  loadSchedule();
}

function shiftMonthCursor(delta) {
  ensureMonthCursor();
  const [y, m] = state.monthCursor.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  state.monthCursor = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  $("#month-pick").value = state.monthCursor;
  loadSchedule();
}

function renderUpcomingList(el, events) {
  if (!events.length) {
    el.innerHTML = `<li class="opacity-50">${esc(t("empty_upcoming"))}</li>`;
    return;
  }
  el.innerHTML = events.slice(0, 10).map((e) => {
    const cat = CAT_KEYS[e.category] || CAT_KEYS.general;
    return `<li class="flex items-center gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
      <span class="w-2 h-2 rounded-full shrink-0" style="background:${cat.color}"></span>
      <span class="flex-1 truncate">${esc(e.title)}</span>
      <span class="text-xs opacity-60 whitespace-nowrap">${e.date}${e.start_time ? ` ${e.start_time}` : ""}</span>
      <button data-del-ev="${e.id}" class="opacity-40 hover:opacity-100 hover:text-rose-500" title="${esc(t("delete"))}">🗑</button>
    </li>`;
  }).join("");
  $$("#schedule-upcoming [data-del-ev]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_del_ev")))) return;
      try {
        await api(`/api/events/${btn.dataset.delEv}`, { method: "DELETE" });
        toast(t("toast_ev_deleted"), "success");
        loadSchedule();
      } catch (e) { toast(e.message, "info"); }
    }));
}

/* ---------- โมดัลกิจกรรม ---------- */

function openEventModal(event = null, presetDate = null) {
  $("#event-modal-title").textContent = event ? t("modal_edit_event") : t("modal_add_event");
  $("#ev-id").value = event ? event.id : "";
  $("#ev-title").value = event ? event.title : "";
  $("#ev-date").value = event ? event.date : (presetDate || todayStr());
  $("#ev-start").value = event ? (event.start_time || "") : "";
  $("#ev-end").value = event ? (event.end_time || "") : "";
  $("#ev-location").value = event ? (event.location || "") : "";
  $("#ev-category").value = event ? (event.category || "general") : "general";
  $("#ev-remind").value = event ? String(event.remind_minutes ?? 15) : "15";
  $("#ev-delete").classList.toggle("hidden", !event);
  $("#modal-overlay").classList.add("open");
  $("#ev-title").focus();
}

function closeEventModal() {
  $("#modal-overlay").classList.remove("open");
}

/* ============================================================
   ไฟล์แนบ (ใช้ร่วมงานส่วนตัวและงานกลุ่ม)
============================================================ */

function fmtBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function attachmentRow(a) {
  const view = `/api/attachments/${a.id}/download`;
  const mine = a.user_id === state.user?.id;
  return `<li class="flex items-center gap-2 text-sm bg-slate-50 dark:bg-slate-800/60 rounded-lg px-2 py-1.5">
    ${a.is_image ? `<img src="${view}" class="w-8 h-8 rounded object-cover shrink-0" alt="" onerror="this.outerHTML='<span>📄</span>'" />` : `<span class="shrink-0">📄</span>`}
    <a href="${view}" target="_blank" rel="noopener" class="flex-1 min-w-0 truncate hover:underline">${esc(a.original_name)}</a>
    <span class="text-xs opacity-50 whitespace-nowrap">${fmtBytes(a.size)}</span>
    <a href="${view}?dl=1" class="opacity-50 hover:opacity-100 shrink-0" title="⬇">⬇</a>
    ${mine ? `<button type="button" data-del-att="${a.id}" class="opacity-40 hover:opacity-100 hover:text-rose-500 shrink-0" title="${esc(t("delete"))}">✕</button>` : ""}
  </li>`;
}

function pendingFileRow(file, idx) {
  return `<li class="flex items-center gap-2 text-sm accent-bg-soft accent-text rounded-lg px-2 py-1.5">
    <span class="shrink-0">📎</span>
    <span class="flex-1 min-w-0 truncate">${esc(file.name)}</span>
    <span class="text-xs opacity-50 whitespace-nowrap">${fmtBytes(file.size)}</span>
    <button type="button" data-del-pending="${idx}" class="opacity-40 hover:opacity-100 hover:text-rose-500 shrink-0" title="${esc(t("delete"))}">✕</button>
  </li>`;
}

/** วาดรายการไฟล์แนบในช่องแก้ไข — onChange(deletedId) จะถูกเรียกเมื่อรายการเปลี่ยน
 *  (deletedId = id ไฟล์แนบเดิมที่ลบแล้ว, null = เปลี่ยนที่คิวไฟล์ใหม่) */
function renderAttachmentList(listEl, existing, pending, onChange) {
  const rows = [
    ...(existing || []).map(attachmentRow),
    ...(pending || []).map(pendingFileRow),
  ];
  listEl.innerHTML = rows.length
    ? rows.join("")
    : `<li class="text-xs opacity-40">${esc(t("attach_none"))}</li>`;

  Array.from(listEl.querySelectorAll("[data-del-att]")).forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_del_attach")))) return;
      try {
        await api(`/api/attachments/${btn.dataset.delAtt}`, { method: "DELETE" });
        onChange(Number(btn.dataset.delAtt));
      } catch (e) { toast(e.message, "info"); }
    }));
  Array.from(listEl.querySelectorAll("[data-del-pending]")).forEach((btn) =>
    btn.addEventListener("click", () => {
      pending.splice(Number(btn.dataset.delPending), 1);
      onChange(null);
    }));
}

/** อัปโหลดไฟล์ที่คิวไว้ทีละไฟล์ (ไฟล์ที่พลาดจะแจ้ง toast แต่ไม่ทำให้งานเสียหาย) */
async function uploadFiles(path, files) {
  for (const f of files) {
    const fd = new FormData();
    fd.append("file", f, f.name);
    try {
      await api(path, { method: "POST", body: fd });
    } catch (e) {
      toast(t("toast_upload_fail_fmt", { name: f.name, err: e.message }), "info");
    }
  }
}

/* ============================================================
   สิ่งที่ต้องทำ
============================================================ */

async function loadTodo() {
  const tasks = await api("/api/tasks");
  const filtered = tasks.filter((x) =>
    state.taskFilter === "all" ? true : state.taskFilter === "done" ? x.done : !x.done);

  const el = $("#task-list");
  if (!filtered.length) {
    el.innerHTML = `<li class="bg-white dark:bg-slate-900 rounded-2xl p-6 text-center opacity-50 border border-slate-100 dark:border-slate-800">${esc(t("empty_tasks"))}</li>`;
    return;
  }

  const PRIO = {
    high:   { dot: "🔴", labelKey: "prio_high_short", cls: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
    medium: { dot: "🟡", labelKey: "prio_medium_short", cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
    low:    { dot: "🟢", labelKey: "prio_low_short", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  };
  const today = todayStr();

  el.innerHTML = filtered.map((x) => {
    const p = PRIO[x.priority] || PRIO.medium;
    const overdue = !x.done && x.due_date && x.due_date < today;
    const dueBadge = x.due_date
      ? `<span class="text-xs px-2 py-0.5 rounded-full ${overdue ? "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300 font-semibold" : "bg-slate-100 dark:bg-slate-800 opacity-70"}">
           ${esc(overdue ? t("overdue_prefix") : t("due_prefix"))}${x.due_date}</span>`
      : "";
    const attachBadge = x.attachments?.length
      ? `<button type="button" data-edit-task="${x.id}" class="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:opacity-80 transition" title="${esc(t("attach_section"))}">
           ${esc(t("attach_count_fmt", { n: x.attachments.length }))}</button>`
      : "";
    return `<li class="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-800 flex items-center gap-3">
      <input type="checkbox" data-toggle="${x.id}" ${x.done ? "checked" : ""} class="w-5 h-5 shrink-0 cursor-pointer" style="accent-color: var(--accent)" />
      <div class="flex-1 min-w-0">
        <div class="${x.done ? "line-through opacity-40" : ""} font-medium truncate">${esc(x.title)}</div>
        <div class="flex gap-2 mt-1 flex-wrap items-center">
          <span class="text-xs px-2 py-0.5 rounded-full font-semibold ${p.cls}">${p.dot} ${esc(t(p.labelKey))}</span>
          ${dueBadge}
          ${attachBadge}
        </div>
        <div class="text-[11px] opacity-50 mt-1 leading-tight">
          ${esc(t("gtask_created_by", { name: x.created_by_name || "—" }))}
          · ${esc(t("gtask_updated_by", { name: x.updated_by_name || "—" }))}
        </div>
      </div>
      <button data-edit-task="${x.id}" class="opacity-40 hover:opacity-100 hover:accent-text shrink-0" title="${esc(t("btn_edit"))}">✏️</button>
      <button data-del-task="${x.id}" class="opacity-40 hover:opacity-100 hover:text-rose-500 shrink-0" title="${esc(t("delete"))}">🗑</button>
    </li>`;
  }).join("");

  $$("#task-list [data-toggle]").forEach((cb) =>
    cb.addEventListener("change", async () => {
      try {
        await api(`/api/tasks/${cb.dataset.toggle}`, { method: "PUT", body: { done: cb.checked } });
        if (cb.checked) toast(t("toast_task_done"), "success", 2000);
        loadTodo();
      } catch (e) { toast(e.message, "info"); }
    }));
  $$("#task-list [data-del-task]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_del_task")))) return;
      try {
        await api(`/api/tasks/${btn.dataset.delTask}`, { method: "DELETE" });
        toast(t("toast_task_deleted"), "success");
        if (Number($("#task-id").value) === Number(btn.dataset.delTask)) resetTaskForm();
        loadTodo();
      } catch (e) { toast(e.message, "info"); }
    }));
  $$("#task-list [data-edit-task]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const task = tasks.find((x) => x.id === Number(btn.dataset.editTask));
      if (task) beginTaskEdit(task);
    }));
}

/* ---------- โหมดแก้ไขงานส่วนตัว (ใช้ฟอร์มเดิม) ---------- */

function renderTaskAttachmentsUI() {
  renderAttachmentList($("#task-attachments"),
    state.editTaskAttachments, state.pendingTaskFiles, (deletedId) => {
      if (deletedId) {
        state.editTaskAttachments = state.editTaskAttachments.filter((a) => a.id !== deletedId);
      }
      renderTaskAttachmentsUI();
    });
}

function beginTaskEdit(task) {
  $("#task-id").value = task.id;
  $("#task-title").value = task.title;
  $("#task-priority").value = task.priority || "medium";
  $("#task-due").value = task.due_date || "";
  state.pendingTaskFiles = [];
  state.editTaskAttachments = [...(task.attachments || [])];
  $("#task-form-label").dataset.i18n = "task_editing";
  $("#task-form-label").textContent = t("task_editing");
  $("#task-submit").dataset.i18n = "btn_save_changes";
  $("#task-submit").textContent = t("btn_save_changes");
  $("#task-cancel").classList.remove("hidden");
  $("#task-attach-row").classList.remove("hidden");
  renderTaskAttachmentsUI();
  $("#task-title").focus();
  $("#task-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetTaskForm() {
  $("#task-id").value = "";
  $("#task-title").value = "";
  $("#task-priority").value = "medium";
  $("#task-due").value = "";
  $("#task-files").value = "";
  state.pendingTaskFiles = [];
  state.editTaskAttachments = [];
  $("#task-form-label").dataset.i18n = "task_new";
  $("#task-form-label").textContent = t("task_new");
  $("#task-submit").dataset.i18n = "btn_add_task";
  $("#task-submit").textContent = t("btn_add_task");
  $("#task-cancel").classList.add("hidden");
  $("#task-attach-row").classList.add("hidden");
  $("#task-attachments").innerHTML = "";
}

function setTaskFilter(f) {
  state.taskFilter = f;
  $$("#task-filters [data-filter]").forEach((b) => {
    const active = b.dataset.filter === f;
    b.className = `px-4 py-1.5 rounded-full border-2 ${active
      ? "border-accent accent-text font-semibold bg-white dark:bg-slate-900"
      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 opacity-70"}`;
  });
  loadTodo();
}

/* ============================================================
   พอร์ตโฟลิโอ (จัดการ)
============================================================ */

async function loadPortfolio() {
  const [about, skills, items] = await Promise.all([
    api("/api/portfolio/about"),
    api("/api/portfolio/skills"),
    api("/api/portfolio/items"),
  ]);
  if (!$("#pf-about").value) $("#pf-about").value = about.about || "";
  renderSkills(skills);
  renderPfItems(items);
}

function renderSkills(skills) {
  const el = $("#skill-list");
  if (!skills.length) {
    el.innerHTML = `<li class="text-sm opacity-50">${esc(t("empty_skills"))}</li>`;
    return;
  }
  el.innerHTML = skills.map((s) => `
    <li class="flex items-center gap-3 text-sm">
      <span class="w-28 shrink-0 truncate font-medium">${esc(s.name)}</span>
      <div class="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div class="h-full rounded-full" style="width:${s.level}%;background:var(--accent)"></div>
      </div>
      <span class="w-10 text-right opacity-60">${s.level}%</span>
      <button data-del-skill="${s.id}" class="opacity-40 hover:opacity-100 hover:text-rose-500" title="${esc(t("delete"))}">✕</button>
    </li>`).join("");
  $$("#skill-list [data-del-skill]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      try {
        const skills = await api("/api/portfolio/skills");
        const remain = skills
          .filter((s) => s.id !== Number(btn.dataset.delSkill))
          .map((s) => ({ name: s.name, level: s.level }));
        await api("/api/portfolio/skills", { method: "PUT", body: { skills: remain } });
        toast(t("toast_skill_deleted"), "success", 1500);
        loadPortfolio();
      } catch (e) { toast(e.message, "info"); }
    }));
}

function renderPfItems(items) {
  const el = $("#pf-items");
  if (!items.length) {
    el.innerHTML = `<div class="opacity-50 text-sm p-6 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 md:col-span-2 xl:col-span-3 text-center">${esc(t("empty_pf_items"))}</div>`;
    return;
  }
  el.innerHTML = items.map((it) => `
    <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col gap-2">
      ${it.image_url ? `<img src="${esc(it.image_url)}" alt="" class="rounded-xl w-full h-36 object-cover" onerror="this.style.display='none'" />` : ""}
      <h3 class="font-bold">${esc(it.title)}</h3>
      ${it.description ? `<p class="text-sm opacity-70 flex-1">${esc(it.description)}</p>` : ""}
      ${it.tags ? `<div class="flex gap-1.5 flex-wrap">${it.tags.split(",").map((tg) =>
        `<span class="text-xs px-2 py-0.5 rounded-full accent-bg-soft accent-text font-medium">${esc(tg.trim())}</span>`).join("")}</div>` : ""}
      ${it.link ? `<a href="${esc(it.link)}" target="_blank" rel="noopener" class="text-sm accent-text hover:underline">${esc(t("open_project"))}</a>` : ""}
      <div class="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <button data-edit-pf="${it.id}" class="flex-1 text-sm py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-accent transition">${esc(t("btn_edit"))}</button>
        <button data-del-pf="${it.id}" class="text-sm py-1.5 px-3 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300 hover:brightness-95 transition">${esc(t("delete"))}</button>
      </div>
    </div>`).join("");

  $$("#pf-items [data-edit-pf]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const it = items.find((x) => x.id === Number(btn.dataset.editPf));
      $("#pf-item-id").value = it.id;
      $("#pf-item-title").value = it.title;
      $("#pf-item-desc").value = it.description || "";
      $("#pf-item-tags").value = it.tags || "";
      $("#pf-item-link").value = it.link || "";
      $("#pf-item-image").value = it.image_url || "";
      $("#pf-item-title").focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }));
  $$("#pf-items [data-del-pf]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_del_pf")))) return;
      try {
        await api(`/api/portfolio/items/${btn.dataset.delPf}`, { method: "DELETE" });
        toast(t("toast_pf_deleted"), "success");
        loadPortfolio();
      } catch (e) { toast(e.message, "info"); }
    }));
}

/* ============================================================
   โปรไฟล์
============================================================ */

async function loadSettings() {
  const p = state.profile;
  // ข้อมูลบัญชี (จากระบบสมาชิก — อ่านอย่างเดียว)
  $("#acc-username").textContent = state.user?.username || "—";
  $("#acc-email").textContent = state.user?.email || "—";
  $("#pf-avatar").value = p.avatar || "🙂";
  $("#pf-name").value = p.profile_name || "";
  $("#pf-title").value = p.profile_title || "";
  $("#pf-bio").value = p.profile_bio || "";
  $("#pf-city").value = p.city || "";
  $("#pf-currency").value = p.currency || "THB";
  $("#pf-interests").value = p.interests || "";
  markThemePick(p.theme || "light");
  markAccent(p.accent || "indigo");
  markLangPick(CURRENT_LANG);
  updateNotifUI();
  renderAvatarPreview();
  renderBlocklist();
  setSettingsTab(state.settingsTab || "profile");
}

/* ---------- บัญชีดำ (แท็บจัดการในหน้าตั้งค่า) ---------- */

async function renderBlocklist() {
  try {
    state.blockedUsers = await api("/api/blocks");
  } catch {
    state.blockedUsers = [];
  }
  const el = $("#blocklist-list");
  el.innerHTML = state.blockedUsers.length
    ? state.blockedUsers.map((u) => `
      <li class="flex items-center gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
        ${avatarHTML(u.id, u.avatar, u.avatar_image, "w-9 h-9 rounded-full", "text-2xl opacity-70")}
        <span class="flex-1 min-w-0 truncate text-sm">${esc(u.display_name)} <span class="opacity-50 text-xs">@${esc(u.username)}</span></span>
        <button type="button" data-unblock="${u.id}" class="px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 hover:border-accent" data-i18n="btn_unblock">ปลดบัญชีดำ</button>
      </li>`).join("")
    : `<li class="text-sm opacity-50 py-3 text-center">${esc(t("blocklist_empty"))}</li>`;
  $$("#blocklist-list [data-unblock]").forEach((b) =>
    b.addEventListener("click", async () => {
      try {
        await api(`/api/blocks/${b.dataset.unblock}`, { method: "DELETE" });
        toast(t("toast_unblocked"), "success", 1500);
        renderBlocklist();
      } catch (e) { toast(e.message, "info"); }
    }));
}

/* พรีวิวรูปโปรไฟล์ในหน้าตั้งค่า (รูป หรือ emoji เมื่อยังไม่มีรูป) */
function renderAvatarPreview() {
  const p = state.profile;
  $("#pf-avatar-preview").innerHTML = avatarHTML(state.user?.id, p.avatar, p.avatar_image,
    "w-16 h-16 rounded-full", "text-4xl");
  $("#pf-photo-remove").classList.toggle("hidden", !p.avatar_image);
  $("#pf-photo-hint").classList.toggle("hidden", !p.avatar_image);
}

function setSettingsTab(tab) {
  state.settingsTab = tab;
  $$("#settings-tabs [data-stab]").forEach((b) => {
    const active = b.dataset.stab === tab;
    b.className = `px-4 py-1.5 rounded-full border-2 ${active
      ? "border-accent accent-text font-semibold bg-white dark:bg-slate-900"
      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 opacity-70"}`;
  });
  ["profile", "appearance", "notif", "account", "blocklist"].forEach((t) =>
    $(`#stab-${t}`).classList.toggle("hidden", t !== tab));
}

function markLangPick(lang) {
  $$("[data-lang-pick]").forEach((b) => {
    const active = b.dataset.langPick === lang;
    b.className = `py-3 rounded-xl border-2 font-semibold text-sm ${active
      ? "border-accent accent-text accent-bg-soft"
      : "border-slate-200 dark:border-slate-700 opacity-60"}`;
  });
}

function markThemePick(theme) {
  $$("[data-theme-pick]").forEach((b) => {
    const active = b.dataset.themePick === theme;
    b.className = `py-3 rounded-xl border-2 font-semibold text-sm ${active ? "border-accent accent-text accent-bg-soft" : "border-slate-200 dark:border-slate-700 opacity-60"}`;
  });
}

function markAccent(name) {
  $$(".swatch").forEach((s) => s.classList.toggle("selected", s.dataset.accent === name));
}

async function saveProfile() {
  const body = {
    avatar: $("#pf-avatar").value.trim() || "🙂",
    profile_name: $("#pf-name").value.trim(),
    profile_title: $("#pf-title").value.trim(),
    profile_bio: $("#pf-bio").value.trim(),
    city: $("#pf-city").value.trim() || "Bangkok",
    currency: $("#pf-currency").value,
    interests: $("#pf-interests").value.trim(),
    theme: state.profile.theme || "light",
    accent: state.profile.accent || "indigo",
    lang: CURRENT_LANG,
  };
  try {
    state.profile = await api("/api/profile", { method: "PUT", body });
    applyTheme(state.profile.theme);
    applyAccent(state.profile.accent);
    renderOwnAvatar();
    toast(t("toast_profile_saved"), "success");
    loadDashboard();
  } catch (e) { toast(e.message, "info"); }
}

/* ============================================================
   การแจ้งเตือน
============================================================ */

const notifiedKeys = new Set();

function notifEnabled() {
  return localStorage.getItem("lifehub_notif") === "1";
}

function updateNotifUI() {
  const icon = $("#notif-icon");
  const label = $("#notif-label");
  if (!icon || !label) return;
  const on = notifEnabled();
  icon.textContent = on ? "🔔" : "🔕";
  label.textContent = on ? t("notif_on") : t("notif_off");
}

async function checkNotifications() {
  if (!notifEnabled()) return;
  try {
    const events = await api("/api/events/upcoming");
    const now = new Date();
    for (const ev of events) {
      if (!ev.start_time || !ev.remind_minutes) continue;
      const dt = new Date(`${ev.date}T${ev.start_time}:00`);
      if (isNaN(dt)) continue;
      const mins = Math.round((dt - now) / 60000);
      const key = `${ev.id}|${ev.date}|${ev.start_time}`;
      if (mins >= 0 && mins <= ev.remind_minutes && !notifiedKeys.has(key)) {
        notifiedKeys.add(key);
        const loc = ev.location ? ` ( ${ev.location} )` : "";
        toast(t("notif_event_msg", { title: ev.title, n: mins, loc }), "info", 8000);
        notifyBrowser(t("notif_browser_title"), `${ev.title} — ${ev.start_time}`);
      }
    }
  } catch { /* เงียบไว้ */ }
}

async function checkTasksDueToday() {
  if (localStorage.getItem("lifehub_task_notified") === todayStr()) return;
  try {
    const tasks = await api("/api/tasks");
    const n = tasks.filter((x) => !x.done && x.due_date === todayStr()).length;
    if (n > 0) {
      localStorage.setItem("lifehub_task_notified", todayStr());
      toast(t("notif_tasks_due", { n }), "info", 6000);
    }
  } catch { /* เงียบไว้ */ }
}

/* ============================================================
   ชุมชน: เพื่อน / แชท / กลุ่ม / งานกลุ่ม
============================================================ */

async function loadCommunity() {
  setCommunityTab(state.communityTab || "friends");
}

function setCommunityTab(tab) {
  state.communityTab = tab;
  $$("#community-tabs [data-ctab]").forEach((b) => {
    const active = b.dataset.ctab === tab;
    b.className = `px-4 py-1.5 rounded-full border-2 ${active
      ? "border-accent accent-text font-semibold bg-white dark:bg-slate-900"
      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 opacity-70"}`;
  });
  ["friends", "chat", "groups"].forEach((t) =>
    $(`#ctab-${t}`).classList.toggle("hidden", t !== tab));
  const loaders = { friends: loadFriends, chat: loadChatTab, groups: loadGroups };
  if (loaders[tab]) loaders[tab]().catch((e) => toast(e.message, "info"));
}

/* ---------- เพื่อน ---------- */

async function loadFriends() {
  const data = await api("/api/friends");

  const reqEl = $("#friend-requests");
  const hasReq = data.incoming.length || data.outgoing.length;
  reqEl.innerHTML = !hasReq ? "" : `
    ${data.incoming.length ? `
    <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-800 mb-3">
      <h3 class="text-sm font-semibold mb-2" data-i18n="incoming_req">คำขอเป็นเพื่อนที่ได้รับ</h3>
      ${data.incoming.map((r) => `
        <div class="flex items-center gap-3 py-1.5">
          ${avatarHTML(r.id, r.avatar, r.avatar_image, "w-8 h-8 rounded-full", "text-xl")}
          <span class="flex-1 truncate text-sm">${esc(r.display_name)} <span class="opacity-50 text-xs">@${esc(r.username)}</span></span>
          <button data-accept="${r.request_id}" class="btn-accent px-3 py-1.5 rounded-lg text-xs font-semibold" data-i18n="accept">ยอมรับ</button>
          <button data-decline="${r.request_id}" class="px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700" data-i18n="decline">ปฏิเสธ</button>
          <button data-block="${r.id}" class="px-3 py-1.5 rounded-lg text-xs bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300 hover:brightness-95" title="${esc(t("btn_block"))}" data-i18n-title="btn_block">🚫</button>
        </div>`).join("")}
    </div>` : ""}
    ${data.outgoing.length ? `
    <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-800">
      <h3 class="text-sm font-semibold mb-2" data-i18n="outgoing_req">รอการยอมรับ</h3>
      ${data.outgoing.map((r) => `
        <div class="flex items-center gap-3 py-1.5">
          ${avatarHTML(r.id, r.avatar, r.avatar_image, "w-8 h-8 rounded-full", "text-xl opacity-60")}
          <span class="flex-1 truncate text-sm opacity-70">${esc(r.display_name)} <span class="opacity-50 text-xs">@${esc(r.username)}</span></span>
          <button data-decline="${r.request_id}" class="px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700" data-i18n="decline">ปฏิเสธ</button>
        </div>`).join("")}
    </div>` : ""}`;
  applyI18n(reqEl);

  $$("#friend-requests [data-accept]").forEach((b) =>
    b.addEventListener("click", async () => {
      try {
        await api(`/api/friends/${b.dataset.accept}/accept`, { method: "POST" });
        toast(t("toast_friend_ok"), "success");
        loadFriends();
      } catch (e) { toast(e.message, "info"); }
    }));
  $$("#friend-requests [data-decline]").forEach((b) =>
    b.addEventListener("click", async () => {
      try {
        await api(`/api/friends/${b.dataset.decline}/decline`, { method: "POST" });
        loadFriends();
      } catch (e) { toast(e.message, "info"); }
    }));
  $$("#friend-requests [data-block]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_block"), { confirmText: t("btn_block") }))) return;
      try {
        await api(`/api/blocks/${b.dataset.block}`, { method: "POST" });
        toast(t("toast_blocked"), "success", 1500);
        loadFriends();
      } catch (e) { toast(e.message, "info"); }
    }));

  const el = $("#friend-list");
  el.innerHTML = data.friends.length ? data.friends.map((f) => `
    <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-800 flex items-center gap-3">
      ${avatarHTML(f.id, f.avatar, f.avatar_image, "w-9 h-9 rounded-full", "text-2xl")}
      <div class="flex-1 min-w-0">
        <div class="font-medium truncate text-sm">${esc(f.display_name)}</div>
        <div class="text-xs opacity-50 truncate">@${esc(f.username)}</div>
      </div>
      <button data-chat-user="${f.id}" data-chat-name="${esc(f.display_name)}" class="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-accent transition text-sm" title="${esc(t("btn_chat"))}">💬</button>
      <button data-unfriend="${f.id}" class="opacity-40 hover:opacity-100 hover:text-rose-500 text-sm" title="${esc(t("btn_unfriend"))}">🗑</button>
      <button data-block="${f.id}" class="opacity-40 hover:opacity-100 hover:text-rose-500 text-sm" title="${esc(t("btn_block"))}" data-i18n-title="btn_block">🚫</button>
    </div>`).join("")
    : `<div class="opacity-50 text-sm p-6 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center sm:col-span-2 lg:col-span-3">${esc(t("empty_friends"))}</div>`;

  $$("#friend-list [data-chat-user]").forEach((b) =>
    b.addEventListener("click", () => {
      setCommunityTab("chat");
      openChat("dm", Number(b.dataset.chatUser), b.dataset.chatName);
    }));
  $$("#friend-list [data-unfriend]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_unfriend"), { confirmText: t("btn_unfriend") }))) return;
      try {
        await api(`/api/friends/${b.dataset.unfriend}`, { method: "DELETE" });
        loadFriends();
      } catch (e) { toast(e.message, "info"); }
    }));
  $$("#friend-list [data-block]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_block"), { confirmText: t("btn_block") }))) return;
      try {
        await api(`/api/blocks/${b.dataset.block}`, { method: "POST" });
        toast(t("toast_blocked"), "success", 1500);
        loadFriends();
      } catch (e) { toast(e.message, "info"); }
    }));
}

/* ---------- แชท ---------- */

async function loadChatTab() {
  const [friendsData, groups] = await Promise.all([api("/api/friends"), api("/api/groups")]);
  const list = $("#chat-list");
  const friendItems = friendsData.friends.map((f) => ({ kind: "dm", ref: f.id, name: f.display_name, avatar: f.avatar, avatar_image: f.avatar_image }));
  const groupItems = groups.map((g) => ({ kind: "group", ref: g.id, name: g.name, avatar: "👥" }));
  state.chatItems = { friendItems, groupItems };

  list.innerHTML = `
    ${friendItems.map((c, i) => `
      <button data-conv="dm:${c.ref}" data-i="${i}" class="w-full text-left px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition border-l-2">
        ${avatarHTML(c.ref, c.avatar, c.avatar_image, "w-6 h-6 rounded-full", "text-lg")}<span class="truncate flex-1">${esc(c.name)}</span>
        <span data-unread="dm:${c.ref}" class="hidden text-[10px] px-1.5 py-0.5 rounded-full bg-rose-500 text-white font-bold"></span>
      </button>`).join("")}
    <div class="px-3 pt-3 pb-1 text-xs opacity-50 font-semibold uppercase" data-i18n="chat_groups_label">${esc(t("chat_groups_label"))}</div>
    ${groupItems.map((c, i) => `
      <button data-conv="group:${c.ref}" data-g="${i}" class="w-full text-left px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition border-l-2">
        <span>👥</span><span class="truncate flex-1">${esc(c.name)}</span>
        <span data-unread="group:${c.ref}" class="hidden text-[10px] px-1.5 py-0.5 rounded-full bg-rose-500 text-white font-bold"></span>
      </button>`).join("")}`;

  $$("#chat-list [data-conv]").forEach((b) =>
    b.addEventListener("click", () => {
      const [kind, ref] = b.dataset.conv.split(":");
      const item = kind === "dm"
        ? state.chatItems.friendItems[Number(b.dataset.i)]
        : state.chatItems.groupItems[Number(b.dataset.g)];
      openChat(kind, Number(ref), item.name);
    }));

  if (state.chat.peer) {
    highlightConv(state.chat.peer.kind, state.chat.peer.ref);
    await refreshChat(true);
  } else {
    $("#chat-header").textContent = "";
    $("#chat-messages").innerHTML = `<div class="h-full flex items-center justify-center opacity-40 text-sm" data-i18n="chat_pick">${esc(t("chat_pick"))}</div>`;
    applyI18n($("#chat-messages"));
  }
  loadChatUnread();
}

function highlightConv(kind, ref) {
  $$("#chat-list [data-conv]").forEach((b) => {
    const on = b.dataset.conv === `${kind}:${ref}`;
    b.classList.toggle("border-accent", on);
    b.classList.toggle("bg-slate-50", on);
    b.classList.toggle("dark:bg-slate-800/60", on);
  });
}

async function openChat(kind, ref, name) {
  state.chat.peer = { kind, ref, name };
  state.chat.lastId = 0;
  state.chat.readUpto = 0;
  $("#chat-messages").innerHTML = "";
  $("#chat-header").textContent = (kind === "group" ? "👥 " : "") + name;
  $("#chat-pick").classList.add("hidden");
  highlightConv(kind, ref);
  await refreshChat(true);
}

function chatBubble(m) {
  const mine = m.sender_id === state.user?.id;
  const time = (m.created_at || "").slice(11, 16);
  const showName = state.chat.peer?.kind === "group" && !mine;
  // mark สถานะอ่าน (เฉพาะข้อความของเรา): ✓ ส่งแล้ว → ✓✓ อ่านแล้ว เมื่ออีกฝ่ายเปิดดู
  const status = mine
    ? ` <span data-msg-status="${m.id}">${(state.chat.readUpto || 0) >= m.id ? t("chat_read") : t("chat_sent")}</span>`
    : "";
  return `<div class="flex ${mine ? "justify-end" : "justify-start"}">
    <div data-mid="${m.id}" class="max-w-[75%] ${mine ? "bg-accent text-white" : "bg-slate-100 dark:bg-slate-800"} rounded-2xl px-3.5 py-2 shadow-sm">
      ${showName ? `<div class="text-[11px] opacity-60 mb-0.5 flex items-center gap-1">${avatarHTML(m.sender_id, m.sender_avatar, m.sender_avatar_image, "w-5 h-5 rounded-full inline-block")}${esc(m.sender_name)}</div>` : ""}
      <div class="text-sm break-words whitespace-pre-wrap">${esc(m.body)}</div>
      <div class="text-[10px] mt-0.5 ${mine ? "text-white/70" : "opacity-50"} text-right">${time}${status}</div>
    </div>
  </div>`;
}

function updateMsgStatuses() {
  const upto = state.chat.readUpto || 0;
  $$("#chat-messages [data-msg-status]").forEach((s) => {
    s.textContent = upto >= Number(s.dataset.msgStatus) ? t("chat_read") : t("chat_sent");
  });
}

async function refreshChat(full = false) {
  const peer = state.chat.peer;
  if (!peer) return;
  const data = await api(`/api/chat/${peer.kind}/${peer.ref}?after=${full ? 0 : state.chat.lastId}`);
  const msgs = data.messages || [];
  const prevRead = state.chat.readUpto || 0;
  state.chat.readUpto = data.read_upto || 0;
  if (state.chat.readUpto !== prevRead) updateMsgStatuses();
  const el = $("#chat-messages");
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  const fresh = msgs.filter((m) => m.id > state.chat.lastId);
  if (fresh.length) {
    el.insertAdjacentHTML("beforeend", fresh.map(chatBubble).join(""));
    state.chat.lastId = Math.max(...fresh.map((m) => m.id));
    if (full || nearBottom) el.scrollTop = el.scrollHeight;
  }
  loadChatUnread();
}

/* ---------- badge ยังไม่อ่านบนรายการแชท ---------- */

async function loadChatUnread() {
  const list = $("#chat-list");
  if (!list || !list.querySelector("[data-conv]")) return; // รายการยังไม่ถูกวาด
  try {
    const data = await api("/api/chat/unread");
    Array.from(list.querySelectorAll("[data-unread]")).forEach((s) => {
      const [kind, ref] = s.dataset.unread.split(":");
      const n = Number((kind === "dm" ? data.dm : data.group)[ref] || 0);
      s.textContent = n || "";
      s.classList.toggle("hidden", !n);
      s.closest("[data-conv]")?.classList.toggle("font-semibold", !!n);
    });
  } catch { /* เงียบไว้ */ }
}

/* ---------- กลุ่ม + งานกลุ่ม ---------- */

async function loadGroups() {
  if (state.selectedGroup) { await openGroupDetail(state.selectedGroup); return; }
  $("#group-detail").classList.add("hidden");
  $("#groups-overview").classList.remove("hidden");
  const groups = await api("/api/groups");
  const el = $("#group-list");
  el.innerHTML = groups.length ? groups.map((g) => `
    <button data-open-group="${g.id}" class="text-left bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-100 dark:border-slate-800 hover:border-accent transition">
      <div class="flex items-center gap-2 mb-1">
        <span class="text-2xl">👥</span>
        <b class="flex-1 truncate">${esc(g.name)}</b>
        ${g.role === "owner" ? `<span class="text-[10px] px-2 py-0.5 rounded-full accent-bg-soft accent-text font-bold">${esc(t("role_owner"))}</span>` : ""}
      </div>
      <div class="text-sm opacity-60 truncate">${esc(g.description || "")}</div>
      <div class="text-xs opacity-40 mt-2">👤 ${g.member_count}</div>
    </button>`).join("")
    : `<div class="opacity-50 text-sm p-6 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center md:col-span-2 xl:col-span-3">${esc(t("empty_groups"))}</div>`;

  $$("#group-list [data-open-group]").forEach((b) =>
    b.addEventListener("click", () => {
      state.selectedGroup = Number(b.dataset.openGroup);
      loadGroups();
    }));
}

async function openGroupDetail(gid) {
  const detail = await api(`/api/groups/${gid}`);
  state.groupDetail = detail;
  $("#groups-overview").classList.add("hidden");
  $("#group-detail").classList.remove("hidden");
  $("#gd-name").textContent = detail.group.name;
  $("#gd-desc").textContent = detail.group.description || "";
  $("#gd-code").textContent = detail.group.join_code || "—";
  $("#gd-member-count").textContent = detail.members.length;

  $("#gd-members").innerHTML = detail.members.map((m) => `
    <li class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-50 dark:bg-slate-800/60 text-sm">
      ${avatarHTML(m.user_id, m.avatar, m.avatar_image, "w-7 h-7 rounded-full", "text-lg")}
      <span class="font-medium">${esc(m.display_name)}</span>
      ${m.role === "owner" ? `<span class="text-[10px] px-1.5 py-0.5 rounded-full accent-bg-soft accent-text font-bold">${esc(t("role_owner"))}</span>` : ""}
      ${detail.is_owner && m.user_id !== state.user?.id
        ? `<button data-kick="${m.user_id}" class="opacity-40 hover:opacity-100 hover:text-rose-500 text-xs" title="${esc(t("kick"))}">✕</button>` : ""}
    </li>`).join("");
  $$("#gd-members [data-kick]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_kick"), { confirmText: t("kick") }))) return;
      try {
        await api(`/api/groups/${gid}/members/${b.dataset.kick}`, { method: "DELETE" });
        await openGroupDetail(gid);
      } catch (e) { toast(e.message, "info"); }
    }));

  await renderKanban(gid);
}

async function renderKanban(gid) {
  const tasks = await api(`/api/groups/${gid}/tasks`);
  const el = $("#kanban");
  el.innerHTML = STAGES.map((stage) => {
    const list = tasks.filter((x) => x.status === stage.key);
    return `<div class="bg-slate-200/50 dark:bg-slate-900 rounded-2xl p-2.5 min-h-[10rem]">
      <div class="flex items-center gap-2 px-1.5 py-1 mb-2">
        <span class="w-2 h-2 rounded-full" style="background:${stage.color}"></span>
        <span class="text-sm font-semibold">${esc(t(stage.labelKey))}</span>
        <span class="text-xs opacity-50">${list.length}</span>
      </div>
      <div class="space-y-2">
        ${list.map((x) => `
          <div class="bg-white dark:bg-slate-800 rounded-xl p-3 shadow-sm border border-slate-100 dark:border-slate-700">
            <div class="font-medium text-sm mb-1">${esc(x.title)}</div>
            ${x.description ? `<div class="text-xs opacity-60 mb-1.5 line-clamp-2">${esc(x.description)}</div>` : ""}
            <div class="flex items-center gap-1.5 text-xs opacity-70">
              ${x.assignee_avatar ? avatarHTML(x.assignee_id, x.assignee_avatar, x.assignee_avatar_image, "w-5 h-5 rounded-full inline-block align-middle") : ""}
              <span class="truncate">${esc(x.assignee_name || "—")}</span>
              ${x.due_date ? `<span class="ml-auto whitespace-nowrap opacity-70">📅 ${x.due_date}</span>` : ""}
            </div>
            <div class="text-[10px] opacity-50 mt-1 leading-tight">
              <div>${esc(t("gtask_created_by", { name: x.created_by_name || "—" }))}</div>
              <div>${x.updated_by_name
                ? esc(t("gtask_updated_by", { name: x.updated_by_name }))
                : esc(t("gtask_not_edited"))}</div>
            </div>
            ${x.attachments?.length ? `<button type="button" data-gedit="${x.id}"
                class="mt-1.5 text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 hover:opacity-80 transition"
                title="${esc(t("attach_section"))}">${esc(t("attach_count_fmt", { n: x.attachments.length }))}</button>` : ""}
            <div class="flex gap-1 mt-2 pt-2 border-t border-slate-100 dark:border-slate-700">
              ${STAGES.findIndex((s) => s.key === x.status) > 0
                ? `<button data-move="${x.id}" data-dir="-1" class="flex-1 py-1 rounded-lg border border-slate-200 dark:border-slate-600 text-xs hover:border-accent transition">◀</button>` : ""}
              <button data-gedit="${x.id}" class="px-2 py-1 rounded-lg text-xs opacity-40 hover:opacity-100" title="${esc(t("btn_edit"))}">✏️</button>
              <button data-gdel="${x.id}" class="px-2 py-1 rounded-lg text-xs opacity-40 hover:opacity-100 hover:text-rose-500" title="${esc(t("delete"))}">🗑</button>
              ${STAGES.findIndex((s) => s.key === x.status) < STAGES.length - 1
                ? `<button data-move="${x.id}" data-dir="1" class="flex-1 py-1 rounded-lg border border-slate-200 dark:border-slate-600 text-xs hover:border-accent transition">▶</button>` : ""}
            </div>
          </div>`).join("")}
      </div>
    </div>`;
  }).join("");

  $$("#kanban [data-move]").forEach((b) =>
    b.addEventListener("click", async () => {
      const task = tasks.find((x) => x.id === Number(b.dataset.move));
      const idx = STAGES.findIndex((s) => s.key === task.status);
      const next = STAGES[idx + Number(b.dataset.dir)];
      if (!next) return;
      try {
        await api(`/api/group-tasks/${task.id}`, { method: "PUT", body: { status: next.key } });
        toast(t("toast_saved_short"), "success", 1500);
        renderKanban(gid);
      } catch (e) { toast(e.message, "info"); }
    }));
  $$("#kanban [data-gdel]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!(await confirmDialog(t("confirm_del_gtask")))) return;
      try {
        await api(`/api/group-tasks/${b.dataset.gdel}`, { method: "DELETE" });
        toast(t("toast_gtask_deleted"), "success", 1500);
        if (Number($("#gt-id").value) === Number(b.dataset.gdel)) {
          $("#gtask-overlay").classList.remove("open");
        }
        renderKanban(gid);
      } catch (e) { toast(e.message, "info"); }
    }));
  $$("#kanban [data-gedit]").forEach((b) =>
    b.addEventListener("click", () => {
      const task = tasks.find((x) => x.id === Number(b.dataset.gedit));
      if (task) openGtaskModal(task);
    }));
}

/* ============================================================
   เชื่อมต่อเหตุการณ์ (event wiring) + เริ่มต้น
============================================================ */

function wire() {
  // เมนู
  $$(".nav-item[data-view]").forEach((b) =>
    b.addEventListener("click", () => showView(b.dataset.view)));
  $("#sidebar-open").addEventListener("click", openSidebar);
  $("#sidebar-close").addEventListener("click", closeSidebar);
  $("#sidebar-backdrop").addEventListener("click", closeSidebar);

  // การ์ดชื่อผู้ใช้ → หน้าตั้งค่า
  $("#sidebar-user").addEventListener("click", () => showView("settings"));

  // หน้าตั้งค่า (แท็บย่อย + ภาษา)
  $$("#settings-tabs [data-stab]").forEach((b) =>
    b.addEventListener("click", () => setSettingsTab(b.dataset.stab)));
  $$("[data-lang-pick]").forEach((b) =>
    b.addEventListener("click", () => {
      if (b.dataset.langPick !== CURRENT_LANG) setAppLang(b.dataset.langPick);
    }));

  // การเงิน
  $("#fin-month").addEventListener("change", () => loadFinance());
  $("#fin-year").addEventListener("change", () => loadFinance());
  $$("#fin-mode [data-mode]").forEach((b) =>
    b.addEventListener("click", () => setFinanceMode(b.dataset.mode)));
  $("#tx-type-expense").addEventListener("click", () => setTxType("expense"));
  $("#tx-type-income").addEventListener("click", () => setTxType("income"));
  $("#tx-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/transactions", {
        method: "POST",
        body: {
          type: state.txType,
          category: $("#tx-category").value,
          amount: $("#tx-amount").value,
          note: $("#tx-note").value,
          date: $("#tx-date").value,
        },
      });
      $("#tx-amount").value = "";
      $("#tx-note").value = "";
      toast(t("toast_tx_saved"), "success", 2000);
      loadFinance();
    } catch (e2) { toast(e2.message, "info"); }
  });

  // แดชบอร์ด: จัดการวิดเจ็ต (ปุ่มลิงก์/ฟอร์มเพิ่มลิงก์ผูกใน renderDashLinks เพราะ render แบบไดนามิก)
  $("#widgets-edit").addEventListener("click", toggleDashWidgetsEdit);
  $("#widget-new-btn").addEventListener("click", () => {
    const form = $("#widget-new-form");
    form.classList.toggle("hidden");
    if (!form.classList.contains("hidden")) $("#widget-new-title").focus();
  });
  $$('input[name="widget-kind"]').forEach((r) =>
    r.addEventListener("change", () => {
      const isFeed = r.value === "feed" && r.checked;
      $("#widget-new-body-wrap").classList.toggle("hidden", isFeed);
      $("#widget-new-url-wrap").classList.toggle("hidden", !isFeed);
    }));
  $("#widget-new-cancel").addEventListener("click", () => {
    $("#widget-new-form").classList.add("hidden");
    $("#widget-new-title").value = "";
    $("#widget-new-body").value = "";
  });
  $("#widget-new-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const kind = document.querySelector('input[name="widget-kind"]:checked').value;
      const saved = await api("/api/dashboard/widgets", { method: "POST", body: {
        widget_key: kind,
        custom_title: $("#widget-new-title").value,
        custom_body: kind === "feed" ? $("#widget-new-url").value : $("#widget-new-body").value,
      }});
      state.dashWidgets.push(saved);
      $("#widget-new-form").classList.add("hidden");
      $("#widget-new-title").value = "";
      $("#widget-new-body").value = "";
      $("#widget-new-url").value = "";
      toast(t("toast_widget_added"), "success", 1500);
      renderDashWidgets();
    } catch (e2) { toast(e2.message, "info"); }
  });

  // ตารางเวลา
  $("#week-prev").addEventListener("click", () => {
    if (state.schedMode === "month") shiftMonthCursor(-1);
    else { state.weekOffset--; loadSchedule(); }
  });
  $("#week-next").addEventListener("click", () => {
    if (state.schedMode === "month") shiftMonthCursor(1);
    else { state.weekOffset++; loadSchedule(); }
  });
  $("#week-today").addEventListener("click", () => {
    if (state.schedMode === "month") {
      state.monthCursor = dsOf(new Date()).slice(0, 7);
      $("#month-pick").value = state.monthCursor;
      loadSchedule();
    } else { state.weekOffset = 0; loadSchedule(); }
  });
  $("#month-pick").addEventListener("change", () => {
    const v = $("#month-pick").value;
    if (v) { state.monthCursor = v; loadSchedule(); }
  });
  $$("#sched-mode [data-mode]").forEach((b) =>
    b.addEventListener("click", () => setSchedMode(b.dataset.mode)));
  $("#btn-add-event").addEventListener("click", () => openEventModal());
  $("#ev-cancel").addEventListener("click", closeEventModal);
  $("#modal-overlay").addEventListener("click", (e) => {
    if (e.target === $("#modal-overlay")) closeEventModal();
  });
  $("#event-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {
      title: $("#ev-title").value,
      date: $("#ev-date").value,
      start_time: $("#ev-start").value,
      end_time: $("#ev-end").value,
      location: $("#ev-location").value,
      category: $("#ev-category").value,
      remind_minutes: Number($("#ev-remind").value),
    };
    const id = $("#ev-id").value;
    try {
      if (id) await api(`/api/events/${id}`, { method: "PUT", body });
      else await api("/api/events", { method: "POST", body });
      toast(t("toast_ev_saved"), "success", 2000);
      closeEventModal();
      loadSchedule();
    } catch (e2) { toast(e2.message, "info"); }
  });
  $("#ev-delete").addEventListener("click", async () => {
    const id = $("#ev-id").value;
    if (!id) return;
    if (!(await confirmDialog(t("confirm_del_ev")))) return;
    try {
      await api(`/api/events/${id}`, { method: "DELETE" });
      toast(t("toast_ev_deleted"), "success");
      closeEventModal();
      loadSchedule();
    } catch (e) { toast(e.message, "info"); }
  });

  // สิ่งที่ต้องทำ (เพิ่ม/แก้ไข)
  $("#task-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("#task-id").value;
    const body = {
      title: $("#task-title").value,
      priority: $("#task-priority").value,
      due_date: $("#task-due").value,
    };
    try {
      const saved = id
        ? await api(`/api/tasks/${id}`, { method: "PUT", body })
        : await api("/api/tasks", { method: "POST", body });
      // อัปโหลดไฟล์ที่เลือกไว้ (ต่อท้ายหลังงานถูกบันทึกแล้ว)
      await uploadFiles(`/api/tasks/${saved.id}/attachments`, state.pendingTaskFiles);
      resetTaskForm();
      loadTodo();
    } catch (e2) { toast(e2.message, "info"); }
  });
  $("#task-files").addEventListener("change", () => {
    state.pendingTaskFiles.push(...$("#task-files").files);
    $("#task-files").value = "";
    renderTaskAttachmentsUI();
  });
  $("#task-cancel").addEventListener("click", resetTaskForm);
  $$("#task-filters [data-filter]").forEach((b) =>
    b.addEventListener("click", () => setTaskFilter(b.dataset.filter)));

  // พอร์ตโฟลิโอ
  $("#pf-about-save").addEventListener("click", async () => {
    try {
      await api("/api/portfolio/about", { method: "PUT", body: { about: $("#pf-about").value } });
      toast(t("toast_about_saved"), "success", 2000);
    } catch (e) { toast(e.message, "info"); }
  });
  $("#skill-add").addEventListener("click", async () => {
    const name = $("#skill-name").value.trim();
    if (!name) return toast(t("toast_need_skill_name"), "info");
    const level = Math.min(100, Math.max(0, Number($("#skill-level").value) || 50));
    try {
      // ดึงทักษะเดิมมาต่อท้าย เพราะ PUT จะแทนที่ทั้งรายการ
      const current = await api("/api/portfolio/skills");
      await api("/api/portfolio/skills", {
        method: "PUT",
        body: { skills: [...current.map((s) => ({ name: s.name, level: s.level })), { name, level }] },
      });
      $("#skill-name").value = "";
      loadPortfolio();
    } catch (e) { toast(e.message, "info"); }
  });
  $("#pf-item-save").addEventListener("click", async () => {
    const title = $("#pf-item-title").value.trim();
    if (!title) return toast(t("toast_need_item_title"), "info");
    const body = {
      title,
      description: $("#pf-item-desc").value,
      tags: $("#pf-item-tags").value,
      link: $("#pf-item-link").value,
      image_url: $("#pf-item-image").value,
    };
    const id = $("#pf-item-id").value;
    try {
      if (id) await api(`/api/portfolio/items/${id}`, { method: "PUT", body });
      else await api("/api/portfolio/items", { method: "POST", body });
      toast(t("toast_pf_saved"), "success", 2000);
      $("#pf-item-reset").click();
      loadPortfolio();
    } catch (e) { toast(e.message, "info"); }
  });
  $("#pf-item-reset").addEventListener("click", () => {
    $("#pf-item-id").value = "";
    $("#pf-item-title").value = "";
    $("#pf-item-desc").value = "";
    $("#pf-item-tags").value = "";
    $("#pf-item-link").value = "";
    $("#pf-item-image").value = "";
  });

  // โปรไฟล์
  $$("[data-theme-pick]").forEach((b) =>
    b.addEventListener("click", () => {
      applyTheme(b.dataset.themePick);
      markThemePick(b.dataset.themePick);
      state.profile.theme = b.dataset.themePick;
      // บันทึกทันที (ปุ่มธีมอยู่คนละแท็บกับปุ่มบันทึกโปรไฟล์)
      api("/api/profile", { method: "PUT", body: { theme: b.dataset.themePick } })
        .then((p) => { state.profile = p; }).catch(() => {});
      // วาดกราฟใหม่ให้ตรงสีธีม
      if ($("#view-finance").classList.contains("active")) loadFinance();
    }));
  $$(".swatch").forEach((s) =>
    s.addEventListener("click", () => {
      applyAccent(s.dataset.accent);
      markAccent(s.dataset.accent);
      state.profile.accent = s.dataset.accent;
      api("/api/profile", { method: "PUT", body: { accent: s.dataset.accent } })
        .then((p) => { state.profile = p; }).catch(() => {});
    }));
  $("#profile-save").addEventListener("click", saveProfile);

  // รูปโปรไฟล์ (อัปโหลด/ลบ — ไม่มีรูป fallback เป็น emoji)
  $("#pf-photo-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append("file", file);
      state.profile = await api("/api/profile/avatar", { method: "POST", body: fd });
      toast(t("toast_profile_saved"), "success", 1500);
      renderAvatarPreview();
      renderOwnAvatar();
    } catch (err) { toast(err.message, "info"); }
  });
  $("#pf-photo-remove").addEventListener("click", async () => {
    try {
      state.profile = await api("/api/profile/avatar", { method: "DELETE" });
      toast(t("toast_profile_saved"), "success", 1500);
      renderAvatarPreview();
      renderOwnAvatar();
    } catch (err) { toast(err.message, "info"); }
  });

  // บัญชีดำ: เพิ่มเข้าบัญชีดำด้วยชื่อผู้ใช้/อีเมล (บล็อกล่วงหน้าได้)
  $("#blocklist-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const found = await api("/api/blocks", { method: "POST", body: {
        identifier: $("#blocklist-identifier").value,
      }});
      toast(`${t("toast_blocked")} — ${found.display_name}`, "success", 2000);
      $("#blocklist-identifier").value = "";
      renderBlocklist();
    } catch (err) { toast(err.message, "info"); }
  });

  // การแจ้งเตือน
  $("#notif-toggle").addEventListener("click", async () => {
    if (notifEnabled()) {
      localStorage.setItem("lifehub_notif", "0");
    } else {
      try {
        if ("Notification" in window && Notification.permission === "default") {
          await Notification.requestPermission();
        }
      } catch { /* ไม่รองรับก็ข้าม */ }
      localStorage.setItem("lifehub_notif", "1");
      toast(t("toast_notif_on"), "success", 2000);
    }
    updateNotifUI();
  });

  // ออกจากระบบ
  $("#logout-btn").addEventListener("click", async () => {
    try { await api("/api/auth/logout", { method: "POST" }); } catch { /* ไม่มีก็ไปต่อ */ }
    window.location.href = "/login";
  });

  // เปลี่ยนรหัสผ่าน (⚙️ ตั้งค่า → บัญชี)
  $("#pw-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const cur = $("#pw-current").value, nw = $("#pw-new").value, nw2 = $("#pw-new2").value;
    if (nw !== nw2) { toast(t("pw_new_mismatch"), "info"); return; }
    try {
      await api("/api/auth/password", { method: "POST", body: {
        current_password: cur, new_password: nw } });
      $("#pw-form").reset();
      toast(t("pw_changed"), "success", 2500);
    } catch (err) { toast(err.message, "info"); }
  });

  // ===== ชุมชน =====
  $$("#community-tabs [data-ctab]").forEach((b) =>
    b.addEventListener("click", () => setCommunityTab(b.dataset.ctab)));

  $("#friend-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await api("/api/friends/request", { method: "POST", body: { username: $("#friend-username").value } });
      toast(res.status === "accepted" ? t("toast_friend_ok") : t("toast_request_sent"), "success");
      $("#friend-username").value = "";
      loadFriends();
    } catch (e2) { toast(e2.message, "info"); }
  });

  $("#chat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const peer = state.chat.peer;
    const text = $("#chat-input").value.trim();
    if (!peer || !text) return;
    try {
      await api(`/api/chat/${peer.kind}/${peer.ref}`, { method: "POST", body: { body: text } });
      $("#chat-input").value = "";
      await refreshChat(true);
    } catch (e2) { toast(e2.message, "info"); }
  });

  $("#group-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const g = await api("/api/groups", { method: "POST", body: {
        name: $("#group-name").value, description: $("#group-desc").value } });
      toast(`${t("toast_saved_short")} — ${t("invite_code")}: ${g.join_code}`, "success", 6000);
      $("#group-name").value = ""; $("#group-desc").value = "";
      state.selectedGroup = g.id;
      loadGroups();
    } catch (e2) { toast(e2.message, "info"); }
  });

  $("#group-join-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const g = await api("/api/groups/join", { method: "POST", body: { code: $("#group-code").value } });
      toast(t("toast_saved_short"), "success");
      $("#group-code").value = "";
      state.selectedGroup = g.id;
      loadGroups();
    } catch (e2) { toast(e2.message, "info"); }
  });

  $("#group-back").addEventListener("click", () => {
    state.selectedGroup = null;
    loadGroups();
  });

  $("#gd-code").addEventListener("click", async () => {
    const code = $("#gd-code").textContent.trim();
    try { await navigator.clipboard.writeText(code); toast(code, "success", 2000); } catch { /* ไม่อนุญาตก็ข้าม */ }
  });

  // โมดัลงานกลุ่ม (เพิ่ม/แก้ไข)
  $("#btn-add-gtask").addEventListener("click", () => openGtaskModal());
  $("#gt-cancel").addEventListener("click", () => $("#gtask-overlay").classList.remove("open"));
  $("#gtask-overlay").addEventListener("click", (e) => {
    if (e.target === $("#gtask-overlay")) $("#gtask-overlay").classList.remove("open");
  });
  $("#gt-files").addEventListener("change", () => {
    state.pendingGtaskFiles.push(...$("#gt-files").files);
    $("#gt-files").value = "";
    renderGtaskAttachmentsUI();
  });
  $("#gt-delete").addEventListener("click", async () => {
    const id = $("#gt-id").value;
    if (!id) return;
    if (!(await confirmDialog(t("confirm_del_gtask")))) return;
    try {
      await api(`/api/group-tasks/${id}`, { method: "DELETE" });
      toast(t("toast_gtask_deleted"), "success", 1500);
      $("#gtask-overlay").classList.remove("open");
      renderKanban(state.selectedGroup);
    } catch (e2) { toast(e2.message, "info"); }
  });
  $("#gtask-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.selectedGroup) return;
    const gtId = $("#gt-id").value;
    const body = {
      title: $("#gt-title").value,
      description: $("#gt-desc").value,
      assignee_id: $("#gt-assignee").value || null,
      due_date: $("#gt-due").value,
    };
    try {
      const saved = gtId
        ? await api(`/api/group-tasks/${gtId}`, { method: "PUT", body })
        : await api(`/api/groups/${state.selectedGroup}/tasks`, { method: "POST", body });
      // อัปโหลดไฟล์ที่เลือกไว้ (ต่อท้ายหลังงานถูกบันทึกแล้ว)
      await uploadFiles(`/api/group-tasks/${saved.id}/attachments`, state.pendingGtaskFiles);
      $("#gtask-overlay").classList.remove("open");
      toast(t("toast_saved_short"), "success", 1500);
      renderKanban(state.selectedGroup);
    } catch (e2) { toast(e2.message, "info"); }
  });
}

/* ---------- โมดัลงานกลุ่ม: เพิ่ม / แก้ไข ---------- */

function renderGtaskAttachmentsUI() {
  renderAttachmentList($("#gt-attachments"),
    state.editGtaskAttachments, state.pendingGtaskFiles, (deletedId) => {
      if (deletedId) {
        state.editGtaskAttachments = state.editGtaskAttachments.filter((a) => a.id !== deletedId);
      }
      renderGtaskAttachmentsUI();
    });
}

function openGtaskModal(task = null) {
  const detail = state.groupDetail;
  if (!detail) return;
  $("#gt-assignee").innerHTML = `<option value="">${esc(t("gtask_assignee_none"))}</option>` +
    detail.members.map((m) => `<option value="${m.user_id}">${esc(m.avatar)} ${esc(m.display_name)}</option>`).join("");
  state.pendingGtaskFiles = [];
  $("#gt-files").value = "";
  if (task) { // โหมดแก้ไข
    $("#gtask-modal-title").dataset.i18n = "modal_edit_gtask";
    $("#gtask-modal-title").textContent = t("modal_edit_gtask");
    $("#gt-id").value = task.id;
    $("#gt-title").value = task.title;
    $("#gt-desc").value = task.description || "";
    $("#gt-assignee").value = task.assignee_id ?? "";
    $("#gt-due").value = task.due_date || "";
    state.editGtaskAttachments = [...(task.attachments || [])];
    $("#gt-delete").classList.remove("hidden");
  } else { // โหมดเพิ่มงาน
    $("#gtask-modal-title").dataset.i18n = "btn_add_gtask";
    $("#gtask-modal-title").textContent = t("btn_add_gtask");
    $("#gt-id").value = "";
    $("#gt-title").value = ""; $("#gt-desc").value = ""; $("#gt-due").value = "";
    state.editGtaskAttachments = [];
    $("#gt-delete").classList.add("hidden");
  }
  renderGtaskAttachmentsUI();
  $("#gtask-overlay").classList.add("open");
  $("#gt-title").focus();
}

async function init() {
  wire();
  // ตั้งภาษาเบื้องต้นจาก cookie ก่อน (กันภาษากระพริบ)
  setLang(getCookieLang());
  document.title = t("doc_title");
  updateNotifUI();

  // ตรวจว่ายังล็อกอินอยู่ — ถ้าไม่ให้เด้งไปหน้าเข้าสู่ระบบ
  state.user = await api("/api/auth/me").catch(() => null);
  if (!state.user) return;
  $("#sidebar-username").textContent = state.user.display_name || state.user.username;
  renderOwnAvatar();
  // ลิงก์หน้าพอร์ตโฟลิโอชี้ไปที่ /portfolio/<username>
  $$("[data-portfolio-link]").forEach((a) =>
    a.href = `/portfolio/${encodeURIComponent(state.user.username)}`);

  state.profile = await api("/api/profile").catch(() => ({}));
  applyTheme(state.profile.theme || "light");
  applyAccent(state.profile.accent || "indigo");
  // ภาษาตามที่ผู้ใช้ตั้งไว้ (มากกว่า cookie)
  if (state.profile.lang && state.profile.lang !== CURRENT_LANG) {
    setLang(state.profile.lang);
    setCookieLang(CURRENT_LANG);
    document.title = t("doc_title");
    updateNotifUI();
  }
  renderOwnAvatar();
  showView("dashboard");
  checkTasksDueToday();
  checkNotifications();
  setInterval(checkNotifications, 30000);
  // ดึงข้อความแชทใหม่ทุก 3 วินาที เฉพาะเมื่อเปิดหน้าชุมชน > แชท และเลือกห้องไว้แล้ว
  setInterval(() => {
    const active = $$(".view").find((v) => v.classList.contains("active"));
    if (active?.id === "view-community" && state.communityTab === "chat" && state.chat.peer) {
      refreshChat(false).catch(() => {});
    }
  }, 3000);
}

init();
