"""LifeHub — เซิร์ฟเวอร์ Flask + REST API (หลายผู้ใช้ + สองภาษา TH/EN)"""
import os
import re
import secrets
import sys
import time
from datetime import date, timedelta
from functools import wraps
from pathlib import Path

from dotenv import load_dotenv
from flask import (Flask, g, jsonify, redirect, render_template, request,
                   send_file, session)
from werkzeug.security import check_password_hash, generate_password_hash

from database import (EXPENSE_CATEGORIES, INCOME_CATEGORIES, UPLOAD_DIR, get_db,
                      init_db, seed_social_data, seed_user_data, set_setting)
from services import feeds, market, news, weather

load_dotenv()


def _get_secret_key() -> str:
    """ใช้ SECRET_KEY จาก .env ก่อน ถ้าไม่มีจะสร้างและเก็บถาวรใน data/
    เพื่อไม่ให้เซสชันหลุดทุกครั้งที่รีสตาร์ทเซิร์ฟเวอร์"""
    key = os.environ.get("SECRET_KEY")
    if key:
        return key
    path = Path(__file__).parent / "data" / "secret_key"
    try:
        if path.exists():
            stored = path.read_text(encoding="utf-8").strip()
            if stored:
                return stored
        key = secrets.token_hex(32)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(key, encoding="utf-8")
        return key
    except OSError:
        return secrets.token_hex(32)  # สำรอง: สุ่มใหม่ต่อรัน


app = Flask(__name__)
app.config["SECRET_KEY"] = _get_secret_key()
app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(days=30)
# ไฟล์แนบ: จำกัดขนาดรวมต่อคำขอ 16MB (รายไฟล์ 10MB ตรวจใน endpoint แนบไฟล์)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024
# คุกกี้เซสชัน: SameSite=Lax บล็อกการส่งคุกกี้จากเว็บอื่น (กัน CSRF พื้นฐาน)
# และ HttpOnly กัน JavaScript อ่านคุกกี้ (ค่า default ของ Flask อยู่แล้ว ตั้งชัดเจนเผื่ออ่าน)
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_HTTPONLY"] = True
# ให้แก้ไฟล์ template แล้วเห็นผลทันทีโดยไม่ต้องรีสตาร์ท (โหลดใหม่เมื่อไฟล์เปลี่ยน)
app.config["TEMPLATES_AUTO_RELOAD"] = True

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^\d{2}:\d{2}$")
USERNAME_RE = re.compile(r"^[a-zA-Z0-9_]{3,20}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
URL_RE = re.compile(r"^https?://[^\s]+\.[^\s]+$")
# scheme แบบมีโคลอนแต่ไม่มี "://" (เช่น mailto:, tel:) — จับมาตรวจก่อนเติม https://
URL_SCHEME_RE = re.compile(r"^([a-z][a-z0-9+.\-]*):", re.I)
SAFE_URL_SCHEMES = ("http", "https", "mailto", "tel")

# นามสกุลไฟล์แนบที่อนุญาต (รูปภาพ + เอกสารทั่วไป)
ALLOWED_ATTACH_EXTS = {"png", "jpg", "jpeg", "gif", "webp", "pdf", "txt", "csv",
                       "md", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "zip"}
MAX_ATTACH_SIZE = 10 * 1024 * 1024  # 10MB ต่อไฟล์
IMAGE_ATTACH_EXTS = {"png", "jpg", "jpeg", "gif", "webp"}

# ---------- ข้อความ error สองภาษา (เลือกตาม cookie "lang") ----------

MESSAGES = {
    "th": {
        "login_required": "กรุณาเข้าสู่ระบบก่อนใช้งาน",
        "not_logged_in": "ยังไม่ได้เข้าสู่ระบบ",
        "account_not_found": "บัญชีไม่พบ",
        "username_invalid": "ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ/ตัวเลข/ขีดล่าง ยาว 3–20 ตัวอักษร",
        "email_invalid": "รูปแบบอีเมลไม่ถูกต้อง",
        "password_short": "รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร",
        "password_long": "รหัสผ่านต้องไม่เกิน 128 ตัวอักษร",
        "username_taken": "ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเลือกชื่ออื่น",
        "email_taken": "อีเมลนี้ถูกใช้สมัครแล้ว กรุณาใช้อีเมลอื่น",
        "login_failed": "ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง",
        "login_locked": "ลองเข้าสู่ระบบผิดหลายครั้งเกินไป — กรุณารอ 10 นาทีแล้วลองใหม่",
        "register_limited": "สมัครสมาชิกจากอุปกรณ์นี้บ่อยเกินไป — กรุณารอสักครู่แล้วลองใหม่",
        "type_invalid": "ประเภทต้องเป็น income หรือ expense",
        "amount_number": "จำนวนเงินต้องเป็นตัวเลข",
        "amount_min": "จำนวนเงินต้องไม่ต่ำกว่า {min}",
        "date_required": "กรุณาระบุวันที่",
        "date_invalid": "รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)",
        "time_invalid": "รูปแบบเวลาไม่ถูกต้อง (HH:MM)",
        "month_invalid": "รูปแบบเดือนไม่ถูกต้อง (YYYY-MM)",
        "year_invalid": "รูปแบบปีไม่ถูกต้อง (YYYY)",
        "event_title_required": "กรุณาตั้งชื่อกิจกรรม",
        "event_not_found": "ไม่พบกิจกรรม",
        "remind_invalid": "เวลาแจ้งเตือนไม่ถูกต้อง",
        "task_title_required": "กรุณาตั้งชื่องาน",
        "priority_invalid": "ความสำคัญต้องเป็น high / medium / low",
        "due_invalid": "รูปแบบวันครบกำหนดไม่ถูกต้อง",
        "task_not_found": "ไม่พบงาน",
        "item_title_required": "กรุณาตั้งชื่อผลงาน",
        "item_not_found": "ไม่พบผลงาน",
        "skills_invalid": "รูปแบบ skills ไม่ถูกต้อง",
        "user_not_found": "ไม่พบผู้ใช้นี้",
        "not_found": "ไม่พบหน้าที่ร้องขอ",
        "friend_self": "ไม่สามารถเพิ่มตัวเองเป็นเพื่อนได้",
        "friend_already": "คุณเป็นเพื่อนกับผู้ใช้นี้อยู่แล้ว",
        "friend_request_sent": "ส่งคำขอเป็นเพื่อนไปแล้ว รออีกฝ่ายยอมรับ",
        "friend_blocked": "ไม่สามารถส่งคำขอเพื่อนไปยังผู้ใช้นี้ได้",
        "block_self": "ไม่สามารถบัญชีดำตัวเองได้",
        "friend_request_not_found": "ไม่พบคำขอเป็นเพื่อนนี้",
        "chat_no_access": "ไม่มีสิทธิ์เข้าถึงห้องแชทนี้",
        "chat_empty": "กรุณาพิมพ์ข้อความ",
        "chat_too_long": "ข้อความยาวเกิน 2,000 ตัวอักษร",
        "group_name_required": "กรุณาตั้งชื่อกลุ่ม",
        "group_not_found": "ไม่พบกลุ่มนี้",
        "group_owner_only": "เฉพาะเจ้าของกลุ่มเท่านั้น",
        "group_owner_leave": "เจ้าของกลุ่มออกจากกลุ่มไม่ได้ (ลบกลุ่มแทน)",
        "group_kick_self": "เจ้าของกลุ่มลบตัวเองไม่ได้",
        "group_member_not_found": "ไม่พบสมาชิกคนนี้ในกลุ่ม",
        "status_invalid": "สถานะงานไม่ถูกต้อง",
        "portfolio_private": "หน้าพอร์ตโฟลิโอนี้เป็นส่วนตัว",
        "attach_no_file": "กรุณาเลือกไฟล์ที่จะแนบ",
        "attach_too_large": "ไฟล์ใหญ่เกิน {max}MB",
        "attach_type_invalid": "ไม่รองรับไฟล์นามสกุลนี้",
        "attach_not_found": "ไม่พบไฟล์แนบ",
        "attach_no_access": "ไม่มีสิทธิ์เข้าถึงไฟล์แนบนี้",
        "link_name_required": "กรุณาตั้งชื่อลิงก์",
        "link_url_invalid": "รูปแบบลิงก์ไม่ถูกต้อง",
        "link_max": "ลิงก์เต็มจำนวนสูงสุด {max} รายการ",
        "widget_type_invalid": "ชนิดวิดเจ็ตไม่ถูกต้อง",
        "widget_dup": "มีวิดเจ็ตนี้อยู่แล้ว",
        "widget_not_found": "ไม่พบวิดเจ็ต",
        "widget_max": "วิดเจ็ตเต็มจำนวนสูงสุด {max} รายการ",
        "widget_title_required": "กรุณาตั้งชื่อวิดเจ็ต",
        "widget_reorder_invalid": "ลำดับวิดเจ็ตไม่ถูกต้อง",
        "feed_invalid": "ไม่สามารถอ่านลิงก์นี้ได้ — ใช้ลิงก์ช่อง YouTube หรือ RSS/Atom",
    },
    "en": {
        "login_required": "Please log in first",
        "not_logged_in": "Not logged in",
        "account_not_found": "Account not found",
        "username_invalid": "Username must be 3–20 English letters, numbers, or underscores",
        "email_invalid": "Invalid email format",
        "password_short": "Password must be at least 6 characters",
        "password_long": "Password must be at most 128 characters",
        "username_taken": "This username is already taken",
        "email_taken": "This email is already registered",
        "login_failed": "Incorrect username/email or password",
        "login_locked": "Too many failed login attempts — please wait 10 minutes and try again",
        "register_limited": "Too many sign-ups from this device — please try again later",
        "type_invalid": "Type must be income or expense",
        "amount_number": "Amount must be a number",
        "amount_min": "Amount must be at least {min}",
        "date_required": "Please provide a date",
        "date_invalid": "Invalid date format (YYYY-MM-DD)",
        "time_invalid": "Invalid time format (HH:MM)",
        "month_invalid": "Invalid month format (YYYY-MM)",
        "year_invalid": "Invalid year format (YYYY)",
        "event_title_required": "Please enter an event title",
        "event_not_found": "Event not found",
        "remind_invalid": "Invalid reminder value",
        "task_title_required": "Please enter a task title",
        "priority_invalid": "Priority must be high / medium / low",
        "due_invalid": "Invalid due date format",
        "task_not_found": "Task not found",
        "item_title_required": "Please enter a project title",
        "item_not_found": "Project not found",
        "skills_invalid": "Invalid skills format",
        "user_not_found": "User not found",
        "not_found": "Page not found",
        "friend_self": "You cannot add yourself as a friend",
        "friend_already": "You are already friends with this user",
        "friend_request_sent": "Friend request sent — waiting for them to accept",
        "friend_blocked": "Cannot send a friend request to this user",
        "block_self": "You cannot block yourself",
        "friend_request_not_found": "Friend request not found",
        "chat_no_access": "No access to this chat",
        "chat_empty": "Please type a message",
        "chat_too_long": "Message exceeds 2,000 characters",
        "group_name_required": "Please enter a group name",
        "group_not_found": "Group not found",
        "group_owner_only": "Group owner only",
        "group_owner_leave": "The owner cannot leave the group (delete it instead)",
        "group_kick_self": "The owner cannot remove themselves",
        "group_member_not_found": "This member is not in the group",
        "status_invalid": "Invalid task status",
        "portfolio_private": "This portfolio is private",
        "attach_no_file": "Please choose a file to attach",
        "attach_too_large": "File exceeds {max}MB",
        "attach_type_invalid": "This file type is not supported",
        "attach_not_found": "Attachment not found",
        "attach_no_access": "No access to this attachment",
        "link_name_required": "Please enter a link name",
        "link_url_invalid": "Invalid URL format",
        "link_max": "Maximum {max} links",
        "widget_type_invalid": "Invalid widget type",
        "widget_dup": "This widget already exists",
        "widget_not_found": "Widget not found",
        "widget_max": "Maximum {max} widgets",
        "widget_title_required": "Please enter a widget name",
        "widget_reorder_invalid": "Invalid widget order",
        "feed_invalid": "Cannot read this link — use a YouTube channel or RSS/Atom URL",
    },
}


# ---------- helpers ----------

@app.before_request
def open_db():
    g.db = get_db()


@app.teardown_request
def close_db(exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def get_lang() -> str:
    lang = request.cookies.get("lang", "th")
    return lang if lang in ("th", "en") else "th"


def msg(key: str, **kw) -> str:
    text = MESSAGES.get(get_lang(), MESSAGES["th"]).get(key) \
        or MESSAGES["th"].get(key) or key
    return text.format(**kw) if kw else text


def ok(data=None):
    return jsonify({"ok": True, "data": data})


def err(message, status=400):
    return jsonify({"ok": False, "error": message}), status


def errm(key, status=400, **kw):
    return err(msg(key, **kw), status)


def login_required(fn):
    """ตรวจว่าผู้ใช้ล็อกอินแล้ว แล้ววาง uid ไว้ที่ g.uid"""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        uid = session.get("uid")
        if not uid:
            return errm("login_required", 401)
        g.uid = uid
        return fn(*args, **kwargs)
    return wrapper


def body() -> dict:
    return request.get_json(silent=True) or {}


def clean_date(v, required=True):
    v = (v or "").strip()
    if not v:
        if required:
            raise ValueError(msg("date_required"))
        return ""
    if not DATE_RE.match(v):
        raise ValueError(msg("date_invalid"))
    return v


def clean_time(v):
    v = (v or "").strip()
    if v and not TIME_RE.match(v):
        raise ValueError(msg("time_invalid"))
    return v


def clean_float(v, minimum=0):
    try:
        x = float(v)
    except (TypeError, ValueError):
        raise ValueError(msg("amount_number"))
    if x < minimum:
        raise ValueError(msg("amount_min", min=minimum))
    return x


def row_dict(row):
    return {k: row[k] for k in row.keys()} if row else None


# ---------- auth (สมัคร/เข้าสู่ระบบ/ออกจากระบบ) ----------

# ---------- จำกัดความถี่ login/register (in-memory — พอสำหรับแอปส่วนตัว) ----------
LOGIN_MAX_FAILS = 5   # รหัสผ่านผิดได้ 5 ครั้ง...
LOGIN_WINDOW = 600    # ...ภายใน 10 นาที แล้วจะถูกพักจนครบหน้าต่าง
REGISTER_MAX = 10     # สมัครได้สูงสุด 10 บัญชีต่อ IP ต่อชั่วโมง
REGISTER_WINDOW = 3600
_attempts: dict = {}  # key -> [timestamp, ...] ความพยายามที่ยังไม่หมดหน้าต่าง


def _recent_hits(key: str, window: float) -> int:
    """จำนวนความพยายามที่ยังอยู่ในหน้าต่างเวลา (เก็บเฉพาะที่ยังไม่หมดอายุ)"""
    now = time.time()
    hits = [t for t in _attempts.get(key, []) if now - t < window]
    _attempts[key] = hits
    if len(_attempts) > 5000:  # กัน dict โตไม่จำกัด — ล้าง key ที่หมดอายุทิ้ง
        longest = max(window, LOGIN_WINDOW)
        for k in [k for k, v in _attempts.items()
                  if not v or now - v[-1] >= longest]:
            _attempts.pop(k, None)
    return len(hits)


@app.post("/api/auth/register")
def auth_register():
    if _recent_hits(f"register:{request.remote_addr}", REGISTER_WINDOW) >= REGISTER_MAX:
        return errm("register_limited", 429)
    b = body()
    username = (b.get("username") or "").strip().lower()
    email = (b.get("email") or "").strip().lower()
    password = b.get("password") or ""
    display_name = (b.get("display_name") or "").strip()

    if not USERNAME_RE.match(username):
        return errm("username_invalid")
    if not EMAIL_RE.match(email):
        return errm("email_invalid")
    if len(password) < 6:
        return errm("password_short")
    if len(password) > 128:
        return errm("password_long")

    if g.db.execute("SELECT 1 FROM users WHERE username=?", (username,)).fetchone():
        return errm("username_taken", 409)
    if g.db.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
        return errm("email_taken", 409)

    cur = g.db.execute(
        "INSERT INTO users (username, email, password_hash, display_name) VALUES (?,?,?,?)",
        (username, email, generate_password_hash(password), display_name or username))
    uid = cur.lastrowid
    # ผู้ใช้ใหม่ได้ข้อมูลตัวอย่าง + ค่าตั้งต้น เพื่อให้เห็นหน้าตาแอปทันที (ลบ/แก้ได้ทุกอย่าง)
    seed_user_data(g.db, uid, display_name or username)
    g.db.commit()

    session["uid"] = uid
    session.permanent = True
    return ok({"id": uid, "username": username, "email": email,
               "display_name": display_name or username})


@app.post("/api/auth/login")
def auth_login():
    b = body()
    identifier = (b.get("username") or "").strip().lower()  # ชื่อผู้ใช้ หรือ อีเมล
    password = b.get("password") or ""
    key = f"login:{request.remote_addr}:{identifier}"
    if _recent_hits(key, LOGIN_WINDOW) >= LOGIN_MAX_FAILS:
        return errm("login_locked", 429)
    row = g.db.execute(
        "SELECT * FROM users WHERE username=? OR email=?", (identifier, identifier)
    ).fetchone()
    # ข้อความเดียวกันทั้งกรณีไม่มีบัญชี/รหัสผ่านผิด กันการเดาชื่อผู้ใช้
    if not row or not check_password_hash(row["password_hash"], password):
        _attempts.setdefault(key, []).append(time.time())  # นับเฉพาะครั้งที่พลาด
        return errm("login_failed", 401)
    _attempts.pop(key, None)  # เข้าสำเร็จ — เคลียร์ตัวนับ
    session["uid"] = row["id"]
    session.permanent = True
    return ok({"id": row["id"], "username": row["username"], "email": row["email"],
               "display_name": row["display_name"]})


@app.post("/api/auth/password")
@login_required
def auth_change_password():
    """เปลี่ยนรหัสผ่าน — ต้องยืนยันรหัสผ่านปัจจุบันก่อน จำกัดความผิดพลาด
    5 ครั้ง/10 นาที/ผู้ใช้ กันการเดารหัสเก่าเมื่อเครื่องถูกข้ามือ"""
    key = f"pwchange:{g.uid}"
    if _recent_hits(key, LOGIN_WINDOW) >= LOGIN_MAX_FAILS:
        return errm("login_locked", 429)
    b = body()
    current = b.get("current_password") or ""
    new = b.get("new_password") or ""
    row = g.db.execute("SELECT password_hash FROM users WHERE id=?", (g.uid,)).fetchone()
    if not row or not check_password_hash(row["password_hash"], current):
        _attempts.setdefault(key, []).append(time.time())
        return errm("login_failed", 401)
    if len(new) < 6:
        return errm("password_short")
    if len(new) > 128:
        return errm("password_long")
    g.db.execute("UPDATE users SET password_hash=? WHERE id=?",
                 (generate_password_hash(new), g.uid))
    g.db.commit()
    _attempts.pop(key, None)
    return ok()


@app.post("/api/auth/logout")
def auth_logout():
    session.clear()
    return ok()


@app.get("/api/auth/me")
def auth_me():
    uid = session.get("uid")
    if not uid:
        return errm("not_logged_in", 401)
    row = g.db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    if not row:
        session.clear()
        return errm("account_not_found", 401)
    return ok({"id": row["id"], "username": row["username"], "email": row["email"],
               "display_name": row["display_name"]})


# ---------- pages ----------

@app.get("/")
def index():
    if not session.get("uid"):
        return redirect("/login")
    return render_template("index.html")


@app.get("/login")
def login_page():
    if session.get("uid"):
        return redirect("/")
    return render_template("login.html")


@app.get("/portfolio")
def portfolio_redirect():
    if not session.get("uid"):
        return redirect("/login")
    row = g.db.execute("SELECT username FROM users WHERE id=?", (session["uid"],)).fetchone()
    return redirect(f"/portfolio/{row['username']}" if row else "/login")


@app.get("/portfolio/<username>")
def portfolio_page(username):
    return render_template("portfolio.html")


# ---------- transactions (รายรับ-รายจ่าย) ----------

@app.get("/api/transactions")
@login_required
def list_transactions():
    month = (request.args.get("month") or "").strip()
    year = (request.args.get("year") or "").strip()
    if month and not re.match(r"^\d{4}-\d{2}$", month):
        return errm("month_invalid")
    if year and not re.match(r"^\d{4}$", year):
        return errm("year_invalid")
    if month:
        rows = g.db.execute(
            "SELECT * FROM transactions WHERE user_id=? AND date LIKE ? ORDER BY date DESC, id DESC",
            (g.uid, month + "%"),
        ).fetchall()
    elif year:
        rows = g.db.execute(
            "SELECT * FROM transactions WHERE user_id=? AND date LIKE ?"
            " ORDER BY date DESC, id DESC LIMIT 500",
            (g.uid, year + "%"),
        ).fetchall()
    else:
        rows = g.db.execute(
            "SELECT * FROM transactions WHERE user_id=? ORDER BY date DESC, id DESC LIMIT 200",
            (g.uid,),
        ).fetchall()
    return ok([row_dict(r) for r in rows])


@app.post("/api/transactions")
@login_required
def add_transaction():
    b = body()
    try:
        t_type = b.get("type")
        if t_type not in ("income", "expense"):
            return errm("type_invalid")
        category = (b.get("category") or "").strip() or "อื่นๆ"
        amount = clean_float(b.get("amount"))
        date_v = clean_date(b.get("date"))
        note = (b.get("note") or "").strip()
    except ValueError as e:
        return err(str(e))
    cur = g.db.execute(
        "INSERT INTO transactions (user_id, type, category, amount, note, date) VALUES (?,?,?,?,?,?)",
        (g.uid, t_type, category, amount, note, date_v),
    )
    g.db.commit()
    return ok(row_dict(g.db.execute(
        "SELECT * FROM transactions WHERE id=?", (cur.lastrowid,)).fetchone()))


@app.delete("/api/transactions/<int:tid>")
@login_required
def delete_transaction(tid):
    g.db.execute("DELETE FROM transactions WHERE id=? AND user_id=?", (tid, g.uid))
    g.db.commit()
    return ok()


@app.get("/api/finance/summary")
@login_required
def finance_summary():
    month = (request.args.get("month") or "").strip()
    year = (request.args.get("year") or "").strip()
    if month and not re.match(r"^\d{4}-\d{2}$", month):
        return errm("month_invalid")
    if year and not re.match(r"^\d{4}$", year):
        return errm("year_invalid")

    # ===== มุมมองรายปี (?year=YYYY) — รวมทั้งปี + กราฟ 12 เดือนของปีนั้น =====
    if year:
        like = year + "%"
        cur = g.db.execute(
            "SELECT COALESCE(SUM(amount),0) s FROM transactions"
            " WHERE user_id=? AND type='income' AND date LIKE ?", (g.uid, like))
        income = cur.fetchone()["s"]
        cur = g.db.execute(
            "SELECT COALESCE(SUM(amount),0) s FROM transactions"
            " WHERE user_id=? AND type='expense' AND date LIKE ?", (g.uid, like))
        expense = cur.fetchone()["s"]
        cur = g.db.execute(
            "SELECT COALESCE(SUM(CASE WHEN type='income' THEN amount ELSE -amount END),0) s"
            " FROM transactions WHERE user_id=? AND date < ?", (g.uid, f"{year}-01-01"))
        carry = cur.fetchone()["s"]

        by_cat = [row_dict(r) for r in g.db.execute(
            "SELECT category, SUM(amount) total FROM transactions"
            " WHERE user_id=? AND type='expense' AND date LIKE ? GROUP BY category ORDER BY total DESC",
            (g.uid, like)).fetchall()]

        months = [f"{year}-{m:02d}" for m in range(1, 13)]
        monthly = [row_dict(r) for r in g.db.execute(
            "SELECT substr(date,1,7) m,"
            " SUM(CASE WHEN type='income' THEN amount ELSE 0 END) income,"
            " SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) expense"
            " FROM transactions WHERE user_id=? AND substr(date,1,7) IN (%s) GROUP BY m ORDER BY m"
            % ",".join("?" * len(months)), (g.uid, *months)).fetchall()]
        monthly_map = {m["m"]: m for m in monthly}
        monthly = [monthly_map.get(m, {"m": m, "income": 0, "expense": 0}) for m in months]

        return ok({
            "year": year,
            "income": income,
            "expense": expense,
            "balance": income - expense,
            "total_balance": carry + income - expense,
            "by_category": by_cat,
            "monthly": monthly,
            "categories": {"expense": EXPENSE_CATEGORIES, "income": INCOME_CATEGORIES},
        })

    # ===== มุมมองรายเดือน (เดิม) =====
    month = month or date.today().isoformat()[:7]
    month_start = f"{month}-01"

    cur = g.db.execute(
        "SELECT COALESCE(SUM(amount),0) s FROM transactions"
        " WHERE user_id=? AND type='income' AND date LIKE ?", (g.uid, month + "%"))
    income = cur.fetchone()["s"]
    cur = g.db.execute(
        "SELECT COALESCE(SUM(amount),0) s FROM transactions"
        " WHERE user_id=? AND type='expense' AND date LIKE ?", (g.uid, month + "%"))
    expense = cur.fetchone()["s"]

    cur = g.db.execute(
        "SELECT COALESCE(SUM(CASE WHEN type='income' THEN amount ELSE -amount END),0) s"
        " FROM transactions WHERE user_id=? AND date < ?", (g.uid, month_start))
    carry = cur.fetchone()["s"]

    by_cat = [row_dict(r) for r in g.db.execute(
        "SELECT category, SUM(amount) total FROM transactions"
        " WHERE user_id=? AND type='expense' AND date LIKE ? GROUP BY category ORDER BY total DESC",
        (g.uid, month + "%")).fetchall()]

    months = []
    base = date.fromisoformat(month_start)
    for i in range(5, -1, -1):
        m = (base.replace(day=1) - timedelta(days=30 * i)).strftime("%Y-%m")
        months.append(m)
    monthly = [row_dict(r) for r in g.db.execute(
        "SELECT substr(date,1,7) m,"
        " SUM(CASE WHEN type='income' THEN amount ELSE 0 END) income,"
        " SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) expense"
        " FROM transactions WHERE user_id=? AND substr(date,1,7) IN (%s) GROUP BY m ORDER BY m"
        % ",".join("?" * len(months)), (g.uid, *months)).fetchall()]
    monthly_map = {m["m"]: m for m in monthly}
    monthly = [monthly_map.get(m, {"m": m, "income": 0, "expense": 0}) for m in months]

    return ok({
        "month": month,
        "income": income,
        "expense": expense,
        "balance": income - expense,
        "total_balance": carry + income - expense,
        "by_category": by_cat,
        "monthly": monthly,
        "categories": {"expense": EXPENSE_CATEGORIES, "income": INCOME_CATEGORIES},
    })


# ---------- dashboard links (ลิงก์ของฉันบนหน้าแดชบอร์ด) ----------

MAX_DASH_LINKS = 12


def _clean_link_url(v):
    """ตรวจและปรับรูปแบบ URL — เติม https:// อัตโนมัติถ้าไม่ระบุ scheme
    ยอมรับเฉพาะ http/https (+ mailto/tel ที่คลิกแล้วไม่รันสคริปต์)
    ปฏิเสธ scheme อื่นชัดเจน เช่น javascript:, data: — กัน XSS ผ่าน href"""
    url = (v or "").strip()
    m = URL_SCHEME_RE.match(url)
    if m:
        scheme = m.group(1).lower()
        if scheme not in SAFE_URL_SCHEMES:
            raise ValueError(msg("link_url_invalid"))
        if scheme in ("mailto", "tel"):
            return url
    if url and "://" not in url:
        url = "https://" + url
    if not url or len(url) > 500 or not URL_RE.match(url):
        raise ValueError(msg("link_url_invalid"))
    return url


@app.get("/api/dashboard/links")
@login_required
def list_dash_links():
    rows = g.db.execute(
        "SELECT * FROM dashboard_links WHERE user_id=? ORDER BY sort_order, id",
        (g.uid,)).fetchall()
    return ok([row_dict(r) for r in rows])


@app.post("/api/dashboard/links")
@login_required
def add_dash_link():
    b = body()
    name = (b.get("name") or "").strip()
    if not name:
        return errm("link_name_required")
    name = name[:60]
    try:
        url = _clean_link_url(b.get("url"))
    except ValueError as e:
        return err(str(e))
    count = g.db.execute(
        "SELECT COUNT(*) c FROM dashboard_links WHERE user_id=?", (g.uid,)).fetchone()["c"]
    if count >= MAX_DASH_LINKS:
        return errm("link_max", max=MAX_DASH_LINKS)
    max_sort = g.db.execute(
        "SELECT COALESCE(MAX(sort_order),0) s FROM dashboard_links WHERE user_id=?",
        (g.uid,)).fetchone()["s"]
    cur = g.db.execute(
        "INSERT INTO dashboard_links (user_id, name, url, sort_order) VALUES (?,?,?,?)",
        (g.uid, name, url, max_sort + 1))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM dashboard_links WHERE id=?",
                                    (cur.lastrowid,)).fetchone()))


@app.delete("/api/dashboard/links/<int:lid>")
@login_required
def delete_dash_link(lid):
    g.db.execute("DELETE FROM dashboard_links WHERE id=? AND user_id=?", (lid, g.uid))
    g.db.commit()
    return ok()


# ---------- dashboard widgets (layout การ์ดบนหน้าแดชบอร์ด) ----------

WIDGET_KEYS = ("weather", "market", "news", "upcoming", "tasks", "links", "custom", "feed")
WIDGET_DEFAULT_SIZE = {"weather": "m", "market": "s", "news": "m",
                       "upcoming": "s", "tasks": "s", "links": "l", "custom": "s", "feed": "m"}
MAX_DASH_WIDGETS = 8


def _clean_custom_fields(b, row=None):
    """ตรวจ/ปรับข้อมูลโน้ตของวิดเจ็ต custom — คืน (custom_title, custom_body) หรือโยน ValueError"""
    default_title = row["custom_title"] if row is not None else ""
    default_body = row["custom_body"] if row is not None else ""
    title = (b.get("custom_title") if b.get("custom_title") is not None else default_title)
    title = str(title).strip()
    if not title:
        raise ValueError(msg("widget_title_required"))
    body_text = (b.get("custom_body") if b.get("custom_body") is not None else default_body)
    return title[:60], str(body_text).strip()[:2000]


@app.get("/api/dashboard/widgets")
@login_required
def list_dash_widgets():
    rows = g.db.execute(
        "SELECT * FROM dashboard_widgets WHERE user_id=? ORDER BY sort_order, id",
        (g.uid,)).fetchall()
    return ok([row_dict(r) for r in rows])


@app.get("/api/widget-feed/<int:wid>")
@login_required
def widget_feed_items(wid):
    """รายการล่าสุดของวิดเจ็ตฟีด (custom_body = RSS URL ที่ resolve แล้ว)"""
    row = g.db.execute("SELECT * FROM dashboard_widgets WHERE id=? AND user_id=?",
                       (wid, g.uid)).fetchone()
    if not row:
        return errm("widget_not_found", 404)
    if row["widget_key"] != "feed":
        return errm("widget_type_invalid")
    try:
        data = feeds.fetch_feed(row["custom_body"])
    except Exception:
        return errm("feed_invalid")
    return ok({"title": data["title"], "items": data["items"]})


@app.put("/api/dashboard/widgets/reorder")
@login_required
def reorder_dash_widgets():
    """รับลำดับ id ใหม่ทั้งชุด (จากลากวาง / ปุ่ม ▲▼) แล้วบันทึก sort_order"""
    order = body().get("order")
    if not isinstance(order, list) or not order:
        return errm("widget_reorder_invalid")
    mine = sorted(r["id"] for r in g.db.execute(
        "SELECT id FROM dashboard_widgets WHERE user_id=?", (g.uid,)).fetchall())
    try:
        ids = [int(x) for x in order]
    except (TypeError, ValueError):
        return errm("widget_reorder_invalid")
    if sorted(ids) != mine or len(set(ids)) != len(ids):
        return errm("widget_reorder_invalid")
    for pos, wid in enumerate(ids):
        g.db.execute("UPDATE dashboard_widgets SET sort_order=? WHERE id=? AND user_id=?",
                     (pos, wid, g.uid))
    g.db.commit()
    return list_dash_widgets()


@app.post("/api/dashboard/widgets")
@login_required
def add_dash_widget():
    b = body()
    key = b.get("widget_key")
    if key not in WIDGET_KEYS:
        return errm("widget_type_invalid")
    size = b.get("size") if b.get("size") in ("s", "m", "l") else WIDGET_DEFAULT_SIZE[key]
    custom_title = custom_body = ""
    if key == "custom":
        try:
            custom_title, custom_body = _clean_custom_fields(b)
        except ValueError as e:
            return err(str(e))
    if key == "feed":
        custom_title = (b.get("custom_title") or "").strip()[:60]
        try:
            custom_body = feeds.resolve_feed_url(b.get("custom_body"))
            feeds.fetch_feed(custom_body)  # ทดสอบว่าอ่านได้จริงก่อนบันทึก
        except ValueError:
            return errm("feed_invalid")
        except Exception:
            return errm("feed_invalid")
    # ชนิด fixed มีได้ใบเดียว (partial index บังคับ) — custom สร้างซ้ำได้หลายใบ
    if key != "custom" and g.db.execute("SELECT 1 FROM dashboard_widgets WHERE user_id=? AND widget_key=?",
                                        (g.uid, key)).fetchone():
        return errm("widget_dup", 409)
    count = g.db.execute(
        "SELECT COUNT(*) c FROM dashboard_widgets WHERE user_id=?", (g.uid,)).fetchone()["c"]
    if count >= MAX_DASH_WIDGETS:
        return errm("widget_max", max=MAX_DASH_WIDGETS)
    max_sort = g.db.execute(
        "SELECT COALESCE(MAX(sort_order),0) s FROM dashboard_widgets WHERE user_id=?",
        (g.uid,)).fetchone()["s"]
    cur = g.db.execute(
        "INSERT INTO dashboard_widgets (user_id, widget_key, size, sort_order,"
        " custom_title, custom_body) VALUES (?,?,?,?,?,?)",
        (g.uid, key, size, max_sort + 1, custom_title, custom_body))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM dashboard_widgets WHERE id=?",
                                    (cur.lastrowid,)).fetchone()))


@app.put("/api/dashboard/widgets/<int:wid>")
@login_required
def update_dash_widget(wid):
    """ปรับขนาด และ/หรือ แก้เนื้อหาโน้ต (custom) ของวิดเจ็ต"""
    row = g.db.execute("SELECT * FROM dashboard_widgets WHERE id=? AND user_id=?",
                       (wid, g.uid)).fetchone()
    if not row:
        return errm("widget_not_found", 404)
    b = body()
    size = b.get("size")
    if size not in ("s", "m", "l"):
        size = row["size"]
    custom_title, custom_body = row["custom_title"], row["custom_body"]
    if row["widget_key"] == "custom" and ("custom_title" in b or "custom_body" in b):
        try:
            custom_title, custom_body = _clean_custom_fields(b, row)
        except ValueError as e:
            return err(str(e))
    g.db.execute("UPDATE dashboard_widgets SET size=?, custom_title=?, custom_body=?"
                 " WHERE id=? AND user_id=?", (size, custom_title, custom_body, wid, g.uid))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM dashboard_widgets WHERE id=?", (wid,)).fetchone()))


@app.delete("/api/dashboard/widgets/<int:wid>")
@login_required
def delete_dash_widget(wid):
    g.db.execute("DELETE FROM dashboard_widgets WHERE id=? AND user_id=?", (wid, g.uid))
    g.db.commit()
    return ok()


# ---------- events (ตารางเวลา) ----------

@app.get("/api/events")
@login_required
def list_events():
    start = (request.args.get("from") or "").strip()
    end = (request.args.get("to") or "").strip()
    try:
        if start:
            start = clean_date(start)
        if end:
            end = clean_date(end)
    except ValueError as e:
        return err(str(e))

    sql, args = "SELECT * FROM events WHERE user_id=?", [g.uid]
    if start and end:
        sql += " AND date BETWEEN ? AND ?"
        args = [g.uid, start, end]
    elif start:
        sql += " AND date >= ?"
        args = [g.uid, start]
    sql += " ORDER BY date, start_time"
    return ok([row_dict(r) for r in g.db.execute(sql, args).fetchall()])


@app.get("/api/events/upcoming")
@login_required
def upcoming_events():
    """กิจกรรมในอีก 24 ชม.ข้างหน้า — ใช้สำหรับการแจ้งเตือน"""
    today = date.today()
    rows = g.db.execute(
        "SELECT * FROM events WHERE user_id=? AND date IN (?, ?) ORDER BY date, start_time",
        (g.uid, today.isoformat(), (today + timedelta(days=1)).isoformat()),
    ).fetchall()
    return ok([row_dict(r) for r in rows])


@app.post("/api/events")
@login_required
def add_event():
    b = body()
    try:
        title = (b.get("title") or "").strip()
        if not title:
            return errm("event_title_required")
        date_v = clean_date(b.get("date"))
        start = clean_time(b.get("start_time"))
        end = clean_time(b.get("end_time"))
        remind = int(b.get("remind_minutes") or 15)
    except ValueError as e:
        return err(str(e))
    except (TypeError, ValueError):
        return errm("remind_invalid")
    cur = g.db.execute(
        "INSERT INTO events (user_id, title, date, start_time, end_time, location, category,"
        " remind_minutes) VALUES (?,?,?,?,?,?,?,?)",
        (g.uid, title, date_v, start, end, (b.get("location") or "").strip(),
         (b.get("category") or "general").strip(), remind),
    )
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM events WHERE id=?", (cur.lastrowid,)).fetchone()))


@app.put("/api/events/<int:eid>")
@login_required
def update_event(eid):
    b = body()
    row = g.db.execute("SELECT * FROM events WHERE id=? AND user_id=?", (eid, g.uid)).fetchone()
    if not row:
        return errm("event_not_found", 404)
    try:
        title = (b.get("title") or row["title"]).strip() or row["title"]
        date_v = clean_date(b.get("date") or row["date"])
        start = clean_time(b.get("start_time") or row["start_time"])
        end = clean_time(b.get("end_time") or row["end_time"])
        remind = int(b.get("remind_minutes") or row["remind_minutes"])
    except ValueError as e:
        return err(str(e))
    g.db.execute(
        "UPDATE events SET title=?, date=?, start_time=?, end_time=?, location=?,"
        " category=?, remind_minutes=? WHERE id=? AND user_id=?",
        (title, date_v, start, end, (b.get("location") or row["location"]).strip(),
         (b.get("category") or row["category"]).strip(), remind, eid, g.uid),
    )
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM events WHERE id=?", (eid,)).fetchone()))


@app.delete("/api/events/<int:eid>")
@login_required
def delete_event(eid):
    g.db.execute("DELETE FROM events WHERE id=? AND user_id=?", (eid, g.uid))
    g.db.commit()
    return ok()


# ---------- tasks (สิ่งที่ต้องทำ) ----------

ATTACH_SELECT_SQL = (
    "SELECT a.*, u.display_name AS uploader_name"
    " FROM task_attachments a JOIN users u ON u.id=a.user_id"
)

USER_NAME_SQL = (
    "SELECT u.id, u.display_name,"
    " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar'),'🙂') avatar,"
    " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar_image'),'') avatar_image FROM users u"
)


def _attachments_by_task(where_sql: str, args: tuple) -> dict:
    """ดึงไฟล์แนบหลายงานพร้อมกัน คืน dict จำกด task id → list ของ attachment dict"""
    groups: dict = {}
    for r in g.db.execute(f"{ATTACH_SELECT_SQL} WHERE {where_sql}", args).fetchall():
        d = row_dict(r)
        d["is_image"] = (d["original_name"].rsplit(".", 1)[-1].lower() in IMAGE_ATTACH_EXTS)
        groups.setdefault(d["group_task_id"] or d["task_id"], []).append(d)
    return groups


def _save_upload_file(file) -> tuple[str, str, int]:
    """ตรวจและบันทึกไฟล์แนบลง data/uploads/ — คืน (stored_name, mime, size)
    โยน ValueError ถ้าไม่ผ่านเงื่อนไข (ข้อความ error แปลแล้ว)"""
    name = (file.filename or "").strip()
    if not name:
        raise ValueError(msg("attach_no_file"))
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ALLOWED_ATTACH_EXTS:
        raise ValueError(msg("attach_type_invalid"))
    data = file.read()
    if len(data) > MAX_ATTACH_SIZE:
        raise ValueError(msg("attach_too_large", max=10))
    stored = secrets.token_hex(16) + (f".{ext}" if ext else "")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    (UPLOAD_DIR / stored).write_bytes(data)
    return stored, (file.mimetype or ""), len(data)


def _delete_upload_files(stored_names) -> None:
    for name in stored_names:
        try:
            (UPLOAD_DIR / name).unlink(missing_ok=True)
        except OSError:
            pass


def _attachment_access(aid: int):
    """คืนแถวไฟล์แนบถ้าผู้ใช้มีสิทธิ์ (เจ้าของงานส่วนตัว / สมาชิกกลุ่มของงานกลุ่ม) ไม่งั้น None"""
    row = g.db.execute("SELECT * FROM task_attachments WHERE id=?", (aid,)).fetchone()
    if not row:
        return None, "attach_not_found"
    if row["task_id"] is not None:
        task = g.db.execute("SELECT user_id FROM tasks WHERE id=?", (row["task_id"],)).fetchone()
        ok = task and task["user_id"] == g.uid
    else:
        gtask = g.db.execute("SELECT group_id FROM group_tasks WHERE id=?",
                             (row["group_task_id"],)).fetchone()
        ok = False
        if gtask:
            ok = g.db.execute("SELECT 1 FROM group_members WHERE group_id=? AND user_id=?",
                              (gtask["group_id"], g.uid)).fetchone() is not None
    return (row, None) if ok else (None, "attach_no_access")


@app.get("/api/tasks")
@login_required
def list_tasks():
    rows = g.db.execute(
        f"SELECT t.*, u.display_name AS created_by_name FROM tasks t"
        f" JOIN users u ON u.id=t.user_id WHERE t.user_id=?"
        f" ORDER BY t.done, CASE t.priority WHEN 'high' THEN 0"
        f" WHEN 'medium' THEN 1 ELSE 2 END, t.due_date, t.id DESC", (g.uid,)).fetchall()
    attaches = _attachments_by_task("a.task_id IN (SELECT id FROM tasks WHERE user_id=?)", (g.uid,))
    result = []
    for r in rows:
        d = row_dict(r)
        d["attachments"] = attaches.get(d["id"], [])
        # งานส่วนตัวมีเจ้าของเป็นผู้สร้าง/แก้ไขคนเดียว
        d["updated_by_name"] = d["created_by_name"]
        result.append(d)
    return ok(result)


@app.post("/api/tasks")
@login_required
def add_task():
    b = body()
    title = (b.get("title") or "").strip()
    if not title:
        return errm("task_title_required")
    priority = b.get("priority") or "medium"
    if priority not in ("high", "medium", "low"):
        return errm("priority_invalid")
    due = (b.get("due_date") or "").strip()
    if due and not DATE_RE.match(due):
        return errm("due_invalid")
    cur = g.db.execute(
        "INSERT INTO tasks (user_id, title, priority, due_date) VALUES (?,?,?,?)",
        (g.uid, title, priority, due))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM tasks WHERE id=?", (cur.lastrowid,)).fetchone()))


@app.put("/api/tasks/<int:tid>")
@login_required
def update_task(tid):
    b = body()
    row = g.db.execute("SELECT * FROM tasks WHERE id=? AND user_id=?", (tid, g.uid)).fetchone()
    if not row:
        return errm("task_not_found", 404)
    g.db.execute(
        "UPDATE tasks SET title=?, priority=?, done=?, due_date=? WHERE id=? AND user_id=?",
        ((b.get("title") or row["title"]).strip() or row["title"],
         b.get("priority") if b.get("priority") in ("high", "medium", "low") else row["priority"],
         1 if b.get("done") else (0 if b.get("done") is not None else row["done"]),
         (b.get("due_date") or row["due_date"]),
         tid, g.uid))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM tasks WHERE id=?", (tid,)).fetchone()))


@app.delete("/api/tasks/<int:tid>")
@login_required
def delete_task(tid):
    _delete_upload_files(
        r["stored_name"] for r in g.db.execute(
            "SELECT stored_name FROM task_attachments WHERE task_id=?", (tid,)).fetchall())
    g.db.execute("DELETE FROM tasks WHERE id=? AND user_id=?", (tid, g.uid))
    g.db.commit()
    return ok()


# ---------- ไฟล์แนบ (ใช้ร่วมงานส่วนตัวและงานกลุ่ม) ----------

@app.post("/api/tasks/<int:tid>/attachments")
@login_required
def add_task_attachment(tid):
    if not g.db.execute("SELECT 1 FROM tasks WHERE id=? AND user_id=?", (tid, g.uid)).fetchone():
        return errm("task_not_found", 404)
    data, error = _create_attachment(task_id=tid)
    if error:
        return err(error)
    return ok(data)


@app.post("/api/group-tasks/<int:tid>/attachments")
@login_required
def add_group_task_attachment(tid):
    row = g.db.execute("SELECT * FROM group_tasks WHERE id=?", (tid,)).fetchone()
    if not row:
        return errm("task_not_found", 404)
    _, mem = _group_and_member(row["group_id"], g.uid)
    if not mem:
        return errm("group_not_found", 404)
    data, error = _create_attachment(group_task_id=tid)
    if error:
        return err(error)
    # การอัปโหลดไฟล์นับเป็นการแก้ไขงานด้วย
    g.db.execute(
        "UPDATE group_tasks SET updated_by=?, updated_at=datetime('now','localtime') WHERE id=?",
        (g.uid, tid))
    g.db.commit()
    return ok(data)


def _create_attachment(task_id=None, group_task_id=None):
    """บันทึกไฟล์จากฟอร์ม multipart ลงดิสก์ + ลงฐานข้อมูล
    คืน (attachment dict, None) หรือ (None, ข้อความ error) — ผู้เรียกตรวจสิทธิ์งานแล้ว"""
    file = request.files.get("file")
    if file is None:
        return None, msg("attach_no_file")
    try:
        stored, mime, size = _save_upload_file(file)
    except ValueError as e:
        return None, str(e)
    try:
        cur = g.db.execute(
            "INSERT INTO task_attachments (task_id, group_task_id, user_id, stored_name,"
            " original_name, mime_type, size) VALUES (?,?,?,?,?,?,?)",
            (task_id, group_task_id, g.uid, stored, (file.filename or "").strip(), mime, size))
        g.db.commit()
    except Exception:
        _delete_upload_files([stored])
        raise
    row = g.db.execute(f"{ATTACH_SELECT_SQL} WHERE a.id=?", (cur.lastrowid,)).fetchone()
    d = row_dict(row)
    d["is_image"] = d["original_name"].rsplit(".", 1)[-1].lower() in IMAGE_ATTACH_EXTS
    return d, None


@app.get("/api/attachments/<int:aid>/download")
@login_required
def download_attachment(aid):
    row, error = _attachment_access(aid)
    if error:
        return errm(error, 404 if error == "attach_not_found" else 403)
    path = UPLOAD_DIR / row["stored_name"]
    if not path.is_file():
        return errm("attach_not_found", 404)
    as_attachment = request.args.get("dl") == "1"
    return send_file(path, mimetype=row["mime_type"] or "application/octet-stream",
                     as_attachment=as_attachment,
                     download_name=row["original_name"] or row["stored_name"])


@app.delete("/api/attachments/<int:aid>")
@login_required
def delete_attachment(aid):
    row, error = _attachment_access(aid)
    if error:
        return errm(error, 404 if error == "attach_not_found" else 403)
    if row["user_id"] != g.uid:
        return errm("attach_no_access", 403)  # ลบได้เฉพาะผู้อัปโหลด
    g.db.execute("DELETE FROM task_attachments WHERE id=?", (aid,))
    g.db.commit()
    _delete_upload_files([row["stored_name"]])
    return ok()


# ---------- รูปโปรไฟล์ (avatar photo — ไม่มีรูปแสดง emoji ตาม settings 'avatar') ----------

MAX_AVATAR_SIZE = 5 * 1024 * 1024  # 5MB
AVATAR_NAME_RE = re.compile(r"^[0-9a-f]{32}\.(png|jpg|jpeg|gif|webp)$")


def _get_old_avatar(uid: int) -> str:
    """คืนชื่อไฟล์รูปโปรไฟล์เดิมของผู้ใช้ (ว่างถ้าไม่มี)"""
    row = g.db.execute("SELECT value FROM settings WHERE user_id=? AND key='avatar_image'",
                       (uid,)).fetchone()
    return row["value"] if row else ""


@app.post("/api/profile/avatar")
@login_required
def upload_avatar():
    file = request.files.get("file")
    name = (file.filename or "").strip() if file else ""
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if not file or not name:
        return errm("attach_no_file")
    if ext not in IMAGE_ATTACH_EXTS:
        return errm("attach_type_invalid")
    data = file.read()
    if len(data) > MAX_AVATAR_SIZE:
        return errm("attach_too_large", max=5)
    stored = secrets.token_hex(16) + f".{ext}"
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    (UPLOAD_DIR / stored).write_bytes(data)
    old = _get_old_avatar(g.uid)
    if old and re.match(AVATAR_NAME_RE, old):
        _delete_upload_files([old])  # เก็บกวาดรูปเก่า (อัปโหลดใหม่ทับเสมอ)
    set_setting(g.db, g.uid, "avatar_image", stored)
    g.db.commit()
    return ok(read_settings(g.uid))


@app.delete("/api/profile/avatar")
@login_required
def remove_avatar():
    old = _get_old_avatar(g.uid)
    if old:
        if re.match(AVATAR_NAME_RE, old):
            _delete_upload_files([old])
        g.db.execute("DELETE FROM settings WHERE user_id=? AND key='avatar_image'", (g.uid,))
        g.db.commit()
    return ok(read_settings(g.uid))


@app.get("/api/users/<int:uid>/avatar")
def serve_avatar(uid):
    """เสิร์ฟรูปโปรไฟล์ (public — โชว์บน portfolio สาธารณะ/แชทเพื่อน)
    เสิร์ฟเฉพาะไฟล์ที่ระบบสร้างเอง (ชื่อตรงรูปแบบ) กัน path traversal"""
    stored = _get_old_avatar(uid)
    if not stored or not re.match(AVATAR_NAME_RE, stored):
        return errm("attach_not_found", 404)
    path = UPLOAD_DIR / stored
    if not path.is_file():
        return errm("attach_not_found", 404)
    return send_file(path, mimetype=f"image/{'jpeg' if stored.endswith('jpg') else stored.rsplit('.', 1)[-1]}")


# ---------- profile (ต่อผู้ใช้) ----------

PROFILE_KEYS = ["profile_name", "profile_title", "profile_bio", "avatar", "city",
                "currency", "theme", "accent", "interests", "lang", "portfolio_visibility"]


def read_settings(uid):
    return {r["key"]: r["value"] for r in
            g.db.execute("SELECT key, value FROM settings WHERE user_id=?", (uid,)).fetchall()}


@app.get("/api/profile")
@login_required
def get_profile():
    return ok(read_settings(g.uid))


@app.put("/api/profile")
@login_required
def update_profile():
    b = body()
    for k, v in b.items():
        if k in PROFILE_KEYS:
            set_setting(g.db, g.uid, k, str(v).strip())
    g.db.commit()
    return ok(read_settings(g.uid))


# ---------- portfolio (ต่อผู้ใช้) ----------

@app.get("/api/portfolio/items")
@login_required
def list_portfolio():
    rows = g.db.execute(
        "SELECT * FROM portfolio_items WHERE user_id=? ORDER BY sort_order, id",
        (g.uid,)).fetchall()
    return ok([row_dict(r) for r in rows])


@app.post("/api/portfolio/items")
@login_required
def add_portfolio():
    b = body()
    title = (b.get("title") or "").strip()
    if not title:
        return errm("item_title_required")
    link = (b.get("link") or "").strip()
    if link:
        try:
            link = _clean_link_url(link)  # ปฏิเสธ javascript: ฯลฯ — ลิงก์ถูกคลิกจากหน้าสาธารณะ
        except ValueError as e:
            return err(str(e))
    max_sort = g.db.execute(
        "SELECT COALESCE(MAX(sort_order),0) s FROM portfolio_items WHERE user_id=?",
        (g.uid,)).fetchone()["s"]
    cur = g.db.execute(
        "INSERT INTO portfolio_items (user_id, title, description, tags, link, image_url, sort_order)"
        " VALUES (?,?,?,?,?,?,?)",
        (g.uid, title, (b.get("description") or "").strip(), (b.get("tags") or "").strip(),
         link, (b.get("image_url") or "").strip(), max_sort + 1))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM portfolio_items WHERE id=?", (cur.lastrowid,)).fetchone()))


@app.put("/api/portfolio/items/<int:iid>")
@login_required
def update_portfolio(iid):
    b = body()
    row = g.db.execute("SELECT * FROM portfolio_items WHERE id=? AND user_id=?",
                       (iid, g.uid)).fetchone()
    if not row:
        return errm("item_not_found", 404)
    link = (b.get("link") if b.get("link") is not None else row["link"]).strip()
    if link:
        try:
            link = _clean_link_url(link)  # ตรวจซ้ำทุกครั้ง — แถมทำความสะอาดแถวเก่าที่แก้ผ่านหน้าเว็บ
        except ValueError as e:
            return err(str(e))
    g.db.execute(
        "UPDATE portfolio_items SET title=?, description=?, tags=?, link=?, image_url=?"
        " WHERE id=? AND user_id=?",
        ((b.get("title") or row["title"]).strip() or row["title"],
         (b.get("description") if b.get("description") is not None else row["description"]).strip(),
         (b.get("tags") if b.get("tags") is not None else row["tags"]).strip(),
         link,
         (b.get("image_url") if b.get("image_url") is not None else row["image_url"]).strip(),
         iid, g.uid))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM portfolio_items WHERE id=?", (iid,)).fetchone()))


@app.delete("/api/portfolio/items/<int:iid>")
@login_required
def delete_portfolio(iid):
    g.db.execute("DELETE FROM portfolio_items WHERE id=? AND user_id=?", (iid, g.uid))
    g.db.commit()
    return ok()


@app.get("/api/portfolio/skills")
@login_required
def list_skills():
    rows = g.db.execute(
        "SELECT * FROM skills WHERE user_id=? ORDER BY sort_order, id", (g.uid,)).fetchall()
    return ok([row_dict(r) for r in rows])


@app.put("/api/portfolio/skills")
@login_required
def replace_skills():
    b = body()
    skills = b.get("skills")
    if not isinstance(skills, list):
        return errm("skills_invalid")
    clean = []
    for s in skills:
        name = (s.get("name") or "").strip()
        if not name:
            continue
        try:
            level = min(100, max(0, int(float(s.get("level", 50)))))
        except (TypeError, ValueError):
            level = 50
        clean.append((name, level))
    g.db.execute("DELETE FROM skills WHERE user_id=?", (g.uid,))
    g.db.executemany(
        "INSERT INTO skills (user_id, name, level, sort_order) VALUES (?,?,?,?)",
        [(g.uid, n, lv, i) for i, (n, lv) in enumerate(clean)])
    g.db.commit()
    return list_skills()


@app.get("/api/portfolio/about")
@login_required
def get_about():
    return ok({
        "about": g.db.execute(
            "SELECT value FROM settings WHERE user_id=? AND key='portfolio_about'",
            (g.uid,)).fetchone()["value"],
        "profile_name": g.db.execute(
            "SELECT value FROM settings WHERE user_id=? AND key='profile_name'",
            (g.uid,)).fetchone()["value"],
        "profile_title": g.db.execute(
            "SELECT value FROM settings WHERE user_id=? AND key='profile_title'",
            (g.uid,)).fetchone()["value"],
    })


@app.put("/api/portfolio/about")
@login_required
def update_about():
    b = body()
    if "about" in b:
        set_setting(g.db, g.uid, "portfolio_about", str(b.get("about")).strip())
    g.db.commit()
    return get_about()


# ---------- portfolio: ประสบการณ์/การศึกษา + ช่องทางติดต่อ ----------

@app.get("/api/portfolio/experiences")
@login_required
def list_experiences():
    rows = g.db.execute(
        "SELECT * FROM portfolio_experiences WHERE user_id=?"
        " ORDER BY sort_order, id DESC", (g.uid,)).fetchall()
    return ok([row_dict(r) for r in rows])


def _clean_experience(b):
    kind = b.get("kind") or "work"
    if kind not in ("work", "education"):
        raise ValueError("kind")
    title = (b.get("title") or "").strip()
    if not title:
        raise ValueError("title")
    return (kind, title,
            (b.get("place") or "").strip(),
            (b.get("start_year") or "").strip(),
            (b.get("end_year") or "").strip(),
            (b.get("description") or "").strip())


@app.post("/api/portfolio/experiences")
@login_required
def add_experience():
    try:
        kind, title, place, sy, ey, desc = _clean_experience(body())
    except ValueError:
        return errm("item_title_required")
    max_sort = g.db.execute(
        "SELECT COALESCE(MAX(sort_order),0) s FROM portfolio_experiences WHERE user_id=?",
        (g.uid,)).fetchone()["s"]
    cur = g.db.execute(
        "INSERT INTO portfolio_experiences (user_id, kind, title, place, start_year, end_year,"
        " description, sort_order) VALUES (?,?,?,?,?,?,?,?)",
        (g.uid, kind, title, place, sy, ey, desc, max_sort + 1))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM portfolio_experiences WHERE id=?",
                                    (cur.lastrowid,)).fetchone()))


@app.put("/api/portfolio/experiences/<int:xid>")
@login_required
def update_experience(xid):
    row = g.db.execute("SELECT * FROM portfolio_experiences WHERE id=? AND user_id=?",
                       (xid, g.uid)).fetchone()
    if not row:
        return errm("item_not_found", 404)
    b = body()
    try:
        kind, title, place, sy, ey, desc = _clean_experience({
            "kind": b.get("kind") or row["kind"],
            "title": b.get("title") or row["title"],
            "place": b.get("place") if b.get("place") is not None else row["place"],
            "start_year": b.get("start_year") if b.get("start_year") is not None else row["start_year"],
            "end_year": b.get("end_year") if b.get("end_year") is not None else row["end_year"],
            "description": b.get("description") if b.get("description") is not None else row["description"],
        })
    except ValueError:
        return errm("item_title_required")
    g.db.execute(
        "UPDATE portfolio_experiences SET kind=?, title=?, place=?, start_year=?, end_year=?,"
        " description=? WHERE id=? AND user_id=?",
        (kind, title, place, sy, ey, desc, xid, g.uid))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM portfolio_experiences WHERE id=?", (xid,)).fetchone()))


@app.delete("/api/portfolio/experiences/<int:xid>")
@login_required
def delete_experience(xid):
    g.db.execute("DELETE FROM portfolio_experiences WHERE id=? AND user_id=?", (xid, g.uid))
    g.db.commit()
    return ok()


@app.get("/api/portfolio/contacts")
@login_required
def list_contacts():
    rows = g.db.execute(
        "SELECT * FROM portfolio_contacts WHERE user_id=? ORDER BY sort_order, id",
        (g.uid,)).fetchall()
    return ok([row_dict(r) for r in rows])


def _clean_contact(b):
    label = (b.get("label") or "").strip()
    value = (b.get("value") or "").strip()
    if not label or not value:
        raise ValueError("label")
    return label, value, (b.get("link") or "").strip()


@app.post("/api/portfolio/contacts")
@login_required
def add_contact():
    try:
        label, value, link = _clean_contact(body())
    except ValueError:
        return errm("item_title_required")
    if link:
        try:
            link = _clean_link_url(link)  # ลิงก์ติดต่อถูกคลิกจากหน้า portfolio สาธารณะ
        except ValueError as e:
            return err(str(e))
    max_sort = g.db.execute(
        "SELECT COALESCE(MAX(sort_order),0) s FROM portfolio_contacts WHERE user_id=?",
        (g.uid,)).fetchone()["s"]
    cur = g.db.execute(
        "INSERT INTO portfolio_contacts (user_id, label, value, link, sort_order)"
        " VALUES (?,?,?,?,?)", (g.uid, label, value, link, max_sort + 1))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM portfolio_contacts WHERE id=?",
                                    (cur.lastrowid,)).fetchone()))


@app.put("/api/portfolio/contacts/<int:cid>")
@login_required
def update_contact(cid):
    row = g.db.execute("SELECT * FROM portfolio_contacts WHERE id=? AND user_id=?",
                       (cid, g.uid)).fetchone()
    if not row:
        return errm("item_not_found", 404)
    b = body()
    try:
        label, value, link = _clean_contact({
            "label": b.get("label") or row["label"],
            "value": b.get("value") if b.get("value") is not None else row["value"],
            "link": b.get("link") if b.get("link") is not None else row["link"],
        })
    except ValueError:
        return errm("item_title_required")
    if link:
        try:
            link = _clean_link_url(link)  # ตรวจซ้ำทุกครั้ง — ทำความสะอาดแถวเก่าด้วย
        except ValueError as e:
            return err(str(e))
    g.db.execute("UPDATE portfolio_contacts SET label=?, value=?, link=? WHERE id=? AND user_id=?",
                 (label, value, link, cid, g.uid))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM portfolio_contacts WHERE id=?", (cid,)).fetchone()))


@app.delete("/api/portfolio/contacts/<int:cid>")
@login_required
def delete_contact(cid):
    g.db.execute("DELETE FROM portfolio_contacts WHERE id=? AND user_id=?", (cid, g.uid))
    g.db.commit()
    return ok()


# ---------- public portfolio (หน้าสาธารณะสำหรับแชร์ ไม่ต้องล็อกอิน) ----------

def _public_user(username):
    return g.db.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()


def _pf_locked(user):
    """True = พอร์ตโฟลิโอตั้งเป็นส่วนตัว และผู้ขอไม่ใช่เจ้าของ"""
    visibility = read_settings(user["id"]).get("portfolio_visibility", "public")
    return visibility == "private" and session.get("uid") != user["id"]


@app.get("/api/public/portfolio/<username>")
def public_portfolio_info(username):
    user = _public_user(username)
    if not user:
        return errm("user_not_found", 404)
    if _pf_locked(user):
        # หน้าส่วนตัว — คืนเครื่องหมายให้หน้าเว็บแสดงข้อความแทนข้อมูล
        return ok({"private": True, "display_name": user["display_name"]})
    uid = user["id"]
    public_keys = ("avatar", "avatar_image", "profile_name", "profile_title", "theme", "accent",
                   "portfolio_about", "portfolio_visibility")
    settings = read_settings(uid)
    return ok({
        "owner_id": user["id"],
        "display_name": user["display_name"],
        "settings": {k: settings.get(k, "") for k in public_keys},
    })


@app.get("/api/public/portfolio/<username>/items")
def public_portfolio_items(username):
    user = _public_user(username)
    if not user:
        return errm("user_not_found", 404)
    if _pf_locked(user):
        return errm("portfolio_private", 403)
    rows = g.db.execute(
        "SELECT title, description, tags, link, image_url FROM portfolio_items"
        " WHERE user_id=? ORDER BY sort_order, id", (user["id"],)).fetchall()
    return ok([row_dict(r) for r in rows])


@app.get("/api/public/portfolio/<username>/skills")
def public_portfolio_skills(username):
    user = _public_user(username)
    if not user:
        return errm("user_not_found", 404)
    if _pf_locked(user):
        return errm("portfolio_private", 403)
    rows = g.db.execute(
        "SELECT name, level FROM skills WHERE user_id=? ORDER BY sort_order, id",
        (user["id"],)).fetchall()
    return ok([row_dict(r) for r in rows])


@app.get("/api/public/portfolio/<username>/experiences")
def public_portfolio_experiences(username):
    user = _public_user(username)
    if not user:
        return errm("user_not_found", 404)
    if _pf_locked(user):
        return errm("portfolio_private", 403)
    rows = g.db.execute(
        "SELECT kind, title, place, start_year, end_year, description FROM portfolio_experiences"
        " WHERE user_id=? ORDER BY sort_order, id DESC", (user["id"],)).fetchall()
    return ok([row_dict(r) for r in rows])


@app.get("/api/public/portfolio/<username>/contacts")
def public_portfolio_contacts(username):
    user = _public_user(username)
    if not user:
        return errm("user_not_found", 404)
    if _pf_locked(user):
        return errm("portfolio_private", 403)
    rows = g.db.execute(
        "SELECT label, value, link FROM portfolio_contacts WHERE user_id=? ORDER BY sort_order, id",
        (user["id"],)).fetchall()
    return ok([row_dict(r) for r in rows])


# ---------- community: เพื่อน / แชท / กลุ่ม / งานกลุ่ม ----------

TASK_STAGES = ("created", "in_progress", "done", "testing", "final")

USER_CARD_SQL = (
    "SELECT u.id, u.username, u.display_name,"
    " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar'),'🙂') avatar,"
    " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar_image'),'') avatar_image FROM users u"
)


def _is_friend(uid, other):
    return g.db.execute(
        "SELECT 1 FROM friendships WHERE status='accepted' AND"
        " ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))",
        (uid, other, other, uid)).fetchone() is not None


def _is_blocked_either(a, b):
    """True = มีคนใดคนหนึ่งบัญชีดำอีกฝ่ายไว้ (ห้ามส่งคำขอเพื่อน/แชท DM)"""
    return g.db.execute(
        "SELECT 1 FROM user_blocks WHERE"
        " (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)",
        (a, b, b, a)).fetchone() is not None


def _group_and_member(gid, uid):
    """คืน (แถวกลุ่ม, แถวสมาชิกของ uid) หรือ (None, None) ถ้าไม่มีสิทธิ์"""
    grp = g.db.execute("SELECT * FROM groups WHERE id=?", (gid,)).fetchone()
    if not grp:
        return None, None
    mem = g.db.execute("SELECT * FROM group_members WHERE group_id=? AND user_id=?",
                       (gid, uid)).fetchone()
    return grp, mem


# ----- เพื่อน -----

@app.get("/api/friends")
@login_required
def friends_list():
    uid = g.uid
    friends = [row_dict(r) for r in g.db.execute(
        f"{USER_CARD_SQL} WHERE u.id IN ("
        "  SELECT CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END"
        "  FROM friendships f WHERE f.status='accepted'"
        "  AND (f.requester_id=? OR f.addressee_id=?)) ORDER BY u.display_name",
        (uid, uid, uid)).fetchall()]
    incoming = [row_dict(r) for r in g.db.execute(
        "SELECT f.id AS request_id, u.id, u.username, u.display_name,"
        " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar'),'🙂') avatar,"
        " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar_image'),'') avatar_image"
        " FROM friendships f JOIN users u ON u.id=f.requester_id"
        " WHERE f.status='pending' AND f.addressee_id=? ORDER BY f.created_at",
        (uid,)).fetchall()]
    outgoing = [row_dict(r) for r in g.db.execute(
        "SELECT f.id AS request_id, u.id, u.username, u.display_name,"
        " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar'),'🙂') avatar,"
        " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar_image'),'') avatar_image"
        " FROM friendships f JOIN users u ON u.id=f.addressee_id"
        " WHERE f.status='pending' AND f.requester_id=? ORDER BY f.created_at",
        (uid,)).fetchall()]
    return ok({"friends": friends, "incoming": incoming, "outgoing": outgoing})


@app.post("/api/friends/request")
@login_required
def friends_request():
    # รองรับทั้งชื่อผู้ใช้และอีเมล (มี "@" = หาด้วยอีเมล)
    target = _resolve_user(body().get("username"))
    if not target:
        return errm("user_not_found", 404)
    if target["id"] == g.uid:
        return errm("friend_self")
    if _is_blocked_either(g.uid, target["id"]):
        return errm("friend_blocked")
    if _is_friend(g.uid, target["id"]):
        return errm("friend_already")

    reverse = g.db.execute(
        "SELECT * FROM friendships WHERE requester_id=? AND addressee_id=? AND status='pending'",
        (target["id"], g.uid)).fetchone()
    if reverse:  # อีกฝ่ายขอไว้ก่อน → ยอมรับทันที
        g.db.execute("UPDATE friendships SET status='accepted' WHERE id=?", (reverse["id"],))
        g.db.commit()
        return ok({"status": "accepted"})
    mine = g.db.execute(
        "SELECT 1 FROM friendships WHERE requester_id=? AND addressee_id=? AND status='pending'",
        (g.uid, target["id"])).fetchone()
    if mine:
        return errm("friend_request_sent")
    g.db.execute(
        "INSERT INTO friendships (requester_id, addressee_id) VALUES (?,?)",
        (g.uid, target["id"]))
    g.db.commit()
    return ok({"status": "pending"})


@app.post("/api/friends/<int:rid>/accept")
@login_required
def friends_accept(rid):
    row = g.db.execute("SELECT * FROM friendships WHERE id=? AND addressee_id=? AND status='pending'",
                       (rid, g.uid)).fetchone()
    if not row:
        return errm("friend_request_not_found", 404)
    g.db.execute("UPDATE friendships SET status='accepted' WHERE id=?", (rid,))
    g.db.commit()
    return ok()


@app.post("/api/friends/<int:rid>/decline")
@login_required
def friends_decline(rid):
    row = g.db.execute(
        "SELECT * FROM friendships WHERE id=? AND status='pending' AND"
        " (addressee_id=? OR requester_id=?)", (rid, g.uid, g.uid)).fetchone()
    if not row:
        return errm("friend_request_not_found", 404)
    g.db.execute("DELETE FROM friendships WHERE id=?", (rid,))
    g.db.commit()
    return ok()


@app.delete("/api/friends/<int:fuid>")
@login_required
def friends_remove(fuid):
    g.db.execute(
        "DELETE FROM friendships WHERE status='accepted' AND"
        " ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))",
        (g.uid, fuid, fuid, g.uid))
    g.db.commit()
    return ok()


# ----- บัญชีดำ (block) -----

@app.get("/api/blocks")
@login_required
def blocks_list():
    rows = g.db.execute(
        f"{USER_CARD_SQL} WHERE u.id IN (SELECT blocked_id FROM user_blocks WHERE blocker_id=?)"
        " ORDER BY u.display_name", (g.uid,)).fetchall()
    return ok([row_dict(r) for r in rows])


def _block_user_by_id(uid):
    """บัญชีดำ: ตัดเพื่อน/คำขอค้างระหว่างสองคน และห้ามติดต่อ (คำขอเพื่อน/แชท DM) อีก"""
    g.db.execute("INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id) VALUES (?,?)",
                 (g.uid, uid))
    # ตัดความสัมพันธ์: เลิกเพื่อน + ลบคำขอค้างทั้งสองทาง (ประวัติแชทคงอยู่แต่เข้าถึงไม่ได้)
    g.db.execute(
        "DELETE FROM friendships WHERE"
        " (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)",
        (g.uid, uid, uid, g.uid))


def _resolve_user(identifier):
    """หา user จากชื่อผู้ใช้หรืออีเมล (มี "@" = อีเมล)"""
    identifier = (identifier or "").strip().lower()
    if "@" in identifier:
        return g.db.execute("SELECT * FROM users WHERE email=?", (identifier,)).fetchone()
    return g.db.execute("SELECT * FROM users WHERE username=?", (identifier,)).fetchone()


@app.post("/api/blocks")
@login_required
def add_block_by_identifier():
    """บัญชีดำล่วงหน้าด้วยชื่อผู้ใช้หรืออีเมล (จากหน้าจัดการบัญชีดำในหน้าตั้งค่า)"""
    target = _resolve_user(body().get("identifier"))
    if not target:
        return errm("user_not_found", 404)
    if target["id"] == g.uid:
        return errm("block_self")
    _block_user_by_id(target["id"])
    g.db.commit()
    return ok({"id": target["id"], "username": target["username"],
               "display_name": target["display_name"]})


@app.post("/api/blocks/<int:uid>")
@login_required
def block_user(uid):
    target = g.db.execute("SELECT id FROM users WHERE id=?", (uid,)).fetchone()
    if not target:
        return errm("user_not_found", 404)
    if uid == g.uid:
        return errm("block_self")
    _block_user_by_id(uid)
    g.db.commit()
    return ok()


@app.delete("/api/blocks/<int:uid>")
@login_required
def unblock_user(uid):
    g.db.execute("DELETE FROM user_blocks WHERE blocker_id=? AND blocked_id=?", (g.uid, uid))
    g.db.commit()
    return ok()


# ----- แชท (DM ระหว่างเพื่อน + แชทกลุ่ม) -----

def _chat_access(kind, ref_id):
    """ตรวจสิทธิ์เข้าถึงห้องแชท — คืน True/False"""
    if kind == "dm":
        return _is_friend(g.uid, ref_id) and not _is_blocked_either(g.uid, ref_id)
    if kind == "group":
        _, mem = _group_and_member(ref_id, g.uid)
        return mem is not None
    return False


def _mark_chat_read(kind, ref_id):
    """บันทึกว่าผู้เรียกอ่านถึงข้อความล่าสุดของห้องนี้แล้ว (ใช้ทำ mark ✓✓ อ่านแล้ว)"""
    if kind == "dm":
        row = g.db.execute(
            "SELECT COALESCE(MAX(id),0) m FROM chat_messages WHERE kind='dm'"
            " AND ((sender_id=? AND ref_id=?) OR (sender_id=? AND ref_id=?))",
            (g.uid, ref_id, ref_id, g.uid)).fetchone()
    else:
        row = g.db.execute(
            "SELECT COALESCE(MAX(id),0) m FROM chat_messages WHERE kind='group' AND ref_id=?",
            (ref_id,)).fetchone()
    if not row["m"]:
        return
    g.db.execute(
        "INSERT INTO chat_last_read (user_id, kind, ref_id, last_read_id, updated_at)"
        " VALUES (?,?,?,?,datetime('now','localtime'))"
        " ON CONFLICT(user_id, kind, ref_id) DO UPDATE SET"
        " last_read_id=MAX(last_read_id, excluded.last_read_id),"
        " updated_at=excluded.updated_at",
        (g.uid, kind, ref_id, row["m"]))


def _chat_read_upto(kind, ref_id):
    """คืน id ข้อความสูงสุดที่ "อีกฝ่ายทุกคน" อ่านถึงแล้ว
    (DM = คู่แชท / กลุ่ม = สมาชิกคนที่อ่านช้าสุด — ข้อความเราที่ id ≤ ค่านี้คือ ✓✓ อ่านแล้ว)"""
    if kind == "dm":
        row = g.db.execute(
            "SELECT last_read_id FROM chat_last_read WHERE user_id=? AND kind='dm' AND ref_id=?",
            (ref_id, g.uid)).fetchone()
        return row["last_read_id"] if row else 0
    latest = g.db.execute(
        "SELECT COALESCE(MAX(id),0) m FROM chat_messages WHERE kind='group' AND ref_id=?",
        (ref_id,)).fetchone()["m"]
    rows = g.db.execute(
        "SELECT lr.last_read_id FROM group_members gm"
        " LEFT JOIN chat_last_read lr ON lr.user_id=gm.user_id AND lr.kind='group' AND lr.ref_id=?"
        " WHERE gm.group_id=? AND gm.user_id != ?", (ref_id, ref_id, g.uid)).fetchall()
    if not rows:
        return latest  # ไม่มีสมาชิกอื่น — ถือว่าอ่านหมด
    return min((r["last_read_id"] or 0) for r in rows)


@app.get("/api/chat/<kind>/<int:ref_id>")
@login_required
def chat_messages(kind, ref_id):
    if kind not in ("dm", "group") or not _chat_access(kind, ref_id):
        return errm("chat_no_access", 403)
    try:
        after = max(0, int(request.args.get("after") or 0))
    except ValueError:
        after = 0
    base_sql = (
        "SELECT m.*, u.username AS sender_username, u.display_name AS sender_name,"
        " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar'),'🙂') AS sender_avatar,"
        " COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar_image'),'') AS sender_avatar_image"
        " FROM chat_messages m JOIN users u ON u.id=m.sender_id WHERE")
    if kind == "dm":
        rows = g.db.execute(
            base_sql + " m.kind='dm'"
            " AND ((m.sender_id=? AND m.ref_id=?) OR (m.sender_id=? AND m.ref_id=?))"
            " AND m.id>? ORDER BY m.id LIMIT 200",
            (g.uid, ref_id, ref_id, g.uid, after)).fetchall()
    else:
        rows = g.db.execute(
            base_sql + " m.kind='group' AND m.ref_id=? AND m.id>? ORDER BY m.id LIMIT 200",
            (ref_id, after)).fetchall()
    # การเปิดดูห้อง = การอ่าน (mark read ให้ผู้เรียกอัตโนมัติ)
    _mark_chat_read(kind, ref_id)
    g.db.commit()
    return ok({"messages": [row_dict(r) for r in rows],
               "read_upto": _chat_read_upto(kind, ref_id)})


@app.get("/api/chat/unread")
@login_required
def chat_unread_counts():
    """นับข้อความที่ยังไม่ได้อ่านของทุกห้องแชท (ห้องที่ไม่เคยเปิด = นับทุกข้อความที่เข้ามา)"""
    my_reads = {(r["kind"], r["ref_id"]): r["last_read_id"] for r in g.db.execute(
        "SELECT kind, ref_id, last_read_id FROM chat_last_read WHERE user_id=?",
        (g.uid,)).fetchall()}
    dm = {}
    for f in g.db.execute(
        "SELECT CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END fid"
        " FROM friendships f WHERE f.status='accepted' AND (f.requester_id=? OR f.addressee_id=?)",
        (g.uid, g.uid, g.uid)).fetchall():
        fid = f["fid"]
        lr = my_reads.get(("dm", fid), 0)
        dm[fid] = g.db.execute(
            "SELECT COUNT(*) c FROM chat_messages WHERE kind='dm'"
            " AND ((sender_id=? AND ref_id=?) OR (sender_id=? AND ref_id=?))"
            " AND id>? AND sender_id != ?",
            (g.uid, fid, fid, g.uid, lr, g.uid)).fetchone()["c"]
    group = {}
    for grp in g.db.execute(
        "SELECT g.id gid FROM groups g JOIN group_members gm ON gm.group_id=g.id AND gm.user_id=?",
        (g.uid,)).fetchall():
        gid = grp["gid"]
        lr = my_reads.get(("group", gid), 0)
        group[gid] = g.db.execute(
            "SELECT COUNT(*) c FROM chat_messages WHERE kind='group' AND ref_id=?"
            " AND id>? AND sender_id != ?", (gid, lr, g.uid)).fetchone()["c"]
    return ok({"dm": dm, "group": group})


@app.post("/api/chat/<kind>/<int:ref_id>")
@login_required
def chat_send(kind, ref_id):
    if kind not in ("dm", "group") or not _chat_access(kind, ref_id):
        return errm("chat_no_access", 403)
    text = (body().get("body") or "").strip()
    if not text:
        return errm("chat_empty")
    if len(text) > 2000:
        return errm("chat_too_long")
    cur = g.db.execute(
        "INSERT INTO chat_messages (sender_id, kind, ref_id, body) VALUES (?,?,?,?)",
        (g.uid, kind, ref_id, text))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM chat_messages WHERE id=?",
                                    (cur.lastrowid,)).fetchone()))


# ----- กลุ่ม -----

@app.get("/api/groups")
@login_required
def groups_list():
    rows = g.db.execute(
        "SELECT g.*, gm.role,"
        " (SELECT COUNT(*) FROM group_members WHERE group_id=g.id) member_count"
        " FROM groups g JOIN group_members gm ON gm.group_id=g.id AND gm.user_id=?"
        " ORDER BY g.created_at DESC", (g.uid,)).fetchall()
    return ok([row_dict(r) for r in rows])


@app.post("/api/groups")
@login_required
def groups_create():
    b = body()
    name = (b.get("name") or "").strip()[:60]
    if not name:
        return errm("group_name_required")
    cur = g.db.execute(
        "INSERT INTO groups (name, description, owner_id, join_code) VALUES (?,?,?,?)",
        (name, (b.get("description") or "").strip(), g.uid, secrets.token_hex(3).upper()))
    g.db.execute("INSERT INTO group_members (group_id, user_id, role) VALUES (?,?,'owner')",
                 (cur.lastrowid, g.uid))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM groups WHERE id=?", (cur.lastrowid,)).fetchone()))


@app.post("/api/groups/join")
@login_required
def groups_join():
    code = (body().get("code") or "").strip().upper()
    grp = g.db.execute("SELECT * FROM groups WHERE join_code=?", (code,)).fetchone()
    if not grp:
        return errm("group_not_found", 404)
    g.db.execute("INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?,?)",
                 (grp["id"], g.uid))
    g.db.commit()
    return ok(row_dict(grp))


@app.get("/api/groups/<int:gid>")
@login_required
def group_detail(gid):
    grp, mem = _group_and_member(gid, g.uid)
    if not grp or not mem:
        return errm("group_not_found", 404)
    members = [row_dict(r) for r in g.db.execute(
        f"SELECT gm.role, gm.user_id, u.username, u.display_name,"
        f" COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar'),'🙂') avatar,"
        f" COALESCE((SELECT value FROM settings WHERE user_id=u.id AND key='avatar_image'),'') avatar_image"
        f" FROM group_members gm JOIN users u ON u.id=gm.user_id"
        f" WHERE gm.group_id=? ORDER BY CASE gm.role WHEN 'owner' THEN 0 ELSE 1 END, u.display_name",
        (gid,)).fetchall()]
    grp_d = row_dict(grp)
    return ok({
        "group": {**grp_d, "join_code": grp["join_code"] if mem["role"] == "owner" else ""},
        "is_owner": mem["role"] == "owner",
        "members": members,
    })


@app.delete("/api/groups/<int:gid>")
@login_required
def groups_delete(gid):
    grp, mem = _group_and_member(gid, g.uid)
    if not grp or not mem:
        return errm("group_not_found", 404)
    if mem["role"] != "owner":
        return errm("group_owner_only", 403)
    _delete_upload_files(
        r["stored_name"] for r in g.db.execute(
            "SELECT a.stored_name FROM task_attachments a"
            " JOIN group_tasks t ON t.id=a.group_task_id WHERE t.group_id=?", (gid,)).fetchall())
    g.db.execute("DELETE FROM group_tasks WHERE group_id=?", (gid,))
    g.db.execute("DELETE FROM chat_messages WHERE kind='group' AND ref_id=?", (gid,))
    g.db.execute("DELETE FROM chat_last_read WHERE kind='group' AND ref_id=?", (gid,))
    g.db.execute("DELETE FROM group_members WHERE group_id=?", (gid,))
    g.db.execute("DELETE FROM groups WHERE id=?", (gid,))
    g.db.commit()
    return ok()


@app.post("/api/groups/<int:gid>/leave")
@login_required
def groups_leave(gid):
    grp, mem = _group_and_member(gid, g.uid)
    if not grp or not mem:
        return errm("group_not_found", 404)
    if mem["role"] == "owner":
        return errm("group_owner_leave")
    g.db.execute("DELETE FROM group_members WHERE group_id=? AND user_id=?", (gid, g.uid))
    g.db.commit()
    return ok()


@app.delete("/api/groups/<int:gid>/members/<int:muid>")
@login_required
def groups_kick(gid, muid):
    grp, mem = _group_and_member(gid, g.uid)
    if not grp or not mem or mem["role"] != "owner":
        return errm("group_owner_only", 403)
    if muid == g.uid:
        return errm("group_kick_self")
    g.db.execute("DELETE FROM group_members WHERE group_id=? AND user_id=?", (gid, muid))
    g.db.commit()
    return ok()


# ----- งานกลุ่ม (5 สถานะ: สร้าง→กำลังทำ→เสร็จแล้ว→ทดสอบ→เสร็จสิ้น) -----

@app.get("/api/groups/<int:gid>/tasks")
@login_required
def group_tasks_list(gid):
    _, mem = _group_and_member(gid, g.uid)
    if not mem:
        return errm("group_not_found", 404)
    rows = g.db.execute(
        f"SELECT t.*, ua.display_name AS assignee_name, ua.avatar AS assignee_avatar,"
        f" uc.display_name AS created_by_name, uc.avatar AS created_by_avatar,"
        f" uu.display_name AS updated_by_name, uu.avatar AS updated_by_avatar"
        f" FROM group_tasks t"
        f" LEFT JOIN ({USER_NAME_SQL}) ua ON ua.id=t.assignee_id"
        f" JOIN ({USER_NAME_SQL}) uc ON uc.id=t.created_by"
        f" LEFT JOIN ({USER_NAME_SQL}) uu ON uu.id=t.updated_by"
        f" WHERE t.group_id=? ORDER BY t.id", (gid,)).fetchall()
    task_ids = [r["id"] for r in rows]
    attaches = {}
    if task_ids:
        marks = ",".join("?" * len(task_ids))
        attaches = _attachments_by_task(f"a.group_task_id IN ({marks})", tuple(task_ids))
    return ok([{**row_dict(r), "attachments": attaches.get(r["id"], [])} for r in rows])


@app.post("/api/groups/<int:gid>/tasks")
@login_required
def group_tasks_create(gid):
    _, mem = _group_and_member(gid, g.uid)
    if not mem:
        return errm("group_not_found", 404)
    b = body()
    title = (b.get("title") or "").strip()
    if not title:
        return errm("task_title_required")
    assignee = b.get("assignee_id")
    if assignee:
        if not g.db.execute("SELECT 1 FROM group_members WHERE group_id=? AND user_id=?",
                            (gid, assignee)).fetchone():
            return errm("group_member_not_found", 404)
    due = (b.get("due_date") or "").strip()
    if due and not DATE_RE.match(due):
        return errm("due_invalid")
    cur = g.db.execute(
        "INSERT INTO group_tasks (group_id, title, description, assignee_id, due_date, created_by)"
        " VALUES (?,?,?,?,?,?)",
        (gid, title, (b.get("description") or "").strip(),
         assignee if assignee else None, due, g.uid))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM group_tasks WHERE id=?", (cur.lastrowid,)).fetchone()))


@app.put("/api/group-tasks/<int:tid>")
@login_required
def group_task_update(tid):
    row = g.db.execute("SELECT * FROM group_tasks WHERE id=?", (tid,)).fetchone()
    if not row:
        return errm("task_not_found", 404)
    _, mem = _group_and_member(row["group_id"], g.uid)
    if not mem:
        return errm("group_not_found", 404)
    b = body()
    status = b.get("status") or row["status"]
    if status not in TASK_STAGES:
        return errm("status_invalid")
    assignee = b.get("assignee_id") if b.get("assignee_id") is not None else row["assignee_id"]
    if assignee and not g.db.execute(
            "SELECT 1 FROM group_members WHERE group_id=? AND user_id=?",
            (row["group_id"], assignee)).fetchone():
        return errm("group_member_not_found", 404)
    due = (b.get("due_date") if b.get("due_date") is not None else row["due_date"]) or ""
    if due and not DATE_RE.match(due):
        return errm("due_invalid")
    g.db.execute(
        "UPDATE group_tasks SET title=?, description=?, assignee_id=?, status=?, due_date=?,"
        " updated_by=?, updated_at=datetime('now','localtime') WHERE id=?",
        ((b.get("title") or row["title"]).strip() or row["title"],
         (b.get("description") if b.get("description") is not None else row["description"]).strip(),
         assignee if assignee else None,
         status, due, g.uid, tid))
    g.db.commit()
    return ok(row_dict(g.db.execute("SELECT * FROM group_tasks WHERE id=?", (tid,)).fetchone()))


@app.delete("/api/group-tasks/<int:tid>")
@login_required
def group_task_delete(tid):
    row = g.db.execute("SELECT * FROM group_tasks WHERE id=?", (tid,)).fetchone()
    if not row:
        return errm("task_not_found", 404)
    _, mem = _group_and_member(row["group_id"], g.uid)
    if not mem:
        return errm("group_not_found", 404)
    _delete_upload_files(
        r["stored_name"] for r in g.db.execute(
            "SELECT stored_name FROM task_attachments WHERE group_task_id=?", (tid,)).fetchall())
    g.db.execute("DELETE FROM group_tasks WHERE id=?", (tid,))
    g.db.commit()
    return ok()


# ---------- external data ----------

@app.get("/api/weather")
def api_weather():
    city = request.args.get("city") or ""
    return ok(weather.get_weather(city))


@app.get("/api/news")
def api_news():
    interests = ""
    uid = session.get("uid")
    if uid:
        try:
            row = g.db.execute(
                "SELECT value FROM settings WHERE user_id=? AND key='interests'",
                (uid,)).fetchone()
            interests = row["value"] if row else ""
        except Exception:
            pass
    if request.args.get("interests") is not None:
        interests = request.args.get("interests")
    return ok(news.get_news(interests, lang=get_lang()))


@app.get("/api/market")
def api_market():
    return ok(market.get_market())


@app.errorhandler(404)
def not_found(_):
    return errm("not_found", 404)


# ---------- init ----------

def ensure_demo_account():
    """ฐานข้อมูลว่าง → สร้างบัญชีทดสอบให้อัตโนมัติ (ปิดได้ด้วย DEMO_ACCOUNT=false ใน .env)"""
    if os.environ.get("DEMO_ACCOUNT", "true").strip().lower() in ("false", "0", "no"):
        return
    db = get_db()
    try:
        if db.execute("SELECT COUNT(*) c FROM users").fetchone()["c"] > 0:
            return  # มีสมาชิกอยู่แล้ว ไม่แตะต้อง
        cur = db.execute(
            "INSERT INTO users (username, email, password_hash, display_name) VALUES (?,?,?,?)",
            ("demo", "demo@example.com", generate_password_hash("demo123"), "ผู้ใช้ทดสอบ"))
        demo_uid = cur.lastrowid
        seed_user_data(db, demo_uid, "ผู้ใช้ทดสอบ")
        seed_social_data(db, demo_uid)
        db.commit()
        print("  👤 บัญชีทดสอบ: ชื่อผู้ใช้ demo หรืออีเมล demo@example.com / รหัสผ่าน demo123"
              "  (ปิดการสร้างได้ด้วย DEMO_ACCOUNT=false ใน .env)")
    finally:
        db.close()


init_db()
ensure_demo_account()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    # HOST=0.0.0.0 เพื่อให้มือถือใน WiFi เดียวกันเข้าถึงได้ (แอป PWA / Capacitor)
    # ปิดการเข้าถึงจากภายนอกได้ด้วย HOST=127.0.0.1 ใน .env
    host = os.environ.get("HOST", "0.0.0.0")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    print(f"\n  LifeHub กำลังรันที่ http://{host}:{port}")
    if host == "0.0.0.0":
        print("  มือถือใน WiFi เดียวกันเข้าได้ที่ http://<IP-ของเครื่องนี้>:%d\n" % port)
    app.run(host=host, port=port, debug=False)
