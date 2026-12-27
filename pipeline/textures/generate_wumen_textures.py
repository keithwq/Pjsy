import math
import os
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT_DIR = r"d:\平江实验学校\public\assets\textures"
os.makedirs(OUT_DIR, exist_ok=True)


def find_calligraphy_font(size: int):
    candidates = [
        r"C:\Windows\Fonts\STXINGKA.TTF",
        r"C:\Windows\Fonts\STKAITI.TTF",
        r"C:\Windows\Fonts\simkai.ttf",
        r"C:\Windows\Fonts\STLITI.TTF",
        r"C:\Windows\Fonts\simfang.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def draw_ginkgo_leaf(draw: ImageDraw.ImageDraw, cx: float, cy: float, radius: float,
                     angle_rad: float, fill_col, edge_col, vein_col, has_notch: bool = True):
    """Draw a botanical bilobed fan-shaped ginkgo leaf with delicate radial veins."""
    # Stem base point
    stem_len = radius * 0.38
    sx = cx - math.cos(angle_rad) * stem_len
    sy = cy - math.sin(angle_rad) * stem_len

    # Fan arc from -62 deg to +62 deg around angle_rad
    fan_half = math.radians(58)
    steps = 18
    poly = [(cx, cy)]
    for i in range(steps + 1):
        u = i / steps  # 0..1
        a = angle_rad - fan_half + u * (2 * fan_half)
        # Subtle organic undulation + central bilobed notch
        r_mod = 1.0 + 0.04 * math.sin(u * math.pi * 5.0)
        if has_notch:
            dist_mid = abs(u - 0.5)
            if dist_mid < 0.14:
                notch = (1.0 - dist_mid / 0.14) ** 1.6
                r_mod -= 0.24 * notch
        # Smooth shoulders near edges
        edge_taper = math.sin(u * math.pi) ** 0.18
        rr = radius * r_mod * (0.86 + 0.14 * edge_taper)
        poly.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    poly.append((cx, cy))

    # Draw delicate petiole stem
    draw.line([(sx, sy), (cx, cy)], fill=edge_col, width=max(2, int(radius * 0.045)))

    # Filled fan body
    draw.polygon(poly, fill=fill_col)

    # Inner sunlit pigment wash near outer fan rim (painterly 2-tone mineral glaze)
    highlight_col = (
        min(255, fill_col[0] + 22),
        min(255, fill_col[1] + 20),
        min(255, fill_col[2] + 12),
        140,
    )
    inner_poly = [(cx + (p[0] - cx) * 0.35, cy + (p[1] - cy) * 0.35) for p in poly]
    # Keep outer rim bright, inner base slightly deeper ochre
    base_shade = (
        max(0, fill_col[0] - 26),
        max(0, fill_col[1] - 32),
        max(0, fill_col[2] - 14),
        150,
    )
    draw.polygon(inner_poly, fill=base_shade)

    # Delicate radiating ginkgo dichotomous veins (fine brush)
    for k in range(-3, 4):
        va = angle_rad + k * math.radians(15.5)
        vr = radius * (0.72 if abs(k) <= 1 else 0.80)
        vx = cx + math.cos(va) * vr
        vy = cy + math.sin(va) * vr
        draw.line([(cx, cy), (vx, vy)], fill=vein_col, width=max(1, int(radius * 0.018)))

    # Soft fine-brush Gongbi outline (warm sepia-gold, NEVER harsh black!)
    draw.line(poly, fill=edge_col, width=max(1, int(radius * 0.028)), joint="curve")


def generate_ginkgo_cluster():
    """1024x1024 Wen Zhengming fine-brush golden ginkgo botanical spray cluster."""
    W = 1024
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(20260518)

    # Subtle dark-umber branches radiating from lower-center
    branch_col = (94, 66, 40, 235)
    twig_tips = []
    main_branches = [
        [(512, 920), (508, 720), (485, 520), (510, 310), (520, 175)],
        [(508, 720), (350, 610), (220, 480), (155, 360)],
        [(508, 720), (675, 615), (795, 495), (860, 370)],
        [(495, 560), (340, 400), (260, 250)],
        [(498, 530), (670, 390), (765, 240)],
        [(505, 790), (340, 740), (210, 680)],
        [(512, 790), (680, 735), (810, 665)],
    ]
    for br in main_branches:
        for i in range(len(br) - 1):
            w = max(4, 14 - i * 3)
            draw.line([br[i], br[i + 1]], fill=branch_col, width=w)
            # Sample attachment points along branch
            for t in (0.35, 0.7, 1.0):
                px = br[i][0] + (br[i + 1][0] - br[i][0]) * t
                py = br[i][1] + (br[i + 1][1] - br[i][1]) * t
                twig_tips.append((px, py))

    # Wen Zhengming mineral gold ginkgo palette (SPEC §4.1: #E4B444 / #C98A26 + sunlit & olive accents)
    back_palette = [
        (196, 132, 34, 255),  # warm ochre gold (#C48422)
        (206, 145, 42, 255),  # #CE912A
        (182, 146, 54, 255),  # subtle autumn olive-gold
        (214, 158, 48, 255),
    ]
    mid_palette = [
        (228, 180, 68, 255),  # SPEC #E4B444
        (234, 190, 76, 255),  # luminous mineral gold
        (218, 162, 52, 255),
        (238, 198, 88, 255),
    ]
    top_palette = [
        (244, 212, 112, 255),  # sunlit pale gold
        (236, 196, 84, 255),
        (248, 222, 128, 255),
    ]

    edge_warm = (138, 88, 28, 185)
    vein_warm = (162, 108, 34, 135)

    # Layer 1: deeper warm ochre leaves (back layer for lush volume)
    for _ in range(52):
        bx, by = rng.choice(twig_tips)
        lx = bx + rng.uniform(-95, 95)
        ly = by + rng.uniform(-85, 85)
        # Keep cleanly inside circular spray envelope (no clipped square edges!)
        if math.hypot(lx - 512, ly - 490) > 365:
            continue
        ang = math.atan2(ly - 540, lx - 512) + rng.uniform(-0.85, 0.85)
        rad = rng.uniform(74, 112)
        draw_ginkgo_leaf(draw, lx, ly, rad, ang, rng.choice(back_palette), edge_warm, vein_warm, rng.random() > 0.25)

    # Layer 2: main SPEC mineral gold leaves
    for _ in range(62):
        bx, by = rng.choice(twig_tips)
        lx = bx + rng.uniform(-80, 80)
        ly = by + rng.uniform(-75, 75)
        if math.hypot(lx - 512, ly - 490) > 355:
            continue
        ang = math.atan2(ly - 560, lx - 512) + rng.uniform(-0.9, 0.9)
        rad = rng.uniform(66, 102)
        draw_ginkgo_leaf(draw, lx, ly, rad, ang, rng.choice(mid_palette), edge_warm, vein_warm, rng.random() > 0.2)

    # Layer 3: sunlit outer crown golden tips
    for _ in range(34):
        bx, by = rng.choice(twig_tips)
        lx = bx + rng.uniform(-70, 70)
        ly = by + rng.uniform(-80, 55)
        if math.hypot(lx - 512, ly - 470) > 345:
            continue
        ang = -math.pi * 0.5 + rng.uniform(-1.1, 1.1)
        rad = rng.uniform(58, 92)
        draw_ginkgo_leaf(draw, lx, ly, rad, ang, rng.choice(top_palette), (156, 108, 38, 170), vein_warm, True)

    out_path = os.path.join(OUT_DIR, "wumen_ginkgo_cluster.png")
    img.save(out_path)
    print(f"Saved {out_path}")


def generate_single_ginkgo_leaf():
    """512x512 crisp single golden ginkgo leaf for falling particle sprites."""
    W = 512
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw_ginkgo_leaf(
        draw,
        cx=256,
        cy=350,
        radius=250,
        angle_rad=-math.pi * 0.5,
        fill_col=(236, 192, 74, 255),
        edge_col=(145, 96, 30, 210),
        vein_col=(172, 118, 38, 150),
        has_notch=True,
    )
    out_path = os.path.join(OUT_DIR, "wumen_single_ginkgo_leaf.png")
    img.save(out_path)
    print(f"Saved {out_path}")


def draw_cypress_spray(draw: ImageDraw.ImageDraw, cx: float, cy: float, length: float,
                       angle_rad: float, col, tip_col):
    """Wen Zhengming Gongbi upright cypress scale-leaf sprig (攒针柏叶点)."""
    ex = cx + math.cos(angle_rad) * length
    ey = cy + math.sin(angle_rad) * length
    perp_x = -math.sin(angle_rad)
    perp_y = math.cos(angle_rad)

    # Central shoot
    draw.line([(cx, cy), (ex, ey)], fill=col, width=max(4, int(length * 0.10)))
    # Paired scale leaflets fanning upward along shoot
    n_pairs = 6
    for i in range(1, n_pairs + 1):
        t = i / n_pairs
        px = cx + (ex - cx) * t
        py = cy + (ey - cy) * t
        leaf_len = length * (0.42 - 0.22 * t)
        for side in (-1, 1):
            la = angle_rad + side * math.radians(34 - 10 * t)
            lx = px + math.cos(la) * leaf_len
            ly = py + math.sin(la) * leaf_len
            c = tip_col if i >= n_pairs - 1 else col
            # Tapered brush stroke polygon
            w0 = max(3, length * 0.065 * (1.0 - 0.35 * t))
            dx_p = -math.sin(la) * w0
            dy_p = math.cos(la) * w0
            poly = [
                (px - dx_p, py - dy_p),
                (px + dx_p, py + dy_p),
                (lx, ly),
            ]
            draw.polygon(poly, fill=c)


def generate_cypress_cluster():
    """1024x1024 Wen Zhengming stone-green & mineral-indigo cypress spray cluster."""
    W = 1024
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(20260711)

    # SPEC §4.1: Stone-green / Huaqing indigo (#4D7461 -> #2F4C49)
    deep_cols = [(42, 72, 68, 255), (47, 76, 73, 255), (54, 84, 75, 255)]
    mid_cols = [(68, 108, 90, 255), (77, 116, 97, 255), (84, 126, 102, 255)]
    tip_cols = [(106, 148, 118, 255), (122, 162, 126, 255), (96, 138, 110, 255)]

    # Layer 1: deep mineral indigo-green core
    for _ in range(95):
        r = rng.uniform(0, 320)
        th = rng.uniform(0, math.tau)
        x = 512 + math.cos(th) * r * 0.92
        y = 530 + math.sin(th) * r * 0.95
        ang = -math.pi * 0.5 + (x - 512) / 520.0 * 0.85 + rng.uniform(-0.35, 0.35)
        draw_cypress_spray(draw, x, y, rng.uniform(95, 165), ang, rng.choice(deep_cols), rng.choice(mid_cols))

    # Layer 2: stone-green mid-foliage
    for _ in range(95):
        r = rng.uniform(0, 310)
        th = rng.uniform(0, math.tau)
        x = 512 + math.cos(th) * r * 0.9
        y = 515 + math.sin(th) * r * 0.92
        ang = -math.pi * 0.5 + (x - 512) / 500.0 * 0.8 + rng.uniform(-0.3, 0.3)
        draw_cypress_spray(draw, x, y, rng.uniform(85, 148), ang, rng.choice(mid_cols), rng.choice(tip_cols))

    # Layer 3: sunlit celadon-malachite upper tips
    for _ in range(55):
        r = rng.uniform(0, 290)
        th = rng.uniform(0, math.tau)
        x = 512 + math.cos(th) * r * 0.88
        y = 485 + math.sin(th) * r * 0.88
        ang = -math.pi * 0.5 + (x - 512) / 500.0 * 0.7 + rng.uniform(-0.25, 0.25)
        draw_cypress_spray(draw, x, y, rng.uniform(70, 125), ang, rng.choice(mid_cols), rng.choice(tip_cols))

    out_path = os.path.join(OUT_DIR, "wumen_cypress_cluster.png")
    img.save(out_path)
    print(f"Saved {out_path}")


def generate_plaques():
    """Generate crisp gold-on-indigo-lacquer Dacheng Hall plaques ('德润文光' & upper '大成殿')."""
    # 1. Main horizontal plaque: 德润文光 (1024x384)
    W, H = 1024, 384
    img = Image.new("RGB", (W, H), (30, 34, 38))
    draw = ImageDraw.Draw(img)

    # Subtle horizontal wood-lacquer striation
    rng = random.Random(800)
    for y in range(0, H, 2):
        delta = rng.randint(-4, 4)
        col = (max(18, 30 + delta), max(20, 34 + delta), max(24, 38 + delta))
        draw.line([(0, y), (W, y)], fill=col, width=2)

    # Outer carved chestnut-gold frame & inner gold fillet
    draw.rectangle([8, 8, W - 9, H - 9], outline=(168, 122, 46), width=14)
    draw.rectangle([28, 28, W - 29, H - 29], outline=(228, 180, 68), width=5)
    # Corner fret accents
    for cx, cy in [(42, 42), (W - 42, 42), (42, H - 42), (W - 42, H - 42)]:
        draw.rectangle([cx - 10, cy - 10, cx + 10, cy + 10], outline=(228, 180, 68), width=3)

    font_main = find_calligraphy_font(176)
    chars = ["德", "润", "文", "光"]
    xs = [152, 372, 592, 812]
    for ch, cx in zip(chars, xs):
        bbox = draw.textbbox((0, 0), ch, font=font_main)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        tx = cx - tw / 2 - bbox[0]
        ty = H / 2 - th / 2 - bbox[1] - 4
        # Warm embossed shadow
        draw.text((tx + 4, ty + 5), ch, font=font_main, fill=(115, 76, 20))
        # Luminous mineral gold leaf
        draw.text((tx, ty), ch, font=font_main, fill=(242, 204, 96))

    # Small vermilion seal stamp cleanly separated on right margin
    draw.rectangle([934, 244, 964, 294], fill=(176, 52, 38), outline=(210, 82, 60), width=2)

    out_main = os.path.join(OUT_DIR, "plaque_derunwenguang.png")
    img.save(out_main)
    print(f"Saved {out_main}")

    # 2. Upper vertical tablet between eaves: 大成殿 (384x512)
    W2, H2 = 384, 512
    img2 = Image.new("RGB", (W2, H2), (34, 40, 56))
    draw2 = ImageDraw.Draw(img2)
    draw2.rectangle([10, 10, W2 - 11, H2 - 11], outline=(168, 56, 40), width=14)
    draw2.rectangle([28, 28, W2 - 29, H2 - 29], outline=(228, 180, 68), width=5)

    font_v = find_calligraphy_font(118)
    for ch, cy in zip(["大", "成", "殿"], [118, 256, 394]):
        bbox = draw2.textbbox((0, 0), ch, font=font_v)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        tx = W2 / 2 - tw / 2 - bbox[0]
        ty = cy - th / 2 - bbox[1]
        draw2.text((tx + 3, ty + 4), ch, font=font_v, fill=(108, 72, 18))
        draw2.text((tx, ty), ch, font=font_v, fill=(242, 204, 96))

    out_upper = os.path.join(OUT_DIR, "plaque_upper_tablet.png")
    img2.save(out_upper)
    print(f"Saved {out_upper}")


if __name__ == "__main__":
    generate_ginkgo_cluster()
    generate_single_ginkgo_leaf()
    generate_cypress_cluster()
    generate_plaques()
