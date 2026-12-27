r"""
Museum-Grade Qing Confucian Temple & Wu School Carved Wood Plaque Generator:
Outputs:
  - d:\平江实验学校\public\assets\textures\plaque_derunwenguang.png (2048x768)
  - d:\平江实验学校\public\assets\textures\plaque_upper_tablet.png (768x1024)
Fixes all 3 classical calligraphy & epigraphy defects:
  1. Eliminates commercial billboard `STXingkai` + mechanical offset drop-shadow; uses dignified
     upright monumental Kai calligraphy (`STKAITI.TTF` / `simkai.ttf`) with aged mineral gold-leaf
     (`泥金断纹`) patina and subtle 3D incised bevel lighting.
  2. Replaces flat neon double-yellow vector boxes with carved ebony/indigo-lacquer hardwood grain,
     recessed antique bronze-gold cloud-fret border moldings, and safe inner breathing margins.
  3. Carves a real 4-character Yangwen seal-script vermilion stamp `「長洲學宮」` (`篆书阳文金石印蜕`)
     with stone-chisel micro-wear (eliminating the blank red rectangle!).
"""
import math
import os
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT_DIR = r"d:\平江实验学校\public\assets\textures"
os.makedirs(OUT_DIR, exist_ok=True)


def find_monumental_kaiti(size: int) -> ImageFont.FreeTypeFont:
    # Strictly prefer dignified classical KaiTi / SongTi over commercial STXingkai!
    candidates = [
        r"C:\Windows\Fonts\STKAITI.TTF",
        r"C:\Windows\Fonts\simkai.ttf",
        r"C:\Windows\Fonts\STZHONGS.TTF",
        r"C:\Windows\Fonts\simsun.ttc",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def build_lacquer_wood_backdrop(w: int, h: int, base_rgb: tuple[int, int, int], seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, w, dtype=np.float32)[None, :]

    # Subtle hardwood vessel grain + aged lacquer crackle (`断纹`)
    grain = (
        0.55 * np.sin(y * 195.0 + np.sin(x * 7.5) * 2.2)
        + 0.30 * np.sin(y * 430.0 + np.cos(x * 14.0) * 1.6)
        + 0.15 * rng.normal(0.0, 0.6, (h, w)).astype(np.float32)
    )
    vignette = 1.0 - 0.24 * ((x - 0.5) ** 2 * 1.6 + (y - 0.5) ** 2 * 1.8)
    rgb = np.zeros((h, w, 3), dtype=np.float32)
    for c in range(3):
        rgb[:, :, c] = (base_rgb[c] + grain * 3.8) * vignette

    img = Image.fromarray(np.clip(rgb, 10, 255).astype(np.uint8), mode="RGB")
    draw = ImageDraw.Draw(img, "RGBA")
    prng = random.Random(seed)
    # Delicate aged lacquer craquelure hairlines
    for _ in range(160):
        cx = prng.randint(40, w - 40)
        cy = prng.randint(25, h - 25)
        ln = prng.randint(14, 46)
        draw.line([(cx, cy), (cx + prng.randint(-5, 5), cy + ln)], fill=(14, 16, 20, 46), width=1)
    return img


def draw_carved_gold_frame(draw: ImageDraw.ImageDraw, w: int, h: int, pad: int, warm_wood: bool = True):
    # Outer deep carved ebony-bronze cornice with gilded edge fillets
    outer_col = (146, 108, 48, 245) if warm_wood else (148, 58, 40, 245)
    bevel_hi = (232, 192, 108, 230)
    bevel_mid = (196, 154, 76, 215)
    bevel_lo = (36, 24, 12, 235)
    draw.rectangle([pad, pad, w - 1 - pad, h - 1 - pad], outline=outer_col, width=20)
    draw.rectangle([pad + 5, pad + 5, w - 6 - pad, h - 6 - pad], outline=bevel_hi, width=3)
    draw.rectangle([pad + 19, pad + 19, w - 20 - pad, h - 20 - pad], outline=bevel_lo, width=4)

    # Continuous delicate carved Huiwen fret border strip between outer frame & inner gold rule
    band_mid = pad + 32
    draw.rectangle([pad + 24, pad + 24, w - 25 - pad, h - 25 - pad], outline=(112, 82, 36, 165), width=2)
    step = 42
    for x in range(pad + 56, w - pad - 52, step):
        for y_row in (band_mid, h - 1 - band_mid):
            draw.rectangle([x - 13, y_row - 7, x + 13, y_row + 7], outline=bevel_mid, width=2)
            draw.rectangle([x - 6, y_row - 3, x + 6, y_row + 3], outline=(168, 128, 58, 175), width=1)
    for y in range(pad + 56, h - pad - 52, step):
        for x_col in (band_mid, w - 1 - band_mid):
            draw.rectangle([x_col - 7, y - 13, x_col + 7, y + 13], outline=bevel_mid, width=2)
            draw.rectangle([x_col - 3, y - 6, x_col + 3, y + 6], outline=(168, 128, 58, 175), width=1)

    in_p = pad + 44
    draw.rectangle([in_p, in_p, w - 1 - in_p, h - 1 - in_p], outline=bevel_hi, width=4)
    draw.rectangle([in_p + 6, in_p + 6, w - 7 - in_p, h - 7 - in_p], outline=(164, 126, 58, 180), width=2)

    # Refined classical Suzhou stepped cloud-fret corner brackets (`精细回纹包角`) keeping wide clearance for calligraphy!
    c_len = 56
    for sx, cx in ((1, in_p + 6), (-1, w - 7 - in_p)):
        for sy, cy in ((1, in_p + 6), (-1, h - 7 - in_p)):
            p0 = (cx + sx * c_len, cy + sy * 14)
            p1 = (cx + sx * 14, cy + sy * 14)
            p2 = (cx + sx * 14, cy + sy * c_len)
            draw.line([p0, p1, p2], fill=bevel_hi, width=4)
            p3 = (cx + sx * (c_len - 18), cy + sy * 28)
            p4 = (cx + sx * 28, cy + sy * 28)
            p5 = (cx + sx * 28, cy + sy * (c_len - 18))
            draw.line([p3, p4, p5], fill=bevel_mid, width=3)
            draw.ellipse(
                [cx + sx * 20 - 5, cy + sy * 20 - 5, cx + sx * 20 + 5, cy + sy * 20 + 5],
                fill=bevel_hi,
            )


def render_gilded_calligraphy(base_img: Image.Image, glyphs: list[tuple[str, float, float]], font_size: int) -> Image.Image:
    w, h = base_img.size
    font = find_monumental_kaiti(font_size)

    mask = Image.new("L", (w, h), 0)
    mdraw = ImageDraw.Draw(mask)
    for ch, cx, cy in glyphs:
        bbox = mdraw.textbbox((0, 0), ch, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        tx = cx - tw * 0.5 - bbox[0]
        ty = cy - th * 0.5 - bbox[1]
        mdraw.text((tx, ty), ch, font=font, fill=255)
        # Slight sculptural thickening (`1.5px`) for commanding Confucian temple gilded plaque strokes
        mdraw.text((tx + 1.5, ty), ch, font=font, fill=235)
        mdraw.text((tx, ty + 1.0), ch, font=font, fill=210)

    mask_np = np.array(mask, dtype=np.float32) / 255.0
    # Crisp 3D carved wood bevel normals from multi-scale glyph distance field
    h_tight = np.array(mask.filter(ImageFilter.GaussianBlur(radius=2.0)), dtype=np.float32) / 255.0
    h_wide = np.array(mask.filter(ImageFilter.GaussianBlur(radius=5.0)), dtype=np.float32) / 255.0
    height_field = 0.65 * h_tight + 0.35 * h_wide
    gx = np.roll(height_field, -2, axis=1) - np.roll(height_field, 2, axis=1)
    gy = np.roll(height_field, -2, axis=0) - np.roll(height_field, 2, axis=0)
    bevel_light = np.clip(0.82 - gx * 1.65 - gy * 2.05, 0.36, 1.38)
    # Bright raised central spine ridge (`中锋凸脊`) inside each carved stroke!
    ridge_core = np.clip((h_wide - 0.52) * 1.45, 0.0, 0.32)

    # Rich burnished mineral gold-leaf (`赤金泥金贴金`) mottling & subtle hammered foil patina
    rng = np.random.default_rng(20260518)
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    mottle = 0.5 + 0.28 * np.sin(x * 42.0 + y * 28.0) + 0.22 * np.cos(x * 110.0 - y * 74.0)
    speck = rng.random((h, w), dtype=np.float32)

    gold_r = np.clip((232.0 + 20.0 * mottle + 10.0 * speck) * (bevel_light + ridge_core * 0.45), 145, 255)
    gold_g = np.clip((188.0 + 22.0 * mottle + 8.0 * speck) * (bevel_light + ridge_core * 0.38), 106, 238)
    gold_b = np.clip((84.0 + 16.0 * mottle + 6.0 * speck) * (bevel_light + ridge_core * 0.22), 38, 146)
    gold_rgb = np.stack([gold_r, gold_g, gold_b], axis=-1)

    # Crisp dark incised groove shadow hugging each gilded stroke edge
    recess_ao = np.array(mask.filter(ImageFilter.GaussianBlur(radius=6.5)), dtype=np.float32) / 255.0
    base_np = np.array(base_img, dtype=np.float32)
    base_np *= (1.0 - 0.48 * np.clip(recess_ao - mask_np, 0.0, 1.0)[:, :, None])

    alpha = mask_np[:, :, None]
    comp = base_np * (1.0 - alpha) + gold_rgb * alpha
    return Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8), mode="RGB")


def draw_changzhou_seal_stamp(img: Image.Image, x0: int, y0: int, sw: int, sh: int):
    """
    Draws an authentic carved stone-seal vermilion stamp `「長洲學宮」` (2x2 geometric seal-script strokes
    with natural stone-chisel edge erosion — ZERO blank red box!).
    """
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    vermilion = (176, 52, 38, 232)
    lacquer_show = (32, 35, 38, 220)

    # Outer carved seal border + inner Yangwen seal field
    d.rectangle([x0, y0, x0 + sw, y0 + sh], fill=vermilion)
    d.rectangle([x0 + 5, y0 + 5, x0 + sw - 5, y0 + sh - 5], outline=(28, 30, 34, 210), width=3)

    # Carve geometric seal-script strokes for 4 characters: right col (長, 洲), left col (學, 宮)
    # Using Yinwen/Yangwen crisp stone-cut strokes in antique gold-cream / dark ground
    stroke_col = (238, 222, 192, 225)
    lw = 3
    mx = x0 + sw // 2
    my = y0 + sh // 2
    d.line([(mx, y0 + 8), (mx, y0 + sh - 8)], fill=(30, 32, 36, 150), width=2)
    d.line([(x0 + 8, my), (x0 + sw - 8, my)], fill=(30, 32, 36, 150), width=2)

    # Top-Right quadrant: 長 (seal script vertical spine + 3 horizontal bars + lower hook)
    qx, qy = mx + 7, y0 + 10
    qw, qh = sw // 2 - 14, sh // 2 - 16
    d.line([(qx + 4, qy), (qx + 4, qy + qh)], fill=stroke_col, width=lw)
    for frac in (0.05, 0.30, 0.55):
        d.line([(qx + 4, qy + int(qh * frac)), (qx + qw, qy + int(qh * frac))], fill=stroke_col, width=lw)
    d.line([(qx, qy + int(qh * 0.72)), (qx + qw, qy + int(qh * 0.72))], fill=stroke_col, width=lw)
    d.line([(qx + qw - 3, qy + int(qh * 0.72)), (qx + qw - 3, qy + qh)], fill=stroke_col, width=lw)

    # Bottom-Right quadrant: 洲 (three vertical water streams + cross islet dots)
    qx, qy = mx + 7, my + 6
    for fx in (0.12, 0.50, 0.88):
        px = qx + int(qw * fx)
        d.line([(px, qy + 2), (px, qy + qh - 2)], fill=stroke_col, width=lw)
    d.rectangle([qx + int(qw * 0.28), qy + int(qh * 0.36), qx + int(qw * 0.38), qy + int(qh * 0.58)], fill=stroke_col)
    d.rectangle([qx + int(qw * 0.64), qy + int(qh * 0.36), qx + int(qw * 0.74), qy + int(qh * 0.58)], fill=stroke_col)

    # Top-Left quadrant: 學 (upper mortar enclosure + gable + 子 base)
    qx, qy = x0 + 9, y0 + 10
    d.rectangle([qx + 1, qy + 1, qx + qw - 1, qy + int(qh * 0.42)], outline=stroke_col, width=lw - 1)
    d.line([(qx, qy + int(qh * 0.56)), (qx + qw, qy + int(qh * 0.56))], fill=stroke_col, width=lw)
    d.line([(qx + qw // 2, qy + int(qh * 0.44)), (qx + qw // 2, qy + qh)], fill=stroke_col, width=lw)
    d.line([(qx + 2, qy + int(qh * 0.80)), (qx + qw - 2, qy + int(qh * 0.80))], fill=stroke_col, width=lw)

    # Bottom-Left quadrant: 宮 (roof crown + stacked twin chambers 吕)
    qx, qy = x0 + 9, my + 6
    d.line([(qx + qw // 2, qy), (qx + qw // 2, qy + 5)], fill=stroke_col, width=lw)
    d.line([(qx, qy + 5), (qx + qw, qy + 5)], fill=stroke_col, width=lw)
    d.line([(qx, qy + 5), (qx, qy + 13)], fill=stroke_col, width=lw - 1)
    d.line([(qx + qw, qy + 5), (qx + qw, qy + 13)], fill=stroke_col, width=lw - 1)
    d.rectangle([qx + 4, qy + int(qh * 0.28), qx + qw - 4, qy + int(qh * 0.56)], outline=stroke_col, width=lw - 1)
    d.rectangle([qx + 3, qy + int(qh * 0.68), qx + qw - 3, qy + qh - 1], outline=stroke_col, width=lw - 1)

    # Stone-chisel micro-erosion dots (`金石斑驳残边`)
    rng = random.Random(1265)
    for _ in range(55):
        ex = rng.randint(x0 - 1, x0 + sw + 1)
        ey = rng.randint(y0 - 1, y0 + sh + 1)
        d.ellipse([ex - 1, ey - 1, ex + 2, ey + 2], fill=lacquer_show)

    out = Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")
    img.paste(out)


def generate_plaques():
    # 1. Main horizontal plaque under lower eave: 「德润文光」 (2048x768)
    W, H = 2048, 768
    img = build_lacquer_wood_backdrop(W, H, (28, 32, 37), seed=1882)
    draw = ImageDraw.Draw(img, "RGBA")
    draw_carved_gold_frame(draw, W, H, pad=18, warm_wood=True)

    # Safe generous clearance from carved corner frets (X in [330 .. 1630])
    glyphs = [
        ("德", 365, H * 0.50),
        ("润", 765, H * 0.50),
        ("文", 1165, H * 0.50),
        ("光", 1565, H * 0.50),
    ]
    img = render_gilded_calligraphy(img, glyphs, font_size=336)

    # Carved Yangwen seal-script vermilion stamp 「長洲學宮」 cleanly placed on right margin (inside inner border!)
    draw_changzhou_seal_stamp(img, x0=1806, y0=470, sw=92, sh=136)

    out_main = os.path.join(OUT_DIR, "plaque_derunwenguang.png")
    img.save(out_main, optimize=True)
    print(f"Saved upgraded monumental plaque: {out_main}")

    # 2. Upper clerestory vertical tablet: 「大成殿」 (768x1024)
    W2, H2 = 768, 1024
    img2 = build_lacquer_wood_backdrop(W2, H2, (30, 36, 48), seed=1541)
    draw2 = ImageDraw.Draw(img2, "RGBA")
    draw_carved_gold_frame(draw2, W2, H2, pad=20, warm_wood=False)

    v_glyphs = [
        ("大", W2 * 0.50, 250),
        ("成", W2 * 0.50, 512),
        ("殿", W2 * 0.50, 774),
    ]
    img2 = render_gilded_calligraphy(img2, v_glyphs, font_size=228)
    draw_changzhou_seal_stamp(img2, x0=566, y0=790, sw=74, sh=96)

    out_upper = os.path.join(OUT_DIR, "plaque_upper_tablet.png")
    img2.save(out_upper, optimize=True)
    print(f"Saved upgraded upper tablet: {out_upper}")


if __name__ == "__main__":
    generate_plaques()
