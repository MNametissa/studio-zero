"""python docs/figures.py : fabrique les images du README à partir de boutique/media, avec la même formule que la page."""
import glob, json, os
import numpy as np
from PIL import Image

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
T, S = "boutique/media/tours/", "docs/img/"
RVB = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], "f4")
COULEURS = [RVB(h) for h in ("#0d7a5f", "#c48a10", "#24304f", "#a03f2a", "#a8abb0", "#77806a", "#26262a")]
lire = lambda f: np.asarray(Image.open(f).convert("RGB"), "f4") / 255
vers = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype("u1"))


def etages(f):
    im = lire(f); h = len(im) // 3
    return im[:h], im[h:2 * h, :, 1:2], im[2 * h:, :, 1:2]


def teindre(f, c, clair):
    """Image RVBA dans la couleur c : la formule de boutique/src/image.js."""
    reste, a, s = etages(f)
    t = np.clip((c @ np.array([.299, .587, .114], "f4") - .3) / .4, 0, 1); s = s / clair
    p = np.minimum(reste + s * np.maximum(s, .3) ** (-.4 * t * t * (3 - 2 * t)) * c, 1)
    return vers(np.concatenate([p, np.clip((a - .012) / .976, 0, 1)], -1))


def fond(l, h):
    y, x = np.mgrid[0:h, 0:l].astype("f4"); d = np.clip(np.hypot((x / l - .5) / .6, (y / h - .48) / .62), 0, 1)[..., None]
    return vers(np.array([.985, .985, .99]) * (1 - d) + np.array([.885, .89, .9]) * d).convert("RGB")


def poser(f, im, x, y, h):
    im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS); f.paste(im, (round(x - im.width / 2), round(y)), im)


J = {k: json.load(open(T + k + "/tour.json")) for k in ("sweat", "baskets", "sac")}
vue = lambda k, i: f"{T}{k}/{round(i):03d}.webp"

# couverture : un seul tour, sept couleurs
f = fond(2000, 960)
for i, c in sorted(enumerate(COULEURS), key=lambda q: -abs(q[0] - 3)):
    poser(f, teindre(vue("sweat", i * (J["sweat"]["n"] - 1) / 6), c, J["sweat"]["clair"]), 1000 + (i - 3) * 262, 70 + abs(i - 3) * 16, 1010 - abs(i - 3) * 16)
f.save(S + "couverture.webp", quality=88)

# méthode : la photo, les trois étages, le résultat
r, a, s = etages(T + "sweat/hd.webp"); L, h = [Image.open("exemples/homme.jpg")], 760; g = 24
L += [vers(r * a + .9 * (1 - a)), vers(np.repeat(a, 3, 2)), vers(np.repeat(np.clip(s * 1.5, 0, 1), 3, 2))]
q = fond(1248, 1664); poser(q, teindre(T + "sweat/hd.webp", COULEURS[2], J["sweat"]["clair"]), 624, 0, 1664); L.append(q)
L = [i.convert("RGB").resize((570, h), Image.LANCZOS) for i in L]; f = Image.new("RGB", (5 * 570 + 4 * g, h), "white")
for i, p in enumerate(L): f.paste(p, (i * (570 + g), 0))
f.save(S + "methode.webp", quality=90)

# comparaison : changer la teinte d'un masque, ou séparer
src, C = lire("exemples/homme.jpg"), COULEURS[4]; v = (src[..., 1] - src[..., 0] > .12)[..., None]; l = src @ np.array([.299, .587, .114], "f4")
naif = np.where(v, np.clip(l[..., None] / l[v[..., 0]].mean() * C, 0, 1), src)
q = fond(1248, 1664); poser(q, teindre(T + "sweat/hd.webp", C, J["sweat"]["clair"]), 624, 0, 1664)
z = (470, 330, 930, 620); L = [i.crop(z).resize((1150, 725), Image.LANCZOS) for i in (vers(naif), q)]; f = Image.new("RGB", (2300 + g, 725), "white")
f.paste(L[0], (0, 0)); f.paste(L[1], (1150 + g, 0)); f.save(S + "comparaison.webp", quality=90)

# nuancier : trois articles, sept couleurs
f = fond(2000, 900)
for y, x0, k, h, i in ((50, 133, "baskets", 340, .12), (400, 145, "sac", 480, .08)):
    for x, c in enumerate(COULEURS): poser(f, teindre(vue(k, i * J[k]["n"]), c, J[k]["clair"]), x0 + x * 285, y, h)
f.save(S + "nuancier.webp", quality=88)

# démonstration animée : l'article tourne et change de couleur
n, I = 96, []
for i in range(n):
    f, d = fond(900, 540), i / n * 4; k = int(d); t = np.clip((d % 1 - .7) / .3, 0, 1); t = t * t * (3 - 2 * t)
    for x, m, h, y in ((180, "sac", 420, 70), (450, "sweat", 520, 20), (720, "baskets", 420, 80)):
        P = [COULEURS[(j + {"sac": 1, "sweat": 0, "baskets": 2}[m]) % 5] for j in (k, (k + 1) % 4)]
        u = i / n; u = (1 - abs(2 * u - 1)) * (J[m]["n"] - 1) if m == "sweat" else u * J[m]["n"]
        poser(f, teindre(f"{T}{m}/p{int(u):03d}.webp", P[0] * (1 - t) + P[1] * t, J[m]["clair"]), x, y, h)
    I.append(f)
I[0].save(S + "demo.webp", save_all=True, append_images=I[1:], duration=62, loop=0, quality=72, method=4)
for p in sorted(glob.glob(S + "*.webp")): print(p, os.path.getsize(p) // 1024, "Ko")
