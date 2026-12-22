"""Chapter 3's handoff through chapter 5. Display distances are not to scale."""

from functools import lru_cache

import numpy as np

from coordinates import EARLY, colored_bases
from molecules import COLOR, hex_of
from nucleus import duplex
from structure import camera, ease
from transcription import COPY


AMINO = {"AUG": "Met", "GCU": "Ala", "UAU": "Tyr", "GGU": "Gly", "UUC": "Phe"}
RIB_VIEW = camera(np.cross([-74, 30, -8], [2, 7, -11]), [-74, 30, -8])


def codons(sequence):
    return [sequence[i:i+3] for i in range(0, len(sequence), 3)]


def peptide(sequence):
    triplets = codons(sequence)
    return [AMINO[c] for c in triplets[:triplets.index("UAA")]]


def strip(frame, rib, sequence, left, pitch, y, *, highlight=None, change=False, light=1):
    """Align the bases and their letters, 5′ to 3′, with one position per triplet."""
    for i, triplet in enumerate(codons(sequence)):
        x = left + i*pitch
        if x < -pitch/2 or x > 1080+pitch/2:
            continue
        block = rib.codon(triplet)
        xyz = block["xyz"]
        sugar = block["name"] == "C1'"
        # Align successive blocks on the screen without breaking the green backbone.
        right = xyz[block["name"] == "O3'"][-1]-xyz[block["name"] == "P"][0]
        down = xyz[sugar].mean(0)-xyz[block["name"] == "C4"].mean(0)
        front = np.cross(down, right)
        view = camera(front, np.cross(right, front))
        scale = pitch/(np.linalg.norm(right)+1.6)
        pos = (xyz-xyz[sugar].mean(0)) @ view * scale + [x, y, 88]
        color = colored_bases(block)
        if change:
            color *= .52
            if i == highlight:
                color[block["number"] == 8] *= 3.6
        elif highlight is not None:
            color *= 1.45 if i == highlight else .48
        frame.spheres(pos, block["radius"]*scale, color*light)
        if not 78 <= x <= 1002:
            continue
        line = y + int(6*scale)+44
        width = min(75, pitch*.43)
        frame.draw.rounded_rectangle((x-width, line-42, x+width, line+45), 14, "#050914e6",
                                     "#ffefac" if i == highlight and not change else None, 4)
        frame.draw.line((x-width+12, line+34, x+width-12, line+34), hex_of("mrna"), 4)
        for j, letter in enumerate(triplet):
            cx = x+(j-1)*width*.53
            frame.text((cx, line-4), letter, 59, hex_of(letter))
            if i == highlight and change and j == 2:
                frame.draw.rounded_rectangle((cx-17, line-36, cx+17, line+28), 6, outline="white", width=3)


@lru_cache(maxsize=4)
def rib_projection(rib, small_only):
    # The section plane travels with the ribosome. Project the two halves just once.
    layers = []
    for color in ("small",) if small_only else ("small", "large"):
        atoms = rib.small if color == "small" else rib.large
        xyz = (atoms["xyz"] - [224, 303, 272]) @ RIB_VIEW
        if not small_only:
            keep = (xyz[:, 2] < -20) | (abs(xyz[:, 0]) > 72)
            xyz, atoms = xyz[keep], atoms[keep]
        layers.append((xyz, atoms["radius"], color))
    return layers


def subunits(frame, rib, scale, center, *, small_only=False, lift=0):
    for xyz, radius, color in rib_projection(rib, small_only):
        pos = xyz*scale + center
        if color == "large":
            pos[:, 1] -= lift
        shade = np.clip((1420-pos[:, 1])/250, .05, 1)
        frame.spheres(pos, radius*scale, COLOR[color]*(.95 if small_only else .57)*shade[:, None])


def handoff(frame, rib, t=3.6):
    arrive = 1-ease(t/3.6)
    dock = ease((t-3.6)/2.4)
    subunits(frame, rib, 4.05+1.2*dock, [510+28*dock, 907+520*arrive+403*dock,
                                        -100-490*arrive-321*dock], small_only=True)
    strip(frame, rib, COPY, 271+280*arrive+277*dock, 265+15*dock, 382+732*dock, highlight=0)
    if arrive < .45 and dock < .22:
        frame.label("リボソームの小サブユニット", (568, 1292), (524, 983+520*arrive+403*dock), "small")


def transfer(frame, rib, triplet, x, y, scale, *, exiting=False):
    atoms = rib.trna(triplet, exiting)
    n = atoms["number"]
    xyz = atoms["xyz"]
    start = 33 if exiting else 34
    base = xyz[(n >= start) & (n < start+3)].mean(0)
    tip = xyz[n == n.max()].mean(0)
    view = camera(RIB_VIEW[:, 2], base-tip)
    pos = (xyz-base) @ view * scale + [x, y, 90]
    frame.spheres(pos, atoms["radius"]*scale, COLOR["trna"])
    return pos[n == n.max()].mean(0), pos.mean(0)


def release_factor(frame, rib, x, y, scale=6.3):
    atoms = rib.release
    xyz = (atoms["xyz"]-[222, 311, 259]) @ RIB_VIEW
    pos = xyz*scale + [x, y, 235]
    frame.spheres(pos, atoms["radius"]*scale, COLOR["release"])
    return pos.mean(0)


def chain(frame, residues, end, radius, step, *, light=1, sweep=None):
    """One pearl per residue, with a narrow join between neighbors, C end last."""
    if not residues:
        raise ValueError("Expected a non-empty peptide")
    points = np.array(end) + np.arange(1-len(residues), 1)[:, None]*step
    for i, (a, b) in enumerate(zip(points, points[1:])):
        glow = 0 if sweep is None else np.exp(-((i-sweep)/.45)**2)
        frame.spheres(np.linspace(a, b, 14), radius*(.28+.1*glow), COLOR["peptide"]*(.7+3*glow)*light)
    frame.spheres(points, radius, COLOR["peptide"]*light)
    return points


def initiation(frame, cut, rib, t):
    still = t is None
    t = 6 if still else t
    zoom = ease(t/3.7) if cut == "4-2" else 0
    x = 548-140*zoom
    if cut == "4-3":
        back = 1-ease(t/3.6)
        subunits(frame, rib, 5.25+.9*back, [552, 1003, -221], lift=1050*(1-ease((t-.7)/3.1)))
    else:
        subunits(frame, rib, 5.25, [538, 1310, -421], small_only=True)
    strip(frame, rib, COPY, x, 280+102*zoom, 1114-40*zoom, highlight=0)
    approach = 0
    if cut == "4-1":
        approach = 1+3.4*(1-ease(t/5))
    elif cut == "4-2":
        approach = 1-ease(t/2.25)
    tip, body = transfer(frame, rib, "AUG", x+90*approach, 966-92*zoom-157*approach,
                         7.1+5.5*zoom)
    end = tip+[0, -59, 55]
    chain(frame, ["Met"], end, 44, [0, 0, 0])
    if cut == "4-1":
        if t < 3.55:
            frame.label("mRNA", (331, 721), (516, 1108), "mrna")
        else:
            frame.label("アミノ酸", (304, 172), end[:2], "peptide")
    elif cut == "4-2":
        frame.label("開始tRNA", (824, 338), body[:2], "trna")
    else:
        if still or t < 3.4:
            frame.label("メチオニン", (256, 149), end[:2], "peptide")
        if still or t >= 3.4:
            frame.label("リボソーム", (850, 235), (856, 624), "large")


# Arrival and bond times, followed by the starts of translocation and exit.
# The first cycle is spread over four cuts; the others take one cut each.
FIRST_CYCLE = (2.3, 8.8, 13.2, 18.6)
NEXT_CYCLE = (1.15, 2.55, 3.05, 4.5)


def elongation(frame, cut, rib, t):
    shot = int(cut.split("-")[1])
    site = max(0, shot-7)
    still = t is None
    if still:
        t = {4: 3.2, 5: 5, 6: 5, 7: 2, 8: 6, 9: 2.9, 10: 6}[shot]
    clock = t if site else t+6*(shot-4)
    arrival, bond, move, leave = NEXT_CYCLE if site else FIRST_CYCLE
    incoming = 1-ease(clock/arrival)
    join = ease((clock-arrival-.12)/(bond-arrival-.12)) if site else ease((clock-6.5)/2.3)
    slide = ease((clock-move)/(1.25 if site else 3.6))
    exit_arm = ease((clock-leave)/(1.3 if site else 3.5))
    p = 548
    if not site:
        p -= 140*(ease(clock/1.8)-ease((clock-12)/1.2))
    elif shot == 9:
        p -= 140*(ease(t/1.5)-ease((t-move)/1.25))
    pitch = 280
    x = p-slide*pitch
    triplets = codons(COPY)
    residues = peptide(COPY)
    active = site+1
    if shot in (7, 10) and exit_arm > 0:
        active += 1
    zoom = 1-ease(t/5) if shot == 10 else 0
    subunits(frame, rib, 5.25+.55*zoom, [552, 1003, -221])
    strip(frame, rib, COPY, x-site*pitch, pitch, 1114, highlight=active)
    if exit_arm < 1:
        dx, dy = (127, 127) if still and shot == 7 else (470*exit_arm, 280*exit_arm)
        old, body = transfer(frame, rib, triplets[site], x-dx, 966-dy, 7.1, exiting=shot in (6, 7))
    new, _ = transfer(frame, rib, triplets[site+1], x+pitch+530*incoming, 966-220*incoming, 7.1)
    end = new+[0, -59, 55]
    step = np.array([0, 113, -8] if not site else [88, 59, -7])
    if shot == 9:
        step = step+np.array([-21, 19, 0])*(1-slide)
    if clock < bond:
        # The original chain leaves the P arm and moves to the incoming amino acid.
        start = old+[0, -59, 55]
        target = end-step
        previous = start+(target-start)*join
        previous[1] -= 52*np.sin(np.pi*join)
        before = np.array([0, 113, -8]) if site == 1 else step
        chain(frame, residues[:site+1], previous, 44, before+(step-before)*join)
        chain(frame, residues[site+1:site+2], end, 44, step)
    else:
        chain(frame, residues[:site+2], end, 44, step)
        frame.parts[-1][-1, 4:] *= 1+1.3*(1-ease((clock-bond)/.35))

    if shot == 4:
        if t < 3.8:
            if incoming < .4:
                frame.label("アラニン", (862, 167), end[:2], "peptide")
            frame.label("tRNA", (186, 200), body[:2], "trna")
        else:
            frame.label("P部位", (261, 760), (p, 969))
            frame.label("A部位", (838, 760), (p+pitch, 969))
    elif shot == 5 and clock >= bond:
        frame.label("ペプチド結合", (285, 165), (end-step/2)[:2], "peptide")
    elif shot == 6:
        for slot, center in zip("EPA", (p-pitch, p, p+pitch)):
            frame.label(slot, (center+108, 777), (center, 969))
    elif shot == 7:
        if still or t < 3:
            frame.label("E部位", (275, 279), (p-pitch, 993))
        if still or t >= 3:
            frame.label("A部位", (826, 481), (p+pitch, 993))
    elif shot >= 8 and clock >= arrival:
        name = {8: "チロシン", 9: "グリシン", 10: "フェニルアラニン"}[shot]
        label = (863, 105) if not still and shot >= 9 else (820, 212)
        frame.label(name, label, end[:2], "peptide")


def termination(frame, cut, rib, t):
    still = t is None
    t = 6 if still else t
    focus = ease(t/6) if cut == "5-1" and not still else 0
    release = ease((t-.6)/2.25) if cut == "5-3" else 0
    p = 548-98*focus if cut == "5-1" else 450+98*release
    pitch = 280+23*focus
    subunits(frame, rib, 5.25+.45*focus, [552, 1003, -221])
    strip(frame, rib, COPY, p-4*pitch, pitch, 1114, highlight=5 if t >= 1.5 or cut != "5-1" else 4)
    tip, _ = transfer(frame, rib, "UUC", p, 966, 7.1)
    if cut == "5-1":
        if t < 2.5:
            frame.label("リボソーム", (850, 235), (856, 624), "large")
        else:
            frame.label("終止コドン", (849, 636), (p+pitch, 1071), "mrna")
    start = tip+[0, -59, 55]
    end = start+([829, 244, 260]-start)*release
    step = np.array([88, 59, -7])+np.array([58, -59, 7])*release
    sweep = (t-3.05)/.7 if cut == "5-3" and not still else None
    beads = chain(frame, peptide(COPY), end, 44+10*release, step, sweep=sweep)
    if cut == "5-2" or (cut == "5-3" and release < 1):
        away = 1-ease(t/2.7) if cut == "5-2" else release
        center = release_factor(frame, rib, p+213+535*away, 914-158*away)
        if cut == "5-2" and away < .3:
            frame.label("終結因子", (827, 179), center[:2], "release")
    if release > .7:
        frame.label("ペプチド鎖", (552, 91), beads[2, :2], "peptide")


def translation(frame, cut, rib, t=None):
    if cut in ("4-1", "4-2", "4-3"):
        initiation(frame, cut, rib, t)
    elif cut.startswith("4-"):
        elongation(frame, cut, rib, t)
    elif cut in ("5-1", "5-2", "5-3"):
        termination(frame, cut, rib, t)
    else:
        raise ValueError(cut)


def comparison(frame, cut, rib, core, t=None):
    still = t is None
    t = 6 if still else t
    if cut == "5-7":
        duplex(frame, core, [99, 328, 45], [975, 328, 45], 13, .1+.9*ease(t/.7))
        if t >= 1.55:
            strip(frame, rib, COPY, 125, 166, 738, light=.13+.87*ease((t-1.55)/.8))
        if t >= 3.1:
            chain(frame, peptide(COPY), [834, 1240, 95], 56, [147, 0, 0],
                  light=.13+.87*ease((t-3.1)/.8))
        if still or t < 1.55:
            frame.label("DNA", (218, 104), (296, 274), "template")
        if still or 1.55 <= t < 3.1:
            frame.label("mRNA", (218, 545), (296, 722), "mrna")
        if t >= 3.1:
            frame.label("ペプチド鎖", (265, 1041), (393, 1240), "peptide")
    elif cut == "5-5":
        active = int(t >= 1.1)+int(t >= 2.65)
        strip(frame, rib, EARLY, 125, 166, 1120, highlight=active)
        residues = peptide(EARLY)
        lift = ease((t-3.85)/1.45)
        y = 510-219*lift
        if t < 2.2:
            chain(frame, residues[:1], [157, y+180*(1-ease(t/.85)), 123], 67, [0, 0, 0])
            if t >= 1.1:
                chain(frame, residues[1:], [336+200*(1-ease((t-1.1)/1.1)), y, 123], 67, [0, 0, 0])
        else:
            chain(frame, residues, [336, y, 123], 67, [179, 0, 0])
        if active == 2:
            away = 1-ease((t-2.65)/1.25)
            # Zoom toward UAA as the released chain clears the top of the factor.
            release_factor(frame, rib, 418-23*lift+870*away, 995-34*lift-130*away, 4+2.3*lift)
        frame.label("メチオニン", (186, 171), (157, y+180*(1-ease(t/.85))), "peptide")
        if t >= 2.2:
            frame.label("アラニン", (461, 171), (336, y), "peptide")
    elif cut in ("5-4", "5-6"):
        change = cut == "5-4"
        for i, sequence in enumerate((COPY, EARLY)):
            residues = peptide(sequence)
            y = (454 if change else 502)+i*640
            active = 2 if change else len(residues)
            at = 2.25 if change else .7+2.1*i
            glow = 1+.72*np.exp(-((t-at)/.42)**2) if not still else 1
            strip(frame, rib, sequence, 125, 166, y, highlight=active if t >= at else None,
                  change=change, light=glow)
            if change:
                frame.label(f"例{i+1}", (167, y-208), (159, y-47), "mrna")
            else:
                end = [125+166*(len(residues)-1), y-194, 95]
                sweep = None if still else (t-at-.35)/.42
                chain(frame, residues, end, 52, [166, 0, 0], light=.15+.85*ease((t-at+.2)/.65),
                      sweep=sweep)
                frame.label(f"例{i+1}：{len(residues)}個", (180, y-360), (125, y-194), "peptide")
    else:
        raise ValueError(cut)
