import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent.parent / "audio"))
from aligner import align, find_anchors, place_backing, snap_to_onsets, spread_squeezed, split_backing  # noqa: E402

VOCAB = {"a": 1, "b": 2, "c": 3}


def fake(T, hits):
    em = np.full((T, 4), -8.0)
    em[:, 0] = -0.01
    for t, k in hits:
        em[t] = -8.0
        em[t, k] = -0.01
    return em


class Aligner(unittest.TestCase):
    def test_klammern(self):
        self.assertEqual(split_backing([["Ja", "(oh", "ja)", "gut"], ["(nur", "das)"]]),
                         [False, True, True, False, False, False])

    def test_findet_woerter(self):
        out = align(fake(100, [(20, 1), (22, 2), (60, 3)]), ["ab", "c"], {1}, VOCAB, {})
        self.assertAlmostEqual(out[0][0], 0.40)
        self.assertAlmostEqual(out[1][0], 1.20)

    def test_anker_waehlt_richtige_wiederholung(self):
        em = fake(200, [(20, 1), (150, 1)])
        self.assertAlmostEqual(align(em, ["a"], {0}, VOCAB, {0: (3.0, 3.1)})[0][0], 3.0)
        self.assertAlmostEqual(align(em, ["a"], {0}, VOCAB, {0: (0.4, 0.5)})[0][0], 0.4)

    def test_anker_nur_aus_folgen(self):
        heard = [("the", 1, 2), ("x", 2, 3), ("save", 10, 11), ("me", 11, 12), ("one", 12, 13), ("more", 13, 14)]
        self.assertEqual(sorted(find_anchors(["the", "q", "w", "e", "r", "save", "me", "one", "more"], heard)), [5, 6, 7, 8])

    def test_zweitstimme_darf_gleichzeitig_laufen(self):
        # Hauptwort 1.0-1.2, naechstes 2.0; die Zweitstimme wird bei 1.8 und 2.2 gesungen
        em = fake(300, [(90, 2), (110, 3)])
        out = place_backing(em, VOCAB, ["a", "b", "c", "a"], [([1, 2], 0)], {0: [1.0, 1.2, 1], 3: [2.0, 2.1, 1]}, 6.0)
        self.assertAlmostEqual(out[0][0][0], 1.8)
        self.assertAlmostEqual(out[0][1][0], 2.2)

    def test_unhoerbare_zweitstimme_bleibt_gueltig(self):
        out = place_backing(fake(100, []), VOCAB, ["a", "b", "b"], [([1, 2], 0)], {0: [1.9, 1.95, 1]}, 2.0)[0]
        self.assertTrue(all(0 <= a < b <= 2.0 for a, b, _ in out))
        self.assertLess(out[0][2], 0.4)

    def test_gequetschtes_wird_verteilt(self):
        f = [[0, 1, .9]] + [[1 + i * .02, 1.02 + i * .02, .01] for i in range(6)] + [[7, 8, .9]]
        s = [x[0] for x in spread_squeezed(f, ["wort"] * 8)]
        self.assertTrue(all(b - a >= .12 for a, b in zip(s[1:], s[2:])))

    def test_einrasten_haelt_reihenfolge(self):
        onset = np.zeros(400)
        onset[103] = 5
        out = snap_to_onsets([[1.0, 1.3, 1], None, [0.9, 1.2, 1], [2.0, 2.2, 1]], onset)
        self.assertAlmostEqual(out[0][0], 1.03)
        self.assertGreater(out[2][0], out[0][0])
        self.assertAlmostEqual(out[3][0], 2.0)


if __name__ == "__main__":
    unittest.main()
