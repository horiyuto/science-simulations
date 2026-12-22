"""python -B palette.py — legend of the shared palette (palette.png), lit like the video."""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from contrast import contrast_ratio, worst_pairs
from molecules import BASES, PALETTE, SUBUNITS, Frame, Renderer, font, linear


ROOT = Path(__file__).resolve().parent
LEADS = ["template", "coding", "mrna", "trna", "peptide", "release", "histone"]
SUPPORT = ["polymerase", "small", "large", "envelope", "pore"]
NAMES = {"A": "アデニン", "T": "チミン", "U": "ウラシル", "G": "グアニン", "C": "シトシン"}


def swatch(renderer, hex_color, size):
    """A small space-filling cluster under the same lighting as the scenes."""
    frame = Frame([], 220)
    n = 70
    k = np.arange(n) + .5
    z = 1 - 2*k/n
    ring = np.sqrt(1 - z*z)
    direction = np.column_stack([ring*np.cos(2.4*k), ring*np.sin(2.4*k), z])
    xyz = direction * 54*np.cbrt(k/n)[:, None] + [540, 700, 0]
    frame.spheres(xyz, 17, linear(hex_color))
    image = renderer.render(frame).crop((540-92, 700-80, 540+92, 700+80))
    return image.resize(size, Image.Resampling.LANCZOS)


def main():
    renderer = Renderer()
    width, height = 1080, 2600
    sheet = Image.new("RGB", (width, height), "#0b0f19")
    draw = ImageDraw.Draw(sheet)
    draw.text((54, 52), "共通の配色｜第1〜5章", font=font(54), fill="white")
    draw.text((54, 128), "球の塊は動画と同じ照明で描いた見本。色は区別のための着色。",
              font=font(28), fill="#aab3c5")
    y = 200

    def header(text):
        nonlocal y
        draw.text((54, y), text, font=font(36), fill="#d7dcea")
        draw.line([(54, y+52), (width-54, y+52)], "#2a3348", 2)
        y += 70

    def row(key, extra=None):
        nonlocal y
        name, hex_color, chapters = PALETTE[key]
        sheet.paste(swatch(renderer, hex_color, (138, 120)), (54, y))
        draw.text((222, y+14), name, font=font(42), fill="white")
        readable = hex_color if contrast_ratio(key) >= 4.5 else "#c3cad8"
        draw.text((222, y+70), f"{hex_color}　第{chapters}章", font=font(28), fill=readable)
        y += 132
        if extra:
            extra(y)

    def subunits(top):
        nonlocal y
        draw.text((54, top+14), "サブユニット別\nRpb1〜Rpb12", font=font(22), fill="#aab3c5",
                  spacing=8)
        for i, hex_color in enumerate(SUBUNITS):
            x = 222 + 66*i
            sheet.paste(swatch(renderer, hex_color, (60, 52)), (x, top))
            draw.text((x+30, top+56), f"{i+1}", font=font(20), fill="#aab3c5", anchor="ma")
        y += 96

    header("主役｜いちばん明るく鮮やか")
    for key in LEADS:
        row(key)
    header("脇役｜落ち着いた色")
    for key in SUPPORT:
        row(key, subunits if key == "polymerase" else None)
    header("塩基｜塩基部分と配列・字幕の文字")
    for i, (letter, hex_color) in enumerate(BASES.items()):
        x = 54 + 198*i
        sheet.paste(swatch(renderer, hex_color, (160, 140)), (x+6, y))
        draw.text((x+86, y+146), letter, font=font(64), fill=hex_color, anchor="ma",
                  stroke_width=4, stroke_fill=(6, 11, 23))
        draw.text((x+86, y+222), NAMES[letter], font=font(28), fill="#d7dcea", anchor="ma")
        draw.text((x+86, y+260), hex_color, font=font(22), fill="#aab3c5", anchor="ma")
    worst = worst_pairs()[0][0]
    draw.text((54, y+306), f"同じ場面に出る色の組は、一般色覚とP型・D型・T型の色覚シミュレーションで\n"
              f"色差（CIEDE2000）{int(worst)}以上。塩基は明るさも U＞A＞G＞T＞C の順に変えている。",
              font=font(24), fill="#aab3c5", spacing=10)
    path = ROOT / "palette.png"
    temp = path.with_suffix(".tmp")
    sheet.crop((0, 0, width, y+400)).save(temp, format="PNG")
    temp.replace(path)


if __name__ == "__main__":
    main()
