#!/usr/bin/env python3
"""Découpe de vraies photos de matières en pièces (lames, dalles, tomettes) que le sol tire au hasard, une par carreau.
Chaque pièce est gardée en rapport à la couleur moyenne : la matière reste celle de la photo, la couleur se choisit.

    matieres.py DOSSIER_DES_PHOTOS        écrit direct/media/{chene,marbre,terre,enduit}.webp (pièces empilées)

Photos : Poly Haven oak_veneer_01, terracotta_floor_tiles, clay_plaster (CC0) ; Titus Tscharntke, Marble blocks et Marble blocks pattern (domaine public)."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, uniform_filter1d

ICI, H = Path(__file__).resolve().parent.parent / "direct" / "media", np.random.default_rng(7)
lire = lambda f: np.asarray(Image.open(f).convert("RGB"), "f4") / 255
taille = lambda x, w, h: np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype("u1")).resize((w, h), Image.LANCZOS), "f4") / 255


def ecrire(nom, P, chroma=1., q=82):
    """Rapport à la moyenne, de 0 à 1,5 ; une pièce sous l'autre."""
    P = np.stack(P); m = P.mean((0, 1, 2)); R = P / m; g = R.mean(-1, keepdims=True); R = g + (R - g) * chroma
    R[..., 1] = np.minimum(R[..., 1], (R[..., 0] + R[..., 2]) / 2 + (.02 if nom == "chene" else 0))      # ni marbre verdi par l'ombre, ni tomette tachée
    Image.fromarray((np.clip(R / 1.5, 0, 1) * 255 + .5).astype("u1").reshape(-1, P.shape[2], 3)).save(ICI / f"{nom}.webp", quality=q, method=6)
    print(nom, P.shape, "couleur moyenne #%02x%02x%02x" % tuple((m * 255).round().astype(int)), "coupé %.2f %%" % ((R > 1.5).mean() * 100), (ICI / f"{nom}.webp").stat().st_size // 1024, "Ko")


def lignes(x):
    """Les joints d'un carrelage photographié : les creux réguliers de la clarté moyenne."""
    d = gaussian_filter(x, 40) - uniform_filter1d(x, 5); L = []
    for i in np.argsort(-d):
        if d[i] < .35 * d.max(): break
        if all(abs(i - j) > 120 for j in L): L.append(int(i))
    return sorted(L)


def chene(d):
    a = lire(d / "chene1.jpg").transpose(1, 0, 2); h, w = a.shape[:2]                  # 1,83 m de large : une lame de 48 cm fait 537 points
    return [a[y:y + 108, x:x + 540] for y, x in ((int(i * (h - 108) / 47), int(H.integers(0, w - 540))) for i in range(48))]


def marbre(d):
    A, B, k = lire(d / "Marble_blocks.jpg"), lire(d / "Marble_blocks_pattern.jpg"), 3.488
    Z = [(A, 160, 64), (A, 438, 64), (A, 60, 278), (A, 520, 279), (A, 157, 494), (A, 436, 494), (B, 60, 231), (B, 540, 231), (B, 60, 556), (B, 560, 556)]
    return [taille(p[int(y * k):int((y + 190) * k), int(x * k):int((x + 380) * k)], 1024, 512) for p, x, y in Z]


def terre(d):
    a = lire(d / "terracotta_floor_tiles.jpg"); g = a.mean(-1); Y, X = lignes(g.mean(1)), lignes(g.mean(0)); m = 19
    P = [taille(a[y0 + m:y1 - m, x0 + m:x1 - m], 256, 256) for y0, y1 in zip(Y, Y[1:]) for x0, x1 in zip(X, X[1:]) if 180 < y1 - y0 < 270 and 180 < x1 - x0 < 270]
    return sorted(P, key=lambda t: gaussian_filter(t, (6, 6, 0)).std((0, 1)).sum())[:30]                    # sans les plus tachées ni les bords cassés


def enduit(d):
    a = lire(d / "clay_plaster.jpg")
    return [a[y:y + 384, x:x + 384] for y in range(0, 1601, 400) for x in range(0, 1601, 400)][:16]


if __name__ == "__main__":
    d = Path(sys.argv[1])
    for f in (chene, marbre, terre, enduit):
        ecrire(f.__name__, f(d), {terre: .45, marbre: .8}.get(f, 1.))
