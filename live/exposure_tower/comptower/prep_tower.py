"""Plate 07 prep: trace.json + it9_trace.npz -> tower_data.json (read-only inputs).

Every hand-built shape is kept as a polyline in plan feet, with the event index
`ev` at which the code made it.  The page lifts it to z = ev / n_events * H.

Section bands come from the raw event stream.  A plain "which line ran most"
count would call the export "setup", because the export's hottest line
(`r2 = lambda v: round(v, 3)`) is a helper written in the setup section.  So each
band is where the script's TOP LEVEL is: the furthest line of
sam_v14_unit_plans.py reached so far (a function body always sits above the
line that calls it).  The drawing section is split into its four passes at the
four calls of the sheet routine (line 1132), and the two exec's of
ring_core_it8/it9.py are given as a second, overlapping set of spans.
For each band we also store which sections' lines actually ran inside it.

Run:  python -I prep_tower.py
"""
import json
import os

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, "..", "..", "trace"))
H = 800.0                                   # tower height in feet (page default)

d = json.load(open(os.path.join(SRC, "web", "trace.json"), encoding="utf-8"))
z = np.load(os.path.join(SRC, "it9_trace.npz"))
f = z["f"].astype(np.int64)
l = z["l"].astype(np.int64)
N = int(d["n_events"])
assert len(f) == N
files = d["files"]
offs = np.array([x["off"] for x in files])

# ---- sections by line (main script), from the brief -------------------------
BR = [1, 154, 255, 503, 798, 886, 1039, 1472, 1586]
SEC = ["setup", "homes", "build", "geometry", "checks", "core", "drawing", "export", "editor"]
LAB = {"setup": "setup and helpers", "homes": "the homes", "build": "build",
       "geometry": "geometry", "checks": "checks", "core": "core",
       "drawing": "drawing", "export": "3D export", "ring": "ring core"}
own = np.where(f == 0, np.searchsorted(BR, l, side="right") - 1, len(SEC))   # len(SEC) = ring core file
OWN_NAMES = SEC + ["ring"]

# top level = furthest main-script line reached so far
hw = np.maximum.accumulate(np.where(f == 0, l, 0))
top = np.searchsorted(BR, np.maximum(hw, 1), side="right") - 1
cuts = [0] + list(np.nonzero(np.diff(top))[0] + 1) + [N]
bands = []
for a, b in zip(cuts[:-1], cuts[1:]):
    key = SEC[top[a]]
    if key == "drawing":
        # four passes: split at each call of the sheet routine (line 1132)
        calls = list(np.nonzero((f == 0) & (l == 1132))[0])
        edges = [a] + [c for c in calls[1:]] + [b]
        for i, (p, q) in enumerate(zip(edges[:-1], edges[1:])):
            bands.append({"key": "drawing", "label": "drawing %d" % (i + 1), "e0": int(p), "e1": int(q)})
    else:
        bands.append({"key": key, "label": LAB[key], "e0": int(a), "e1": int(b)})

for bd in bands:
    seg = own[bd["e0"]:bd["e1"]]
    cnt = np.bincount(seg, minlength=len(OWN_NAMES))
    mix = sorted(((int(c), OWN_NAMES[i]) for i, c in enumerate(cnt) if c), reverse=True)
    bd["n"] = int(bd["e1"] - bd["e0"])
    bd["mix"] = [[LAB.get(k, k), round(c / bd["n"], 3)] for c, k in mix[:3]]

# ring core exec spans (events in ring_core_it8/it9.py, gaps < 2000 merged)
ri = np.nonzero(f > 0)[0]
br_ = np.nonzero(np.diff(ri) > 2000)[0]
starts = [ri[0]] + [ri[i + 1] for i in br_]
ends = [ri[i] for i in br_] + [ri[-1]]
ring = []
for a, b in zip(starts, ends):
    how = ("run by " + LAB[SEC[top[a]]]) if l[a] == 1 else ("called from " + LAB[SEC[top[a]]])
    caller = d["code"][int(l[a - 1]) - 1] if f[a - 1] == 0 else ""
    step = caller.split('RING_STEP = "')[1].split('"')[0] if 'RING_STEP = "' in caller else ""
    ring.append({"key": "ring", "label": "ring core" + (" \u00b7 " + step if step else "") + ", " + how, "step": step, "e0": int(a), "e1": int(b) + 1,
                 "n": int(np.count_nonzero((ri >= a) & (ri <= b)))})

# ---- shapes -----------------------------------------------------------------
shapes = []
used = set()
npts = 0
for s in d["shapes"]:
    pts = []
    for x, y in s["xy"]:
        p = (round(x, 2), round(y, 2))
        if not pts or pts[-1] != p:
            pts.append(p)
    if len(pts) < 2:
        continue
    used.add(s["g"])
    npts += len(pts)
    flat = []
    for x, y in pts:
        flat += [x, y]
    shapes.append([int(s["ev"]), int(s["g"]), s["k"], round(s["ev"] / N * H, 2), flat])

def where(g):
    i = int(np.searchsorted(offs, g, side="right") - 1)
    return files[i]["name"], int(g - offs[i] + 1)

code = {}
for g in sorted(used):
    fn, ln = where(g)
    code[str(g)] = [fn, ln, d["code"][g].strip()[:160]]

evs = np.array([sh[0] for sh in shapes])
for bd in bands + ring:
    bd["shapes"] = int(np.count_nonzero((evs >= bd["e0"]) & (evs < bd["e1"])))

out = {
    "n_events": N, "seconds": d["seconds"], "H": H,
    "files": [[x["name"], x["off"], x["n"]] for x in files],
    "bands": bands, "ring": ring, "code": code,
    "kinds": {"p": "Polygon", "b": "box", "l": "LineString"},
    "shapes": shapes,
}
path = os.path.join(HERE, "tower_data.json")
with open(path, "w", encoding="utf-8") as fh:
    json.dump(out, fh, separators=(",", ":"))
print("shapes", len(shapes), "points", npts, "lines", len(code), "bytes", os.path.getsize(path))
for bd in bands:
    print("%-18s %7d-%7d  z %6.1f-%6.1f ft  %4d shapes  %s" % (bd["label"], bd["e0"], bd["e1"],
          bd["e0"] / N * H, bd["e1"] / N * H, bd["shapes"], bd["mix"]))
for r in ring:
    print("%-34s %7d-%7d  (%d events, %d shapes)" % (r["label"], r["e0"], r["e1"], r["n"], r["shapes"]))
