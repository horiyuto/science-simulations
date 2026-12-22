"""Run with python -B -m unittest test_stills in this directory."""

import unittest

import numpy as np

from coordinates import EARLY, Nucleosome, Ribosome
from molecules import Frame, captions
from stills import scene
from structure import Complex
from transcription import COPY
from translation import comparison, peptide, translation


def sequence(atoms):
    return "".join(atoms["base"][atoms["name"] == "C1'"])


class StillsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.core = Nucleosome()
        cls.rib = Ribosome()

    def test_two_strands_run_in_opposite_directions(self):
        dna = self.core.dna
        template = sequence(dna[dna["chain"] == 1])
        other = sequence(dna[dna["chain"] == 2])
        self.assertEqual((len(template), len(other)), (147, 147))
        self.assertEqual(template[:18][::-1], "TACCGAATACCAAAGATT")
        self.assertEqual(other[-18:], "ATGGCTTATGGTTTCTAA")

    def test_rna_and_peptide_match_each_example(self):
        self.assertEqual(peptide(COPY), ["Met", "Ala", "Tyr", "Gly", "Phe"])
        self.assertEqual(peptide(EARLY), ["Met", "Ala"])
        for example, expected in [(COPY, "AUGGCUUAUGGUUUCUAA"), (EARLY, "AUGGCUUAAGGUUUCUAA")]:
            drawn = [self.rib.codon(example[i:i+3]) for i in range(0, 18, 3)]
            self.assertEqual(sequence(np.concatenate(drawn)), expected)
        self.assertEqual(sequence(self.rib.message), "UCAAAGUUUAAG")

    def test_tRNA_shapes_keep_their_backbone_and_show_the_matching_triplet(self):
        for codon, opposite in [("AUG", "CAU"), ("GCU", "AGC"), ("UAU", "AUA"),
                                ("GGU", "ACC"), ("UUC", "GAA")]:
            for exiting in (True, False):
                model = self.rib.trna(codon, exiting)
                source = self.rib.exit if exiting else self.rib.transfer
                start = 32 if exiting else 33
                self.assertEqual(sequence(model)[start:start+3], opposite)
                np.testing.assert_array_equal(model["xyz"][model["name"] == "P"],
                                              source["xyz"][source["name"] == "P"])

    def test_visible_peptide_lengths_before_and_after_transfer_and_release(self):
        shots = {**captions(4), **captions(5)}
        for cut, expected in [("4-4", [1, 1]), ("4-5", [2]), ("4-6", [2]), ("4-8", [3]),
                              ("4-9", [4]), ("4-10", [5]), ("5-2", [5]), ("5-3", [5]),
                              ("5-5", [2]), ("5-6", [5, 2]), ("5-7", [5])]:
            with self.subTest(cut=cut):
                frame = Frame(shots[cut], 220)
                if cut in ("5-5", "5-6", "5-7"):
                    comparison(frame, cut, self.rib, self.core)
                else:
                    translation(frame, cut, self.rib)
                pearls = [part for part in frame.parts if np.all(part[:, 3] >= 40)]
                self.assertEqual(list(map(len, pearls)), expected)
                for row in pearls:
                    edge = row[:, 3, None]
                    self.assertTrue(np.all(row[:, :2] > edge))
                    self.assertTrue(np.all(row[:, :2]+edge < [1080, 1390]))

    def test_unwrapping_moves_both_strands_of_each_pair_together(self):
        initial, middle, end = [scene("1-5", [], self.core, None, None, t).parts[-1][:, :3]
                                for t in (0, 2.8, 5.9)]
        shift = end-initial
        tip = shift[self.core.pair == 1]
        self.assertGreater(np.linalg.norm(tip[0]), 300)
        np.testing.assert_allclose(tip, np.broadcast_to(tip[0], tip.shape))
        np.testing.assert_allclose(shift[self.core.pair > 24], 0)
        np.testing.assert_allclose(middle, (end+initial)/2, atol=1e-10)

    def test_export_passes_through_pore_without_reversing_the_strand(self):
        polymerase = Complex()
        transcript = polymerase.model(COPY, True)
        order = transcript.order[transcript.rna]

        def ends(cut, t):
            frame = scene(cut, [], self.core, polymerase, None, t)
            x = frame.parts[1][:, 0]
            return [x[order == i].mean() for i in (0, 17)]

        self.assertLess(max(ends("3-2", 0)), 900)
        np.testing.assert_allclose(ends("3-2", 6), ends("3-3", 0))
        leading, trailing = ends("3-3", 3)
        self.assertLess(trailing, 400)
        self.assertGreater(leading, 650)
        np.testing.assert_allclose(ends("3-3", 6), ends("3-4", 0))
        self.assertGreater(min(ends("3-4", 5.9)), 540)

    def test_arrival_is_separate_from_bond_and_stop_does_not_add_a_pearl(self):
        def lengths(cut, t):
            frame = scene(cut, [], self.core, None, self.rib, t)
            return [len(part) for part in frame.parts if np.all(part[:, 3] >= 40)]

        self.assertEqual(lengths("4-4", 5.9), [1, 1])
        self.assertEqual(lengths("4-5", 2.9), [2])
        for cut, count in (("4-8", 3), ("4-9", 4), ("4-10", 5)):
            self.assertEqual(lengths(cut, 1.5), [count-1, 1])
            self.assertEqual(lengths(cut, 2.6), [count])
            self.assertEqual(lengths(cut, 5.9), [count])
        for cut in ("5-1", "5-2", "5-3"):
            self.assertEqual(lengths(cut, 3.5), [5])
        self.assertEqual(lengths("5-5", .9), [1])
        self.assertEqual(lengths("5-5", 1.9), [1, 1])
        self.assertEqual(lengths("5-5", 5.9), [2])
