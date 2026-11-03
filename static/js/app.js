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
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(opts.body);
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
  taskFilter: "all",
  weekOffset: 0,
  charts: {},
  communityTab: "friends",
  chat: { peer: null, lastId: 0 },
  selectedGroup: null,
  groupDetail: null,
};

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
  todo: loadTodo, portfolio: loadPortfolio, profile: loadProfileView, community: loadCommunity };

function showView(name) {
  $$(".view").forEach((v) => v.classList.remove("active"));
  $(`#view-${name}`).classList.add("active");
  $$(".nav-item[data-view]").forEach((b) =>
    b.classList.toggle("active", b.dataset.view === name));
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

async function switchLang() {
  const next = CURRENT_LANG === "th" ? "en" : "th";
  setLang(next);
  setCookieLang(next);
  document.title = t("doc_title");
  updateNotifUI();
  // บันทึกค่าต่อผู้ใช้ (ถ้าล็อกอินอยู่) และวาดมุมมองปัจจุบันใหม่
  try {
    if (state.user) {
      state.profile = await api("/api/profile", { method: "PUT", body: { lang: next } });
    }
  } catch { /* บันทึกไม่ได้ก็ยังใช้ cookie ต่อ */ }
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
  $("#dash-avatar").textContent = p.avatar || "🙂";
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

  renderUpcoming($("#dash-upcoming"), events);
  renderMiniTasks($("#dash-tasks"), tasks);
  loadWeather();
  loadMarket();
  loadNews();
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
  if (!$("#fin-month").value) $("#fin-month").value = todayStr().slice(0, 7);
  if (!$("#tx-date").value) $("#tx-date").value = todayStr();
  const month = $("#fin-month").value;

  const [summary, txs] = await Promise.all([
    api(`/api/finance/summary?month=${month}`),
    api(`/api/transactions?month=${month}`),
  ]);

  $("#fin-income").textContent = fmtMoney(summary.income);
  $("#fin-expense").textContent = fmtMoney(summary.expense);
  $("#fin-balance").textContent = fmtMoney(summary.balance);
  $("#fin-total").textContent = fmtMoney(summary.total_balance);

  populateCategories(summary.categories);
  renderTransactions(txs);
  renderCharts(summary);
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
  if ($("#fin-month").value) loadFinance().catch(() => {});
}

function renderTransactions(txs) {
  const tbody = $("#tx-list");
  if (!txs.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center opacity-50">${esc(t("empty_tx"))}</td></tr>`;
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
      if (!confirm(t("confirm_del_tx"))) return;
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

async function loadSchedule() {
  const start = weekStartDate(state.weekOffset);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);

  $("#week-label").textContent =
    `${fmtDate(start, { day: "numeric", month: "short" })} – ${fmtDate(end, { day: "numeric", month: "short", year: "numeric" })}`;

  const from = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  const to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
  const events = await api(`/api/events?from=${from}&to=${to}`);

  const grid = $("#week-grid");
  const today = todayStr();
  grid.innerHTML = "";
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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

  // รายการกิจกรรมที่กำลังจะมาถึง (7 วันข้างหน้า)
  const upcoming = await api(`/api/events?from=${todayStr()}`);
  const limit = new Date(); limit.setDate(limit.getDate() + 7);
  const limitStr = `${limit.getFullYear()}-${String(limit.getMonth() + 1).padStart(2, "0")}-${String(limit.getDate()).padStart(2, "0")}`;
  renderUpcomingList($("#schedule-upcoming"), upcoming.filter((e) => e.date <= limitStr));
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
      if (!confirm(t("confirm_del_ev"))) return;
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
    return `<li class="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-800 flex items-center gap-3">
      <input type="checkbox" data-toggle="${x.id}" ${x.done ? "checked" : ""} class="w-5 h-5 shrink-0 cursor-pointer" style="accent-color: var(--accent)" />
      <div class="flex-1 min-w-0">
        <div class="${x.done ? "line-through opacity-40" : ""} font-medium truncate">${esc(x.title)}</div>
        <div class="flex gap-2 mt-1 flex-wrap items-center">
          <span class="text-xs px-2 py-0.5 rounded-full font-semibold ${p.cls}">${p.dot} ${esc(t(p.labelKey))}</span>
          ${dueBadge}
        </div>
      </div>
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
      if (!confirm(t("confirm_del_task"))) return;
      try {
        await api(`/api/tasks/${btn.dataset.delTask}`, { method: "DELETE" });
        toast(t("toast_task_deleted"), "success");
        loadTodo();
      } catch (e) { toast(e.message, "info"); }
    }));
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
      if (!confirm(t("confirm_del_pf"))) return;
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

async function loadProfileView() {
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
  const on = notifEnabled();
  $("#notif-icon").textContent = on ? "🔔" : "🔕";
  $("#notif-label").textContent = on ? t("notif_on") : t("notif_off");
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
          <span class="text-xl">${esc(r.avatar)}</span>
          <span class="flex-1 truncate text-sm">${esc(r.display_name)} <span class="opacity-50 text-xs">@${esc(r.username)}</span></span>
          <button data-accept="${r.request_id}" class="btn-accent px-3 py-1.5 rounded-lg text-xs font-semibold" data-i18n="accept">ยอมรับ</button>
          <button data-decline="${r.request_id}" class="px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700" data-i18n="decline">ปฏิเสธ</button>
        </div>`).join("")}
    </div>` : ""}
    ${data.outgoing.length ? `
    <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-800">
      <h3 class="text-sm font-semibold mb-2" data-i18n="outgoing_req">รอการยอมรับ</h3>
      ${data.outgoing.map((r) => `
        <div class="flex items-center gap-3 py-1.5">
          <span class="text-xl opacity-60">${esc(r.avatar)}</span>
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

  const el = $("#friend-list");
  el.innerHTML = data.friends.length ? data.friends.map((f) => `
    <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-800 flex items-center gap-3">
      <span class="text-2xl">${esc(f.avatar)}</span>
      <div class="flex-1 min-w-0">
        <div class="font-medium truncate text-sm">${esc(f.display_name)}</div>
        <div class="text-xs opacity-50 truncate">@${esc(f.username)}</div>
      </div>
      <button data-chat-user="${f.id}" data-chat-name="${esc(f.display_name)}" class="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-accent transition text-sm" title="${esc(t("btn_chat"))}">💬</button>
      <button data-unfriend="${f.id}" class="opacity-40 hover:opacity-100 hover:text-rose-500 text-sm" title="${esc(t("btn_unfriend"))}">🗑</button>
    </div>`).join("")
    : `<div class="opacity-50 text-sm p-6 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center sm:col-span-2 lg:col-span-3">${esc(t("empty_friends"))}</div>`;

  $$("#friend-list [data-chat-user]").forEach((b) =>
    b.addEventListener("click", () => {
      setCommunityTab("chat");
      openChat("dm", Number(b.dataset.chatUser), b.dataset.chatName);
    }));
  $$("#friend-list [data-unfriend]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!confirm(t("confirm_unfriend"))) return;
      try {
        await api(`/api/friends/${b.dataset.unfriend}`, { method: "DELETE" });
        loadFriends();
      } catch (e) { toast(e.message, "info"); }
    }));
}

/* ---------- แชท ---------- */

async function loadChatTab() {
  const [friendsData, groups] = await Promise.all([api("/api/friends"), api("/api/groups")]);
  const list = $("#chat-list");
  const friendItems = friendsData.friends.map((f) => ({ kind: "dm", ref: f.id, name: f.display_name, avatar: f.avatar }));
  const groupItems = groups.map((g) => ({ kind: "group", ref: g.id, name: g.name, avatar: "👥" }));
  state.chatItems = { friendItems, groupItems };

  list.innerHTML = `
    ${friendItems.map((c, i) => `
      <button data-conv="dm:${c.ref}" data-i="${i}" class="w-full text-left px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition border-l-2">
        <span>${esc(c.avatar)}</span><span class="truncate">${esc(c.name)}</span>
      </button>`).join("")}
    <div class="px-3 pt-3 pb-1 text-xs opacity-50 font-semibold uppercase" data-i18n="chat_groups_label">${esc(t("chat_groups_label"))}</div>
    ${groupItems.map((c, i) => `
      <button data-conv="group:${c.ref}" data-g="${i}" class="w-full text-left px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition border-l-2">
        <span>👥</span><span class="truncate">${esc(c.name)}</span>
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
  return `<div class="flex ${mine ? "justify-end" : "justify-start"}">
    <div class="max-w-[75%] ${mine ? "bg-accent text-white" : "bg-slate-100 dark:bg-slate-800"} rounded-2xl px-3.5 py-2 shadow-sm">
      ${showName ? `<div class="text-[11px] opacity-60 mb-0.5">${esc(m.sender_avatar)} ${esc(m.sender_name)}</div>` : ""}
      <div class="text-sm break-words whitespace-pre-wrap">${esc(m.body)}</div>
      <div class="text-[10px] mt-0.5 ${mine ? "text-white/70" : "opacity-50"} text-right">${time}</div>
    </div>
  </div>`;
}

async function refreshChat(full = false) {
  const peer = state.chat.peer;
  if (!peer) return;
  const msgs = await api(`/api/chat/${peer.kind}/${peer.ref}?after=${full ? 0 : state.chat.lastId}`);
  if (!msgs.length) return;
  const el = $("#chat-messages");
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  const fresh = msgs.filter((m) => m.id > state.chat.lastId);
  if (!fresh.length) return;
  el.insertAdjacentHTML("beforeend", fresh.map(chatBubble).join(""));
  state.chat.lastId = Math.max(...fresh.map((m) => m.id));
  if (full || nearBottom) el.scrollTop = el.scrollHeight;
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
      <span>${esc(m.avatar)}</span>
      <span class="font-medium">${esc(m.display_name)}</span>
      ${m.role === "owner" ? `<span class="text-[10px] px-1.5 py-0.5 rounded-full accent-bg-soft accent-text font-bold">${esc(t("role_owner"))}</span>` : ""}
      ${detail.is_owner && m.user_id !== state.user?.id
        ? `<button data-kick="${m.user_id}" class="opacity-40 hover:opacity-100 hover:text-rose-500 text-xs" title="${esc(t("kick"))}">✕</button>` : ""}
    </li>`).join("");
  $$("#gd-members [data-kick]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!confirm(t("confirm_kick"))) return;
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
              ${x.assignee_avatar ? `<span>${esc(x.assignee_avatar)}</span>` : ""}
              <span class="truncate">${esc(x.assignee_name || "—")}</span>
              ${x.due_date ? `<span class="ml-auto whitespace-nowrap opacity-70">📅 ${x.due_date}</span>` : ""}
            </div>
            <div class="flex gap-1 mt-2 pt-2 border-t border-slate-100 dark:border-slate-700">
              ${STAGES.findIndex((s) => s.key === x.status) > 0
                ? `<button data-move="${x.id}" data-dir="-1" class="flex-1 py-1 rounded-lg border border-slate-200 dark:border-slate-600 text-xs hover:border-accent transition">◀</button>` : ""}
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
      if (!confirm(t("confirm_del_gtask"))) return;
      try {
        await api(`/api/group-tasks/${b.dataset.gdel}`, { method: "DELETE" });
        toast(t("toast_gtask_deleted"), "success", 1500);
        renderKanban(gid);
      } catch (e) { toast(e.message, "info"); }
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

  // ภาษา
  $("#lang-toggle").addEventListener("click", switchLang);

  // การเงิน
  $("#fin-month").addEventListener("change", () => loadFinance());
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

  // ตารางเวลา
  $("#week-prev").addEventListener("click", () => { state.weekOffset--; loadSchedule(); });
  $("#week-next").addEventListener("click", () => { state.weekOffset++; loadSchedule(); });
  $("#week-today").addEventListener("click", () => { state.weekOffset = 0; loadSchedule(); });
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
    if (!id || !confirm(t("confirm_del_ev"))) return;
    try {
      await api(`/api/events/${id}`, { method: "DELETE" });
      toast(t("toast_ev_deleted"), "success");
      closeEventModal();
      loadSchedule();
    } catch (e) { toast(e.message, "info"); }
  });

  // สิ่งที่ต้องทำ
  $("#task-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/tasks", {
        method: "POST",
        body: {
          title: $("#task-title").value,
          priority: $("#task-priority").value,
          due_date: $("#task-due").value,
        },
      });
      $("#task-title").value = "";
      $("#task-due").value = "";
      loadTodo();
    } catch (e2) { toast(e2.message, "info"); }
  });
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
      // วาดกราฟใหม่ให้ตรงสีธีม
      if ($("#view-finance").classList.contains("active")) loadFinance();
    }));
  $$(".swatch").forEach((s) =>
    s.addEventListener("click", () => {
      applyAccent(s.dataset.accent);
      markAccent(s.dataset.accent);
      state.profile.accent = s.dataset.accent;
    }));
  $("#profile-save").addEventListener("click", saveProfile);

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

  // โมดัลงานกลุ่ม
  $("#btn-add-gtask").addEventListener("click", () => {
    const detail = state.groupDetail;
    if (!detail) return;
    $("#gt-assignee").innerHTML = `<option value="">${esc(t("gtask_assignee_none"))}</option>` +
      detail.members.map((m) => `<option value="${m.user_id}">${esc(m.avatar)} ${esc(m.display_name)}</option>`).join("");
    $("#gt-title").value = ""; $("#gt-desc").value = ""; $("#gt-due").value = "";
    $("#gtask-overlay").classList.add("open");
    $("#gt-title").focus();
  });
  $("#gt-cancel").addEventListener("click", () => $("#gtask-overlay").classList.remove("open"));
  $("#gtask-overlay").addEventListener("click", (e) => {
    if (e.target === $("#gtask-overlay")) $("#gtask-overlay").classList.remove("open");
  });
  $("#gtask-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.selectedGroup) return;
    try {
      await api(`/api/groups/${state.selectedGroup}/tasks`, { method: "POST", body: {
        title: $("#gt-title").value,
        description: $("#gt-desc").value,
        assignee_id: $("#gt-assignee").value || null,
        due_date: $("#gt-due").value,
      } });
      $("#gtask-overlay").classList.remove("open");
      toast(t("toast_saved_short"), "success", 1500);
      renderKanban(state.selectedGroup);
    } catch (e2) { toast(e2.message, "info"); }
  });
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
  $("#sidebar-avatar").textContent = state.profile.avatar || "🙂";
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
  $("#sidebar-avatar").textContent = state.profile.avatar || "🙂";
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
