"""Color-difference checks for the shared palette. Pure numpy; used by palette.py and tests."""

import numpy as np

from molecules import BASES, PALETTE, SUBUNITS, linear


# Machado, Oliveira & Fernandes (2009), severity 1.0, applied to linear RGB.
VISION = {
    "一般色覚": np.eye(3),
    "P型": np.array([[.152286, 1.052583, -.204868], [.114503, .786281, .099216],
                    [-.003882, -.048116, 1.051998]]),
    "D型": np.array([[.367322, .860646, -.227968], [.280085, .672501, .047413],
                    [-.011820, .042940, .968881]]),
    "T型": np.array([[1.255528, -.076749, -.178779], [-.078411, .930809, .147602],
                    [.004733, .691367, .303900]]),
}
# Pairs that share a scene somewhere in chapters 1–5 and must not be confused.
SCENES = {
    "第1章": ["template", "coding", "histone", "envelope", "polymerase"],
    "第2章の全景": ["template", "coding", "mrna", "polymerase"],
    "塩基の拡大（第2章）": ["template", "mrna", "A", "T", "U", "G", "C"],
    "第2・3章の核膜": ["mrna", "template", "envelope", "pore", "small"],
    "翻訳（第4・5章）": ["mrna", "trna", "peptide", "release", "small", "large", "A", "U", "G", "C"],
    "まとめ（5-7）": ["template", "coding", "mrna", "peptide"],
}


def hex_color(key):
    return BASES[key] if key in BASES else PALETTE[key][1]


def lab(rgb_linear):
    xyz = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722],
                    [.0193, .1192, .9505]]) @ np.clip(rgb_linear, 0, 1)
    f = np.cbrt(xyz / [.95047, 1, 1.08883])
    f = np.where(f > 6/29, f, xyz / [.95047, 1, 1.08883] / (3*(6/29)**2) + 4/29)
    return np.array([116*f[1]-16, 500*(f[0]-f[1]), 200*(f[1]-f[2])])


def ciede2000(a, b):
    (l1, a1, b1), (l2, a2, b2) = a, b
    c = (np.hypot(a1, b1) + np.hypot(a2, b2)) / 2
    g = .5 * (1 - np.sqrt(c**7 / (c**7 + 25**7)))
    a1, a2 = a1*(1+g), a2*(1+g)
    c1, c2 = np.hypot(a1, b1), np.hypot(a2, b2)
    h1, h2 = np.degrees(np.arctan2(b1, a1)) % 360, np.degrees(np.arctan2(b2, a2)) % 360
    dl, dc = l2-l1, c2-c1
    dh = 0 if c1*c2 == 0 else (h2-h1+180) % 360 - 180
    dhh = 2*np.sqrt(c1*c2)*np.sin(np.radians(dh/2))
    lm, cm = (l1+l2)/2, (c1+c2)/2
    if c1*c2 == 0:
        hm = h1+h2
    elif abs(h1-h2) <= 180:
        hm = (h1+h2)/2
    else:
        hm = (h1+h2+360)/2 if h1+h2 < 360 else (h1+h2-360)/2
    t = (1 - .17*np.cos(np.radians(hm-30)) + .24*np.cos(np.radians(2*hm))
         + .32*np.cos(np.radians(3*hm+6)) - .2*np.cos(np.radians(4*hm-63)))
    sl = 1 + .015*(lm-50)**2/np.sqrt(20+(lm-50)**2)
    sc, sh = 1 + .045*cm, 1 + .015*cm*t
    rt = (-2*np.sqrt(cm**7/(cm**7+25**7))
          * np.sin(np.radians(60*np.exp(-((hm-275)/25)**2))))
    return np.sqrt((dl/sl)**2 + (dc/sc)**2 + (dhh/sh)**2 + rt*(dc/sc)*(dhh/sh))


def difference(first, second, vision):
    matrix = VISION[vision]
    return ciede2000(lab(matrix @ linear(hex_color(first))),
                     lab(matrix @ linear(hex_color(second))))


def lightness(key):
    return lab(linear(hex_color(key)))[0]


def worst_pairs():
    """Smallest color difference of every co-visible pair over all four visions."""
    pairs = {}
    for keys in SCENES.values():
        for i, first in enumerate(keys):
            for second in keys[i+1:]:
                pairs[first, second] = min(
                    (difference(first, second, v), v) for v in VISION)
    return sorted((value, vision, pair) for pair, (value, vision) in pairs.items())


def subunit_margin(scale=.6):
    """Smallest difference between a dimmed Pol II subunit (as in 2-1) and the strands."""
    return min(ciede2000(lab(VISION[v] @ (scale*linear(s))), lab(VISION[v] @ linear(hex_color(k))))
               for v in VISION for s in SUBUNITS for k in ("template", "coding", "mrna"))


def contrast_ratio(key, background="#0B0F19"):
    """WCAG contrast of a letter color on the dark caption background."""
    def luminance(c):
        return linear(c) @ [.2126, .7152, .0722]
    return (luminance(hex_color(key)) + .05) / (luminance(background) + .05)
