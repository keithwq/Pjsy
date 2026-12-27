"""
Upgrade Hero Wen Zhengming Gongbi 2K Textures (Zero-Blur, Zero-Moiré):
1. wumen_bark_2k.png + wumen_bark_nrm_2k.png:
   Authentic deep vertical fissured century-old Ginkgo bark in Wen Zhengming 解索皴 & 枯笔飞白 style!
2. wumen_silk_paper_1k.png:
   Authentic organic Ming Dynasty hand-loomed Shu-Juan silk fibers & slubs (ZERO checkerboard moiré!).
3. wumen_ginkgo_cluster_2k.png & wumen_cypress_cluster_2k.png:
   Rich watercolor-washed Gongbi botanical clusters with translucent mineral glaze, soft pigment pooling,
   and organic hand-brushed brushwork (NO flat vector fills!).
"""
import math
import os
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = r"d:\平江实验学校\public\assets\textures"
os.makedirs(OUT_DIR, exist_ok=True)


def tileable_noise_2d(h: int, w: int, gx: int, gy: int, seed: int) -> np.ndarray:
    """Fast vectorized seamless periodic 2D value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    grid = rng.random((gy, gx), dtype=np.float32)

    ys = np.linspace(0, gy, h, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, gx, w, endpoint=False, dtype=np.float32)
    yi = np.floor(ys).astype(np.int32)
    xi = np.floor(xs).astype(np.int32)
    yf = ys - yi
    xf = xs - xi
    # Quintic smoothstep
    u = xf * xf * xf * (xf * (xf * 6.0 - 15.0) + 10.0)
    v = yf * yf * yf * (yf * (yf * 6.0 - 15.0) + 10.0)

    y0 = yi % gy
    y1 = (yi + 1) % gy
    x0 = xi % gx
    x1 = (xi + 1) % gx

    n00 = grid[np.ix_(y0, x0)]
    n10 = grid[np.ix_(y0, x1)]
    n01 = grid[np.ix_(y1, x0)]
    n11 = grid[np.ix_(y1, x1)]

    nx0 = n00 * (1.0 - u[None, :]) + n10 * u[None, :]
    nx1 = n01 * (1.0 - u[None, :]) + n11 * u[None, :]
    return nx0 * (1.0 - v[:, None]) + nx1 * v[:, None]


def height_to_normal(height: np.ndarray, strength: float = 3.5) -> Image.Image:
    """Convert seamless 2D heightfield [0,1] into crisp tangent-space RGB Normal Map."""
    gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nz = np.ones_like(height)
    inv_len = 1.0 / np.sqrt(gx * gx + gy * gy + nz * nz + 1e-8)
    nx = -gx * inv_len
    ny = -gy * inv_len
    nz = nz * inv_len
    rgb = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], axis=-1)
    return Image.fromarray(np.clip(rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB")


def generate_gongbi_bark_2k():
    """2048x2048 Wen Zhengming 解索皴 (unraveled-rope dry-brush) fissured century-old Ginkgo bark."""
    N = 2048
    # Strongly anisotropic vertical ridges warped sideways by sinuous organic flow
    warp_x = (
        tileable_noise_2d(N, N, 12, 4, 101) * 0.65
        + tileable_noise_2d(N, N, 24, 8, 102) * 0.35
        - 0.5
    ) * 44.0

    # Build multi-scale vertical furrowed bark ridges (解索皴)
    x_idx = np.arange(N, dtype=np.float32)[None, :]
    y_idx = np.arange(N, dtype=np.float32)[:, None]

    # Braided fissure network via domain-warped multi-frequency ridged noise
    base_f1 = tileable_noise_2d(N, N, 42, 7, 201)
    base_f2 = tileable_noise_2d(N, N, 88, 14, 202)
    base_f3 = tileable_noise_2d(N, N, 180, 28, 203)
    micro_f = tileable_noise_2d(N, N, 380, 96, 204)

    # Apply horizontal domain warp cleanly with periodic wrap
    shift_x = np.round(warp_x).astype(np.int32)
    col_warped = (np.arange(N)[None, :] + shift_x) % N
    row_idx = np.arange(N)[:, None]

    f1 = base_f1[row_idx, col_warped]
    f2 = base_f2[row_idx, col_warped]
    f3 = base_f3[row_idx, col_warped]

    # Sharp ridged crevices (0 = deep ink fissure, 1 = raised weathered bark plate)
    ridge1 = 1.0 - np.abs(f1 * 2.0 - 1.0)
    ridge2 = 1.0 - np.abs(f2 * 2.0 - 1.0)
    ridge3 = 1.0 - np.abs(f3 * 2.0 - 1.0)
    # Invert so sharp valleys become dark fissures & broad plateaus are bark ridges
    crevice1 = np.power(np.clip(1.0 - ridge1, 0.0, 1.0), 0.55)
    crevice2 = np.power(np.clip(1.0 - ridge2, 0.0, 1.0), 0.65)
    crevice3 = np.power(np.clip(1.0 - ridge3, 0.0, 1.0), 0.72)

    # Horizontal bark plate cracks (scale cracking)
    horiz_crack = tileable_noise_2d(N, N, 24, 68, 205)
    plate_split = np.clip((horiz_crack - 0.14) / 0.16, 0.0, 1.0)

    height = np.clip(
        0.52 * crevice1 + 0.28 * crevice2 + 0.14 * crevice3 + 0.06 * micro_f,
        0.0, 1.0,
    ) * (0.86 + 0.14 * plate_split)

    # Dry-brush Wen Zhengming bristle streaks (枯笔皴擦) painted onto height & ink mask
    ink_fissure = np.clip(1.0 - np.power(height, 1.45), 0.0, 1.0)
    dry_highlight = np.clip((height - 0.58) / 0.42, 0.0, 1.0) * (0.65 + 0.35 * micro_f)

    # Subtle mineral malachite moss flecks tucked into damp crevices (soft organic dispersion, zero blocky patches)
    moss_patch = (
        tileable_noise_2d(N, N, 16, 16, 301) * 0.55
        + tileable_noise_2d(N, N, 52, 52, 302) * 0.30
        + tileable_noise_2d(N, N, 140, 140, 303) * 0.15
    )
    moss_mask = np.clip((moss_patch - 0.56) / 0.24, 0.0, 1.0) ** 1.4 * np.clip(1.05 - height * 1.15, 0.0, 1.0)

    # Wen Zhengming ink-wash bark color palette (deep pine-soot sepia -> warm umber -> pale ochre-grey ridge)
    col_crevice = np.array([46.0, 36.0, 29.0], dtype=np.float32)    # 焦墨裂隙
    col_mid = np.array([106.0, 84.0, 66.0], dtype=np.float32)       # 苍褐树皮
    col_ridge = np.array([148.0, 126.0, 104.0], dtype=np.float32)   # 枯笔飞白高脊
    col_moss = np.array([78.0, 108.0, 88.0], dtype=np.float32)      # 石绿苔痕

    rgb = col_mid[None, None, :] * (1.0 - ink_fissure[:, :, None]) + col_crevice[None, None, :] * ink_fissure[:, :, None]
    rgb = rgb * (1.0 - dry_highlight[:, :, None] * 0.65) + col_ridge[None, None, :] * (dry_highlight[:, :, None] * 0.65)
    rgb = rgb * (1.0 - moss_mask[:, :, None] * 0.58) + col_moss[None, None, :] * (moss_mask[:, :, None] * 0.58)

    # Add fine hand-brushed dry-ink Cun strokes via PIL overlay
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")
    draw = ImageDraw.Draw(img, "RGBA")
    rng = random.Random(20261226)
    for _ in range(1800):
        x0 = rng.randint(0, N - 1)
        y0 = rng.randint(0, N - 1)
        length = rng.randint(45, 220)
        pts = [(x0, y0)]
        cx, cy = float(x0), float(y0)
        for _s in range(6):
            cx += rng.uniform(-5.5, 5.5)
            cy += length / 6.0
            pts.append((cx, cy))
        is_dark = rng.random() < 0.68
        stroke_col = (34, 26, 20, rng.randint(55, 130)) if is_dark else (174, 156, 132, rng.randint(35, 85))
        draw.line(pts, fill=stroke_col, width=rng.randint(1, 3))

    out_col = os.path.join(OUT_DIR, "wumen_bark_2k.png")
    out_nrm = os.path.join(OUT_DIR, "wumen_bark_nrm_2k.png")
    img.save(out_col, optimize=True)
    height_to_normal(height, strength=7.5).save(out_nrm, optimize=True)
    print(f"Saved upgraded Gongbi fissured bark: {out_col} + normal map")


def generate_authentic_silk_1k():
    """
    1024x1024 Authentic Ming Dynasty Hand-Loomed Shu-Juan Silk (明代熟绢天然纤维)
    - ZERO mechanical checkerboard moiré!
    - Subtle randomized organic warp/weft thread slubs + warm archival fiber clouding centered around 0.5.
    """
    N = 1024
    rng = np.random.default_rng(777)

    # Organic per-thread thickness variation (hand-spun raw silk slubs, NOT uniform sine wave!)
    warp_threads = rng.normal(0.0, 1.0, (1, N)).astype(np.float32)
    weft_threads = rng.normal(0.0, 1.0, (N, 1)).astype(np.float32)

    # Smooth along thread axis so each thread runs continuously with subtle hand-loomed knots
    warp_mod = tileable_noise_2d(N, N, 256, 16, 401) - 0.5
    weft_mod = tileable_noise_2d(N, N, 16, 256, 402) - 0.5

    # Ultra-fine paper/silk fiber tooth + gentle warm pigment clouding
    fine_grain = tileable_noise_2d(N, N, 256, 256, 403) - 0.5
    warm_cloud = tileable_noise_2d(N, N, 8, 8, 404) - 0.5
    mid_cloud = tileable_noise_2d(N, N, 24, 24, 405) - 0.5

    # Combine with subtle organic contrast (mean ~0.50, std ~0.07 -> silk warmth without screen-door grid!)
    silk = (
        0.50
        + 0.055 * np.clip(warp_threads * 0.35 + warp_mod * 1.1, -1.0, 1.0)
        + 0.055 * np.clip(weft_threads * 0.35 + weft_mod * 1.1, -1.0, 1.0)
        + 0.060 * fine_grain
        + 0.085 * warm_cloud
        + 0.055 * mid_cloud
    )

    # Subtle warm ivory silk hue variation (slightly warmer threads vs cooler pale silk)
    r = np.clip((silk + 0.015 * warm_cloud) * 255.0, 0, 255)
    g = np.clip((silk) * 255.0, 0, 255)
    b = np.clip((silk - 0.022 * warm_cloud) * 255.0, 0, 255)
    rgb = np.stack([r, g, b], axis=-1).astype(np.uint8)

    img = Image.fromarray(rgb, mode="RGB").filter(ImageFilter.GaussianBlur(radius=0.45))
    out_path = os.path.join(OUT_DIR, "wumen_silk_paper_1k.png")
    img.save(out_path, optimize=True)
    print(f"Saved organic Ming Shu-Juan silk: {out_path}")


def draw_watercolor_ginkgo_leaf(canvas: Image.Image, cx: float, cy: float, radius: float,
                                angle_rad: float, base_rgb, rim_rgb, vein_rgba, rng: random.Random):
    """Paint a single Gongbi watercolor ginkgo fan leaf with mineral pigment wash & fine tapered veins."""
    pad = int(radius * 1.6)
    sz = pad * 2
    layer = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    ox, oy = pad, pad

    # Curved organic petiole stem
    stem_len = radius * rng.uniform(0.32, 0.48)
    sx = ox - math.cos(angle_rad) * stem_len
    sy = oy - math.sin(angle_rad) * stem_len
    mid_sx = 0.5 * (sx + ox) - math.sin(angle_rad) * radius * rng.uniform(-0.08, 0.08)
    mid_sy = 0.5 * (sy + oy) + math.cos(angle_rad) * radius * rng.uniform(-0.08, 0.08)
    draw.line([(sx, sy), (mid_sx, mid_sy), (ox, oy)], fill=(108, 72, 32, 220), width=max(2, int(radius * 0.036)))

    fan_half = math.radians(rng.uniform(52, 64))
    steps = 26
    notch_depth = rng.uniform(0.18, 0.30)
    notch_pos = rng.uniform(0.45, 0.55)
    poly = [(ox, oy)]
    for i in range(steps + 1):
        u = i / steps
        a = angle_rad - fan_half + u * (2.0 * fan_half)
        # Organic scalloped leaf margin
        scallop = 1.0 + 0.045 * math.sin(u * math.pi * 7.0 + rng.uniform(0, 0.2))
        d_mid = abs(u - notch_pos)
        if d_mid < 0.14:
            scallop -= notch_depth * ((1.0 - d_mid / 0.14) ** 1.5)
        shoulder = math.sin(u * math.pi) ** 0.22
        rr = radius * scallop * (0.82 + 0.18 * shoulder)
        poly.append((ox + math.cos(a) * rr, oy + math.sin(a) * rr))
    poly.append((ox, oy))

    # 1. Outer mineral pigment pooling rim (三矾九染水渍边)
    draw.polygon(poly, fill=(*rim_rgb, 248))
    # 2. Inner luminous mineral gold wash (slightly shrunken for soft edge pooling!)
    inner = [(ox + (p[0] - ox) * 0.87, oy + (p[1] - oy) * 0.87) for p in poly]
    draw.polygon(inner, fill=(*base_rgb, 232))
    # 3. Warm ochre throat wash near petiole base
    throat = [(ox + (p[0] - ox) * 0.42, oy + (p[1] - oy) * 0.42) for p in poly]
    throat_col = (max(0, rim_rgb[0] - 18), max(0, rim_rgb[1] - 22), max(0, rim_rgb[2] - 8), 165)
    draw.polygon(throat, fill=throat_col)

    # 4. Soft watercolor bleed blur inside leaf before crisp ink veins
    layer = layer.filter(ImageFilter.GaussianBlur(radius=0.75))
    draw2 = ImageDraw.Draw(layer)

    # 5. Fine dichotomous ginkgo fan veins (工笔细丝叶脉)
    for k in range(-4, 5):
        va = angle_rad + k * (fan_half / 4.8)
        vr = radius * rng.uniform(0.70, 0.86)
        vx = ox + math.cos(va) * vr
        vy = oy + math.sin(va) * vr
        draw2.line([(ox, oy), (vx, vy)], fill=vein_rgba, width=max(1, int(radius * 0.014)))

    # 6. Delicate broken Gongbi warm-sepia outline (never heavy black!)
    draw2.line(poly, fill=(122, 78, 28, 148), width=max(1, int(radius * 0.020)), joint="curve")

    canvas.alpha_composite(layer, (int(cx - pad), int(cy - pad)))


def generate_gongbi_ginkgo_cluster_2k():
    """2048x2048 Wen Zhengming Gongbi Watercolor Golden Ginkgo Branch Cluster."""
    W = 2048
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(20261226)

    # Gnarled pine-soot ink twigs (焦墨枯枝)
    twig_pts = []
    branches = [
        [(1024, 1820), (1010, 1460), (960, 1080), (1015, 680), (1040, 390)],
        [(1010, 1460), (710, 1210), (470, 960), (340, 740)],
        [(1010, 1460), (1340, 1220), (1580, 980), (1710, 760)],
        [(975, 1140), (670, 820), (520, 520)],
        [(985, 1080), (1330, 800), (1510, 500)],
        [(1012, 1580), (680, 1470), (430, 1340)],
        [(1020, 1580), (1360, 1460), (1610, 1330)],
    ]
    for br in branches:
        for i in range(len(br) - 1):
            w = max(5, 22 - i * 4)
            draw.line([br[i], br[i + 1]], fill=(72, 50, 32, 238), width=w)
            draw.line([(br[i][0] + 2, br[i][1]), (br[i + 1][0] + 2, br[i + 1][1])],
                      fill=(116, 86, 56, 150), width=max(2, w // 3))
            for t in (0.3, 0.65, 1.0):
                twig_pts.append((
                    br[i][0] + (br[i + 1][0] - br[i][0]) * t,
                    br[i][1] + (br[i + 1][1] - br[i][1]) * t,
                ))

    # Rich layered Gongbi mineral gold & autumn olive-gold palettes
    tiers = [
        (68, (186, 124, 34), (158, 98, 24), (128, 82, 22, 110), (140, 210)),   # deep ochre back leaves
        (16, (162, 152, 62), (132, 126, 46), (102, 96, 36, 100), (130, 185)),  # subtle autumn yellow-green leaves
        (78, (226, 176, 62), (198, 138, 36), (156, 102, 28, 118), (125, 195)), # SPEC #E4B444 mineral gold
        (46, (244, 212, 108), (222, 172, 58), (166, 116, 36, 105), (105, 170)), # sunlit pale gold tips
    ]
    for count, base_rgb, rim_rgb, vein_rgba, (rmin, rmax) in tiers:
        for _ in range(count):
            bx, by = rng.choice(twig_pts)
            lx = bx + rng.uniform(-190, 190)
            ly = by + rng.uniform(-175, 175)
            if math.hypot(lx - 1024, ly - 980) > 740:
                continue
            ang = math.atan2(ly - 1120, lx - 1024) + rng.uniform(-0.95, 0.95)
            rad = rng.uniform(rmin, rmax)
            draw_watercolor_ginkgo_leaf(img, lx, ly, rad, ang, base_rgb, rim_rgb, vein_rgba, rng)

    out_path = os.path.join(OUT_DIR, "wumen_ginkgo_cluster_2k.png")
    img.save(out_path, optimize=True)
    print(f"Saved upgraded Gongbi watercolor ginkgo cluster: {out_path}")


def generate_gongbi_cypress_cluster_2k():
    """2048x2048 Wen Zhengming Gongbi 柏叶点 (soft feathered malachite/huaqing cypress cluster)."""
    W = 2048
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(20261227)

    # Subtle gnarled dark-bark interior twigs
    for ang_deg in (-36, -18, 0, 18, 36):
        a = math.radians(-90 + ang_deg)
        draw.line([(1024, 1760), (1024 + math.cos(a) * 680, 1760 + math.sin(a) * 680)],
                  fill=(62, 48, 38, 220), width=16)

    # Organic feathered brushstroke cypress needle fans (soft Gongbi ink-wash dabs, NO sharp triangles!)
    layers = [
        (165, (38, 66, 63, 240), (50, 82, 74, 220), (170, 290)),   # deep mineral huaqing #2F4C49
        (175, (64, 102, 85, 236), (82, 122, 98, 220), (150, 260)), # stone-green #4D7461
        (110, (96, 138, 108, 225), (126, 166, 128, 210), (120, 210)), # sunlit malachite tips
    ]
    for count, col_base, col_tip, (lmin, lmax) in layers:
        for _ in range(count):
            r = rng.uniform(0, 620)
            th = rng.uniform(0, math.tau)
            cx = 1024 + math.cos(th) * r * 0.88
            cy = 1040 + math.sin(th) * r * 0.90
            length = rng.uniform(lmin, lmax)
            ang = -math.pi * 0.5 + (cx - 1024) / 1100.0 * 0.65 + rng.uniform(-0.32, 0.32)

            # Paint soft organic fan of 7 slender calligraphic brush strokes
            for k in range(-3, 4):
                sa = ang + k * 0.13 + rng.uniform(-0.04, 0.04)
                sl = length * (1.0 - 0.12 * abs(k))
                ex = cx + math.cos(sa) * sl
                ey = cy + math.sin(sa) * sl
                mx = 0.5 * (cx + ex) - math.sin(sa) * sl * 0.06
                my = 0.5 * (cy + ey) + math.cos(sa) * sl * 0.06
                col = col_tip if abs(k) <= 1 and rng.random() < 0.45 else col_base
                draw.line([(cx, cy), (mx, my), (ex, ey)], fill=col, width=max(5, int(sl * 0.068)))
                # Soft rounded brush tip dot (点叶)
                rad_d = max(4, int(sl * 0.045))
                draw.ellipse([ex - rad_d, ey - rad_d, ex + rad_d, ey + rad_d], fill=col_tip)

    img = img.filter(ImageFilter.GaussianBlur(radius=0.55))
    out_path = os.path.join(OUT_DIR, "wumen_cypress_cluster_2k.png")
    img.save(out_path, optimize=True)
    print(f"Saved upgraded Gongbi cypress cluster: {out_path}")


if __name__ == "__main__":
    generate_gongbi_bark_2k()
    generate_authentic_silk_1k()
    generate_gongbi_ginkgo_cluster_2k()
    generate_gongbi_cypress_cluster_2k()
