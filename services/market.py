"""อัตราแลกเปลี่ยน — ใช้ open.er-api.com (ฟรี ไม่ต้องมี Key) ฐาน THB พร้อมข้อมูลสำรอง"""
import time

import requests

API_URL = "https://open.er-api.com/v6/latest/THB"

# สกุลเงินที่แสดงบนแดชบอร์ด: รหัส → (ชื่อไทย, ชื่ออังกฤษ, ธง)
WATCHED = [
    ("USD", "ดอลลาร์สหรัฐ", "US Dollar", "🇺🇸"),
    ("EUR", "ยูโร", "Euro", "🇪🇺"),
    ("GBP", "ปอนด์อังกฤษ", "British Pound", "🇬🇧"),
    ("JPY", "เยนญี่ปุ่น", "Japanese Yen", "🇯🇵"),
    ("CNY", "หยวนจีน", "Chinese Yuan", "🇨🇳"),
    ("KRW", "วอนเกาหลีใต้", "South Korean Won", "🇰🇷"),
    ("SGD", "ดอลลาร์สิงคโปร์", "Singapore Dollar", "🇸🇬"),
    ("AUD", "ดอลลาร์ออสเตรเลีย", "Australian Dollar", "🇦🇺"),
]

FALLBACK_RATES = {  # ราคาโดยประมาณ 1 หน่วยสกุลนั้น = X บาท
    "USD": 34.5, "EUR": 37.8, "GBP": 44.0, "JPY": 0.23,
    "CNY": 4.8, "KRW": 0.025, "SGD": 25.8, "AUD": 22.5,
}

_cache = None  # (timestamp, payload)
TTL = 1800     # 30 นาที


def get_market() -> dict:
    now = time.time()
    global _cache
    if _cache and now - _cache[0] < TTL:
        return _cache[1]

    rates = None
    source = "fallback"
    updated = ""
    try:
        r = requests.get(API_URL, timeout=8)
        r.raise_for_status()
        data = r.json()
        if data.get("result") == "success":
            rates = data.get("rates", {})
            source = "live"
            updated = data.get("time_last_update_utc", "")
    except Exception:
        pass

    items = []
    for code, name, name_en, flag in WATCHED:
        if rates and code in rates and rates[code]:
            thb_per_unit = round(1.0 / rates[code], 4)
            demo = False
        else:
            thb_per_unit = FALLBACK_RATES[code]
            demo = True
        items.append({"code": code, "name": name, "name_en": name_en, "flag": flag,
                      "thb_per_unit": thb_per_unit, "demo": demo})

    payload = {"source": source, "updated": updated, "items": items}
    _cache = (now, payload)
    return payload
