"""Sépare un article VERT filmé en studio gris du reste de l'image, pour le montrer dans n'importe quelle couleur sans aucune trace de vert.
python machine/studio.py tour <nom> <video[:de:a]>[,<video[:de:a]>...] <x,y[;x,y]> [--hd=image.png] [--lisse] [--angle]     vues 360° -> boutique/media/tours/<nom>/
python machine/studio.py film <nom> <video[:de:a]> <x,y[;x,y]> [--retour | --boucle]                                   film porté -> boutique/media/<nom>.mp4
de, a : première et dernière image gardées. x,y : points sur le sujet entier (fraction de la première image ; x négatif = « pas ça »).
--hd : l'image de départ en grand, montrée quand on zoome de face. --angle : la page tourne à vitesse constante. --lisse : efface les lettres inventées sur la semelle, à partir de la deuxième prise.
--retour : le film revient sur ses pas ; --boucle : il est coupé là où le geste se répète.
Principe : pixel = part de tissu x couleur du tissu + reste. Peau, blanc, métal, gris n'ont jamais plus de vert que de rouge : la part se calcule, elle ne se devine pas.
Sortie, trois étages : 1. le reste (couleur) ; 2. le contour, ombre au sol comprise ; 3. la part de tissu (plis). La page ajoute au reste : couleur choisie x plis."""
import json, os, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, binary_dilation, binary_erosion, binary_opening, distance_transform_edt, gaussian_filter, gaussian_filter1d, label, median_filter, uniform_filter
from suivi import lire, lum, suivre_une_fois

ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + "/boutique"
pas = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
flou = lambda p, s: np.stack([gaussian_filter(p[..., i], s) for i in range(3)], -1)
vert = lambda p: p[..., 1] - p[..., 0]


def couleur(p):
    """Couleur du tissu pour une clarté de 1, et sa clarté habituelle."""
    l = lum(p)
    s = (vert(p) / (l + .02) > .6) & (l > .12)
    F = np.median(p[s] / l[s][:, None], 0)
    return F / (F @ np.array([.299, .587, .114])), float(np.median(l[s]))


def separer(p, F):
    """Rend (reste, part de tissu en clarté)."""
    l = lum(p)
    c = flou(p - l[..., None], .8)                                                   # la couleur d'une vidéo est deux fois moins fine que sa clarté : on l'adoucit, pas les détails
    c += (flou(p - l[..., None], 2.5) - c) * pas(.16, .06, l)[..., None]              # dans l'ombre, la couleur de la vidéo est en gros carrés
    q = np.maximum(c[..., 1] - c[..., 0], 0) / (l + .012)
    d = pas(.22, .1, l)                                                              # sombre et à peine teinté : un jean noir, pas le tissu dans l'ombre, qui reste franchement vert
    v = np.clip(q / ((F[1] - F[0]) * .86), 0, 1)
    t = v * pas(0, 1, (q - .03 - .11 * d) / (.06 + .16 * d)) * pas(.015, .06, l)
    s = t * l
    r = np.clip(p - s[..., None] * F, 0, 1)
    k = pas(.05, .3, v * pas(.03, .09, q))[..., None]                                # ce qui reste près du tissu garde sa clarté mais plus une trace de vert
    r += (np.repeat(r.min(-1)[..., None], 3, -1) - r) * k
    r[..., 1] = np.minimum(r[..., 1], np.maximum(r[..., 0], r[..., 2]))              # et nulle part le vert ne domine
    return r, s


def guide(a, l, r=6, e=2e-4):
    """Cale le contour du suivi (grossier) sur les vrais bords de la photo (filtre guidé)."""
    m = lambda x: uniform_filter(x, 2 * r + 1)
    ml, ma = m(l), m(a)
    k = (m(l * a) - ml * ma) / (m(l * l) - ml * ml + e)
    return m(k) * l + m(ma - k * ml)


def bord_exact(p, fond, corps, a):
    """Au bord, chaque pixel est un mélange de la couleur juste à l'intérieur et du mur : la part du sujet se calcule. Ne fait que rétrécir un contour trop large."""
    k = max(4, round(len(p) / 1120 * 6))
    dedans = binary_erosion(np.pad(corps, k, mode="edge"), iterations=k)[k:-k, k:-k]
    zone = binary_dilation(corps, iterations=k) & ~dedans
    v, u = distance_transform_edt(~dedans, return_distances=False, return_indices=True)
    c = flou(p, k / 6)[v[zone], u[zone]] - fond[zone]
    n = np.square(c).sum(-1)
    b = np.clip(((p[zone] - fond[zone]) * c).sum(-1) / np.maximum(n, 1e-4), 0, 1)
    sur = pas(.03, .09, n)                                                           # blanc sur gris clair : trop proche pour en juger, on garde le contour du suivi
    a = a.copy()
    a[zone] += (np.minimum(a[zone], np.clip((b - .03) / .94, 0, 1)) - a[zone]) * sur
    return a


def mur(p, dehors):
    """Le fond gris, prolongé derrière le sujet par une surface douce."""
    H, W = dehors.shape
    y, x = np.mgrid[0:H, 0:W].astype("f4")
    y, x = y / H * 2 - 1, x / W * 2 - 1
    A = np.stack([x ** 0, x, y, x * x, x * y, y * y, y ** 3, y * y * x], -1)
    l, o = lum(p), dehors.copy()
    for _ in range(4):
        i = np.flatnonzero(o)[::37]
        w = np.linalg.lstsq(A.reshape(-1, 8)[i], l.ravel()[i], rcond=None)[0]
        o = dehors & (l > A @ w - .012)                                              # l'ombre portée ne compte pas dans le fond
    return A @ w


def traiter(a):
    p, m, F, ombre, sale = a
    p = p.astype("f4") / 255
    m = np.asarray(Image.fromarray(np.asarray(m, "f4"), "F").resize(p.shape[1::-1], Image.BICUBIC))
    med = np.stack([median_filter(p[..., i], 9) for i in range(3)], -1)
    n, k = label(np.abs(lum(p) - lum(med)) > .07)
    t = np.bincount(n.ravel())
    grain = binary_dilation(np.isin(n, np.where(t < 40)[0]) & binary_erosion(vert(med) / (lum(med) + .02) > .75, iterations=9), iterations=2)
    p = np.where(grain[..., None], med, p)                                           # points isolés, blancs ou noirs, inventés au milieu du tissu uni
    s = separer(p, F)[1]
    n, k = label(m > 0)
    t = np.bincount(n.ravel())
    corps = (np.isin(n, np.where(t > t[1:].max() * .05)[0]) & (n > 0)) | (s > .06)   # deux jambes séparées sont deux morceaux : les garder toutes les deux
    n, k = label(corps)
    t = np.bincount(n.ravel())
    corps = np.isin(n, np.where(t > t[1:].max() * .01)[0]) & corps
    l = lum(p)
    f = mur(p, ~binary_dilation(corps, iterations=12))
    net = binary_opening((l < .3 * f) | (np.ptp(p, -1) > .13) | (l > f + .1), iterations=2)     # très sombre, coloré ou plus blanc que le mur : jamais du mur, même si le suivi l'a lâché
    n, k = label(corps | net)
    t = np.bincount(n[corps], minlength=k + 1) > 0
    t[0] = False
    corps = binary_closing(np.pad(t[n], 9), iterations=4)[9:-9, 9:-9]
    if not ombre:                                                                    # dans un creux étroit, tout ce qui n'a pas la couleur du mur est au sujet (haut d'une anse)
        corps |= binary_closing(np.pad(corps, 30), iterations=22)[30:-30, 30:-30] & (np.abs(p - f[..., None]).max(-1) > .1)
    n, k = label(~corps)
    corps |=np.isin(n, np.where(np.bincount(n.ravel()) < 400)[0]) & (n > 0)         # petits trous
    f = mur(p, ~binary_dilation(corps, iterations=12))
    a = np.clip((guide(gaussian_filter(corps.astype("f4"), 1), l) - .12) / .76, 0, 1)
    a = np.where(binary_erosion(corps, iterations=7), 1, np.where(binary_dilation(corps, iterations=6), a, 0))
    a = np.maximum(a, np.clip(s / np.maximum(l, .05), 0, 1) * binary_dilation(corps, iterations=3))
    teinte = np.median(p[~binary_dilation(corps, iterations=20)][::97], 0)
    fond = f[..., None] * (teinte / lum(teinte))
    a = bord_exact(p, fond, corps, a)
    reste, s = separer(np.clip(p - fond * (1 - a[..., None]), 0, 1), F)              # le mur part d'abord : la couleur du bord est alors celle du sujet seul
    if len(p) < 2000:                                                                # vidéo : la compression laisse des taches larges et pâles, visibles en teinte claire ; plis et coutures, plus marqués, restent
        s = np.where(s > .03, .4 * s + .6 * np.clip(guide(s, s, 10, 1.6e-4), 0, 1), s)
    if sale is not None:                                                            # lettres inventées sur la semelle : la zone reprend la clarté lisse qui l'entoure
        reste = sale(reste, s, a)
    c = 1 - np.clip(l / np.maximum(f, .05), 0, 1)
    o = gaussian_filter(np.clip((gaussian_filter(c, 2) - .055) / .945, 0, 1), 1.5) * (1 - a) if ombre else 0 * a
    x = np.arange(a.shape[1]) / a.shape[1]
    o = o * pas(0, .16, x) * pas(1, .84, x)                                          # l'ombre s'éteint avant le bord du cadre
    al = a + o
    pur = np.where(a[..., None] > .02, np.clip(reste / np.maximum(al, .02)[..., None], 0, 1), 0)
    s = np.where(a > .02, np.clip(s / np.maximum(al, .02), 0, 1), 0)
    s = np.minimum(s, 1)
    gris = lambda x: np.repeat((np.clip(x, 0, 1) * 255 + .5).astype("u1")[..., None], 3, -1)
    return np.concatenate([(np.clip(pur, 0, 1) * 255 + .5).astype("u1"), gris(al), gris(s)])


def semelle(reste, s, a):
    """Semelle blanche : garde la lumière douce et les vraies arêtes, efface les petits reliefs (lettres)."""
    l = lum(reste)
    blanc = (l > .6) & (s < .03) & (a > .98)
    n, k = label(binary_erosion(blanc, iterations=3))
    if not k:
        return reste
    t = np.bincount(n.ravel())
    t[0] = 0
    b = binary_closing(binary_dilation(np.isin(n, np.where(t > 4000)[0]), iterations=3) & blanc, iterations=8)
    x = np.where((a > .98).any(0))[0]
    droite = pas(.5, .58, (np.arange(a.shape[1]) - x.min()) / max(np.ptp(x), 1))    # côté talon seulement : la couture du bout reste
    dedans = droite[None, :, None] * gaussian_filter(binary_erosion(b, iterations=13).astype("f4"), 3)[..., None]
    w = np.maximum(gaussian_filter(b.astype("f4"), 9), 1e-3)[..., None]
    doux = flou(reste * b[..., None], 9) / w
    return reste + (doux - reste) * dedans


def petites(D, h=832):
    """Une version légère de chaque vue (pNNN.webp), montrée tant que l'article tourne : quatre fois plus vite décodée."""
    for f in sorted(x for x in os.listdir(D) if x[:-5].isdigit()):
        g = Image.open(f"{D}/{f}").convert("RGB")
        H, w = g.height // 3, round(g.width * h * 3 / g.height)
        p = Image.new("RGB", (w, h * 3))
        for j in range(3):
            p.paste(g.crop((0, j * H, g.width, (j + 1) * H)).resize((w, h), Image.LANCZOS), (0, j * h))
        p.save(f"{D}/p{f}", quality=86, method=5)
    vignettes(D)


def vignettes(D, n=36, h=168):
    """Une seule petite image pour les vignettes : n vues du tour côte à côte (mini.webp)."""
    P = sorted(x for x in os.listdir(D) if x[0] == "p" and x[1:-5].isdigit())
    J = json.load(open(f"{D}/tour.json"))
    T = J.get("t") or [i / len(P) for i in range(len(P))]
    choix = [max(i for i, x in enumerate(T) if x <= k / n + .3 / len(P)) for k in range(n)]
    vues = [Image.open(f"{D}/{P[i]}").convert("RGB") for i in choix]
    H, w = vues[0].height // 3, round(vues[0].width * h * 3 / vues[0].height)
    planche = Image.new("RGB", (w * n, h * 3))
    for k, v in enumerate(vues):
        for j in range(3):
            planche.paste(v.crop((0, j * H, v.width, (j + 1) * H)).resize((w, h), Image.LANCZOS), (k * w, j * h))
    planche.save(f"{D}/mini.webp", quality=82, method=6)


def film_de(v):
    src, *b = v.split(":")
    d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src], capture_output=True, text=True, check=True).stdout)
    return src, lire(src, 0, d, round(d * 24)), int(b[0]) if b else 0, int(b[1]) if len(b) > 1 else None


def angles(P):
    """Position de chaque vue dans le tour (0 à 1), d'après ce qui a bougé : le modèle vidéo accélère et freine, la page non."""
    v = np.stack([gaussian_filter(lum(p[::8, ::8] / 255.), 1.5) for p in P])
    d = np.sqrt(np.square(np.diff(v, axis=0, append=v[:1])).mean((1, 2)))
    d[-1] = np.median(d)
    d = gaussian_filter1d(median_filter(d, 5), 2)
    return [round(float(x), 4) for x in np.append(0, np.cumsum(d))[:-1] / d.sum()]


def cadre(r):
    """Milieu, bas et taille du tissu."""
    y, x = np.where(r[2 * len(r) // 3:, :, 0] > 20)
    a, b, c, d = *np.percentile(x, (1, 99)), *np.percentile(y, (1, 99))
    return (a + b) / 2, d, ((b - a) * (d - c)) ** .5


def raccord(A, B):
    """Passe des images A aux images B en déformant l'une vers l'autre : un fondu simple laisserait un fantôme."""
    import torch
    import torch.nn.functional as T
    plis = lambda r: torch.from_numpy(np.stack(np.split(r, 3))).permute(0, 3, 1, 2).reshape(1, 9, len(r) // 3, -1).float() / 255
    vue = lambda x: torch.cat([x[:, :3] * x[:, 3:4] + (1 - x[:, 3:4]) * .5, x[:, 3:4], 2 * x[:, 6:7]], 1)

    def glisse(x, u):
        h, w = x.shape[-2:]
        g = T.affine_grid(torch.eye(2, 3)[None], (1, 1, h, w), align_corners=False)
        return T.grid_sample(x, g + T.interpolate(u, (h, w), mode="bicubic", align_corners=False).permute(0, 2, 3, 1), mode="bicubic", padding_mode="border", align_corners=False)

    S = []
    for i, (a, b) in enumerate(zip(A, B)):
        a, b = plis(a), plis(b)
        u = torch.zeros(1, 2, 3, 3)
        for e, n in ((32, 5), (16, 9), (8, 17), (4, 33)):                            # du plus grossier au plus fin
            p, q = (T.interpolate(vue(x), scale_factor=1 / e, mode="area") for x in (a, b))
            u = T.interpolate(u, (n, n), mode="bicubic", align_corners=False).detach().requires_grad_()
            o = torch.optim.Adam([u], .006 if e > 8 else .002)
            for _ in range(120):
                o.zero_grad()
                d = (glisse(p, u / 2) - glisse(q, -u / 2)).square().add(1e-4).sqrt().mean()
                (d + .15 * n * n / 81 * (u.diff(dim=2).square().mean() + u.diff(dim=3).square().mean())).backward()
                o.step()
        k = float(pas(0, 1, (i + 1) / (len(A) + 1)))
        with torch.no_grad():
            a, b = glisse(a, u * k).clamp(0, 1), glisse(b, -u * (1 - k)).clamp(0, 1)
            wa, wb = a[:, 3:6] * (1 - k), b[:, 3:6] * k
            m = (wa + wb).clamp(min=1e-3)
            x = torch.cat([(a[:, :3] * wa + b[:, :3] * wb) / m, wa + wb, (a[:, 6:] * wa + b[:, 6:] * wb) / m], 1)
        S.append((x.reshape(3, 3, *x.shape[-2:]).permute(0, 2, 3, 1).reshape(-1, x.shape[-1], 3).numpy() * 255 + .5).clip(0, 255).astype("u1"))
    return S


def refermer(R):
    """Tour d'objet : la fin rejoint le début."""
    def clarte(r):
        x = r[2 * len(r) // 3:, :, 0]
        return float(np.median(x[x > 20]))
    k = clarte(R[0]) / clarte(R[-1])                                             # la lumière dérive pendant la prise : corrigée peu à peu, pour que la fin rejoigne le début
    for i, r in enumerate(R):
        e = r[2 * len(r) // 3:]
        e[:] = np.clip(e * k ** (i / (len(R) - 1)), 0, 255).astype("u1")
    c0, c1 = cadre(R[0]), cadre(R[-1])                                            # même chose pour la place et la taille, sur le dernier tiers du tour
    for i in range(len(R)):
        u = float(pas(.62, 1, (i + 1) / len(R)))
        z = 1 + (c0[2] / c1[2] - 1) * u
        dx, dy = (c0[0] - c1[0]) * u, (c0[1] - c1[1]) * u
        if u > .001:
            h = len(R[i]) // 3
            M_ = (1 / z, 0, c1[0] - (c1[0] + dx) / z, 0, 1 / z, c1[1] - (c1[1] + dy) / z)
            R[i][:] = np.concatenate([np.asarray(Image.fromarray(R[i][j * h:(j + 1) * h]).transform((R[i].shape[1], h), Image.AFFINE, M_, Image.BICUBIC)) for j in range(3)])
    n = max(2, len(R) // 18)
    R[-n:] = raccord(R[-n:], [R[0]] * n)
    print("lumière corrigée de %.2f, place de %d,%d px, taille de %.3f" % (k, c0[0] - c1[0], c0[1] - c1[1], c0[2] / c1[2]))


def repete(R, P, n=6):
    """Coupe un geste cyclique là où il se répète le mieux, même un peu décalé, et raccorde les images qui se correspondent."""
    v = np.stack([lum(p[::8, ::8] / 255.) for p in P])
    e = lambda i, j: min(float(np.abs(v[i][8:-8, 20:-20] - np.roll(v[j], (y, x), (0, 1))[8:-8, 20:-20]).mean()) for x in range(-6, 7) for y in (-1, 0, 1))
    d, i, j = min((e(i, j), i, j) for i in range(n, len(R) - 52) for j in range(i + 40, len(R) - 12))     # les dernières images coupent la pointe du pied
    print("boucle", i, j, "écart %.4f" % d, flush=True)
    return R[i:j - n] + raccord(R[j - n:j], R[i - n:i])


if __name__ == "__main__":
    genre, nom, videos, pts, *opt = sys.argv[1:]
    P, M = [], []
    pts, prises = pts.split("/"), []
    for j, v in enumerate(videos.split(",")):                                        # plusieurs prises : un groupe de points par prise, séparés par /
        X, Y = ([float(q.split(",")[k]) for q in pts[min(j, len(pts) - 1)].split(";")] for k in (0, 1))
        src, f, de, a = film_de(v)
        m = suivre_une_fois(src, f[:, ::2, ::2], X, Y)                               # demi-taille : quatre fois moins de mémoire, le contour est recalé ensuite
        P += list(f[de:a]); M += list(m[de:a]); prises += [j] * len(f[de:a])
    F, ref = couleur(P[0].astype("f4") / 255)
    print("images", len(P), "tissu", F.round(2), "clarté %.3f" % ref, flush=True)
    essai = next((int(o[8:]) for o in opt if o.startswith("--essai=")), 1)
    P, M = P[::essai], M[::essai]
    T = [(p, m, F, "--sans-ombre" not in opt, semelle if "--lisse" in opt and j else None) for p, m, j in zip(P, M, prises[::essai])]
    h, l = P[0].shape[:2]
    R = np.memmap(tempfile.TemporaryFile(dir=f"{ICI}/media"), "u1", "w+", shape=(len(T), h * 3, l, 3))    # sur le disque : les vues finies pèsent plusieurs Go
    with ProcessPoolExecutor(3) as ex:
        for i in range(0, len(T), 12):
            R[i:i + 12] = list(ex.map(traiter, T[i:i + 12]))
    R = list(R)
    hd = next((o[5:] for o in opt if o.startswith("--hd=")), None)
    if hd:
        g = Image.open(hd).convert("RGB")
        hd = traiter((np.asarray(g), M[0], *T[0][2:]))
    if genre == "tour":
        if "--retour" not in opt:                                                    # une personne ne finit pas dans la pose du départ : la page la fait tourner dans un sens puis dans l'autre
            refermer(R)
        D = f"{ICI}/media/tours/{nom}"
        os.makedirs(D, exist_ok=True)
        for f in os.listdir(D):
            if f.endswith(".webp"):
                os.remove(f"{D}/{f}")
        for i, r in enumerate(R):
            Image.fromarray(r).save(f"{D}/{i:03d}.webp", quality=88, method=4)
        if hd is not None:
            Image.fromarray(hd).save(f"{D}/hd.webp", quality=90, method=5)
        petites(D)
        json.dump({"n": len(R), **({"t": angles(P)} if "--angle" in opt else {}), "retour": "--retour" in opt, "l": R[0].shape[1], "h": R[0].shape[0] // 3, "ips": 24, "clair": round(ref, 3), "natif": [round(float(v), 3) for v in F * ref]}, open(f"{D}/tour.json", "w"))
        print(nom, len(R), "vues", sum(os.path.getsize(f"{D}/{f}") for f in os.listdir(D)) // 1024, "Ko")
    else:
        R = repete(R, P) if "--boucle" in opt else R + [R[-1]] * 14 + R[-2:0:-1] if "--retour" in opt else R
        h, w = R[0].shape[:2]
        e = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", "24", "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", f"{ICI}/media/{nom}.mp4"], stdin=subprocess.PIPE)
        for r in R:
            e.stdin.write(r.tobytes())
        e.stdin.close()
        json.dump({"l": w, "h": h // 3, "clair": round(ref, 3), "natif": [round(float(v), 3) for v in F * ref]}, open(f"{ICI}/media/{nom}.json", "w"))
        print(nom, len(R), "images ; code", e.wait(), "; clarté", round(ref, 3))
