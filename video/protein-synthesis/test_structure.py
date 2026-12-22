"""Run with python -B -m unittest test_structure from this directory."""

import unittest

import numpy as np

from molecules import Frame, captions
from structure import ADDITIONS, Complex, copied
from transcription import COPY


class StructureTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = Complex()

    def test_script_examples_are_not_the_deposited_transcript(self):
        model = self.model
        bases = model.base[model.rna & (model.name == "C1'")]
        self.assertEqual("".join(bases), "UCGAGAGGA")
        self.assertNotEqual(COPY[:9], "".join(bases))
        for n, d, r in [(7, "T", "A"), (2, "A", "U"), (8, "C", "G")]:
            self.assertEqual(set(model.base[model.template & (model.number == 29-n)]), {d})
            self.assertEqual(set(model.base[model.rna & (model.number == n)]), {r})

    def test_display_sequence_and_registered_backbones(self):
        source = self.model
        self.assertEqual(len(source.xyz), 33495)
        self.assertEqual(source.rna.sum(), 197)
        for late in (False, True):
            m = source.model(COPY, late)
            np.testing.assert_array_equal(m.xyz[~m.nucleic], source.xyz[~source.nucleic])
            np.testing.assert_array_equal(m.r[~m.nucleic], source.r[~source.nucleic])
            for (c, n, atom), i in source.index.items():
                if atom.endswith("'") or atom in ("P", "OP1", "OP2"):
                    np.testing.assert_array_equal(m.atom(c, n, atom), source.xyz[i])
            start = 36 if late else 27
            for i, base in enumerate("TACCGAATACCAAAGATT"):
                self.assertEqual(m.base[m.index["U", start-i, "C1'"]], base)
            self.assertEqual("".join(m.base[m.rna & (m.name == "C1'")]),
                             "AUGGCUUAUGGUUUCUAA" if late else "AUGGCUUAU")
            for c, n in {(c, n) for c, n, _ in m.index}:
                group = (m.chain == c) & (m.number == n)
                base, = set(m.base[group])
                names = set(m.name[group])
                self.assertEqual("N9" in names, base in "AG")
                self.assertEqual("N6" in names, base == "A")
                self.assertEqual("O6" in names, base == "G")
                self.assertEqual("N4" in names, base == "C")
                self.assertEqual("O4" in names, base in "UT")
                self.assertEqual("C7" in names, base == "T")

    def test_adding_one_base_at_a_time(self):
        for cut, start, end in [("2-3", 0, 3), ("2-5", 3, 9), ("2-6", 9, 18)]:
            self.assertEqual(copied(cut, 0), start)
            self.assertEqual(copied(cut, 5.95), end)
            for i, time in enumerate(ADDITIONS[cut], start):
                self.assertEqual(copied(cut, time-.001), i)
                self.assertEqual(copied(cut, time), i+1)

    def test_display_geometry_and_atom_counts(self):
        shots = captions(2)
        self.assertEqual(list(shots), [f"2-{i}" for i in range(1, 8)])
        for cut, count in zip(shots, [33489, 11867, 125, 41, 373, 17806, 451], strict=True):
            with self.subTest(cut=cut):
                frame = Frame(shots[cut], 220)
                self.model.draw(frame, cut, COPY)
                data = np.concatenate(frame.parts)
                self.assertEqual(len(data), count)
                model = self.model.model(COPY, cut in ("2-6", "2-7"))
                if cut in ("2-3", "2-4"):
                    continue
                if cut == "2-2":
                    data = data[frame.reveal[0]]
                    mask = model.template
                elif cut == "2-6":
                    data = data[frame.reveal[0]]
                    mask = model.rna
                elif cut == "2-5":
                    mask = model.rna | (model.template & (model.number >= 19) & (model.number <= 27))
                elif cut == "2-7":
                    data = frame.parts[0]
                    mask = model.rna
                else:
                    mask = slice(None)
                xyz, radii = model.xyz[mask], model.r[mask]
                self.assertEqual(len(data), len(xyz))
                scale = data[0, 3] / radii[0]
                np.testing.assert_allclose(data[:len(xyz), 3], scale * radii)
                source = xyz - xyz[0]
                screen = (data[:len(xyz), :3] - data[0, :3]) / scale
                view = np.linalg.lstsq(source, screen, rcond=None)[0]
                np.testing.assert_allclose(source @ view, screen, atol=1e-9)
                np.testing.assert_allclose(view.T @ view, np.eye(3), atol=1e-9)
                # The screen has a downward y axis; a mirrored molecule would give +1.
                self.assertAlmostEqual(np.linalg.det(view), -1)
