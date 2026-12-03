"""Découpe une planche 4×4 (fond noir) en 16 fichiers, sans couper les éléments qui débordent d'une case :
chaque tache blanche est rattachée à la case qui contient son centre.
Usage : python3 tools/icons/slice.py assets-src/sheets/planche.jpg nom1 nom2 … nom16"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage
src, names = sys.argv[1], sys.argv[2:]
im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(np.float32); H, W = a.shape[:2]
mask = a.mean(axis=2) > 40
# on soude les traits proches d'un même dessin (contours, petits détails) avant d'étiqueter
lab, n = ndimage.label(ndimage.binary_dilation(mask, iterations=6))
cells = {i: [] for i in range(16)}
for k, sl in enumerate(ndimage.find_objects(lab), 1):
    ys, xs = sl; cy = (ys.start + ys.stop) / 2; cx = (xs.start + xs.stop) / 2
    if (ys.stop - ys.start) * (xs.stop - xs.start) < 40: continue
    cells[min(3, int(cy / (H / 4))) * 4 + min(3, int(cx / (W / 4)))].append(k)
for i, name in enumerate(names):
    keep = np.isin(lab, cells[i]) & mask
    if not keep.any(): print('vide :', name); continue
    ys, xs = np.where(keep); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    out = np.zeros_like(a); out[keep] = a[keep]
    Image.fromarray(out[y0:y1 + 1, x0:x1 + 1].astype(np.uint8)).save(f'assets-src/icons/{name}.png')
print(len(names), 'éléments découpés')
