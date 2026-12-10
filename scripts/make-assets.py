"""Draw the icon, splash, and trip covers the Expo app expects."""
import math
import os
import struct
import zlib

ROOT = os.path.join(os.path.dirname(__file__), "..", "assets")


def write_png(path, w, h, rgba):
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            raw.extend(rgba(x, y))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    blob = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as handle:
        handle.write(blob)


def mix(a, b, t):
    t = 0 if t < 0 else 1 if t > 1 else t
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def cover(path, sky_top, sky_bot, hill, orbs):
    w, h = 1000, 700

    def rgba(x, y):
        col = mix(sky_top, sky_bot, y / (h - 1))
        for ox, oy, rad, color in orbs:
            dist = math.hypot(x - ox, y - oy)
            if dist < rad:
                col = mix(col, color, (1 - dist / rad) ** 2 * 0.92)
        hill_y = int(h * 0.70 + math.sin(x / 120.0) * 28 + math.sin(x / 48.0) * 12)
        if y > hill_y:
            shade = (y - hill_y) / (h - hill_y + 1)
            col = mix(hill, (10, 14, 12), min(0.55, shade))
        return (*col, 255)

    write_png(path, w, h, rgba)


def icon(path, size, transparent):
    def rgba(x, y):
        cx = cy = (size - 1) / 2
        dist = math.hypot(x - cx, y - cy)
        if transparent and dist > size * 0.34:
            return (0, 0, 0, 0)
        bg = (12, 17, 14, 255)
        if dist < size * 0.30:
            bg = (214, 242, 90, 255)
        # Up-right arrow cut out of the lime disc.
        dx = (x - cx) / size
        dy = (y - cy) / size
        on_shaft = -0.02 < (dx - 0.02) < 0.12 and -0.02 < (-dy - 0.02) < 0.12 and abs((dx) - (-dy)) < 0.045
        on_head = dx > 0.02 and -dy > 0.02 and dx < 0.13 and -dy < 0.13
        if dist < size * 0.30 and (on_shaft or on_head):
            bg = (20, 32, 10, 255)
        if not transparent and dist >= size * 0.30:
            bg = (12, 17, 14, 255)
        return bg

    write_png(path, size, size, rgba)


if __name__ == "__main__":
    cover(os.path.join(ROOT, "covers", "kyoto.png"), (255, 176, 138), (92, 64, 92), (42, 28, 36), [(700, 180, 150, (255, 214, 170)), (250, 420, 220, (186, 92, 98))])
    cover(os.path.join(ROOT, "covers", "rome.png"), (244, 196, 122), (92, 78, 52), (48, 42, 28), [(280, 210, 170, (255, 228, 170))])
    cover(os.path.join(ROOT, "covers", "balloons.png"), (168, 206, 232), (244, 186, 132), (62, 48, 58), [(300, 230, 70, (232, 96, 84)), (520, 180, 90, (244, 208, 96)), (700, 280, 60, (120, 168, 196))])
    cover(os.path.join(ROOT, "covers", "lisbon.png"), (244, 140, 120), (28, 42, 78), (16, 28, 48), [(640, 240, 160, (255, 196, 140))])
    icon(os.path.join(ROOT, "icon.png"), 512, False)
    icon(os.path.join(ROOT, "adaptive-icon.png"), 512, False)
    icon(os.path.join(ROOT, "splash-icon.png"), 512, True)
    icon(os.path.join(ROOT, "favicon.png"), 64, False)
    print("assets ready")
