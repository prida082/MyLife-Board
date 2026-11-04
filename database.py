"""LifeHub — จัดการฐานข้อมูล SQLite แบบหลายผู้ใช้ (สคีมา + ข้อมูลตัวอย่างต่อผู้ใช้)"""
import secrets
import sqlite3
from datetime import date, timedelta
from pathlib import Path

DB_PATH = Path(__file__).parent / "data" / "lifehub.db"
UPLOAD_DIR = Path(__file__).parent / "data" / "uploads"

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT UNIQUE NOT NULL,
    email         TEXT,
    password_hash TEXT NOT NULL,
    display_name  TEXT DEFAULT '',
    created_at    TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS transactions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    type        TEXT NOT NULL CHECK(type IN ('income', 'expense')),
    category    TEXT NOT NULL,
    amount      REAL NOT NULL CHECK(amount >= 0),
    note        TEXT DEFAULT '',
    date        TEXT NOT NULL,               -- YYYY-MM-DD
    created_at  TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS events (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id        INTEGER NOT NULL,
    title          TEXT NOT NULL,
    date           TEXT NOT NULL,            -- YYYY-MM-DD
    start_time     TEXT DEFAULT '',          -- HH:MM
    end_time       TEXT DEFAULT '',          -- HH:MM
    location       TEXT DEFAULT '',
    category       TEXT DEFAULT 'general',   -- class / work / personal
    remind_minutes INTEGER DEFAULT 15,
    created_at     TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS tasks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL,
    title      TEXT NOT NULL,
    priority   TEXT DEFAULT 'medium' CHECK(priority IN ('high', 'medium', 'low')),
    done       INTEGER DEFAULT 0,
    due_date   TEXT DEFAULT '',              -- YYYY-MM-DD (ว่าง = ไม่กำหนด)
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS settings (
    user_id INTEGER NOT NULL,
    key     TEXT NOT NULL,
    value   TEXT NOT NULL,
    PRIMARY KEY (user_id, key)
);

CREATE TABLE IF NOT EXISTS portfolio_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    title       TEXT NOT NULL,
    description TEXT DEFAULT '',
    tags        TEXT DEFAULT '',             -- คั่นด้วยจุลภาค
    link        TEXT DEFAULT '',
    image_url   TEXT DEFAULT '',
    sort_order  INTEGER DEFAULT 0,
    created_at  TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS skills (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL,
    name       TEXT NOT NULL,
    level      INTEGER DEFAULT 50 CHECK(level BETWEEN 0 AND 100),
    sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS dashboard_links (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL,
    name       TEXT NOT NULL,
    url        TEXT NOT NULL,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_dlinks ON dashboard_links(user_id, sort_order);

-- layout วิดเจ็ตบนหน้าแดชบอร์ด (เพิ่ม/ลบ/ปรับขนาด/จัดเรียงการ์ดได้ต่อผู้ใช้)
-- fixed types ผูกซ้ำไม่ได้ / 'custom' = โน้ตที่ผู้ใช้สร้างเอง (ทำได้หลายใบ)
CREATE TABLE IF NOT EXISTS dashboard_widgets (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL,
    widget_key   TEXT NOT NULL CHECK(widget_key IN ('weather','market','news','upcoming','tasks','links','custom','feed')),
    size         TEXT NOT NULL DEFAULT 'm' CHECK(size IN ('s','m','l')),
    sort_order   INTEGER NOT NULL DEFAULT 0,
    custom_title TEXT NOT NULL DEFAULT '',
    custom_body  TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_dwidgets_ukey
    ON dashboard_widgets(user_id, widget_key) WHERE widget_key NOT IN ('custom','feed');

CREATE TABLE IF NOT EXISTS portfolio_experiences (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    kind        TEXT DEFAULT 'work' CHECK(kind IN ('work', 'education')),
    title       TEXT NOT NULL,
    place       TEXT DEFAULT '',
    start_year  TEXT DEFAULT '',
    end_year    TEXT DEFAULT '',
    description TEXT DEFAULT '',
    sort_order  INTEGER DEFAULT 0,
    created_at  TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS portfolio_contacts (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    label   TEXT NOT NULL,
    value   TEXT NOT NULL,
    link    TEXT DEFAULT '',
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
);

-- ===== ชุมชน: เพื่อน / แชท / กลุ่ม / งานกลุ่ม =====

CREATE TABLE IF NOT EXISTS friendships (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    requester_id INTEGER NOT NULL,
    addressee_id INTEGER NOT NULL,
    status       TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'accepted')),
    created_at   TEXT DEFAULT (datetime('now', 'localtime')),
    UNIQUE(requester_id, addressee_id)
);

-- บัญชีดำ: บล็อกแล้วตัดเพื่อน/คำขอ และห้ามส่งคำขอ/แชท DM หากัน (สองทาง)
CREATE TABLE IF NOT EXISTS user_blocks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    blocker_id INTEGER NOT NULL,
    blocked_id INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now', 'localtime')),
    UNIQUE(blocker_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id  INTEGER NOT NULL,
    kind       TEXT NOT NULL CHECK(kind IN ('dm', 'group')),
    ref_id     INTEGER NOT NULL,   -- dm: user id คู่แชท / group: group id
    body       TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_chat ON chat_messages(kind, ref_id, id);

-- ตำแหน่งอ่านล่าสุดของแต่ละคนต่อหน้าแชท (ใช้ทำ mark ✓✓ อ่านแล้ว + badge ยังไม่อ่าน)
CREATE TABLE IF NOT EXISTS chat_last_read (
    user_id      INTEGER NOT NULL,
    kind         TEXT NOT NULL CHECK(kind IN ('dm','group')),
    ref_id       INTEGER NOT NULL,
    last_read_id INTEGER NOT NULL DEFAULT 0,
    updated_at   TEXT DEFAULT (datetime('now', 'localtime')),
    PRIMARY KEY (user_id, kind, ref_id)
);

CREATE TABLE IF NOT EXISTS groups (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT DEFAULT '',
    owner_id    INTEGER NOT NULL,
    join_code   TEXT UNIQUE NOT NULL,
    created_at  TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS group_members (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id  INTEGER NOT NULL,
    user_id   INTEGER NOT NULL,
    role      TEXT DEFAULT 'member' CHECK(role IN ('owner', 'member')),
    joined_at TEXT DEFAULT (datetime('now', 'localtime')),
    UNIQUE(group_id, user_id)
);

CREATE TABLE IF NOT EXISTS group_tasks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id    INTEGER NOT NULL,
    title       TEXT NOT NULL,
    description TEXT DEFAULT '',
    assignee_id INTEGER,
    status      TEXT DEFAULT 'created'
                CHECK(status IN ('created', 'in_progress', 'done', 'testing', 'final')),
    due_date    TEXT DEFAULT '',
    created_by  INTEGER NOT NULL,
    created_at  TEXT DEFAULT (datetime('now', 'localtime')),
    updated_at  TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_gtasks ON group_tasks(group_id, status);

-- ===== ไฟล์แนบของงาน (งานส่วนตัว / งานกลุ่ม — อ้างถึงตารางใดตารางหนึ่งเท่านั้น) =====

CREATE TABLE IF NOT EXISTS task_attachments (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id       INTEGER REFERENCES tasks(id) ON DELETE CASCADE,          -- งานส่วนตัว
    group_task_id INTEGER REFERENCES group_tasks(id) ON DELETE CASCADE,    -- งานกลุ่ม
    user_id       INTEGER NOT NULL,          -- ผู้อัปโหลด
    stored_name   TEXT NOT NULL UNIQUE,      -- ชื่อไฟล์บนดิสก์ (สุ่ม กัน path traversal)
    original_name TEXT NOT NULL,             -- ชื่อไฟล์ตอนอัปโหลด
    mime_type     TEXT DEFAULT '',
    size          INTEGER DEFAULT 0,
    created_at    TEXT DEFAULT (datetime('now', 'localtime')),
    CHECK ((task_id IS NULL) <> (group_task_id IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_attach_task ON task_attachments(task_id, group_task_id);

CREATE INDEX IF NOT EXISTS idx_tx_user     ON transactions(user_id, date);
CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, date);
CREATE INDEX IF NOT EXISTS idx_tasks_user  ON tasks(user_id, done);
"""

# ค่าตั้งต้นของทุกผู้ใช้ใหม่ (profile_name จะถูกแทนด้วยชื่อที่สมัคร)
DEFAULT_SETTINGS = {
    "profile_name": "{name}",
    "profile_title": "นักพัฒนา / นักเรียน / นักทำงาน",
    "profile_bio": "ยินดีต้อนรับสู่ LifeHub — ศูนย์รวมชีวิตประจำวันของฉัน",
    "avatar": "🙂",
    "city": "Bangkok",
    "currency": "THB",
    "theme": "light",          # light / dark
    "accent": "indigo",
    "interests": "เทคโนโลยี, การเงิน, การศึกษา",
    "portfolio_about": "สวัสดีครับ/ค่ะ! นี่คือพอร์ตโฟลิโอของฉัน สร้างด้วย LifeHub",
    "portfolio_visibility": "public",   # public = ทุกคนที่มีลิงก์ / private = ส่วนตัว
}

EXPENSE_CATEGORIES = ["อาหาร", "เดินทาง", "ของใช้", "บันเทิง", "การศึกษา", "ค่าบิล", "อื่นๆ"]
INCOME_CATEGORIES = ["เงินเดือน", "ของขวัญ", "งานเสริม", "อื่นๆ"]

DATA_TABLES = ["transactions", "events", "tasks", "portfolio_items", "skills",
               "dashboard_links", "dashboard_widgets", "settings"]

# layout วิดเจ็ตเริ่มต้นของหน้าแดชบอร์ด (key, ขนาด s/m/l, ลำดับ)
DEFAULT_DASH_WIDGETS = [
    ("weather", "m", 0), ("market", "s", 1), ("news", "m", 2),
    ("upcoming", "s", 3), ("tasks", "s", 4), ("links", "l", 5),
]


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def get_setting(db: sqlite3.Connection, uid: int, key: str, default: str = "") -> str:
    row = db.execute(
        "SELECT value FROM settings WHERE user_id = ? AND key = ?", (uid, key)
    ).fetchone()
    return row["value"] if row else default


def set_setting(db: sqlite3.Connection, uid: int, key: str, value: str) -> None:
    db.execute(
        "INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)"
        " ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value",
        (uid, key, str(value)),
    )


def seed_user_data(db: sqlite3.Connection, uid: int, display_name: str = "") -> None:
    """ใส่ข้อมูลตัวอย่าง + ค่าตั้งต้นของผู้ใช้คนหนึ่ง (ใช้ตอนสมัครสมาชิก)"""
    today = date.today()
    d = lambda offset: (today + timedelta(days=offset)).isoformat()  # noqa: E731

    for key, value in DEFAULT_SETTINGS.items():
        set_setting(db, uid, key, value.replace("{name}", display_name or "ชื่อของคุณ"))

    tx = [
        ("income", "เงินเดือน", 25000, "เงินเดือนประจำ", d(-35)),
        ("expense", "ค่าบิล", 4500, "ค่าหอ + ค่าน้ำค่าไฟ", d(-34)),
        ("expense", "อาหาร", 85, "ข้าวมันไก่", d(-33)),
        ("expense", "เดินทาง", 120, "รถไฟฟ้าไป-กลับ", d(-33)),
        ("expense", "ของใช้", 350, "ของใช้ประจำสัปดาห์", d(-30)),
        ("expense", "บันเทิง", 240, "ดูหนังกับเพื่อน", d(-27)),
        ("income", "งานเสริม", 2000, "รับงานออกแบบ", d(-20)),
        ("expense", "อาหาร", 1200, "ข้าวรวม 2 สัปดาห์", d(-18)),
        ("expense", "การศึกษา", 990, "คอร์สออนไลน์", d(-12)),
        ("expense", "อาหาร", 60, "กาแฟเช้า", d(-2)),
        ("expense", "เดินทาง", 60, "แท็กซี่", d(-1)),
        ("expense", "ของใช้", 180, "ของเข้าบ้าน", d(0)),
        ("income", "ของขวัญ", 500, "โบนัสเล็กๆ", d(0)),
    ]
    db.executemany(
        "INSERT INTO transactions (user_id, type, category, amount, note, date)"
        " VALUES (?,?,?,?,?,?)",
        [(uid, *row) for row in tx],
    )

    events = [
        ("ประชุมทีมประจำสัปดาห์", d(0), "09:30", "10:30", "ห้องประชุม A", "work", 15),
        ("เรียนคณิตศาสตร์", d(0), "13:00", "15:00", "ห้อง 402", "class", 10),
        ("ออกกำลังกาย", d(1), "18:00", "19:00", "ฟิตเนส", "personal", 30),
        ("ส่งรายงานโครงงาน", d(2), "10:00", "11:00", "ออนไลน์", "work", 30),
        ("เรียนภาษาอังกฤษ", d(3), "17:00", "18:30", "ห้องสมุด", "class", 15),
        ("นัดพบลูกค้า", d(5), "14:00", "15:30", "คาเฟ่ดาวน์ทาวน์", "work", 60),
    ]
    db.executemany(
        "INSERT INTO events (user_id, title, date, start_time, end_time, location, category,"
        " remind_minutes) VALUES (?,?,?,?,?,?,?,?)",
        [(uid, *row) for row in events],
    )

    tasks = [
        ("อ่านบทความเก็บใส่พอร์ตโฟลิโอ", "medium", 0, d(2)),
        ("โอนค่าน้ำค่าไฟ", "high", 0, d(0)),
        ("ซ้อมพรีเซนต์รายงาน", "high", 0, d(1)),
        ("ทำความสะอาดห้อง", "low", 0, d(4)),
        ("จ่ายค่าเน็ต", "medium", 1, d(-3)),
        ("ตอบอีเมลที่ค้างไว้", "low", 1, d(-1)),
    ]
    db.executemany(
        "INSERT INTO tasks (user_id, title, priority, done, due_date) VALUES (?,?,?,?,?)",
        [(uid, *row) for row in tasks],
    )

    items = [
        ("LifeHub Dashboard", "แดชบอร์ดจัดการชีวิตส่วนตัว ทั้งการเงิน ตารางเวลา และข้อมูลเรียลไทม์", "Python, Flask, Tailwind", "https://github.com/your-username/LifeHub", "", 0),
        ("เว็บร้านกาแฟออนไลน์", "ร้านค้าออนไลน์พร้อมระบบตะกร้าและสั่งซื้อ", "HTML, CSS, JavaScript", "", "", 1),
        ("แอปจดโน้ตออกกำลังกาย", "บันทึกการออกกำลังกายรายวันพร้อมกราฟความก้าวหน้า", "Python, SQLite", "", "", 2),
    ]
    db.executemany(
        "INSERT INTO portfolio_items (user_id, title, description, tags, link, image_url, sort_order)"
        " VALUES (?,?,?,?,?,?,?)",
        [(uid, *row) for row in items],
    )

    skills = [
        ("Python", 80, 0), ("HTML / CSS", 85, 1), ("JavaScript", 70, 2),
        ("SQL / SQLite", 75, 3), ("Git", 65, 4), ("UI / UX Design", 55, 5),
    ]
    db.executemany(
        "INSERT INTO skills (user_id, name, level, sort_order) VALUES (?,?,?,?)",
        [(uid, *row) for row in skills],
    )

    # ลิงก์เริ่มต้นบนแดชบอร์ด (ผู้ใช้เพิ่ม/ลบเองได้จากหน้า dashboard)
    links = [
        ("Google News", "https://news.google.com", 0),
        ("YouTube", "https://www.youtube.com", 1),
        ("Gmail", "https://mail.google.com", 2),
    ]
    db.executemany(
        "INSERT INTO dashboard_links (user_id, name, url, sort_order) VALUES (?,?,?,?)",
        [(uid, *row) for row in links],
    )

    # layout วิดเจ็ตเริ่มต้น
    db.executemany(
        "INSERT OR IGNORE INTO dashboard_widgets (user_id, widget_key, size, sort_order)"
        " VALUES (?,?,?,?)",
        [(uid, *row) for row in DEFAULT_DASH_WIDGETS],
    )

    experiences = [
        ("education", "วิทยาการคอมพิวเตอร์", "มหาวิทยาลัยตัวอย่าง", "2563", "2567",
         "เรียนเน้นการพัฒนาเว็บและฐานข้อมูล"),
        ("work", "นักพัฒนาเว็บ (ฝึกงาน)", "บริษัทตัวอย่าง จำกัด", "2566", "2566",
         "พัฒนาเว็บไซต์ภายในองค์กรด้วย Flask และ Tailwind CSS"),
    ]
    db.executemany(
        "INSERT INTO portfolio_experiences (user_id, kind, title, place, start_year, end_year,"
        " description, sort_order) VALUES (?,?,?,?,?,?,?,?)",
        [(uid, *row, i) for i, row in enumerate(experiences)],
    )

    contacts = [
        ("อีเมล", "you@example.com", "", 0),
        ("GitHub", "github.com/yourname", "https://github.com/yourname", 1),
    ]
    db.executemany(
        "INSERT INTO portfolio_contacts (user_id, label, value, link, sort_order) VALUES (?,?,?,?,?)",
        [(uid, *row) for row in contacts],
    )


def seed_social_data(db: sqlite3.Connection, uid: int) -> None:
    """ข้อมูลตัวอย่างชุมชน (เพื่อน/แชท/กลุ่ม/งานกลุ่ม) — ใช้กับบัญชีทดสอบเท่านั้น
    สร้างผู้ใช้ตัวอย่าง 2 คนที่ล็อกอินไม่ได้ (รหัสผ่านสุ่ม) เพื่อให้เห็นหน้าตาระบบทันที"""
    from werkzeug.security import generate_password_hash

    bots = [("som_bot", "สมชาย ใจดี"), ("ple_bot", "ปลื้ม มีสุข")]
    bot_ids = {}
    for username, display in bots:
        cur = db.execute(
            "INSERT OR IGNORE INTO users (username, email, password_hash, display_name)"
            " VALUES (?,?,?,?)",
            (username, f"{username}@example.com",
             generate_password_hash(secrets.token_hex(16)), display))
        row = db.execute("SELECT id FROM users WHERE username=?", (username,)).fetchone()
        bot_ids[username] = row["id"]

    ids = list(bot_ids.values())
    for bid in ids:
        db.execute(
            "INSERT OR IGNORE INTO friendships (requester_id, addressee_id, status)"
            " VALUES (?,?, 'accepted')", (uid, bid))
        db.execute(
            "INSERT OR IGNORE INTO settings (user_id, key, value) VALUES (?, 'avatar', '🧑‍💻')",
            (bid,))

    d = lambda offset: (date.today() + timedelta(days=offset)).isoformat()  # noqa: E731
    msgs = [
        (ids[0], uid, "เห็นพอร์ตโฟลิโอใหม่แล้ว เท่มาก!", d(-1)),
        (uid, ids[0], "ขอบคุณครับ 😄", d(-1)),
        (ids[1], uid, "พรุ่งนี้ประชุมกี่โมงนะ", d(0)),
    ]
    for sender, ref, body, _ in msgs:
        db.execute(
            "INSERT INTO chat_messages (sender_id, kind, ref_id, body) VALUES (?, 'dm', ?, ?)",
            (sender, ref if sender == uid else uid, body))

    cur = db.execute(
        "INSERT INTO groups (name, description, owner_id, join_code) VALUES (?,?,?,?)",
        ("ทีมโปรเจกต์ตัวอย่าง", "กลุ่มซ้อมทำโปรเจกต์ร่วมกัน", uid,
         secrets.token_hex(3).upper()))
    gid = cur.lastrowid
    db.execute("INSERT INTO group_members (group_id, user_id, role) VALUES (?,?,'owner')", (gid, uid))
    for bid in ids:
        db.execute("INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?,?)", (gid, bid))
    db.execute(
        "INSERT INTO chat_messages (sender_id, kind, ref_id, body) VALUES (?, 'group', ?, ?)",
        (ids[0], gid, "ยินดีที่ได้ร่วมทีมครับ 🎉"))

    tasks = [
        ("รวบรวมข้อความต้องการของผู้ใช้", uid, "created", d(7)),
        ("ออกแบบหน้าแดชบอร์ด", ids[0], "in_progress", d(5)),
        ("เขียน API จัดการงาน", ids[1], "done", d(3)),
        ("ทดสอบระบบล็อกอิน", uid, "testing", d(2)),
    ]
    for title, assignee, status, due in tasks:
        db.execute(
            "INSERT INTO group_tasks (group_id, title, assignee_id, status, due_date, created_by)"
            " VALUES (?,?,?,?,?,?)", (gid, title, assignee, status, due, uid))


def _table_exists(db: sqlite3.Connection, name: str) -> bool:
    return db.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)
    ).fetchone() is not None


def _reset_old_schema(db: sqlite3.Connection) -> None:
    """โครงสร้างเวอร์ชันแรกไม่มีตาราง users — ล้างเพื่ออัปเกรดเป็นระบบหลายผู้ใช้"""
    if not _table_exists(db, "transactions") or _table_exists(db, "users"):
        return  # ฐานข้อมูลใหม่ หรืออัปเกรดไปแล้ว
    for table in DATA_TABLES:
        db.execute(f"DROP TABLE IF EXISTS {table}")
    print("  ⚠ อัปเกรดเป็นระบบหลายผู้ใช้: ข้อมูลเวอร์ชันก่อน (ตัวอย่าง) ถูกรีเซ็ต"
          " — สมัครสมาชิกใหม่เพื่อเริ่มใช้งาน")


def _migrate_add_email(db: sqlite3.Connection) -> None:
    """ฐานข้อมูลเวอร์ชันก่อนหน้าที่มี users แล้วแต่ยังไม่มีคอลัมน์ email"""
    if not _table_exists(db, "users"):
        return
    cols = {r[1] for r in db.execute("PRAGMA table_info(users)").fetchall()}  # index 1 = ชื่อคอลัมน์
    if "email" not in cols:
        db.execute("ALTER TABLE users ADD COLUMN email TEXT")
        print("  ⚠ เพิ่มคอลัมน์ email ให้ตาราง users (บัญชีเดิมยังล็อกอินด้วยชื่อผู้ใช้ได้ตามปกติ)")


def _migrate_group_tasks_updated_by(db: sqlite3.Connection) -> None:
    """ฐานข้อมูลเดิมที่ยังไม่มีคอลัมน์ updated_by ใน group_tasks (ใช้เก็บผู้แก้ไขล่าสุด)"""
    if not _table_exists(db, "group_tasks"):
        return
    cols = {r[1] for r in db.execute("PRAGMA table_info(group_tasks)").fetchall()}
    if "updated_by" not in cols:
        db.execute("ALTER TABLE group_tasks ADD COLUMN updated_by INTEGER")
        print("  ⚠ เพิ่มคอลัมน์ updated_by ให้ตาราง group_tasks (ใช้แสดงชื่อผู้แก้ไขล่าสุด)")


def _migrate_dashboard_widgets(db: sqlite3.Connection) -> None:
    """ผู้ใช้เดิมที่ยังไม่มี layout วิดเจ็ต → ใส่ค่าเริ่มต้นให้ครบทั้ง 6 (เหมือนหน้าเดิม)"""
    if not _table_exists(db, "dashboard_widgets"):
        return
    users = [r[0] for r in db.execute("SELECT id FROM users").fetchall()]
    for uid in users:
        has = db.execute(
            "SELECT 1 FROM dashboard_widgets WHERE user_id=? LIMIT 1", (uid,)).fetchone()
        if not has:
            db.executemany(
                "INSERT OR IGNORE INTO dashboard_widgets (user_id, widget_key, size, sort_order)"
                " VALUES (?,?,?,?)",
                [(uid, *row) for row in DEFAULT_DASH_WIDGETS])


def _migrate_dashboard_widgets_feed(db: sqlite3.Connection) -> None:
    """ตารางเดิม CHECK ยังไม่มี 'feed' → rebuild (เพิ่มวิดเจ็ตฟีดข่าว/สื่อ)"""
    if not _table_exists(db, "dashboard_widgets"):
        return
    create_sql = db.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='dashboard_widgets'"
    ).fetchone()[0]
    if "'feed'" in create_sql:
        return
    db.execute("""
        CREATE TABLE dashboard_widgets_new (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id      INTEGER NOT NULL,
            widget_key   TEXT NOT NULL CHECK(widget_key IN ('weather','market','news','upcoming','tasks','links','custom','feed')),
            size         TEXT NOT NULL DEFAULT 'm' CHECK(size IN ('s','m','l')),
            sort_order   INTEGER NOT NULL DEFAULT 0,
            custom_title TEXT NOT NULL DEFAULT '',
            custom_body  TEXT NOT NULL DEFAULT ''
        )""")
    db.execute("""
        INSERT INTO dashboard_widgets_new (id, user_id, widget_key, size, sort_order,
            custom_title, custom_body)
        SELECT id, user_id, widget_key, size, sort_order, custom_title, custom_body
        FROM dashboard_widgets""")
    db.execute("DROP TABLE dashboard_widgets")
    db.execute("ALTER TABLE dashboard_widgets_new RENAME TO dashboard_widgets")
    db.execute("CREATE UNIQUE INDEX idx_dwidgets_ukey"
               " ON dashboard_widgets(user_id, widget_key) WHERE widget_key NOT IN ('custom','feed')")
    print("  ⚠ อัปเกรดตาราง dashboard_widgets — รองรับวิดเจ็ตฟีดข่าว/สื่อ")


def _migrate_dashboard_widgets_custom(db: sqlite3.Connection) -> None:
    """ตารางเดิมยังไม่มีคอลัมน์ custom_title → rebuild ตามนิยามใหม่
    (SQLite แก้ CHECK/UNIQUE ไม่ได้ ต้องสร้างตารางใหม่ คัดลอกข้อมูล แล้วเปลี่ยนชื่อ)"""
    if not _table_exists(db, "dashboard_widgets"):
        return
    cols = {r[1] for r in db.execute("PRAGMA table_info(dashboard_widgets)").fetchall()}
    if "custom_title" in cols:
        return  # อัปเกรดแล้ว
    db.execute("""
        CREATE TABLE dashboard_widgets_new (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id      INTEGER NOT NULL,
            widget_key   TEXT NOT NULL CHECK(widget_key IN ('weather','market','news','upcoming','tasks','links','custom')),
            size         TEXT NOT NULL DEFAULT 'm' CHECK(size IN ('s','m','l')),
            sort_order   INTEGER NOT NULL DEFAULT 0,
            custom_title TEXT NOT NULL DEFAULT '',
            custom_body  TEXT NOT NULL DEFAULT ''
        )""")
    db.execute("""
        INSERT INTO dashboard_widgets_new (id, user_id, widget_key, size, sort_order)
        SELECT id, user_id, widget_key, size, sort_order FROM dashboard_widgets""")
    db.execute("DROP TABLE dashboard_widgets")
    db.execute("ALTER TABLE dashboard_widgets_new RENAME TO dashboard_widgets")
    db.execute("CREATE UNIQUE INDEX idx_dwidgets_ukey"
               " ON dashboard_widgets(user_id, widget_key) WHERE widget_key != 'custom'")
    print("  ⚠ อัปเกรดตาราง dashboard_widgets — รองรับวิดเจ็ตโน้ตที่ผู้ใช้สร้างเอง (ข้อมูลเดิมครบ)")


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    with get_db() as db:
        _reset_old_schema(db)
        _migrate_add_email(db)
        _migrate_group_tasks_updated_by(db)
        db.executescript(SCHEMA)
        _migrate_dashboard_widgets(db)
        _migrate_dashboard_widgets_custom(db)
        _migrate_dashboard_widgets_feed(db)
