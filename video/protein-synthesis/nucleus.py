"""Chapter 1 and 3. Times are local to each six-second cut."""

from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageChops, ImageFilter

from molecules import COLOR, SIZE, Frame
from structure import camera, ease, unit
from transcription import COPY


def duplex(frame, core, start, end, scale, strength=1, *, linker=False):
    """Straighten the center line only, keeping the two strands of each pair together."""
    start, end = np.array(start), np.array(end)
    axis = unit(end-start)
    side = unit(np.cross(axis, [0, 0, 1]))
    view = np.stack([side, -axis, np.cross(side, axis)])
    length = round(np.linalg.norm(end-start)/(3.35*scale)) if linker else 18
    mask = core.pair <= length
    pair = core.pair[mask]
    xyz = core.dna["xyz"][mask]
    centers = np.array([xyz[pair == i].mean(0) for i in range(1, length+1)])
    pos = (xyz-centers[pair-1]) @ view * scale
    pos += start + ((length-pair[:, None])/(length-1))*(end-start)
    frame.spheres(pos, core.dna["radius"][mask]*scale, core.colors[mask]*strength)
    return pos, pair


@lru_cache(maxsize=1)
def outline(core):
    # The camera has stopped before the outline appears.
    frame = Frame([], 220)
    nucleosome(frame, core, [494, 750, 50], 7.7, camera([.36, .93, .46], [.2, 0, -1]))
    mask = Image.new("L", SIZE)
    draw = ImageDraw.Draw(mask)
    for x, y, _, r in np.concatenate(frame.parts)[:, :4]:
        draw.ellipse((x-r-8, y-r-8, x+r+8, y+r+8), fill=255)
    edge = ImageChops.subtract(mask.filter(ImageFilter.MaxFilter(7)), mask)
    return edge.filter(ImageFilter.GaussianBlur(1))


def nucleosome(frame, core, center, scale, view, *, loosen=False, dim=1):
    xyz = core.dna["xyz"].copy()
    if loosen:
        # Move both halves of each base pair together as the end leaves the core.
        weight = np.maximum(0, 1-core.pair/24)[:, None]
        xyz += weight**2 * [-50, 8, 12] * loosen
    dna = xyz @ view * scale + center
    proteins = core.histone["xyz"] @ view * scale + center
    frame.spheres(proteins, core.histone["radius"]*scale, COLOR["histone"]*dim)
    light = np.where((core.pair <= 18)[:, None], 1+.3*loosen, dim) if loosen else dim
    frame.spheres(dna, core.dna["radius"]*scale, core.colors*light)
    return dna, proteins


def chapter_one(frame, cut, core, polymerase, t=None):
    u = 1 if t is None else ease(t/6)
    if cut == "1-1":
        for r in (435, 478):
            theta = np.linspace(0, 2*np.pi, 360)
            frame.strand(np.column_stack((540+r*np.cos(theta), 731+r*np.sin(theta),
                                          -220+90*np.cos(theta))), 12, COLOR["envelope"])
        zoom = 1 if t is None else .75+.65*u
        for ring in frame.parts:
            ring[:, :2] = (ring[:, :2]-[540, 731])*zoom+[540, 731]
            ring[:, 3] *= zoom
        center = np.array([545, 731, 60])
        delta = np.array([183, 289, -60])*zoom
        strength = 1 if t is None else .06+.94*ease((t-.3)/2.6)
        dna, pair = duplex(frame, core, center+delta, center-delta,
                           11*zoom, strength)
        if t is None or t >= 2.4:
            frame.label("DNA", (805, 366), dna[pair == 5][0, :2], "template")
        if t is None or t < 2.4:
            frame.label("核", (193, 1100), [540, 731]+np.array([-398, 171])*zoom, "envelope")
    elif cut == "1-2":
        _, histone = nucleosome(frame, core, [520, 733, 50-375*(1-u)], 15.3-3*u,
                                camera([.13-.75*(1-u), -.05, 1], [-.33, -1, 0]))
        if t is None or t >= 1.4:
            # Track a single histone atom through the orbit, not the nearest one per frame.
            end = core.histone["xyz"] @ camera([.13, -.05, 1], [-.33, -1, 0])
            index = np.argmin(np.linalg.norm(end*12.3+[14, 109, -275], axis=1))
            frame.label("ヒストン", (288, 188), histone[index, :2], "histone")
    elif cut == "1-3":
        back = 0 if t is None else 1-ease(t/3)
        view = camera([.36, .93-.5*back, .46+.54*back], [.2, -.6*back, -1])
        nucleosome(frame, core, [494, 750, 50], 7.7+3*back, view)
        if not back:
            alpha = 1 if t is None else ease((t-3)/.55)
            edge = outline(core).point(lambda x: x*alpha)
            frame.overlay.paste("#ffe6ab", (0, 0, *SIZE), edge)
            frame.label("ヌクレオソーム", (382, 258), (452, 680), "histone")
    elif cut == "1-4":
        last = None
        for center, scale, turn in [([787, 191, -350], 2.35, .45), ([354, 390, -220], 3.2, -.4),
                                    ([731, 726, -80], 4.0, .3), ([337, 1023, 90], 4.85, -.32)]:
            dna, _ = nucleosome(frame, core, center, scale, camera([turn, .38, 1], [1, -turn, 0]))
            if last is not None:
                duplex(frame, core, last, dna[core.pair == 1].mean(0), scale*.95, linker=True)
            last = dna[core.pair == 147].mean(0)
        zoom = 1+1.15*(1-u)
        for part in frame.parts:
            part[:, :2] = (part[:, :2]-[337, 1023])*zoom+[540-203*u, 738+285*u]
            part[:, 2:4] *= zoom
        if u > .69:
            frame.label("クロマチン", (265, 118), (33*zoom+540-203*u, 738+285*u-626*zoom))
    elif cut == "1-5":
        loosen = 1 if t is None else ease((t-.85)/3.9)
        nucleosome(frame, core, [624, 773, 60], 7.35, camera([.02, .14, 1], [0, -1, 0]),
                   loosen=loosen, dim=1-.47*loosen)
    elif cut == "1-6":
        model = polymerase.model(COPY, False)
        keep = ~model.nucleic
        enzyme = (model.xyz[keep]-model.xyz[keep].mean(0)) @ camera([-.5, .4, .8], [.3, 1, -.3])
        scale = 4.3+2.3*u
        frame.spheres(enzyme*scale+[1096-270*u, 487, -1364+650*u], model.r[keep]*scale,
                      model.tint[keep]*.55)
        push = 1 if t is None else ease(t/3.8)
        dna, _ = nucleosome(frame, core, [624+536*push, 773+186*push, 60-172*push],
                            7.35+4.05*push, camera([.02, .14, 1], [0, -1, 0]),
                            loosen=True, dim=.53-.42*push)
        if push > .38:
            frame.label("DNA", (172, 425), dna[core.pair == 6][0, :2], "template")
    else:
        raise ValueError(cut)


def membrane_geometry(frame):
    # A cutaway through the membrane; eight pairs of lobes suggest the pore rim.
    start = len(frame.parts)
    depths = []
    for side in (-1, 1):
        for y in range(-40, 2000, 22):
            if abs(y-694) < 213:
                continue
            bend = .00011*(y-694)**2
            for z in (-130, -78, -26, 26, 78):
                frame.lobe([side*82+bend, y, z-150], [25, 23, 35], 12, COLOR["envelope"])
                depths.append(z)
    for a in np.arange(8)*np.pi/4:
        if np.sin(a) > .1:
            continue
        for side in (-1, 1):
            ring = np.array([side*66, 694+202*np.cos(a), 215*np.sin(a)])
            frame.lobe(ring, [80, 87, 83], 14, COLOR["pore"]*(.35 if np.sin(a) < -.1 else 1))
            depths.append(202*np.sin(a))
    parts = frame.parts[start:]
    del frame.parts[start:]
    return np.concatenate(parts), np.repeat(depths, list(map(len, parts)))


@lru_cache(maxsize=1)
def fixed_membrane():
    return membrane_geometry(Frame([], 220))


def membrane(frame, x, tilt, still):
    particles, depths = membrane_geometry(frame) if still else fixed_membrane()
    layer = particles.copy()
    layer[:, 0] += x+tilt*depths
    frame.parts.append(layer)


def chapter_three(frame, cut, core, polymerase, t=None):
    # Reuse the 18-base window from the last frame of chapter 2.
    model = polymerase.model(COPY, True)
    rna = model.rna
    direction = model.atom("R", 10, "C3'")-model.atom("R", -7, "P")
    vertical = camera(np.cross(direction, [1, 0, .5]), direction)
    xyz = model.xyz[rna] @ vertical
    xyz -= (xyz.max(0)+xyz.min(0))/2
    if cut == "3-1":
        rotate = 0 if t is None else ease((t-2.2)/3.8)
        shift = 0 if t is None else 1-ease(t/2.2)
        duplex(frame, core, [91, 417, -330], [232, 986, -436], 8.6, .62)
        membrane(frame, 1008, .36, t is None)
        # Turn the 5′ end to the right, then roll the wide bend into depth.
        c, s = np.cos(rotate*np.pi/2), np.sin(rotate*np.pi/2)
        turn = np.array([[c, s*c, -s*s], [-s, c*c, -c*s], [0, s, c]])
        scale = 13-3.4*rotate+shift
        pos = xyz @ turn * scale + [577+31*shift-384*rotate, 693-52*shift, 130*(1-rotate)]
        color = model.letters[rna]*(1-rotate)+COLOR["mrna"]*rotate
        frame.spheres(pos, model.r[rna]*scale, color)
        if rotate < .45:
            frame.label("メッセンジャーRNA", (341, 185), pos[45, :2], "mrna")
    elif cut in ("3-2", "3-3", "3-4"):
        x, tilt, middle = {"3-2": (793, .67, 257), "3-3": (526, .16, 553),
                           "3-4": (387, -.36, 845)}[cut]
        if t is not None:
            if cut == "3-2":
                u = ease(t/6)
                x, tilt, middle = 1008-399*u, .36+.31*u, 193+76*u
            elif cut == "3-3":
                u = ease(t/6)
                x, tilt, middle = 609-166*u, .67-1.02*u, 269+568*u
            else:
                u = ease(t/6)
                x, tilt, middle = 443-56*u, -.35-.12*u, 837+316*u
        membrane(frame, x, tilt, t is None)
        # Turn the 5' end to screen right and lay the wider bend in the depth direction.
        pos = np.column_stack((-xyz[:, 1], xyz[:, 2], -xyz[:, 0]))*9.6+[middle, 688, 0]
        frame.spheres(pos, model.r[rna]*9.6, COLOR["mrna"])
        if cut == "3-2":
            if t is None or t < 2.6:
                frame.label("核膜", (471, 186), (x-71, 341), "envelope")
            if t is None or t >= 2.6:
                frame.label("核膜孔", (439, 1120), (x+4, 883), "pore")
        elif cut == "3-3":
            frame.label("核内", (183, 289), (182, 456))
            frame.label("細胞質", (865, 289), (888, 456))
        else:
            dna, _ = duplex(frame, core, [89, 362, -236], [179, 1056, -175], 9.2, .86)
            frame.label("DNA", (182, 186), dna[310, :2], "template")
    else:
        raise ValueError(cut)
