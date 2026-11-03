"""สภาพอากาศ — ใช้ Open-Meteo (ฟรี ไม่ต้องมี API Key) พร้อมข้อมูลสำรองเมื่อเชื่อมต่อไม่ได้"""
import time

import requests

GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

# แปลรหัสสภาพอากาศของ Open-Meteo เป็นคำอธิบายภาษาไทย + อีโมจิ
WEATHER_CODES = {
    0: ("ท้องฟ้าโปร่ง", "☀️"),
    1: ("เป็นส่วนใหญ่โปร่ง", "🌤️"),
    2: ("มีเมฆบางส่วน", "⛅"),
    3: ("เมฆมาก", "☁️"),
    45: ("มีหมอก", "🌫️"),
    48: ("หมอกน้ำแข็ง", "🌫️"),
    51: ("ฝนละอองเบา", "🌦️"),
    53: ("ฝนละออง", "🌦️"),
    55: ("ฝนละอองหนาแน่น", "🌧️"),
    56: ("ฝนละอองกับน้ำแข็ง", "🌧️"),
    57: ("ฝนละอองกับน้ำแข็งหนัก", "🌧️"),
    61: ("ฝนเล็กน้อย", "🌦️"),
    63: ("ฝนปานกลาง", "🌧️"),
    65: ("ฝนหนัก", "🌧️"),
    66: ("ฝนกับน้ำแข็งเบา", "🌧️"),
    67: ("ฝนกับน้ำแข็งหนัก", "🌧️"),
    71: ("หิมะเล็กน้อย", "🌨️"),
    73: ("หิมะปานกลาง", "🌨️"),
    75: ("หิมะหนัก", "❄️"),
    77: ("เกล็ดหิมะ", "❄️"),
    80: ("ฝนซู่ซ่าเบา", "🌦️"),
    81: ("ฝนซู่ซ่า", "🌧️"),
    82: ("ฝนซู่ซ่ารุนแรง", "⛈️"),
    85: ("หิมะปรอย", "🌨️"),
    86: ("หิมะปรอยหนัก", "🌨️"),
    95: ("พายุฝนฟ้าคะนอง", "⛈️"),
    96: ("พายุฝนฟ้าคะนองมีลูกเห็บ", "⛈️"),
    99: ("พายุฝนฟ้าคะนองลูกเห็บหนัก", "⛈️"),
}

_geocode_cache: dict = {}   # city -> (lat, lon, resolved_name)
_cache: dict = {}           # city -> (timestamp, payload)
TTL = 600                   # เก็บผลลัพธ์ 10 นาที

# รหัสสภาพอากาศแบบภาษาอังกฤษ (ใช้กับ WEATHER_CODES ด้านบน)
WEATHER_CODES_EN = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Fog", 48: "Depositing rime fog",
    51: "Light drizzle", 53: "Drizzle", 55: "Dense drizzle",
    56: "Light freezing drizzle", 57: "Freezing drizzle",
    61: "Slight rain", 63: "Rain", 65: "Heavy rain",
    66: "Light freezing rain", 67: "Freezing rain",
    71: "Slight snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
    80: "Light showers", 81: "Showers", 82: "Violent showers",
    85: "Snow showers", 86: "Heavy snow showers",
    95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Heavy thunderstorm with hail",
}


def _demo(city: str) -> dict:
    return {
        "city": city,
        "temperature": 31.0,
        "feels_like": 35.0,
        "humidity": 68,
        "wind_speed": 9.0,
        "rain_chance": 35,
        "code": 2,
        "description": "มีเมฆบางส่วน",
        "description_en": "Partly cloudy",
        "emoji": "⛅",
        "hourly_rain": [20, 25, 30, 35, 30, 25, 20, 15],
    }


def _geocode(city: str) -> tuple | None:
    if city in _geocode_cache:
        return _geocode_cache[city]
    try:
        r = requests.get(
            GEO_URL,
            params={"name": city, "count": 1, "language": "th", "format": "json"},
            timeout=8,
        )
        r.raise_for_status()
        results = r.json().get("results")
        if not results:
            return None
        first = results[0]
        info = (first["latitude"], first["longitude"], first.get("name", city))
        _geocode_cache[city] = info
        return info
    except Exception:
        return None


def get_weather(city: str) -> dict:
    """คืน dict ข้อมูลสภาพอากาศ พร้อมฟิลด์ source = 'live' หรือ 'fallback'"""
    city = (city or "Bangkok").strip()
    now = time.time()
    if city in _cache and now - _cache[city][0] < TTL:
        return _cache[city][1]

    payload = _demo(city)
    payload["source"] = "fallback"

    geo = _geocode(city)
    if geo:
        lat, lon, resolved = geo
        try:
            r = requests.get(
                FORECAST_URL,
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "current": "temperature_2m,apparent_temperature,relative_humidity_2m,"
                               "weather_code,wind_speed_10m",
                    "hourly": "precipitation_probability",
                    "forecast_days": 1,
                    "timezone": "auto",
                },
                timeout=8,
            )
            r.raise_for_status()
            data = r.json()
            cur = data["current"]
            code = int(cur.get("weather_code", 0))
            desc, emoji = WEATHER_CODES.get(code, ("ไม่ทราบสภาพอากาศ", "🌡️"))
            desc_en = WEATHER_CODES_EN.get(code, "Unknown")

            hourly = data.get("hourly", {}).get("precipitation_probability", [])
            # เอา 8 ชั่วโมงถัดจากชั่วโมงปัจจุบัน
            try:
                from datetime import datetime
                now_h = datetime.now().hour
                hourly_rain = hourly[now_h:now_h + 8]
                if len(hourly_rain) < 8:
                    hourly_rain = (hourly_rain + [0] * 8)[:8]
            except Exception:
                hourly_rain = [0] * 8

            payload = {
                "city": resolved,
                "temperature": cur.get("temperature_2m"),
                "feels_like": cur.get("apparent_temperature"),
                "humidity": cur.get("relative_humidity_2m"),
                "wind_speed": cur.get("wind_speed_10m"),
                "rain_chance": max(hourly_rain) if hourly_rain else 0,
                "code": code,
                "description": desc,
                "description_en": desc_en,
                "emoji": emoji,
                "hourly_rain": hourly_rain,
                "source": "live",
            }
        except Exception:
            pass

    _cache[city] = (now, payload)
    return payload
