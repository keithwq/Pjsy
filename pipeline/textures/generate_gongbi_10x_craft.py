r"""
Museum-Grade 10x Wu School Gongbi Craft Texture Synthesizer (PIL + NumPy):
Generates 3 dedicated high-detail craft assets in `public/assets/textures/` that keep 100%
Ming Wu School Xuan-paper watercolor & mineral-ink artistry (ZERO cold photographic PBR):
  1. `wumen_craft_micro_2k.png` (1024x1024 seamless RGBA tileable craft detail atlas):
     - R: Chiseled Suzhou Jinshan granite axe-marks (`剁斧细凿`) + feldspar mineral grain
     - G: Aged nanmu/chestnut hardwood vessel grain + antique lacquer craquelure (`木纹大漆断纹`)
     - B: Wen Zhengming `解索皴` braided peeling cypress/ginkgo bark ridges + dry-brush streaks
     - A: Hand-troweled Suzhou oyster-shell plaster micro-relief + fine Ming Shu-Juan silk weave
  2. `danbi_cloud_relief.png` (1024x1536 RGB carved Jinshan granite `海水江崖祥云文光` Danbi relief):
     - R/G/B encodes hand-carved Wu School granite albedo + recessed Huaqing carving depth
       (used with derivative bump mapping in GLSL3 for crisp raking-sun relief!)
  3. `suzhou_beam_caihua.png` (2048x512 RGB scholarly Qing Suzhou Confucian Temple `苏式雅致箍头彩画`):
     - Restrained deep chestnut lacquer ground + antique mineral-gold & azurite-malachite fret borders
       and scholarly scroll cartouches (`苏式青绿点金退晕彩画`, never garish palace neon!)
"""
import math
import os
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = r"d:\平江实验学校\public\assets\textures"
os.makedirs(OUT_DIR, exist_ok=True)


def tileable_noise_2d(h: int, w: int, gx: int, gy: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    grid = rng.random((gy, gx), dtype=np.float32)
    ys = np.linspace(0, gy, h, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, gx, w, endpoint=False, dtype=np.float32)
    yi = np.floor(ys).astype(np.int32)
    xi = np.floor(xs).astype(np.int32)
    yf = ys - yi
    xf = xs - xi
    u = xf * xf * xf * (xf * (xf * 6.0 - 15.0) + 10.0)
    v = yf * yf * yf * (yf * (yf * 6.0 - 15.0) + 10.0)
    y0, y1 = yi % gy, (yi + 1) % gy
    x0, x1 = xi % gx, (xi + 1) % gx
    n00 = grid[np.ix_(y0, x0)]
    n10 = grid[np.ix_(y0, x1)]
    n01 = grid[np.ix_(y1, x0)]
    n11 = grid[np.ix_(y1, x1)]
    nx0 = n00 * (1.0 - u[None, :]) + n10 * u[None, :]
    nx1 = n01 * (1.0 - u[None, :]) + n11 * u[None, :]
    return nx0 * (1.0 - v[:, None]) + nx1 * v[:, None]


def tileable_fbm(h: int, w: int, gx: int, gy: int, seed: int, octaves: int = 4) -> np.ndarray:
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 0.52
    norm = 0.0
    for o in range(octaves):
        acc += amp * tileable_noise_2d(h, w, gx * (2 ** o), gy * (2 ** o), seed + o * 31)
        norm += amp
        amp *= 0.5
    return acc / max(norm, 1e-6)


def generate_craft_micro_atlas():
    """1024x1024 seamless 4-channel Wu School Craft Detail Atlas."""
    N = 1024
    y = np.linspace(0, 1, N, endpoint=False, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, N, endpoint=False, dtype=np.float32)[None, :]

    # --- Channel R: Hand-chiseled Suzhou Jinshan Granite (`剁斧细凿 + 花岗岩矿物云母粒`) ---
    chisel_warp = (tileable_fbm(N, N, 8, 8, 101, 3) - 0.5) * 0.08
    # Fine parallel bush-hammered / hand-chiseled diagonal-vertical grooves
    chisel_wave = 0.5 + 0.5 * np.sin((x * 96.0 + y * 12.0 + chisel_warp * 18.0) * math.tau)
    chisel_sharp = np.power(chisel_wave, 1.35)
    # Interrupt grooves into realistic short hand-chisel strokes (`3–6cm` tool taps)
    stroke_break = tileable_noise_2d(N, N, 24, 56, 102)
    feldspar_hi = tileable_noise_2d(N, N, 192, 192, 103)
    feldspar_med = tileable_noise_2d(N, N, 64, 64, 104)
    stone_cloud = tileable_fbm(N, N, 10, 10, 105, 3)
    chan_r = np.clip(
        0.34 * (chisel_sharp * (0.45 + 0.55 * stroke_break))
        + 0.28 * feldspar_hi
        + 0.20 * feldspar_med
        + 0.18 * stone_cloud,
        0.0,
        1.0,
    )

    # --- Channel G: Aged Nanmu/Chestnut Timber Grain + Fine Lacquer Craquelure (`木纹与百年大漆断纹`) ---
    wood_warp = (tileable_fbm(N, N, 6, 3, 201, 3) - 0.5) * 0.14
    ring_phase = (x * 46.0 + wood_warp * 24.0) * math.tau
    ring_wave = 0.5 + 0.5 * np.sin(ring_phase)
    ring_fine = 0.5 + 0.5 * np.sin((x * 138.0 + wood_warp * 32.0) * math.tau)
    vessel_pore = tileable_noise_2d(N, N, 128, 20, 202)
    # Subtle antique lacquer craquelure hairlines
    crack_field = tileable_fbm(N, N, 14, 14, 203, 3)
    craquelure = 1.0 - np.clip(1.0 - np.abs(crack_field * 2.0 - 1.0) * 14.0, 0.0, 1.0) * 0.24
    chan_g = np.clip(
        (0.42 * ring_wave + 0.24 * ring_fine + 0.34 * vessel_pore) * craquelure,
        0.0,
        1.0,
    )

    # --- Channel B: Wen Zhengming `解索皴` Braided Peeling Cypress/Ginkgo Bark (`拧筋苍柏麻皮解索皴`) ---
    bark_warp = (tileable_fbm(N, N, 10, 4, 301, 3) - 0.5) * 28.0
    shift_x = np.round(bark_warp).astype(np.int32)
    col_w = (np.arange(N)[None, :] + shift_x) % N
    row_i = np.arange(N)[:, None]

    b1 = tileable_noise_2d(N, N, 34, 6, 302)[row_i, col_w]
    b2 = tileable_noise_2d(N, N, 76, 12, 303)[row_i, col_w]
    b3 = tileable_noise_2d(N, N, 160, 28, 304)[row_i, col_w]
    # Sharp fibrous crevices (0 = deep ink furrow, 1 = raised dry peeling bark strip)
    r1 = np.power(np.clip(np.abs(b1 * 2.0 - 1.0), 0.0, 1.0), 0.52)
    r2 = np.power(np.clip(np.abs(b2 * 2.0 - 1.0), 0.0, 1.0), 0.62)
    r3 = np.power(np.clip(np.abs(b3 * 2.0 - 1.0), 0.0, 1.0), 0.70)
    scale_split = np.clip((tileable_noise_2d(N, N, 20, 52, 305) - 0.14) / 0.18, 0.0, 1.0)
    bristle = tileable_noise_2d(N, N, 220, 44, 306)
    chan_b = np.clip(
        (0.48 * r1 + 0.27 * r2 + 0.15 * r3 + 0.10 * bristle) * (0.82 + 0.18 * scale_split),
        0.0,
        1.0,
    )

    # --- Channel A: Hand-Troweled Suzhou Clam-Shell Lime Plaster + Fine Ming Shu-Juan Silk Weave ---
    trowel_broad = tileable_fbm(N, N, 8, 6, 401, 4)
    trowel_arc = 0.5 + 0.5 * np.sin((x * 12.0 + y * 5.0 + trowel_broad * 5.5) * math.tau)
    lime_tooth = tileable_noise_2d(N, N, 180, 180, 402)
    # Delicate hand-loomed silk thread slubs (non-aliasing organic modulation)
    silk_warp = tileable_noise_2d(N, N, 256, 16, 403)
    silk_weft = tileable_noise_2d(N, N, 16, 256, 404)
    plaster_crack = tileable_fbm(N, N, 10, 10, 405, 3)
    hairline = 1.0 - np.clip(1.0 - np.abs(plaster_crack * 2.0 - 1.0) * 22.0, 0.0, 1.0) * 0.20
    chan_a = np.clip(
        (0.36 * trowel_broad + 0.16 * trowel_arc + 0.24 * lime_tooth + 0.12 * silk_warp + 0.12 * silk_weft) * hairline,
        0.0,
        1.0,
    )

    rgba = np.stack([chan_r, chan_g, chan_b, chan_a], axis=-1)
    img = Image.fromarray(np.clip(rgba * 255.0, 0, 255).astype(np.uint8), mode="RGBA")
    out_path = os.path.join(OUT_DIR, "wumen_craft_micro_2k.png")
    img.save(out_path, optimize=True)
    print(f"[CRAFT_10X] Saved seamless 4-channel micro-craft atlas: {out_path}")


def generate_danbi_cloud_relief():
    """
    1024x1536 High-Relief Carved Jinshan Granite Imperial Danbi Ramp (`御路丹陛 · 海水江崖祥云瑞气浮雕`).
    Strictly clips all interior reliefs inside the carved cartouche, uses smooth organic Song-Ming
    spiral cloud scrolls (`卷云如意纹`), layered rounded mountain crags (`叠嶂江崖`), and concentric
    curling sea-waves (`立水鳞波`) with weathered Jinshan granite bas-relief shading.
    """
    W, H = 1024, 1536
    height_img = Image.new("L", (W, H), 124)
    d = ImageDraw.Draw(height_img)

    # 1. Outer stepped stone frame & recessed Huiwen key-fret border (`回纹石框`)
    d.rectangle([0, 0, W - 1, H - 1], fill=182)
    d.rectangle([28, 28, W - 29, H - 29], fill=92)
    d.rectangle([44, 44, W - 45, H - 45], fill=166)
    d.rectangle([106, 106, W - 107, H - 107], fill=78)
    d.rectangle([122, 122, W - 123, H - 123], fill=178)
    d.rectangle([144, 144, W - 145, H - 145], fill=96)

    def draw_huiwen_cell(cx: int, cy: int, sz: int):
        r = sz // 2
        d.rectangle([cx - r, cy - r, cx + r, cy + r], outline=212, width=5)
        d.rectangle([cx - r + 10, cy - r + 10, cx + r - 10, cy + r - 10], outline=88, width=4)
        d.rectangle([cx - r + 17, cy - r + 17, cx + r - 17, cy + r - 17], fill=198)

    step = 60
    for x in range(78, W - 74, step):
        draw_huiwen_cell(x, 75, 44)
        draw_huiwen_cell(x, H - 75, 44)
    for y in range(136, H - 134, step):
        draw_huiwen_cell(75, y, 44)
        draw_huiwen_cell(W - 75, y, 44)

    # 2. Interior relief field rendered onto a dedicated clipped canvas so ZERO motifs cross the frame!
    inner_layer = Image.new("L", (W, H), 108)
    di = ImageDraw.Draw(inner_layer)

    # Subtle diagonal standing-water ridges (`斜立水`) at very bottom (`Y in [1255 .. 1390]`)
    for k in range(-18, 28):
        x0 = k * 34
        di.line([(x0, 1392), (x0 + 92, 1225)], fill=158, width=10)
        di.line([(x0 + 17, 1392), (x0 + 109, 1225)], fill=84, width=6)

    # Soft fan-layered classical sea-waves (`海水鳞波`) rising gracefully along bottom third
    for row in range(5):
        wy = 1335 - row * 42
        x_off = (row % 2) * 42
        for wx in range(148 - x_off, W - 120, 84):
            for r_rad, val in ((46, 82), (40, 188), (30, 96), (23, 178), (13, 106)):
                di.pieslice([wx - r_rad, wy - r_rad, wx + r_rad, wy + r_rad], 180, 360, fill=val)

    # Organic Song-Ming rounded layered mountain peaks (`叠嶂寿山江崖`, NEVER sharp pyramids!)
    def draw_mountain_lobe(cx: float, base_y: float, w_half: float, h_peak: float, bright: int):
        pts = []
        for i in range(33):
            u = (i / 32.0) * 2.0 - 1.0  # -1..+1
            px = cx + u * w_half
            # Graceful bell-curve crag with slight shoulder undulation
            shoulder = math.exp(-((abs(u) - 0.45) / 0.28) ** 2) * 0.24
            py = base_y - h_peak * (math.exp(-(u / 0.48) ** 2) * 0.88 + shoulder) * (1.0 - 0.12 * abs(u))
            pts.append((px, py))
        pts.append((cx + w_half, base_y + 20))
        pts.append((cx - w_half, base_y + 20))
        di.polygon(pts, fill=bright, outline=74)
        # Carved inner contour fold
        pts_in = [(cx + (p[0] - cx) * 0.68, base_y - (base_y - p[1]) * 0.72) for p in pts[:-2]]
        if len(pts_in) > 2:
            di.line(pts_in, fill=min(242, bright + 24), width=8, joint="curve")

    draw_mountain_lobe(W * 0.5 - 165, 1345, 145, 175, 194)
    draw_mountain_lobe(W * 0.5 + 165, 1345, 145, 175, 194)
    draw_mountain_lobe(W * 0.5 - 95, 1352, 128, 225, 206)
    draw_mountain_lobe(W * 0.5 + 95, 1352, 128, 225, 206)
    draw_mountain_lobe(W * 0.5, 1360, 155, 295, 222)

    # Flowing calligraphic carved cloud ribbons & solid spiral Ruyi scrolls (`如意流云纹`, zero hollow rings!)
    def draw_scroll_cloud(cx: float, cy: float, sc: float, flip: float = 1.0, val: int = 216):
        # Sweeping sinuous cloud tail
        pts = []
        for i in range(24):
            t = i / 23.0
            tx = cx + flip * sc * (0.15 + 2.35 * t)
            ty = cy + math.sin(t * math.pi * 1.45) * sc * 0.48 + (t ** 1.3) * sc * 0.16
            pts.append((tx, ty))
        di.line(pts, fill=76, width=max(8, int(sc * 0.50)), joint="curve")
        di.line(pts, fill=val - 12, width=max(5, int(sc * 0.34)), joint="curve")
        di.line(pts, fill=min(245, val + 18), width=max(2, int(sc * 0.12)), joint="curve")

        # Solid sculpted Ruyi head formed by overlapping soft pillows + crisp carved spiral groove!
        lobes = [
            (0.0, 0.0, 0.58),
            (-0.44 * flip, 0.20, 0.42),
            (0.42 * flip, 0.24, 0.38),
            (-0.14 * flip, -0.30, 0.36),
        ]
        for ox, oy, lr in lobes:
            lx, ly, r = cx + ox * sc, cy + oy * sc, lr * sc
            di.ellipse([lx - r - 6, ly - r - 6, lx + r + 6, ly + r + 6], fill=74)
        for ox, oy, lr in lobes:
            lx, ly, r = cx + ox * sc, cy + oy * sc, lr * sc
            di.ellipse([lx - r, ly - r, lx + r, ly + r], fill=val)
            di.ellipse([lx - r * 0.72, ly - r * 0.72, lx + r * 0.72, ly + r * 0.72], fill=min(244, val + 14))
        # Subtle carved calligraphic spiral curve inside main head
        sp_pts = []
        for k in range(18):
            a = k * 0.32
            rr = sc * 0.34 * (1.0 - k / 22.0)
            sp_pts.append((cx + flip * math.cos(a) * rr, cy + math.sin(a) * rr))
        di.line(sp_pts, fill=86, width=max(3, int(sc * 0.065)), joint="curve")

    # Sculpted Confucian Scholarly Lotus-Cloud Medallion (`团莲瑞云文光纹`) at upper center!
    mcx, mcy = W // 2, 375
    di.ellipse([mcx - 148, mcy - 148, mcx + 148, mcy + 148], fill=78)
    di.ellipse([mcx - 134, mcy - 134, mcx + 134, mcy + 134], fill=208)
    # 12 carved blooming lotus petals radiating smoothly inside medallion
    for k in range(12):
        ang = k * (math.tau / 12.0)
        px = mcx + math.cos(ang) * 86
        py = mcy + math.sin(ang) * 86
        di.ellipse([px - 32, py - 32, px + 32, py + 32], fill=82)
        di.ellipse([px - 26, py - 26, px + 26, py + 26], fill=226)
        di.ellipse([px - 14, py - 14, px + 14, py + 14], fill=242)
    di.ellipse([mcx - 62, mcy - 62, mcx + 62, mcy + 62], fill=80)
    di.ellipse([mcx - 52, mcy - 52, mcx + 52, mcy + 52], fill=232)
    di.ellipse([mcx - 28, mcy - 28, mcx + 28, mcy + 28], outline=96, width=5)

    # Flowing layered clouds rising symmetrically from sea-waves around the medallion
    for cx, cy, sc, fl, br in (
        (290, 255, 58, 1.0, 212),
        (W - 290, 255, 58, -1.0, 212),
        (268, 490, 68, 1.0, 216),
        (W - 268, 490, 68, -1.0, 216),
        (512, 600, 92, 1.0, 224),
        (345, 730, 82, -1.0, 218),
        (W - 345, 730, 82, 1.0, 218),
        (512, 855, 96, -1.0, 226),
        (295, 965, 70, 1.0, 214),
        (W - 295, 965, 70, -1.0, 214),
    ):
        draw_scroll_cloud(cx, cy, sc, fl, br)

    # Paste clipped interior cleanly inside the inner carved border [152..W-152, 152..H-152]
    clip_mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(clip_mask).rounded_rectangle([152, 152, W - 153, H - 153], radius=38, fill=255)
    height_img.paste(inner_layer, (0, 0), clip_mask)
    # Crisp inner beveled bead molding separating border from carved field
    d.rounded_rectangle([144, 144, W - 145, H - 145], radius=44, outline=218, width=10)
    d.rounded_rectangle([154, 154, W - 155, H - 155], radius=36, outline=76, width=5)

    # Soften carved stone edges like century-weathered Suzhou Jinshan granite relief
    h_blur = np.array(height_img.filter(ImageFilter.GaussianBlur(radius=3.2)), dtype=np.float32) / 255.0
    h_crisp = np.array(height_img.filter(ImageFilter.GaussianBlur(radius=1.1)), dtype=np.float32) / 255.0
    h_field = 0.55 * h_crisp + 0.45 * h_blur

    grain = tileable_fbm(H, W, 48, 72, 501, 3)
    fine = tileable_noise_2d(H, W, 220, 320, 502)
    h_field = np.clip(h_field + (grain - 0.5) * 0.065 + (fine - 0.5) * 0.04, 0.0, 1.0)

    gx = (np.roll(h_field, -2, axis=1) - np.roll(h_field, 2, axis=1)) * 2.4
    gy = (np.roll(h_field, -2, axis=0) - np.roll(h_field, 2, axis=0)) * 2.4
    relief_light = np.clip(0.88 - gx * 0.58 - gy * 0.74, 0.48, 1.20)
    cavity = np.clip((0.50 - h_field) * 1.75, 0.0, 1.0)
    convex = np.clip((h_field - 0.62) * 1.45, 0.0, 1.0)

    base_stone = np.array([232.0, 222.0, 200.0], dtype=np.float32)
    recess_ink = np.array([134.0, 135.0, 129.0], dtype=np.float32)
    dry_crest = np.array([247.0, 240.0, 224.0], dtype=np.float32)

    rgb = base_stone[None, None, :] * (1.0 - cavity[:, :, None] * 0.62) + recess_ink[None, None, :] * (cavity[:, :, None] * 0.62)
    rgb = rgb * (1.0 - convex[:, :, None] * 0.32) + dry_crest[None, None, :] * (convex[:, :, None] * 0.32)
    rgb *= relief_light[:, :, None]

    wash = tileable_fbm(H, W, 6, 9, 503, 3)
    rgb *= (0.93 + 0.14 * wash[:, :, None])

    out = Image.fromarray(np.clip(rgb, 28, 250).astype(np.uint8), mode="RGB")
    out_path = os.path.join(OUT_DIR, "danbi_cloud_relief.png")
    out.save(out_path, optimize=True)
    print(f"[CRAFT_10X] Saved refined carved Danbi stone relief: {out_path}")


def generate_suzhou_beam_caihua():
    """
    2048x512 Restrained Qing Suzhou Confucian Temple `苏式雅伍墨退晕箍头彩画` Architrave Atlas.
    Dignified scholar-official timber craft: deep chestnut lacquer ground, layered azurite-malachite
    `退晕` end collars with fine gold fret rules, crisp double-gold cartouche panels with carved
    corner Huiwen brackets (`回纹角花`), and an understated Su-style `包袱` lotus-arch crest.
    """
    W, H = 2048, 512
    rng = np.random.default_rng(188205)
    y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, W, dtype=np.float32)[None, :]

    grain = (
        0.55 * np.sin(y * 140.0 + np.sin(x * 12.0) * 1.8)
        + 0.30 * np.sin(y * 320.0 + np.cos(x * 24.0) * 1.2)
        + 0.15 * rng.normal(0.0, 0.6, (H, W)).astype(np.float32)
    )
    base = np.zeros((H, W, 3), dtype=np.float32)
    base[:, :, 0] = 112.0 + grain * 6.0
    base[:, :, 1] = 58.0 + grain * 4.2
    base[:, :, 2] = 42.0 + grain * 3.2

    img = Image.fromarray(np.clip(base, 20, 240).astype(np.uint8), mode="RGB")
    draw = ImageDraw.Draw(img, "RGBA")

    GOLD_HI = (212, 172, 92, 222)
    GOLD_MID = (182, 142, 68, 185)
    AZURITE_DARK = (38, 62, 72, 232)
    AZURITE_MID = (56, 88, 94, 224)
    MALACHITE = (78, 114, 96, 218)
    LACQUER_DARK = (46, 24, 18, 225)
    SILK_LINE = (224, 208, 178, 175)

    # Continuous top & bottom horizontal architectural molding fillets
    draw.rectangle([0, 12, W, 38], fill=AZURITE_DARK)
    draw.rectangle([0, H - 38, W, H - 12], fill=AZURITE_DARK)
    draw.line([(0, 44), (W, 44)], fill=GOLD_HI, width=5)
    draw.line([(0, H - 44), (W, H - 44)], fill=GOLD_HI, width=5)
    draw.line([(0, 56), (W, 56)], fill=LACQUER_DARK, width=3)
    draw.line([(0, H - 56), (W, H - 56)], fill=LACQUER_DARK, width=3)

    n_bays = 4
    bay_w = W // n_bays
    for b in range(n_bays):
        bx0 = b * bay_w
        bx1 = (b + 1) * bay_w
        bcx = (bx0 + bx1) // 2

        # 1. Refined `箍头` End Collars (graduated azurite -> malachite -> gold vertical frets!)
        for side_x in (bx0 + 4, bx1 - 74):
            draw.rectangle([side_x, 58, side_x + 70, H - 58], fill=AZURITE_DARK)
            draw.rectangle([side_x + 12, 68, side_x + 58, H - 68], fill=MALACHITE)
            draw.rectangle([side_x + 12, 68, side_x + 58, H - 68], outline=GOLD_HI, width=3)
            # 3 crisp carved Huiwen key-fret lozenges vertically aligned
            for gy in (132, 256, 380):
                draw.rectangle([side_x + 22, gy - 26, side_x + 48, gy + 26], fill=AZURITE_MID, outline=GOLD_HI, width=3)
                draw.rectangle([side_x + 29, gy - 14, side_x + 41, gy + 14], outline=SILK_LINE, width=2)

        # 2. Dignified Double-Ruled `枋心` Cartouche with Carved Huiwen Corner Frets (`回纹包角`)
        ix0, ix1 = bx0 + 88, bx1 - 88
        iy0, iy1 = 70, H - 70
        draw.rectangle([ix0, iy0, ix1, iy1], fill=(82, 42, 32, 212), outline=GOLD_MID, width=4)
        draw.rectangle([ix0 + 12, iy0 + 12, ix1 - 12, iy1 - 12], outline=AZURITE_MID, width=7)
        draw.rectangle([ix0 + 20, iy0 + 20, ix1 - 20, iy1 - 20], outline=GOLD_HI, width=3)

        # Classical Huiwen L-corner frets inside all 4 corners of cartouche
        for sx, cx in ((1, ix0 + 24), (-1, ix1 - 24)):
            for sy, cy in ((1, iy0 + 24), (-1, iy1 - 24)):
                draw.line([(cx + sx * 44, cy + sy * 12), (cx + sx * 12, cy + sy * 12), (cx + sx * 12, cy + sy * 44)], fill=GOLD_HI, width=3)
                draw.line([(cx + sx * 30, cy + sy * 24), (cx + sx * 24, cy + sy * 24), (cx + sx * 24, cy + sy * 30)], fill=GOLD_MID, width=2)

        # 3. Understated Scholarly Su-Style `包袱` Semicircular Gradient Medallion (`青绿退晕苏式包袱`)
        draw.pieslice([bcx - 118, iy0 - 18, bcx + 118, iy0 + 216], 8, 172, fill=AZURITE_DARK, outline=GOLD_HI, width=4)
        draw.pieslice([bcx - 100, iy0 - 8, bcx + 100, iy0 + 196], 10, 170, fill=AZURITE_MID, outline=SILK_LINE, width=2)
        draw.pieslice([bcx - 82, iy0 + 2, bcx + 82, iy0 + 174], 12, 168, fill=MALACHITE, outline=GOLD_MID, width=2)
        draw.pieslice([bcx - 60, iy0 + 14, bcx + 60, iy0 + 146], 14, 166, fill=(104, 48, 36, 225), outline=GOLD_HI, width=3)
        # Delicate blooming golden lotus crest at top center of the `包袱`
        for ang_d in range(25, 160, 27):
            a = math.radians(ang_d)
            px = bcx + math.cos(a) * 34
            py = iy0 + 72 + math.sin(a) * 34
            draw.ellipse([px - 9, py - 9, px + 9, py + 9], fill=GOLD_MID, outline=GOLD_HI, width=2)
        draw.ellipse([bcx - 16, iy0 + 54, bcx + 16, iy0 + 86], fill=GOLD_HI)

        # Horizontal classical fine double-gold fret rule flanking center below the `包袱`
        draw.line([(ix0 + 56, iy1 - 54), (ix1 - 56, iy1 - 54)], fill=GOLD_MID, width=3)
        draw.line([(bcx - 62, iy1 - 42), (bcx + 62, iy1 - 42)], fill=GOLD_HI, width=3)

    # Subtle weathered wood patina & antique watercolor fade
    img_np = np.array(img, dtype=np.float32)
    patina = tileable_fbm(H, W, 16, 4, 601, 3)
    dust = tileable_noise_2d(H, W, 128, 32, 602)
    img_np *= (0.86 + 0.24 * patina[:, :, None]) * (0.94 + 0.12 * dust[:, :, None])
    out = Image.fromarray(np.clip(img_np, 18, 245).astype(np.uint8), mode="RGB")
    out_path = os.path.join(OUT_DIR, "suzhou_beam_caihua.png")
    out.save(out_path, optimize=True)
    print(f"[CRAFT_10X] Saved refined Su-style Confucian beam Caihua atlas: {out_path}")


if __name__ == "__main__":
    generate_craft_micro_atlas()
    generate_danbi_cloud_relief()
    generate_suzhou_beam_caihua()
