"""Loupe : montre des vues d'un tour (dossier) ou d'un film (.mp4) dans la couleur filmée, puis Nuit, Gris, Noir et Brique, sur le fond de la page.
python loupe.py <media/tours/nom | media/nom.mp4> <sortie.png> <vues 0,5,9> [cadre x0,y0,x1,y1 en fraction] [hauteur]"""
import glob, json, os, subprocess, sys
import numpy as np
from PIL import Image

src, sortie, vues, *r = sys.argv[1:]
x0, y0, x1, y1 = (float(v) for v in (r[0] if r else "0,0,1,1").split(","))
haut = int(r[1]) if len(r) > 1 else 480
if os.path.isdir(src):
    J = json.load(open(src + "/tour.json"))
    F = sorted(glob.glob(src + "/[0-9]*.webp"))
    lire = lambda i: np.asarray(Image.open(F[i]).convert("RGB"), "f4") / 255
else:
    J = json.load(open(src[:-4] + ".json"))

    def lire(i):
        b = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", src, "-vf", f"select=eq(n\\,{i})", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
        return np.frombuffer(b, "u1").reshape(-1, J["l"], 3).astype("f4") / 255
C, lignes = [J["natif"], (.14, .19, .31), (.66, .67, .69), (.15, .15, .165), (.63, .25, .16)], []
for i in map(int, vues.split(",")):
    im = lire(i)
    H, W = im.shape[0] // 3, im.shape[1]
    reste, a, s = im[:H], im[H:2 * H, :, :1], im[2 * H:, :, :1]
    z = np.s_[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)]
    L = []
    for c in C:
        t = np.clip((np.dot(c, [.299, .587, .114]) - .3) / .4, 0, 1)
        o = np.clip(reste + s / J["clair"] * np.maximum(s / J["clair"], .3) ** (-.4 * t * t * (3 - 2 * t)) * np.array(c), 0, 1) * a + np.array([.93, .935, .94]) * (1 - a)
        o = Image.fromarray((o[z] * 255).astype("u1"))
        L.append(np.asarray(o.resize((round(o.width * haut / o.height), haut), Image.LANCZOS)))
    lignes.append(np.concatenate(L, 1))
Image.fromarray(np.concatenate(lignes)).save(sortie)
