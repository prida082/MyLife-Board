# LifeHub Mobile (Android ผ่าน Capacitor)

แอป Android เป็นเพียง "เปลือก" WebView ที่โหลดหน้าเว็บจากเซิร์ฟเวอร์ Flask โดยตรง
(ตั้งค่าอยู่ใน `capacitor.config.json` → `server.url`) ข้อมูล/บัญชีทั้งหมดอยู่ที่เซิร์ฟเวอร์เดิม

## การใช้งานประจำวัน

1. เปิดเซิร์ฟเวอร์บนเครื่อง PC: `python app.py` (bind ที่ 0.0.0.0 ให้มือถือมองเห็น)
2. ติดตั้ง `app-debug.apk` ที่ได้จากการ build ลงมือถือ แล้วเปิดแอป — ใช้บัญชีเดิมได้เลย
3. มือถือต้องอยู่ **WiFi เดียวกัน** กับเครื่อง PC

## เปลี่ยน IP เซิร์ฟเวอร์ (จำเป็นเมื่อ IP เครื่องเปลี่ยน)

IP ปัจจุบันที่ฝังไว้: `http://10.49.122.135:5000` (IP อาจเปลี่ยนเมื่อรีเราเตอร์/เข้าเครือข่ายใหม่ — เช็คด้วย `ipconfig` ทุกครั้งก่อน build)

1. หา IP ใหม่ของเครื่อง PC: `ipconfig` → ดู IPv4 Address
2. แก้ `capacitor.config.json` → `server.url`
3. รัน `npx cap sync` แล้ว build APK ใหม่ (คำสั่งด้านล่าง)

## Build APK

```bash
cd mobile
npm install          # ครั้งแรกเท่านั้น
npx cap add android  # ครั้งแรกเท่านั้น (ถ้ายังไม่มีโฟลเดอร์ android/)
cd android && ./gradlew assembleDebug
```

ไฟล์ APK อยู่ที่: `android/app/build/outputs/apk/debug/app-debug.apk`

> ต้องมี JDK 17 (JAVA_HOME) และ Android SDK (`%LOCALAPPDATA%\Android\Sdk`) — ถ้า gradle หา SDK ไม่เจอ
> ให้สร้างไฟล์ `android/local.properties` ใส่บรรทัด `sdk.dir=C:\\Users\\<ผู้ใช้>\\AppData\\Local\\Android\\Sdk`

## เปลี่ยนไอคอน/สแปลช

แก้ไฟล์ใน `assets/` (logo.png, splash.png) หรือ regenerate จากเว็บด้วย
`python tools/make_icons.py` แล้วคัดลอก `static/icons/icon-1024.png` → `mobile/assets/logo.png`,
`static/icons/splash-2732.png` → `mobile/assets/splash.png` จากนั้น:

```bash
npx capacitor-assets generate --android
```

## Deploy ขึ้นอินเทอร์เน็ต (ใช้นอกบ้านได้)

เมื่อมี URL สาธารณะ (เช่น Railway/Render/VPS) แค่เปลี่ยน `server.url` เป็น https URL นั้น
แล้วลบ `"cleartext": true` ทิ้ง → `npx cap sync` → build ใหม่
