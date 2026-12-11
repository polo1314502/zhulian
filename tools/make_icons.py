#!/usr/bin/env python3
"""畫 PWA 圖示。只使用標準函式庫。"""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "icons"

# 由後往前畫：先大顆，再疊小顆。
ORBS = [
    (0.50, 0.48, 0.20, (226, 61, 61)),
    (0.30, 0.64, 0.15, (58, 125, 224)),
    (0.70, 0.64, 0.15, (47, 191, 113)),
    (0.38, 0.32, 0.11, (245, 197, 24)),
    (0.64, 0.32, 0.11, (160, 92, 255)),
]


def chunk(tag, data):
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def blend(dst, src):
    sr, sg, sb, sa = src
    if sa <= 0:
        return dst
    dr, dg, db, da = dst
    sa /= 255.0
    da /= 255.0
    out_a = sa + da * (1 - sa)
    if out_a <= 0:
        return (0, 0, 0, 0)
    out_r = (sr * sa + dr * da * (1 - sa)) / out_a
    out_g = (sg * sa + dg * da * (1 - sa)) / out_a
    out_b = (sb * sa + db * da * (1 - sa)) / out_a
    return (
        int(out_r + 0.5),
        int(out_g + 0.5),
        int(out_b + 0.5),
        int(out_a * 255 + 0.5),
    )


def sample(px, py, size):
    color = (18, 20, 24, 255)
    nx = px / size
    ny = py / size
    for ox, oy, rad, rgb in ORBS:
        dx = nx - ox
        dy = ny - oy
        dist = (dx * dx + dy * dy) ** 0.5
        if dist > rad:
            continue
        color = blend(color, (*rgb, 255))
        highlight = ((nx - (ox - rad * 0.28)) ** 2 + (ny - (oy - rad * 0.32)) ** 2) ** 0.5
        if highlight <= rad * 0.36:
            color = blend(color, (255, 255, 255, 100))
        if dist >= rad - 0.015:
            color = blend(color, (255, 255, 255, 80))
    return color


def render(size):
    samples = 2 if size >= 64 else 1
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(samples):
                for sx in range(samples):
                    px = x + (sx + 0.5) / samples
                    py = y + (sy + 0.5) / samples
                    color = sample(px, py, size)
                    for index in range(4):
                        acc[index] += color[index]
            count = samples * samples
            raw.extend(int(value / count + 0.5) for value in acc)
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for size, name in (
        (32, "icon-32.png"),
        (180, "icon-180.png"),
        (192, "icon-192.png"),
        (512, "icon-512.png"),
    ):
        path = OUT / name
        path.write_bytes(render(size))
        print(f"{path.name} {path.stat().st_size}")


if __name__ == "__main__":
    main()
