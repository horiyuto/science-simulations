"""Run with python -B -m unittest test_palette from this directory."""

import re
import unittest
from pathlib import Path

import numpy as np

from contrast import (VISION, contrast_ratio, difference, lab, lightness, subunit_margin,
                      worst_pairs)
from molecules import BASE_COLOR, BASES, COLOR, PALETTE, SUBUNITS, Frame, colored_runs, linear
from structure import Complex
from transcription import COPY


SUPPORT = ["polymerase", "small", "large", "envelope", "pore"]


class PaletteTest(unittest.TestCase):
    def test_script_table_matches_the_shared_palette(self):
        text = Path(__file__).with_name("script.md").read_text(encoding="utf-8")
        rows = {cells[0]: cells for cells in
                (re.split(r"\s*\|\s*", line.strip("| ")) for line in text.splitlines())
                if len(cells) == 5 and cells[2].startswith("`#")}
        names = {key: name for key, (name, _, _) in PALETTE.items()}
        names.update({b: f"塩基{b}（{n}）" for b, n in
                      zip("ATUGC", ["アデニン", "チミン", "ウラシル", "グアニン", "シトシン"])})
        self.assertEqual(set(rows), set(names.values()))
        for key, name in names.items():
            hex_color = BASES[key] if key in BASES else PALETTE[key][1]
            self.assertEqual(rows[name][2], f"`{hex_color}`")
            if key in PALETTE:
                self.assertEqual(rows[name][3], PALETTE[key][2])

    def test_colors_sharing_a_scene_stay_apart_for_every_vision(self):
        value, vision, pair = worst_pairs()[0]
        self.assertGreaterEqual(value, 9, f"{pair} under {vision}")
        # The dimmed Pol II subunits of 2-1 against the three strands.
        self.assertGreaterEqual(subunit_margin(.6), 9)
        # T and U are the contrast 2-4 is about: well above the shared-scene minimum.
        for v in VISION:
            self.assertGreater(difference("T", "U", v), 20)

    def test_leads_are_brightest_and_bases_are_stepped(self):
        for key in SUPPORT:
            self.assertGreater(lightness("template"), lightness(key))
            self.assertGreater(lightness("mrna"), lightness(key))
        for hex_color in SUBUNITS:
            self.assertGreater(lightness("template"), lab(linear(hex_color))[0])
        steps = [lightness(b) for b in "UAGTC"]
        self.assertTrue(all(a - b >= 3 for a, b in zip(steps, steps[1:])), steps)
        for b in BASES:
            self.assertGreaterEqual(contrast_ratio(b), 3, b)  # large-text contrast

    def test_only_base_letters_take_base_colors_in_captions(self):
        runs = colored_runs("RNAにはA・U・G。mRNAのAUG", BASES)
        colored = [(s, c) for s, c in runs if c != "white"]
        self.assertEqual(colored, [(b, BASES[b]) for b in "AUGAUG"])
        self.assertEqual("".join(s for s, _ in runs), "RNAにはA・U・G。mRNAのAUG")
        self.assertTrue(all(c == "white" for _, c in colored_runs("DNAとRNA", BASES)))

    def test_label_accent_changes_color_not_border_width(self):
        for accent in (None, "template", "mrna", "polymerase"):
            with self.subTest(accent=accent):
                frame = Frame([], 220)
                frame.label("RNA", (320, 180), (430, 350), accent)
                edge = [frame.overlay.getpixel((320, y)) for y in range(149, 153)]
                self.assertEqual(edge[0], edge[1])
                self.assertNotEqual(edge[1], edge[2])
                self.assertEqual(edge[2], edge[3])
                if accent:
                    self.assertEqual(bytes(edge[0][:3]), bytes.fromhex(PALETTE[accent][1][1:]))

    def test_close_ups_color_bases_and_keep_backbones_in_strand_colors(self):
        m = Complex().model(COPY, True)
        strands = [(m.template, COLOR["template"]), (m.other, COLOR["coding"]),
                   (m.rna, COLOR["mrna"])]
        for mask, strand in strands:
            for i in np.flatnonzero(mask):
                expected = BASE_COLOR[m.base[i]] if m.bases[i] else strand
                np.testing.assert_allclose(np.cross(m.letters[i], expected), 0, atol=1e-12)
                np.testing.assert_allclose(np.cross(m.tint[i], strand), 0, atol=1e-12)
        protein = ~m.nucleic
        for i, hex_color in enumerate(SUBUNITS):
            chain = protein & (m.chain == chr(ord("A") + i))
            self.assertTrue(chain.any())
            np.testing.assert_allclose(np.cross(m.tint[chain], linear(hex_color)), 0, atol=1e-12)
