"""Prépare une pièce au sol VERT pour en changer le sol en direct.
python machine/piece.py <photo de la pièce vide> <video, de la pièce vide à la personne> <silhouettes .npz de suivi.py> [--envers] [--sortir]  -> direct/media/{piece.webp,sol.webp,marche.mp4,marche.av1.mp4}
La lumière d'une pièce, c'est : lumière douce + soleil x (ce que la personne ne cache pas) + reflet. On sépare ces trois-là une fois pour toutes, au propre ; la page n'a plus qu'à poser un carreau dessous.
piece.webp : la pièce sans vert. sol.webp, trois étages : soleil ; place du sol ; lumière douce et reflet côte à côte.
--sortir : prolonge la marche jusqu'à la sortie de l'image ; ses réglages valent pour la prise d'exemple seulement.
marche.mp4, quatre étages : la personne ; son contour ; le soleil qui passe ; la lumière douce qui reste (ombre diffuse et reflet du corps)."""
import json, os, subprocess, sys
from multiprocessing import get_context
import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, binary_dilation, binary_erosion, binary_opening, distance_transform_edt, gaussian_filter, gaussian_filter1d, grey_closing, label, map_coordinates
from scipy.interpolate import RBFInterpolator
from studio import pas
from suivi import lire, lum

SORTIE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + "/direct/media"
lin = lambda p: np.where(p <= .04045, p / 12.92, ((np.maximum(p, 0) + .055) / 1.055) ** 2.4)
u8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype("u1")
KAKI = np.array([168, 158, 132], "f4") / lum(np.array([168, 158, 132], "f4"))      # la teinte du pantalon de la prise d'exemple, réglée à l'œil
taille = lambda x, w, h: np.asarray(Image.fromarray(x.astype("f4"), "F").resize((w, h), Image.LANCZOS))


def grand_flou(x, s):
    """Un flou large ne garde aucun détail : on le calcule sur une image réduite."""
    x, f = np.asarray(x, "f4"), max(1, int(s / 5))
    if f == 1:
        return gaussian_filter(x, s)
    H, W = x.shape
    p = np.asarray(Image.fromarray(x, "F").resize((max(8, W // f), max(8, H // f)), Image.BOX))
    return np.asarray(Image.fromarray(gaussian_filter(p, (s * p.shape[0] / H, s * p.shape[1] / W)), "F").resize((W, H), Image.BICUBIC))


def lisse(v, ou, s):
    """Prolonge en douceur la grandeur v, connue seulement là où « ou » est vrai."""
    r, sur = 0, 0
    for k in (1, 3, 9, 27):                                                           # là où il n'y a rien à côté, on regarde plus loin
        n = grand_flou(ou, s * k)
        w = pas(.02, .25, n) * (1 - sur) if k < 27 else 1 - sur
        r, sur = r + w * grand_flou(v * ou, s * k) / np.maximum(n, 1e-4), sur + w
    return r


def zone(H, W):
    """Relevé sur la photo (2560 x 1440) : le sol, sous les plinthes ; où il y a des pieds de meubles ; où ce qui brille est le reflet de la fenêtre, pas le soleil."""
    y, x = np.mgrid[0:H, 0:W].astype("f4") * (2560 / W)
    sous = np.where((x > 353) & (x < 893), 9, 0)                                      # sous la fenêtre, le mur est en retrait
    return pas(-3, 1, y - (930 - .1997 * x) + sous) * pas(-3, 1, y - (700 + .0866 * (x - 1152))), (x > 1480) & (y < 960) & ~((y > 868) & (np.abs(x - 1956) < 22)), np.where(x < 1200, pas(4, 11, y - (896 + .173 * (x - 500))), 0)


def place_du_sol(p):
    """Le sol : tout ce qui est vert sous les plinthes, et les taches de soleil qu'il entoure."""
    (bord, pieds, _), v, k = zone(*p.shape[:2]), (p[..., 1] - np.maximum(p[..., 0], p[..., 2])) / (lum(p) + .03), len(p) / 1440
    a = np.maximum(pas(.05, .16, gaussian_filter(v, .8 * k)), pas(.80, .90, lum(p)) * pas(-.005, .012, p[..., 1] - p[..., 0]))
    m = max(1, round(2 * k))
    n, _ = label(binary_closing(np.pad(a > .5, m, mode="edge"), iterations=m)[m:-m, m:-m] | (a > .5))
    t = np.bincount(n.ravel()); t[0] = 0
    sur = np.isin(n, np.flatnonzero(t > 9000 * k * k))
    n, _ = label(~sur)
    t = np.bincount(n.ravel())
    sur |= (t < 700 * k * k)[n]                                                       # un petit trou n'est pas un meuble
    pris = binary_dilation(~sur, iterations=m)                                        # au milieu du sol, un léger défaut du vert n'est pas un trou
    return np.where(pris & pieds, np.minimum(a, sur), 1.) * bord


def lumiere(p, sol):
    """Rend (douce, soleil de 0 à 1, reflet, là où douce et reflet sont sûrs) d'une image du sol vert, en lumière réelle."""
    l, k, y, dedans = lin(p), len(p) / 1440, lum(p), sol > .9
    s = np.maximum((l[..., 1] - (l[..., 0] + l[..., 2]) / 2) / .70, 0)
    r = np.maximum(np.minimum(l[..., 0], l[..., 2]) - s * .30, 0)
    autour = np.maximum(lisse(y, dedans & (y < .60), 40 * k), .42)
    fenetre = zone(*p.shape[:2])[2]
    soleil = pas(0, 1, (y - autour - .10) / np.maximum(.76 - autour, .08)) * dedans * (1 - fenetre)
    return s, soleil, r, binary_erosion(dedans & ((y < .66) | (fenetre > .9)) & (soleil < .02), iterations=max(1, round(5 * k)))      # loin des bords flous du soleil


def personne(p, m):
    """Contour et couleur de la personne, d'après le suivi m (positif : c'est elle)."""
    corps = m > 0
    n, _ = label(corps)
    t = np.bincount(n.ravel()); t[0] = 0
    corps = np.isin(n, np.flatnonzero(t > 250))
    if corps.sum() < 1500:
        return np.zeros(m.shape, "f4"), np.full_like(p, .5)
    vert = gaussian_filter((p[..., 1] - np.maximum(p[..., 0], p[..., 2])) / np.maximum(p[..., 1], .05), 1)
    tissu = (vert > .06) & (vert < .27) & (lum(p) < .74) & (m > -4)                    # le sol se reflète sur le pantalon et le suivi hésite : ce vert-là est entre le mur (0) et le sol (plus de .30)
    corps |= binary_opening(tissu, iterations=2) & binary_closing(np.pad(corps, 14, mode="edge"), iterations=12)[14:-14, 14:-14]
    n, _ = label(~corps)
    corps |= (np.bincount(n.ravel()) < 60)[n]
    bord = np.where(binary_dilation(corps, iterations=4), np.clip(m, -8, 8), -8)
    dedans = distance_transform_edt(np.pad(corps, 6, mode="edge"))[6:-6, 6:-6]
    a = np.maximum(pas(.5, 4.5, gaussian_filter(bord, 1.3)), pas(2.5, 5.5, gaussian_filter(dedans, 1)))      # un pixel en dedans : pas de liseré ; et le corps n'a pas de trou
    noyau = binary_erosion(np.pad(corps, 3, mode="edge"), iterations=3)[3:-3, 3:-3]
    F = np.stack([lisse(p[..., i], noyau, 1) for i in range(3)], -1)                # au bord et au-delà, la couleur prise juste à l'intérieur : plus rien du fond
    q = F + (p - F) * gaussian_filter(noyau.astype("f4"), .8)[..., None]
    peau = pas(.04, .12, gaussian_filter((q[..., 0] - q[..., 1]) * noyau, 5) / np.maximum(gaussian_filter(noyau.astype("f4"), 5), .05))
    e = np.maximum(q[..., 1] - np.maximum(q[..., 0] * (.95 - .17 * peau), q[..., 2]), 0)      # ni le vert que le sol renvoie sur les vêtements et la peau
    r = np.maximum(q + e[..., None] * np.array([.35, -1, .1]), 0)
    r *= (lum(q) / np.maximum(lum(r), .02))[..., None]                                # la couleur change, la clarté reste : les plis et les ombres sont ceux de la prise
    k = (gaussian_filter(pas(.08, .19, vert), 1.5) * (1 - peau))[..., None]          # très verdi, le tissu tournerait au rose : il reprend la teinte du pantalon
    r = r * (1 - k) + lum(r)[..., None] * KAKI * k
    olive = pas(.84, .92, gaussian_filter(r[..., 1], 2) / np.maximum(gaussian_filter(r[..., 0], 2), .02)) * pas(.12, .22, gaussian_filter(lum(r), 2)) * (1 - peau)
    c = np.stack([r[..., 0], r[..., 1], np.maximum(r[..., 2], r[..., 0] * KAKI[2] / KAKI[0])], -1)                  # ailleurs le vert retiré laisse de l'olive : il y manque du bleu (la chemise en a déjà, la peau et les cheveux sont écartés)
    r += (c * (lum(r) / np.maximum(lum(c), .02))[..., None] - r) * olive[..., None]
    return a, np.clip(r + .6 * np.stack([r[..., i] - gaussian_filter(r[..., i], 1.3) for i in range(3)], -1), 0, 1)


def appuis(R):
    """La ligne qui passe sous les deux pieds, image par image (hauteur = a + b x, en fractions) : c'est autour d'elle que la personne se reflète."""
    h, w = R[0].shape[0] // 4, R[0].shape[1]
    L = []
    for r in R:
        m = r[h:2 * h, :, 0] > 128
        bas = np.where(m.any(0), h - 1 - m[::-1].argmax(0), 0).astype("f4")
        x = int(bas.argmax())
        autre = np.where(np.abs(np.arange(w) - x) > 45, bas, 0)
        z = int(autre.argmax())
        b = np.clip((bas[x] - autre[z]) / (x - z), -.25, .25) if autre[z] > bas[x] - 60 and bas[x] else 0
        L.append((bas[x] - b * x, b) if bas[x] else (L[-1] if L else (h * .66, 0)))
    L = gaussian_filter1d(np.array(L), 1.2, axis=0)
    json.dump([[round(float(a) / h, 4), round(float(b) * w / h, 4)] for a, b in L], open(f"{SORTIE}/appuis.json", "w"))


def ecrire(R, nom, code):
    h, w = R[0].shape[:2]
    e = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", "24", "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", *code, "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", f"{SORTIE}/{nom}"], stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    for r in R:
        e.stdin.write(r.tobytes())
    e.stdin.close()
    print(nom, "code", e.wait(), os.path.getsize(f"{SORTIE}/{nom}") // 1024, "Ko")


def piece(photo):
    """La pièce vide, en haute définition."""
    g = np.asarray(Image.open(photo).convert("RGB"), "f4") / 255
    H, W = g.shape[:2]
    sol = place_du_sol(g)
    s, soleil, r, libre = lumiere(g, sol)
    douce, reflet = lisse(s, libre & (gaussian_filter(r, 4) < .10), 5), lisse(r, libre, 4)
    q, v = g.copy(), gaussian_filter(g[..., 1] - g[..., 0], 5)                          # le vert renvoyé par le sol sur les murs et les meubles s'en va
    q[..., 1] = np.minimum(q[..., 1], np.maximum(q[..., 0], q[..., 2]))
    q += (lum(q)[..., None] * np.array([1.014, 1, .975]) - q) * np.maximum(pas(-.022, .0, v), np.arange(W) < 1480)[..., None] * .9      # à gauche, il n'y a que des murs blancs
    q[..., 1] = np.where(q[..., 0] > q[..., 2], np.minimum(q[..., 1], q[..., 2] + (q[..., 0] - q[..., 2]) * .62), q[..., 1])      # et le bois redevient bois
    pur = sol < .02                                                                   # au bord des pieds de meubles, la couleur du bois seule, sans mélange avec le sol
    bords = zone(H, W)[1] & ~pur & (gaussian_filter(pur.astype("f4"), 1.5) > .02)
    q[bords] = np.stack([lisse(q[..., i], pur, 1.2) for i in range(3)], -1)[bords]
    Image.fromarray(u8(q)).save(f"{SORTIE}/piece.webp", quality=90, method=6)
    ed, er = float(np.percentile(douce[sol > .9], 99.5)), float(np.percentile(reflet[sol > .9], 99.8))
    bas = np.concatenate([np.sqrt(np.clip(taille(x, W // 2, H // 2) / e, 0, 1)) for x, e in ((douce, ed), (reflet, er))], 1)
    Image.fromarray(u8(np.concatenate([soleil, sol, bas]))).convert("RGB").save(f"{SORTIE}/sol.webp", quality=94, method=6)
    print("lumière douce", round(ed, 4), "; reflet", round(er, 4), "; sol", round(float((sol > .5).mean()), 3))


def marche(video, suivi, envers):
    z = np.load(suivi)
    n = len(z["M"])
    P, M = lire(video, 0, n / 24, n), z["M"]
    if envers:
        P, M = P[::-1], M[::-1]
    vide = P[0].astype("f4") / 255
    h, w = vide.shape[:2]
    sol = place_du_sol(vide)
    u0 = lumiere(vide, sol)[1]
    y0, dedans, blanc = gaussian_filter(lum(vide), 1.2), sol > .9, lin(lum(vide))
    noir = lisse(blanc, dedans & (u0 < .01) & (y0 < .5), 6)
    franc = dedans & (u0 > .25) & (blanc - noir > .2)
    global etages                                                                     # vue par les autres processus

    def etages(i):
        p = P[i].astype("f4") / 255
        a, q = personne(p, np.asarray(M[i], "f4"))
        hors = dedans & (gaussian_filter(a, 1) < .03)
        ui = lumiere(p, sol)[1]
        o = pas(.05, .92, lisse((lin(lum(p)) - noir) / np.maximum(blanc - noir, .1), franc & hors, 1))      # où est-on entre l'ombre voisine et la pièce vide en plein soleil
        o = gaussian_filter(grey_closing(o, 7), .7)                                   # un trait plus fin que 7 pixels n'est pas une ombre : c'est le bord du soleil qui a bougé d'un rien
        d = lisse(np.clip(gaussian_filter(lum(p), 1.2) / np.maximum(y0, .05), .3, 1.15), hors & (u0 < .02) & (ui < .02), 8) - 1
        d = 1 + np.sign(d) * np.maximum(np.abs(d) - .03, 0)                           # un écart de 3 % n'est que du bruit de compression
        return u8(np.concatenate([q, *(np.repeat(x[..., None], 3, -1) for x in (a, o, d / 1.2))]))
    with get_context("fork").Pool(4) as ex:
        R = list(ex.imap(etages, range(n)))
    for r, d in zip(R, gaussian_filter1d(np.stack([r[3 * h:, :, 0] for r in R]).astype("f4"), 1.2, axis=0)):      # la lumière diffuse ne tremble pas
        r[3 * h:] = (d + .5).astype("u1")[..., None]
    return R


# Les mêmes points du corps (x, y) sur l'image où la marche se coupe, puis sur celle qui la reprend : visage, col, manches, mains, chemise, jambes, pied.
REPERES = np.array([
    (756, 1, 727, 22), (749, 27, 723, 45), (787, 5, 755, 24), (797, 15, 767, 32), (790, 26, 760, 46), (787, 39, 762, 58), (774, 46, 751, 64),
    (746, 36, 722, 55), (757, 61, 730, 81), (775, 81, 753, 102), (700, 85, 680, 99), (794, 85, 775, 95), (741, 95, 717, 112), (699, 110, 680, 117),
    (712, 181, 694, 198), (736, 177, 718, 192), (810, 171, 798, 185), (799, 175, 782, 191), (825, 229, 810, 246), (831, 222, 818, 234),
    (709, 220, 692, 227), (780, 237, 760, 246), (782, 193, 761, 210), (752, 242, 741, 253), (729, 215, 714, 229), (729, 270, 716, 277), (778, 280, 766, 287),
    (735, 300, 723, 307), (779, 310, 771, 317), (745, 325, 736, 332), (723, 355, 716, 362), (765, 355, 758, 362), (717, 400, 711, 407), (757, 400, 745, 407),
    (713, 430, 714, 439), (720, 438, 718, 447), (750, 450, 743, 455), (770, 453, 758, 456), (778, 446, 765, 448)], "f4")


def sortir(R, a=45, b=86, t=(1.0771, 208.2, -1.0)):
    """La prise s'arrête au milieu de la pièce. Deux pas (images a à b) se répètent, chaque fois plus à droite et plus près, jusqu'à ce que la personne soit sortie.
    t : agrandissement et décalage qui posent l'image a sur l'image b, calés sur le pied au sol, qui ne doit pas glisser. REPERES aligne le reste du corps, point par point.
    a, b, t et REPERES sont mesurés sur la prise d'exemple : une autre prise demande les siens."""
    h, w = R[0].shape[0] // 4, R[0].shape[1]
    vides = (None, 0, 255, round(255 / 1.2))                                          # hors de l'image : personne, plein soleil, lumière entière
    x0, x1, y1 = 690, 840, 460                                                        # la place du corps sur l'image b
    gy, gx = np.mgrid[0:y1, x0:x1].astype("f4")
    champ = RBFInterpolator(REPERES[:, :2], REPERES[:, 2:] - REPERES[:, :2], smoothing=20)(np.stack([gx.ravel(), gy.ravel()], 1)).reshape(y1, x1 - x0, 2)
    torse = lambda r: np.average(np.arange(w), weights=r[h + 90:h + 200, :, 0].astype("f8").sum(0) + 1e-6)
    depart = torse(R[a])

    def poser(r, n, i=None):
        """L'image r, n fois plus loin. i : images écoulées depuis la reprise ; le corps part de la pose coupée et rejoint la sienne en douceur."""
        Y, X = np.mgrid[:h, :w].astype("f4")
        for k in range(n):
            if k == n - 1:
                D = 0
                if i is not None and i < 28:
                    force = pas(28, 0, i) * pas(330, 260, Y) + pas(10, 0, i) * pas(260, 330, Y) * pas(425, 310, Y)      # les jambes rejoignent leur pose plus vite, et les pieds ne sont jamais déplacés
                    ou = Y, X - x0 - (torse(r) - depart) * t[0]
                    D = [force * map_coordinates(champ[..., c], ou, order=1, mode="nearest") for c in (1, 0)]
            Y, X = (Y - t[2]) / t[0], (X - t[1]) / t[0]
        corps = (Y + D[0] / t[0], X + D[1] / t[0]) if n and np.ndim(D) else (Y, X)
        L = []
        for k, v in enumerate(vides):
            m = r[k * h:(k + 1) * h].astype("f4")
            c = [map_coordinates(m[..., q], corps if k < 2 else (Y, X), order=3 if k < 2 else 1, mode="nearest" if v is None else "constant", cval=v or 0) for q in range(3 if k == 0 else 1)]
            L.append(np.stack(c * (3 if k else 1), -1))
        return np.clip(np.concatenate(L), 0, 255)
    F = list(R[:b])
    for k in range(400):
        n, i = k // (b - a) + 1, k % (b - a)
        r = poser(R[a + i], n, i)
        x = pas(-1, 5, i)
        if x < 1:
            v = poser(R[b + i], n - 1)                                                # fondu de la couleur et de l'ombre, jamais du contour : deux silhouettes feraient un fantôme
            y = 1 - (1 - x) * (v[h:2 * h] / 255) ** 6                                 # au bord, la couleur neuve seule
            r[:h], r[2 * h:] = v[:h] * (1 - y) + r[:h] * y, v[2 * h:] * (1 - x) + r[2 * h:] * x
        F.append((r + .5).astype("u1"))
        if F[-1][h:2 * h].max() < 8:
            break
    vierge = F[-1].copy()
    vierge[h:2 * h], vierge[2 * h:3 * h], vierge[3 * h:] = vides[1:]
    return F + [vierge] * 10


if __name__ == "__main__":
    piece(sys.argv[1])
    R = marche(*sys.argv[2:4], "--envers" in sys.argv)
    if "--sortir" in sys.argv:
        R = sortir(R)
    appuis(R)
    ecrire(R, "marche.mp4", ["-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "17"])
    ecrire(R, "marche.av1.mp4", ["-pix_fmt", "yuv420p10le", "-c:v", "libsvtav1", "-crf", "18", "-preset", "5", "-g", "240"])
