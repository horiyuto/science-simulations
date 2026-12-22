"""Chapter 2 stills. Python 3.12 + numpy, Pillow, moderngl, BIZ UD Gothic Bold.

python -B transcription.py                 # resume missing cuts and refresh the sheet
python -B transcription.py 2-4 --replace   # redraw just one still
python -B transcription.py --pdb           # separate 5C4X space-filling edition
"""

import argparse
from pathlib import Path
from time import perf_counter

import numpy as np
from PIL import Image, ImageDraw

from molecules import BASES, COLOR, SIZE, Frame, Renderer, captions, font


OUT = Path(__file__).with_name("stills")
TEMPLATE = "TACCGAATACCAAAGATT"
COPY = TEMPLATE.translate(str.maketrans("TACG", "AUGC"))
# Colors of the retained symbolic comparison stills (stills/*.png), not the shared palette.
DNA = np.array([0.32, 0.68, 1.00])
RNA = np.array([0.15, 0.91, 0.52])
PURPLE = np.array([0.54, 0.32, 0.91])


def enzyme(frame, project, cutaway):
    # A pair of uneven jaws and a recessed core leave the active site in view.
    lobes = [
        (0, 0, -465, 410, 340, 130),
        (-155, -260, -135, 216, 156, 156),
        (90, -264, -115, 190, 135, 146),
        (250, -157, -168, 153, 163, 139),
        (-155, 238, -86, 208, 147, 155),
        (86, 265, -68, 187, 124, 196),
        (261, 159, -147, 153, 137, 119),
    ]
    if not cutaway:
        lobes += [(-155, -210, 65, 153, 155, 115), (84, -201, 100, 175, 135, 130),
                  (170, 172, 120, 146, 114, 133), (-65, 206, 170, 155, 112, 118)]
    for i, (u, v, z, a, b, c) in enumerate(lobes):
        tint = PURPLE if i % 3 else PURPLE * [1.26, 1.17, 1.0]
        if cutaway:
            z -= 285
            tint = tint*.45
        frame.lobe(project(u, v, z), (a, b, c), 16, tint)


def bubble(frame, cut):
    # Local coordinates: u along the duplex, v across the open transcription bubble.
    x, y, degrees = {"2-1": (548, 805, -64), "2-2": (540, 786, -32),
                     "2-6": (458, 914, 113)}[cut]
    angle = np.deg2rad(degrees)
    axis = np.array([np.cos(angle), np.sin(angle), 0])
    across = np.array([-axis[1], axis[0], 0])

    def project(u, v, z):
        return np.array([x, y, z]) + u*axis + v*across

    scale = 1.28 if cut == "2-2" else 1
    enzyme(frame, project, cut == "2-2")

    def backbone(u, sign):
        twist = max(0, abs(u) - 255) / 34 * 2*np.pi / 10.5
        v = 100*np.cos(twist) + 63*np.exp(-(u/238)**4)
        depth = -sign*100*np.sin(twist)*np.sign(u)
        if cut == "2-6":
            depth -= .34*u
        return project(scale*u, scale*sign*v, depth)

    for sign, tint in [(-1, DNA), (1, DNA * [.59, .79, .95])]:
        if cut == "2-2":
            tint = tint * (.49 if sign > 0 else 1.42)
        frame.strand([backbone(u, sign) for u in range(-1600, 1601, 5)], 18*scale, tint)
        for u in range(-1564, 1565, 34):
            p, q = backbone(u, sign), backbone(u, -sign)
            end = p + (q-p)*min(.47, 83*scale / np.linalg.norm(q-p))
            frame.strand([p, end], 12*scale, tint*.8 + .15)
    if cut != "2-2":
        # RNA leaves through a separate channel; the blue strands rejoin behind it.
        path = [project(u, 7, 40) for u in range(102, -103, -34)]
        if cut == "2-6":
            path.extend([[525, 753, 172], [525, 686, 248], [471, 623, 288],
                         [397, 583, 321], [315, 548, 330], [244, 494, 332],
                         [195, 421, 312], [175, 338, 278], [202, 260, 253],
                         [266, 199, 214], [346, 183, 177]])
        frame.strand(path, 19, RNA)
        for u in range(102, -103, -34):
            frame.strand([project(u, 7, 40), project(u, -71, 10)], 12, RNA)
        if cut == "2-6":
            for i in range(7, len(path)):
                p = np.array(path[i])
                tangent = p - path[i-1]
                side = np.array([-tangent[1], tangent[0], 0])
                frame.strand([p, p + 69*side/np.linalg.norm(side)], 13, RNA)
            # The growing 3′ end is first in path, opposite to the written sequence.
            for i in (9, 12, 15):
                frame.text(path[16-i][:2], COPY[i:i+3], 49, stroke=4)
    if cut == "2-1":
        frame.label("RNAポリメラーゼ", (281, 258), project(120, -250, 0)[:2])
    elif cut == "2-2":
        frame.label("鋳型鎖", (260, 371), backbone(0, -1)[:2])
    else:
        frame.label("DNA", (910, 421), backbone(-340, -1)[:2])
        frame.label("RNA", (420, 376), (315, 548))


def base(frame, p, q, radius, color):
    # Two interlocking rows of spheres give each base a broad, readable face.
    side = np.array([radius * .72, 0, 0])
    for offset in [side, -side]:
        frame.strand([p + offset, q + offset], radius*.8, color)


def pairing(frame, cut):
    close = cut == "2-4"
    step = 407 if close else 293
    half = 367 if close else 284
    r = step*.128
    for sign, sequence, tint in [(-1, TEMPLATE, DNA), (1, COPY, RNA)]:
        def point(t):
            return np.array([540 + step*t, 800 + sign*(half - 34*t*t), -42*t*t])

        shade = .12 if close else 1.0
        end = 1 if sign == 1 else 2.5
        frame.strand([point(t) for t in np.linspace(-2.5, end, 85)], r*1.13, tint*shade)
        for i in range(3):
            p = point(i-1)
            q = np.array([p[0], 800 + sign*r*1.04, p[2]])
            bright = not close or i == 1
            base(frame, p, q, r, tint * (1.12 if bright else .055))
            frame.text((p[0], 800 + sign*half*.51), sequence[i], 155 if close else 122,
                       "white" if bright else "#7a8695", stroke=6)
    if not close:
        frame.label("RNA", (832, 1283), (767, 1067))


def extension(frame):
    for sign, sequence, tint in [(-1, TEMPLATE, DNA), (1, COPY, RNA)]:
        def point(t):
            return np.array([540 + 107*t, 791 + 7*t*t - 24*t + sign*159, -5*t*t])

        lo, hi = (-6, 6) if sign == -1 else (-4, 4)
        frame.strand([point(t) for t in np.linspace(lo, hi, 120)], 23, tint)
        for i in range(9):
            p = point(i-4)
            q = p - np.array([0, sign*131, 0])
            base(frame, p, q, 17, tint)
            frame.text((p[0], p[1]-sign*79), sequence[i], 67, stroke=4)
    frame.label("5′端", (263, 1311), point(-4)[:2])
    frame.label("3′端", (814, 1187), point(4)[:2])


def envelope(frame, membrane=DNA*.43, pore=PURPLE*.7):
    # A distant curved section of the nuclear envelope behind the RNA.
    for layer in range(2):
        for y in range(-80, 2020, 32):
            if 450 < y < 720:
                continue
            x = 40 + layer*124 + .00025*(y-876)**2
            frame.lobe([x, y, -603], (39, 34, 62), 16, membrane)
    for angle in np.linspace(0, 2*np.pi, 14, endpoint=False):
        frame.lobe([132 + 99*np.cos(angle), 585 + 152*np.sin(angle), -516],
                   (61, 60, 64), 16, pore)


def segment(frame):
    envelope(frame)

    def point(t):
        return np.array([546 + 165*np.sin(.365*t-.6), 226 + 63*t, 55*np.cos(.38*t)])

    for start, end, strength in [(-6, 0, .11), (0, 17, 1), (17, 29, .11)]:
        frame.strand([point(t) for t in np.linspace(start, end, 130)], 19, RNA*strength)
    for i, letter in enumerate(COPY):
        p = point(i)
        q = p + [102, 0, 2]
        frame.strand([p, q], 13, RNA)
        frame.text((q[0]+46, p[1]), letter, 51, stroke=3)
    frame.label("RNA（18塩基の例）", (289, 414), point(1)[:2])


def scene(cut, caption):
    frame = Frame(caption, seed=220)
    if cut in ("2-1", "2-2", "2-6"):
        bubble(frame, cut)
    elif cut in ("2-3", "2-4"):
        pairing(frame, cut)
    elif cut == "2-5":
        extension(frame)
    elif cut == "2-7":
        segment(frame)
    else:
        raise ValueError(cut)
    return frame


def structure_scene(model, cut, caption, t=None):
    frame = Frame(caption, seed=220, bases=BASES)
    if cut == "2-7":
        envelope(frame, COLOR["envelope"], COLOR["pore"])
    model.draw(frame, cut, COPY, t)
    return frame


def sheet(cuts, output, chapter=2):
    columns = (len(cuts)+1)//2
    image = Image.new("RGB", (390*columns, 1440), "#10151f")
    draw = ImageDraw.Draw(image)
    for index, cut in enumerate(cuts):
        x = 15 + 390*(index % columns) + (195 if index >= columns and len(cuts)%2 else 0)
        y = 12 + 720*(index // columns)
        with Image.open(output / f"{cut}.png") as still:
            image.paste(still.resize((360, 640), Image.Resampling.LANCZOS), (x, y))
        draw.text((x+180, y+668), cut, font=font(30), anchor="mm", fill="white")
    save(image, output / f"chapter-{chapter}.png")


def save(image, path):
    temp = path.with_suffix(".tmp")
    image.save(temp, format="PNG", compress_level=3)
    temp.replace(path)


def main():
    cuts = captions(2)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cuts", nargs="*", help="2-1 ... 2-7")
    parser.add_argument("--pdb", action="store_true", help="render 5C4X into stills/pdb")
    parser.add_argument("--replace", action="store_true", help="re-render existing files")
    args = parser.parse_args()
    if set(args.cuts) - cuts.keys() or list(cuts) != [f"2-{i}" for i in range(1, 8)]:
        parser.error(f"Expected chapter 2 cuts: {', '.join(cuts)}")
    output = OUT / "pdb" if args.pdb else OUT
    output.mkdir(parents=True, exist_ok=True)
    renderer = None
    for cut in args.cuts or cuts:
        path = output / f"{cut}.png"
        if path.exists() and not args.replace:
            print(f"{cut}: skip")
            continue
        if renderer is None:
            renderer = Renderer()
            if args.pdb:
                from structure import Complex
                complex_model = Complex()
        start = perf_counter()
        if args.pdb:
            frame = structure_scene(complex_model, cut, cuts[cut])
        else:
            frame = scene(cut, cuts[cut])
        image = renderer.render(frame)
        rendered = perf_counter()
        if image.size != SIZE:
            raise ValueError(image.size)
        save(image, path)
        print(f"{cut}: {sum(map(len, frame.parts))} spheres, render {rendered-start:.3f}s, "
              f"including PNG {perf_counter()-start:.3f}s")
    if all((output / f"{cut}.png").exists() for cut in cuts):
        sheet(cuts, output)


if __name__ == "__main__":
    main()
