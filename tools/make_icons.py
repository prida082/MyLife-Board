"""สคริปต์สร้างไอคอนแอป LifeHub ทุกขนาด (PWA + Capacitor)
ใช้ครั้งเดียวตอนเปลี่ยนดีไซน์ไอคอน:  python tools/make_icons.py
ต้องมี Pillow:  pip install pillow
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "static" / "icons"
SS = 4  # supersample กันขอบหยัก

# ไล่เฉดตามธีมแอป: ม่วงน้ำเงิน → ฟ้า
C1 = (99, 102, 241)   # indigo-500
C2 = (14, 165, 233)   # sky-500
DARK = (15, 23, 42)   # slate-950 (พื้นสแปลช)


def grad(px: float, py: float) -> tuple:
    """สีไล่เฉดทแยง จากบนซ้าย C1 ไปล่างขวา C2 (พิกัดว่างเป็น 0-1)"""
    t = max(0.0, min(1.0, (px + py) / 2))
    return tuple(round(a + (b - a) * t) for a, b in zip(C1, C2))


def gradient_img(size: int) -> Image.Image:
    """รูปไล่เฉดทแยงขนาด size×size (สร้างเล็กแล้วขยายเพื่อความเร็ว)"""
    g = Image.new("RGB", (256, 256))
    g.putdata([grad(x / 255, y / 255) for y in range(256) for x in range(256)])
    return g.resize((size, size), Image.BICUBIC).convert("RGBA")


def draw_house(draw: ImageDraw.ImageDraw, box: tuple, canv: float = 0) -> None:
    """วาดบ้านสีขาว (หลังคา + ตัวบ้าน + ประตูเจาะเป็นสีพื้นหลัง) ในกรอบ box
    canv = ขนาด canvas จริง ใช้ตอนประตูต้องเจาะด้วยสีไล่เฉดของพื้นหลัง
    (ปล่อย 0 เมื่อวาดบนพื้นเข้มสีเดียว เช่น สแปลช — ประตูจะเจาะสีเข้ม)"""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    cx = (x0 + x1) / 2

    def pt(fx: float, fy: float) -> tuple:
        return (x0 + fx * w, y0 + fy * h)

    # หลังคา (ยื่นกว้างกว่าตัวบ้านเล็กน้อย)
    draw.polygon([pt(0.50, 0.00), pt(0.02, 0.44), pt(0.98, 0.44)], fill="white")
    # ตัวบ้าน
    draw.rectangle([pt(0.16, 0.42), pt(0.84, 1.00)], fill="white")
    # ประตู — เจาะด้วยสีพื้นหลัง ณ จุดนั้นของไล่เฉด
    # ประตู — เจาะด้วยสีพื้นหลัง ณ จุดนั้น (canv คือขนาดพื้นที่วาดทั้งหมด)
    door = [pt(0.42, 0.62), pt(0.58, 1.00)]
    door_cx = (door[0][0] + door[1][0]) / 2
    door_cy = (door[0][1] + door[1][1]) / 2
    if canv:
        draw.rectangle(door, fill=grad(door_cx / canv, door_cy / canv))
    else:
        draw.rectangle(door, fill=DARK)


def make_icon(size: int, maskable: bool = False, rounded: bool = True) -> Image.Image:
    """ไอคอนพื้นไล่เฉด + บ้านขาว
    maskable=True → พื้นเต็มเต็ม (ไม่มีมุมโปร่ง) บ้านอยู่ใน safe zone 60%
    """
    s = size * SS
    bg = gradient_img(s)
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))

    if maskable:
        img.paste(bg, (0, 0))
        house = (s * 0.20, s * 0.24, s * 0.80, s * 0.76)  # อยู่ใน safe zone ~60%
    else:
        r = round(s * 0.22)
        mask = Image.new("L", (s, s), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, s, s], radius=r, fill=255)
        img.paste(bg, (0, 0), mask)
        house = (s * 0.24, s * 0.24, s * 0.76, s * 0.72)

    draw_house(ImageDraw.Draw(img), house, canv=s)
    return img.resize((size, size), Image.LANCZOS)


def make_splash(size: int) -> Image.Image:
    """สแปลชสำหรับ Capacitor: พื้นเข้ม + บ้านกลางจอ"""
    s = size * SS
    img = Image.new("RGBA", (s, s), DARK + (255,))
    d = ImageDraw.Draw(img)
    house_size = s * 0.26
    pad = (s - house_size) / 2
    draw_house(d, (pad, pad, pad + house_size, pad + house_size), canv=0)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    # ไอคอนหลักสำหรับ @capacitor/assets (เต็มเต็ม ไม่มีมุมโปร่ง)
    make_icon(1024, maskable=True).save(OUT / "icon-1024.png")
    # สแปลช
    make_splash(2732).save(OUT / "splash-2732.png")

    # PWA
    for size in (192, 512):
        make_icon(size).save(OUT / f"icon-{size}.png")
        make_icon(size, maskable=True).save(OUT / f"icon-maskable-{size}.png")
    make_icon(180, maskable=True).save(OUT / "apple-touch-icon.png")  # iOS เอาเต็มเต็ม

    for f in sorted(OUT.glob("*.png")):
        print(f"  ✓ {f.name}  {Image.open(f).size}")


if __name__ == "__main__":
    main()
