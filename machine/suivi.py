"""Lit une vidéo et suit un sujet désigné par quelques points, d'une image à l'autre (EdgeTAM, Apache 2.0).
Le modèle est téléchargé par transformers au premier lancement, ou lu dans machine/modele/ s'il existe."""
import os, subprocess
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
lum = lambda p: p @ np.array([.299, .587, .114], "f4")


def lire(src, debut, fin, n):
    w, h = (int(v) for v in subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", src], capture_output=True, text=True, check=True).stdout.strip().strip(",").split(",")[:2])
    b = subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-ss", str(debut), "-t", str(fin - debut), "-i", src, "-vf", f"fps={n / (fin - debut)}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    if len(b) % (w * h * 3):
        w, h = h, w                                                                 # vidéo tournée par le téléphone
    return np.frombuffer(b, "u1").reshape(-1, h, w, 3)


def suivre(film, x, y):
    """Rend un score par pixel et par image (positif = le sujet). x négatif : « pas ça »."""
    import torch
    from transformers import AutoProcessor, EdgeTamVideoModel
    torch.set_num_threads(4)
    local = os.path.join(ICI, "modele")
    id_ = local if os.path.isdir(local) else "yonigozlan/EdgeTAM-hf"
    m, pr = EdgeTamVideoModel.from_pretrained(id_).eval(), AutoProcessor.from_pretrained(id_)
    H, W = film.shape[1:3]
    s = pr.init_video_session(video=list(film), dtype=torch.float32)
    pts = [[abs(a) * W, b * H] for a, b in zip(np.atleast_1d(x), np.atleast_1d(y))]
    oui = [int(a > 0) for a in np.atleast_1d(x)]
    pr.add_inputs_to_inference_session(s, frame_idx=0, obj_ids=1, input_points=[[pts]], input_labels=[[oui]])
    R = []
    with torch.inference_mode():
        m(inference_session=s, frame_idx=0)
        for o in m.propagate_in_video_iterator(s):
            R.append(pr.post_process_masks([o.pred_masks], original_sizes=[[H, W]], binarize=False)[0][0, 0].float().numpy())
            if len(R) % 20 == 0:
                print("suivi", len(R), "/", len(film), flush=True)
    R[0] = R[1]                                                                     # la toute première image déborde souvent
    return R


def suivre_une_fois(src, film, x, y):
    """Le suivi est long : il est gardé à côté de la source, pour pouvoir retoucher la couleur en quelques minutes."""
    cache, cle = f"{os.path.splitext(src)[0]}.suivi.npz", np.append(np.ravel([x, y]), len(film))
    if os.path.exists(cache) and np.array_equal((z := np.load(cache))["cle"], cle):
        return list(z["M"].astype("f4"))
    M = suivre(film, x, y)
    np.savez_compressed(cache, M=np.array(M, "f2"), cle=cle)
    return M
