"""ข่าว — ดึงจาก Google News RSS (ภาษาไทย) ตามความสนใจ พร้อมข้อมูลสำรอง"""
import time
import xml.etree.ElementTree as ET
from html import unescape
from urllib.parse import quote_plus

import requests

TOP_URL = "https://news.google.com/rss?hl=th&gl=TH&ceid=TH:th"
SEARCH_URL = "https://news.google.com/rss/search?q={query}&hl=th&gl=TH&ceid=TH:th"

_cache: dict = {}  # interests_key -> (timestamp, items)
TTL = 900          # 15 นาที


def _demo(lang: str = "th") -> list:
    if lang == "en":
        return [
            {"title": "Sample news — connect to the internet to see live news",
             "link": "", "source": "Fallback", "published": ""},
            {"title": "Time-management tips for a more productive day",
             "link": "", "source": "Fallback", "published": ""},
            {"title": "How to track income and expenses to reach your savings goals",
             "link": "", "source": "Fallback", "published": ""},
        ]
    return [
        {
            "title": "ตัวอย่างข่าว — เชื่อมต่ออินเทอร์เน็ตเพื่อดูข่าวจริง",
            "link": "",
            "source": "ระบบสำรอง",
            "published": "",
        },
        {
            "title": "เคล็ดลับจัดการเวลาให้มีประสิทธิภาพในชีวิตประจำวัน",
            "link": "",
            "source": "ระบบสำรอง",
            "published": "",
        },
        {
            "title": "วิธีบันทึกรายรับรายจ่ายให้ตรงเป้าหมายการออม",
            "link": "",
            "source": "ระบบสำรอง",
            "published": "",
        },
    ]


def _parse_feed(xml_text: str, limit: int) -> list:
    root = ET.fromstring(xml_text)
    items = []
    # RSS 2.0: channel/item — <source> ใช้แท็กล้วน ไม่มี namespace
    for item in root.iterfind(".//channel/item"):
        title = (item.findtext("title") or "").strip()
        if not title:
            continue
        src_el = item.find("source")
        items.append({
            "title": unescape(title),
            "link": (item.findtext("link") or "").strip(),
            "source": unescape(src_el.text.strip()) if src_el is not None and src_el.text else "",
            "published": (item.findtext("pubDate") or "").strip(),
        })
        if len(items) >= limit:
            break
    return items


def get_news(interests: str = "", limit: int = 12, lang: str = "th") -> dict:
    """interests = ความสนใจคั่นด้วยจุลภาค ถ้ามีจะค้นหาตามความสนใจ ไม่งั้นดูข่าวหน้าแรกไทย"""
    interests = (interests or "").strip()
    key = interests.lower()
    now = time.time()
    if key in _cache and now - _cache[key][0] < TTL:
        return {"source": "live", "items": _cache[key][1]}

    fallback = {"source": "fallback", "items": _demo(lang if lang in ("th", "en") else "th")}
    try:
        if interests:
            terms = [t.strip() for t in interests.split(",") if t.strip()]
            query = " OR ".join(quote_plus(t) for t in terms[:5])
            url = SEARCH_URL.format(query=query)
        else:
            url = TOP_URL
        r = requests.get(url, timeout=10, headers={"User-Agent": "LifeHub/1.0"})
        r.raise_for_status()
        items = _parse_feed(r.text, limit)
        if not items:
            return fallback
        _cache[key] = (now, items)
        return {"source": "live", "items": items}
    except Exception:
        return fallback
