"""Rendering-only adaptation of PDB 5C4X. See credits.md for the model limits."""

import gzip
from pathlib import Path

import numpy as np

from molecules import BASE_COLOR, COLOR, SUBUNITS, hex_of, linear


BACKBONE = ["P", "OP1", "OP2", "OP3"]

RADII = {"C": 1.70, "N": 1.55, "O": 1.52, "S": 1.80, "P": 1.80, "MG": 1.73, "ZN": 1.39}
STILL = {"2-1": 4.2, "2-2": 4.7, "2-3": 5.4, "2-4": 4.2,
         "2-5": 5.6, "2-6": 5.6, "2-7": 5.4}
ADDITIONS = {"2-3": (1.0, 2.6, 4.2), "2-5": tuple(.8 + .8*i for i in range(6)),
             "2-6": tuple(.6 + .56*i for i in range(9))}


def ease(t):
    t = min(1., max(0., t))
    return t*t*(3-2*t)


def unit(vector):
    return vector / np.linalg.norm(vector)


def camera(toward, down):
    # Pixel y points down: the negative determinant keeps molecular handedness.
    z = unit(toward)
    x = unit(np.cross(z, down))
    return np.column_stack([x, np.cross(x, z), z])


def axes(x, plane):
    first = unit(x)
    normal = unit(np.cross(first, plane))
    return np.stack([first, np.cross(normal, first), normal])


class Atoms:
    def __init__(self, records):
        self.xyz = records["xyz"]
        self.r = records["radius"]
        self.name = records["name"]
        self.chain = records["chain"]
        self.number = records["number"]
        self.base = records["base"]
        self.rna = self.chain == "R"
        self.template = self.chain == "U"
        self.other = self.chain == "S"
        self.nucleic = self.template | self.other | self.rna
        self.index = {(self.chain[i], self.number[i], self.name[i]): i
                      for i in np.flatnonzero(self.nucleic)}

    def atom(self, chain, number, name):
        return self.xyz[self.index[chain, number, name]]


def base_frame(records):
    points = dict(zip(records["name"], records["xyz"]))
    origin = points["C1'"]
    # Use the glycosidic bond and a ring edge to orient each replacement.
    link, edge = ("N9", "C4") if "N9" in points else ("N1", "C2")
    return origin, axes(points[link]-origin, points[edge]-points[link])


def replace_base(original, donor):
    if original["base"][0] == donor["base"][0]:
        return original.copy()
    sugar = original[:np.flatnonzero(original["name"] == "C1'")[0]+1]
    ring = donor[np.flatnonzero(donor["name"] == "C1'")[0]+1:].copy()
    source, a = base_frame(donor)
    target, b = base_frame(original)
    ring["xyz"] = (ring["xyz"] - source) @ a.T @ b + target
    result = np.concatenate([sugar, ring])
    result["chain"] = original["chain"][0]
    result["number"] = original["number"][0]
    result["base"] = donor["base"][0]
    return result


class Complex(Atoms):
    def __init__(self):
        fields = [("xyz", float, 3), ("radius", float), ("name", "U4"),
                  ("chain", "U1"), ("number", int), ("base", "U1")]
        with gzip.open(Path(__file__).with_name("5C4X.pdb.gz"), "rt", encoding="ascii") as pdb:
            atoms = [s for s in pdb if s.startswith(("ATOM  ", "HETATM"))]
        if len(atoms) != 33495 or any(s[16] != " " or s[26] != " " for s in atoms):
            raise ValueError("Expected the single 5C4X model without alternate locations")
        self.records = np.array([(s[30:54].split(), RADII[s[76:78].strip()], s[12:16].strip(),
                                  s[21], int(s[22:26]), s[19]) for s in atoms], dtype=fields)
        super().__init__(self.records)
        self.residues = {}
        self.donors = {}
        for chain in "USR":
            for n in np.unique(self.number[self.chain == chain]):
                block = self.records[(self.chain == chain) & (self.number == n)]
                self.residues[chain, n] = block
                self.donors.setdefault((chain == "R", block["base"][0]), block)
        self.views = {}

    def model(self, sequence, late):
        if (sequence, late) not in self.views:
            self.views[sequence, late] = self._model(sequence, late)
        return self.views[sequence, late]

    def _model(self, sequence, late):
        if len(sequence) != 18 or set(sequence) - set("ACGU"):
            raise ValueError("Expected the 18-base educational RNA")
        offset = 9 if late else 0
        letters = {}
        for i, base in enumerate(sequence):
            u = 27 + offset - i
            letters["U", u] = dict(A="T", U="A", G="C", C="G")[base]
            # The deposited non-template strand has a gap in the open region.
            s = 40-u if u >= 20 else 39-u
            if ("S", s) in self.residues:
                letters["S", s] = "T" if base == "U" else base
            letters["R", 2+i-offset] = base
        parts = [self.records[~self.nucleic]]
        if late:
            parts.extend(self._tail(sequence[:9]))
        for key, original in self.residues.items():
            if key in letters:
                original = replace_base(original, self.donors[key[0] == "R", letters[key]])
            parts.append(original)
        model = Atoms(np.concatenate(parts))
        model.order = model.number - 2 + offset
        model.tint = np.zeros((len(model.r), 3))
        for i, hex_color in enumerate(SUBUNITS):
            model.tint[model.chain == chr(ord("A")+i)] = linear(hex_color)
        model.tint[model.template] = COLOR["template"]
        model.tint[model.other] = COLOR["coding"]
        model.tint[model.rna] = COLOR["mrna"]
        if not model.tint.any(axis=1).all():
            raise ValueError("Every atom needs a palette color")
        # Close-ups color the base part of each nucleotide by A/T/U/G/C; backbones keep the strand color.
        backbone = np.char.endswith(model.name, "'") | np.isin(model.name, BACKBONE)
        model.bases = model.nucleic & ~backbone
        model.letters = model.tint.copy()
        for letter, color in BASE_COLOR.items():
            model.letters[model.bases & (model.base == letter)] = color
        # Keep atom colors stable when a cutaway or a moving tip changes the visible set.
        jitter = np.random.default_rng(220).uniform(.9, 1.07, (len(model.r), 1))
        model.tint *= jitter
        model.letters *= jitter
        return model

    def _tail(self, prefix):
        # Same three rigid copies of the R2–4 backbone as the previous still.
        def phosphate(n):
            p = self.atom("R", n, "P")
            return p, axes(self.atom("R", n, "O5'")-p, self.atom("R", n, "OP1")-p)

        p, a = phosphate(5)
        q, b = phosphate(2)
        bond = unit(self.atom("R", 4, "O3'") - p)
        rotation = (2*np.outer(bond, bond) - np.eye(3)) @ a.T @ b
        for i, letter in enumerate(prefix):
            block = replace_base(self.residues["R", 2+i%3], self.donors[True, letter])
            block["number"] = i-7
            for _ in range(3-i//3):
                block["xyz"] = (block["xyz"] - p) @ rotation + q
            yield block

    def draw(self, frame, cut, example, t=None):
        if t is None:
            t = STILL[cut]
        m = self.model(example, cut in ("2-6", "2-7"))
        if cut in ("2-1", "2-2", "2-6"):
            overview(frame, m, cut, t)
        elif cut in ("2-3", "2-4"):
            pairs(frame, m, cut, t)
        elif cut == "2-5":
            growing_end(frame, m, t)
        elif cut == "2-7":
            transcript(frame, m, t)
        else:
            raise ValueError(cut)
        if cut in ("2-5", "2-6", "2-7"):
            count = copied(cut, t) if cut != "2-7" else 18
            end = 9 if cut == "2-5" else 18
            rows = [(1301, example[:count], "mrna")]
            if cut != "2-7":
                top = 27 if end == 9 else 36
                dna = "".join(m.base[m.index["U", top-i, "C1'"]] for i in range(end))
                rows.append((1212, dna, "template"))
            # A fixed dark plate keeps colored letters readable over the strands behind.
            half = (end + end//3 - 2) / 2 * 32 + 36
            ys = [y for y, _, _ in rows]
            frame.draw.rounded_rectangle((540-half, min(ys)-50, 540+half, max(ys)+56), 20,
                                         "#080c17b4")
            for y, letters, strand in rows:
                spot = [540 + (i+i//3-(end+end//3-2)/2)*32 for i in range(len(letters))]
                for x, letter in zip(spot, letters):
                    frame.text((x, y), letter, 60, hex_of(letter), stroke=4)
                # A rule in the strand color under each triplet tells DNA and RNA rows apart.
                for i in range(0, len(letters), 3):
                    last = spot[min(i+2, len(letters)-1)]
                    frame.draw.line([(spot[i]-14, y+37), (last+14, y+37)], hex_of(strand), 5)


def copied(cut, t):
    start = {"2-3": 0, "2-5": 3, "2-6": 9}[cut]
    return start + sum(t >= time for time in ADDITIONS[cut])


def overview(frame, m, cut, t):
    u = ease(t/6)
    eye, down, focus, scale = {
        "2-1": ([-.6+.2*u, .4, .8], [.35, .89, -.28], [101, 55, -14], 5.6+u),
        "2-2": ([-.3+.22*u, -.52, .82], [-.1, 1, .5], [86, 53, -11], 12.4+2.6*u),
        "2-6": ([-1, .18+.15*u, .55], [.35, .89, -.28], [84, 47, -12], 11.5-.8*u),
    }[cut]
    view = camera(eye, down)
    center = [350+238*u, 965-181*u, 0] if cut == "2-1" else [540, 695, 0]
    pos = (m.xyz - focus) @ view * scale + center
    tint = m.tint.copy()
    keep = np.ones(len(tint), bool)
    if cut == "2-1":
        tint[~m.nucleic] *= .6
        frame.reveal = m.nucleic, .85, .9
        if t < 2.1:
            frame.label("DNA", (888, 258), pos[m.index["U", 38, "C1'"], :2], "template")
        else:
            # A surface atom of Rpb1, the subunit whose color the label carries.
            rpb1 = (m.chain == "A") & (m.number == 668) & (m.name == "C")
            frame.label("RNAポリメラーゼ", (303, 243), pos[rpb1][0, :2], "polymerase")
    elif cut == "2-2":
        keep &= ~m.rna
        # The foreground is removed, not displaced. Only the opening motion is schematic.
        keep &= m.nucleic | (pos[:, 2] < -170)
        width = np.exp(-((m.number-17)/4.8)**2)
        pos[m.other, :2] -= (1-ease(t/3.7))*width[m.other, None]*[211, 156]
        highlight = np.exp(-((m.number-29+13*u)/2.2)**2)
        tint[m.template] *= (1.15+1.5*highlight[m.template, None])
        tint[m.other] *= .9
        frame.reveal = m.template[keep], 1., .8
        frame.label("鋳型鎖", (206, 343), pos[m.index["U", 22, "C1'"], :2], "template")
    else:
        # Solid strand colors here; the letter rows below carry the base colors.
        keep &= m.nucleic | (pos[:, 2] < -160)
        count = copied(cut, t)
        keep &= ~m.rna | (m.order < count)
        if count < 18:
            arrival = ease((ADDITIONS[cut][count-9]-t)/.36)
            if arrival < 1:
                incoming = m.rna & (m.order == count)
                pos[incoming] += np.array([-75, -110, 90])*arrival
                tint[incoming] *= 1-arrival
                keep |= incoming
        region = np.exp(-((m.number-9)/4)**2)
        pos[m.other, 0] += 100*(1-ease(t/5))*region[m.other]
        tint[m.other] *= .9
        tint[m.rna] *= 1.2
        frame.reveal = m.rna[keep], 1., .82
        frame.label("RNA", (196, 242), pos[m.index["R", 0, "C1'"], :2], "mrna")
        frame.label("DNA", (861, 937), pos[m.index["U", 31, "C1'"], :2], "template")
    if cut != "2-1":
        tint[~m.nucleic] *= .06
    frame.spheres(pos[keep], m.r[keep]*scale, tint[keep], vary=False)


def pairs(frame, m, cut, t):
    close = cut == "2-4"
    zoom = ease(t/4.2) if close else 0.
    for i in range(3):
        if zoom == 1 and i != 1:
            continue
        dna = m.template & (m.number == 27-i)
        rna = m.rna & (m.order == i)
        a = m.atom("U", 27-i, "C1'")
        b = m.atom("R", 2+i, "C1'")
        view = camera(np.cross(b-a, m.atom("R", 2+i, "C4")-b), b-a)
        scale = 25 + 12*zoom
        middle = 540 + (343 + 400*zoom)*(i-1)
        mask = dna | rna
        projected = m.xyz[mask] @ view
        center = (projected.min(0) + projected.max(0)) / 2
        pos = (projected-center)*scale + [middle, 739, 75]
        strength = 1 if i == 1 else 1-.96*ease(t/.75) if close else 1
        for side, group in [(-1, dna), (1, rna)]:
            selected = pos[group[mask]]
            if side == 1 and not close:
                arrival = ease((t-ADDITIONS[cut][i]+.55)/.55)
                if not arrival:
                    continue
                selected[:, 1] += 250*(1-arrival)
            else:
                arrival = 1
            frame.spheres(selected, m.r[group]*scale, m.letters[group]*strength*arrival, vary=False)
            if 72 <= middle <= 1008 and arrival == 1 and strength > .25:
                letter = m.base[group][0]
                frame.text((middle, 739+side*(419+158*zoom)), letter, 90, hex_of(letter))
    if not close and t >= 1:
        frame.label("RNA", (322, 1272), (187, 930), "mrna")


def growing_end(frame, m, t):
    count = copied("2-5", t)
    mask = m.rna | (m.template & (m.number >= 19) & (m.number <= 27))
    view = camera([.68, .2, -.65], [-.4, .9, -.15])
    xyz = m.xyz[mask] @ view
    pos = (xyz-(xyz.min(0)+xyz.max(0))/2)*24 + [590-100*ease(t/6), 693, 130]
    show = (~m.rna | (m.order < count))[mask]
    for i, when in enumerate(ADDITIONS["2-5"], 3):
        if when-.44 < t < when:
            incoming = (m.rna & (m.order == i))[mask]
            pos[incoming] += np.array([50, 220, 140]) * ease((when-t)/.44)
            show |= incoming
    frame.spheres(pos[show], m.r[mask][show]*24, m.letters[mask][show], vary=False)
    for n, atom, name, xy in [(2, "P", "5′端", (204, 245)),
                              (1+count, "C3'", "3′端", (856, 1120))]:
        anchor, = pos[(m.rna & (m.number == n) & (m.name == atom))[mask]]
        frame.label(name, xy, anchor[:2], "mrna")


def transcript(frame, m, t):
    down = m.atom("R", 10, "C3'") - m.atom("R", -7, "P")
    u = ease(t/5.4)
    view = camera(np.cross(down, [1, 0, .3+.2*u]), down)
    xyz = m.xyz[m.rna] @ view
    scale = (1.15-.15*u) * min(630/np.ptp(xyz[:, 0]), 966/np.ptp(xyz[:, 1]))
    pos = (xyz-(xyz.min(0)+xyz.max(0))/2)*scale + [608, 641, 150]
    light = 1 + .95*np.exp(-((m.order[m.rna]-17*u)/2.4)**2)
    frame.spheres(pos, m.r[m.rna]*scale, m.letters[m.rna]*light[:, None])
    # Faint backbone silhouettes only: do not invent flanking sequence letters.
    backbone = ~m.bases[m.rna]
    for start, stop in [(-7, -4), (7, 10)]:
        delta = (m.atom("R", stop, "P")-m.atom("R", start, "P")) @ view * scale
        left = start == -7
        indices = m.number[m.rna]
        pick = backbone & (indices >= start) & (indices < stop)
        offset = -delta if left else (m.atom("R", 10, "C3'")-m.atom("R", 7, "P")) @ view * scale + [35, 9, 0]
        fade = np.abs(indices[pick]-(stop if left else start))
        shadow = pos[pick]+offset
        shadow[:, 2] -= 240+80*fade
        frame.spheres(shadow, m.r[m.rna][pick]*scale, COLOR["mrna"]*.12/(1+fade[:, None]))
    frame.label("RNA（18塩基の例）", (278, 298), pos[(m.number[m.rna] == -4)][0, :2], "mrna")
