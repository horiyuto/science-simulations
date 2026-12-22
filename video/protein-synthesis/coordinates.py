"""Drawing data for the two bundled, single-model mmCIF files, not a general CIF reader."""

import gzip
from functools import lru_cache
from pathlib import Path

import numpy as np

from molecules import BASE_COLOR, COLOR
from structure import BACKBONE, RADII, replace_base
from transcription import COPY, TEMPLATE


EARLY = "AUGGCUUAAGGUUUCUAA"
FIELDS = [("xyz", float, 3), ("radius", float), ("name", "U4"),
          ("chain", int), ("number", int), ("base", "U3")]


def coordinates(code):
    # Here 'chain' is label_entity_id. Identical histone copies share an entity.
    count = {"1KX5": 12815, "3JAG": 226196}[code]
    rows = []
    with gzip.open(Path(__file__).with_name(f"{code}.cif.gz"), "rt", encoding="ascii") as file:
        for line in file:
            if not line.startswith("ATOM "):
                continue
            row = line.split()
            if len(row) != 21 or row[4] != "." or row[20] != "1":
                raise ValueError(f"Unexpected atom record in {code}")
            if float(row[13]) > 0:
                rows.append((row[10:13], RADII[row[2]], row[3].strip('"'),
                             row[7], row[8], row[5].removeprefix("D")))
    if len(rows) != count:
        raise ValueError(f"Expected {count} occupied polymer atoms in {code}")
    return np.array(rows, dtype=FIELDS)


def reletter(atoms, numbers, letters):
    """Keep the backbone, using base shapes from the same strand as drawing templates."""
    substitutions = dict(zip(numbers, letters, strict=True))
    blocks = np.split(atoms, np.flatnonzero(np.diff(atoms["number"])) + 1)
    donors = {b["base"][0]: b for b in blocks}
    result = []
    for block in blocks:
        letter = substitutions.pop(block["number"][0], None)
        result.append(block if letter is None else replace_base(block, donors[letter]))
    if substitutions:
        raise ValueError("Missing backbone coordinates for the illustrated sequence")
    return np.concatenate(result)


def colored_bases(atoms, strand="mrna"):
    backbone = np.char.endswith(atoms["name"], "'") | np.isin(atoms["name"], BACKBONE)
    colors = np.tile(COLOR[strand], (len(atoms), 1))
    for base, color in BASE_COLOR.items():
        colors[~backbone & (atoms["base"] == base)] = color
    return colors


class Nucleosome:
    def __init__(self):
        data = coordinates("1KX5")
        entity = data["chain"]
        self.histone = data[entity > 2]
        self.dna = np.concatenate([
            reletter(data[entity == 1], range(18, 0, -1), TEMPLATE),
            reletter(data[entity == 2], range(130, 148), COPY.replace("U", "T")),
        ])
        template = self.dna["chain"] == 1
        self.pair = np.where(template, self.dna["number"], 148-self.dna["number"])
        self.colors = np.where(template[:, None], COLOR["template"], COLOR["coding"])
        center = self.dna["xyz"].mean(axis=0)
        self.dna["xyz"] -= center
        self.histone["xyz"] -= center


class Ribosome:
    def __init__(self):
        data = coordinates("3JAG")
        entity = data["chain"]
        self.large = data[(entity <= 44) | ((entity >= 48) & (entity <= 50))]
        self.small = data[(entity >= 51) & (entity <= 84)]
        self.release = data[entity == 86]
        self.transfer = data[entity == 46]
        self.exit = data[entity == 47]
        self.message = data[entity == 85]

    @lru_cache(maxsize=12)
    def codon(self, triplet):
        # The same three-residue section is laid out repeatedly for the reading strip.
        strand = reletter(self.message, range(6, 9), triplet)
        return strand[(strand["number"] >= 6) & (strand["number"] <= 8)]

    @lru_cache(maxsize=20)
    def trna(self, triplet, exiting=False):
        shape, start = (self.exit, 33) if exiting else (self.transfer, 34)
        letters = triplet[::-1].translate(str.maketrans("AUGC", "UACG"))
        return reletter(shape, range(start, start+3), letters)
