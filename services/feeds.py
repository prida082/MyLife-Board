"""ฟีดข่าว/สื่อสำหรับวิดเจ็ต — รองรับช่อง YouTube + RSS/Atom ทั่วไป พร้อม cache"""
import ipaddress
import re
import socket
import time
import xml.etree.ElementTree as ET
from html import unescape
from urllib.parse import urljoin, urlsplit

import requests

UA = "LifeHub/1.0"
YT_RSS = "https://www.youtube.com/feeds/videos.xml?{qs}"
CHANNEL_ID_RE = re.compile(r'"(?:channelId|externalId)":"(UC[\w-]{20,})"')

_cache: dict = {}  # rss_url -> (timestamp, {"title", "items"})
TTL = 600  # 10 นาที


def _assert_public_url(url: str) -> None:
    """ยอมรับเฉพาะ http(s) ที่ชี้ไปยัง IP สาธารณะ — กัน SSRF (ผู้ใช้ป้อน URL เอง
    จึงห้ามใช้เซิร์ฟเวอร์เป็นบันไดไปแตะ loopback/LAN/cloud metadata)
    โยน ValueError ถ้าไม่ผ่าน"""
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise ValueError("url")
    port = parts.port or (443 if parts.scheme == "https" else 80)
    try:
        infos = socket.getaddrinfo(parts.hostname, port, type=socket.SOCK_STREAM)
    except OSError:
        raise ValueError("url")
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved
                or ip.is_multicast or ip.is_unspecified):
            raise ValueError("url")


def _public_get(url: str, timeout: int) -> requests.Response:
    """GET แบบตรวจ host เป็นสาธารณะทุก hop (redirect ต้องตรวจซ้ำด้วย
    เพราะปลายทางสาธารณะอาจพาไปยัง IP ภายในได้)"""
    for _ in range(4):
        _assert_public_url(url)
        r = requests.get(url, timeout=timeout, headers={"User-Agent": UA},
                         allow_redirects=False)
        if 300 <= r.status_code < 400 and r.headers.get("Location"):
            url = urljoin(url, r.headers["Location"])
            continue
        return r
    raise ValueError("redirect")


def resolve_feed_url(url: str) -> str:
    """แปลงลิงก์ที่ผู้ใช้วางเป็น URL ฟีด — รองรับช่อง YouTube ทุกรูปแบบ + RSS/Atom ตรง
    โยน ValueError ถ้ารู้จักลิงก์นี้ไม่ได้"""
    url = (url or "").strip()
    if not url:
        raise ValueError("url")
    _assert_public_url(url)  # กรองก่อนแตะเน็ตทุกเส้นทาง

    m = re.search(r"youtube\.com/channel/(UC[\w-]+)", url)
    if m:
        return YT_RSS.format(qs=f"channel_id={m.group(1)}")
    m = re.search(r"youtube\.com/playlist\?.*list=([\w-]+)", url)
    if m:
        return YT_RSS.format(qs=f"playlist_id={m.group(1)}")
    if re.search(r"youtube\.com/(@[\w.-]+|/?(c/|user/)[\w.-]+)", url) or \
       re.match(r"https?://youtube\.com/@", url):
        # ช่องแบบ /@handle, /c/name, /user/name — อ่านหน้าช่องเพื่อหา channelId
        try:
            r = _public_get(url, 10)
            m = CHANNEL_ID_RE.search(r.text)
            if m:
                return YT_RSS.format(qs=f"channel_id={m.group(1)}")
        except Exception:
            pass
        raise ValueError("youtube_channel")

    if ".xml" in url.lower() or "feeds/videos.xml" in url or "/rss" in url.lower() \
       or "/feed" in url.lower() or "/atom" in url.lower():
        return url

    # เว็บทั่วไป — ลอง path RSS ที่พบบ่อยก่อนยกมือ
    for guess in ("rss", "rss.xml", "feed", "feed.xml", "atom.xml", "feeds/posts/default"):
        guess_url = url.rstrip("/") + "/" + guess
        try:
            r = _public_get(guess_url, 6)
            if r.ok and "<feed" in r.text[:500].lower() or (r.ok and "<rss" in r.text[:500].lower()):
                return guess_url
        except Exception:
            break
    raise ValueError("url")


def _local(tag: str) -> str:
    return tag.split("}", 1)[-1]


def _parse_feed(xml_text: str, limit: int) -> dict:
    """parse ทั้ง RSS 2.0 (channel/item) และ Atom (feed/entry) — คืน {title, items}"""
    root = ET.fromstring(xml_text)
    root_tag = _local(root.tag)
    items = []
    if root_tag == "rss":
        title = unescape((root.findtext(".//channel/title") or "").strip())
        entries = root.iterfind(".//channel/item")
    else:  # atom — title ของ feed เป็นลูกตรงของ root (มี namespace)
        title = ""
        entries = root.findall("./{*}entry")
        for child in root:
            if _local(child.tag) == "title":
                title = unescape((child.text or "").strip())
                break
    for entry in entries:
        out = {"title": "", "link": "", "published": ""}
        for child in entry:
            tag = _local(child.tag)
            if tag == "title":
                out["title"] = unescape((child.text or "").strip())
            elif tag == "link":
                out["link"] = (child.get("href") or (child.text or "")).strip()
            elif tag in ("pubDate", "published", "updated"):
                if not out["published"]:
                    out["published"] = (child.text or "").strip()
        if out["title"]:
            items.append(out)
        if len(items) >= limit:
            break
    return {"title": title, "items": items}


def fetch_feed(rss_url: str, limit: int = 10) -> dict:
    """ดึง+parse ฟีด พร้อม cache TTL — โยน ValueError ถ้าโหลด/parse ไม่สำเร็จ"""
    now = time.time()
    if rss_url in _cache and now - _cache[rss_url][0] < TTL:
        return _cache[rss_url][1]
    r = _public_get(rss_url, 10)  # ตรวจซ้ำตรงนี้ด้วย เผื่อ URL เก่าใน DB ก่อนแก้
    r.raise_for_status()
    result = _parse_feed(r.text, limit)
    if not result["items"]:
        raise ValueError("empty")
    _cache[rss_url] = (now, result)
    return result
