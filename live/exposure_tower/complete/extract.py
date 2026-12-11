"""Plate 12 for the complete model: every object of completerhino.3dm as wire edges, ordered as the building would go up.
One read of the file, one pass over its objects (rhino3dm memory rule). Output: comp.meta.json + comp.segs.gz.bin.

python -I extract.py MODEL.3dm OUTDIR
"""
import rhino3dm as r, sys, json, gzip, math, time, re, collections
import numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
t0 = time.time()
f = r.File3dm.Read(SRC)
print("read %.1fs" % (time.time() - t0), flush=True)
LP = {}
for i in range(len(f.Layers)):
    ly = f.Layers[i]; LP[ly.Index] = ly.FullPath

CONTEXT = ("Site (context", "Site (2023", "Metro (existing", "Metro station, Pershing Square")
SKIP = ("Temporary struts",)
STRUCT = ("Concrete", "concrete", "Steel columns", "Structure", "Floors (block", "Coupling", "Outrigger", "Floor slab", "caissons",
          "Foundation mat", "Retaining wall", "bracing", "Stairs", "Shaft walls", "Frame, fins and deck", "Deck", "Ring walk",
          "Support of excavation", "Waterproofing", "Sunken court", "Sidewalks")
FITOUT = ("Interior", "Lift", "doors", "Signage", "LED", "ticker", "damper", "Floor inlays", "Ceiling", "Wall cladding", "Fit-out",
          "cove", "Glass lift", "Escalators")

def cls(path):
    if path.startswith(CONTEXT): return 0
    if any(s in path for s in SKIP): return -1
    leaf = path.split("::")[-1]
    if any(s in path for s in FITOUT) and not leaf.startswith("Concrete"): return 3
    if any(s in path for s in STRUCT): return 1
    return 2

def crv_pts(c, step=2.0):
    """points along a curve: 2 for a line, more for a curve, capped"""
    try:
        if c.IsLinear(1e-3):
            return [c.PointAtStart, c.PointAtEnd]
        dom = c.Domain; L = c.GetLength() if hasattr(c, "GetLength") else 10.0
        n = int(max(4, min(16, L / step)))
        return [c.PointAt(dom.T0 + (dom.T1 - dom.T0) * k / n) for k in range(n + 1)]
    except Exception:
        return []

def segs_brep(b, xf=None):
    out = []
    for e in b.Edges:
        try:
            c = e.ToNurbsCurve()
        except Exception:
            continue
        P = crv_pts(c)
        for a, bb in zip(P, P[1:]):
            out.append((a.X, a.Y, a.Z, bb.X, bb.Y, bb.Z))
    return out

def segs_mesh(m, crease_deg=30.0):
    """boundary edges plus crease edges (closed shingle meshes have no boundary, so their outline is the creases)"""
    nv = len(m.Vertices)
    if nv == 0: return []
    V = np.array([[m.Vertices[i].X, m.Vertices[i].Y, m.Vertices[i].Z] for i in range(nv)], float)
    F = []
    for i in range(len(m.Faces)):
        q = m.Faces[i]
        F.append((q[0], q[1], q[2]) if q[2] == q[3] else (q[0], q[1], q[2], q[3]))
    N = []
    for fc in F:
        p0, p1, p2 = V[fc[0]], V[fc[1]], V[fc[2]]
        n = np.cross(p1 - p0, (V[fc[3]] if len(fc) == 4 else p2) - p0) if len(fc) == 4 else np.cross(p1 - p0, p2 - p0)
        l = np.linalg.norm(n); N.append(n / l if l > 0 else n)
    adj = collections.defaultdict(list)
    for k, fc in enumerate(F):
        for a_, b_ in zip(fc, fc[1:] + fc[:1]):
            adj[(min(a_, b_), max(a_, b_))].append(k)
    cmin = math.cos(math.radians(crease_deg))
    out = []
    for (a_, b_), fs in adj.items():
        if len(fs) == 1 or (len(fs) == 2 and float(np.dot(N[fs[0]], N[fs[1]])) < cmin) or len(fs) > 2:
            out.append((*V[a_], *V[b_]))
    return out

def geom_segs(g):
    tn = type(g).__name__
    if tn == "Brep": return segs_brep(g)
    if tn == "Extrusion":
        b = g.ToBrep(False)
        return segs_brep(b) if b else []
    if tn in ("PolylineCurve", "LineCurve", "NurbsCurve", "PolyCurve", "ArcCurve"):
        P = crv_pts(g, 3.0) if tn != "PolylineCurve" else [g.Point(i) for i in range(g.PointCount)]
        return [(a.X, a.Y, a.Z, b.X, b.Y, b.Z) for a, b in zip(P, P[1:])]
    if tn == "Mesh": return segs_mesh(g)
    return []

def xform_segs(S, xf):
    if not S: return S
    A = np.array(S, float).reshape(-1, 3)
    M = np.array([[xf.M00, xf.M01, xf.M02, xf.M03], [xf.M10, xf.M11, xf.M12, xf.M13], [xf.M20, xf.M21, xf.M22, xf.M23]], float)
    B = A @ M[:, :3].T + M[:, 3]
    return [tuple(x) for x in B.reshape(-1, 6)]

# instance definitions: member geometry by id (members are resolved through the reference's transform)
idef_members = {}
member_ids = set()
for i in range(len(f.InstanceDefinitions)):
    d = f.InstanceDefinitions[i]
    ids = list(d.GetObjectIds())
    idef_members[str(d.Id)] = ids
    member_ids.update(str(x) for x in ids)
member_geo = {}

objs = []          # dict per object
allseg = []
nmem = 0
for o in f.Objects:
    a = o.Attributes
    oid = str(a.Id)
    g = o.Geometry
    if oid in member_ids:
        member_geo[oid] = (g, a.LayerIndex)        # keep for the references (blocks are a few floor plates)
        nmem += 1
        continue
    path = LP.get(a.LayerIndex, "?")
    c = cls(path)
    if c < 0: continue
    tn = type(g).__name__
    if tn == "Text": continue
    if tn == "InstanceReference":
        objs.append(dict(ref=str(g.ParentIdefId), xf=g.Xform, path=path, c=c, name=a.Name or ""))
        continue
    S = geom_segs(g)
    if not S: continue
    objs.append(dict(S=S, path=path, c=c, name=a.Name or ""))
print("pass done %.1fs, %d objects, %d block members" % (time.time() - t0, len(objs), nmem), flush=True)

# resolve references, nested blocks included, split by the members' own layers:
# every floor is drawn piece by piece (walls, shingles, mullions, glass ...) like the base, not as one lump
def xf_np(xf):
    return np.array([[xf.M00, xf.M01, xf.M02, xf.M03], [xf.M10, xf.M11, xf.M12, xf.M13], [xf.M20, xf.M21, xf.M22, xf.M23], [0, 0, 0, 1]], float)
_dcache = {}
def def_layers(did, depth=0):
    """{layerIndex: Nx6 array} for a definition, in definition space"""
    if did in _dcache: return _dcache[did]
    out = collections.defaultdict(list)
    if depth < 6:
        for mid in idef_members.get(did, []):
            mg = member_geo.get(str(mid))
            if not mg: continue
            g, li = mg
            if type(g).__name__ == "InstanceReference":
                M = xf_np(g.Xform)
                for li2, A in def_layers(str(g.ParentIdefId), depth + 1).items():
                    P = A.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
                    out[li2].append(P.reshape(-1, 6))
            else:
                S = geom_segs(g)
                if S: out[li].append(np.array(S, float))
    res = {li: np.concatenate(v) for li, v in out.items()}
    _dcache[did] = res
    return res
expanded = []
for ob in objs:
    if "ref" not in ob:
        expanded.append(ob); continue
    M = xf_np(ob["xf"])
    for li, A in def_layers(ob["ref"]).items():
        mpath = LP.get(li, "?")
        mc = cls(mpath) if ob["c"] > 0 else ob["c"]
        if mc < 0: continue
        P = (A.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]).reshape(-1, 6)
        expanded.append(dict(S=[tuple(x) for x in P], path=mpath, c=mc, name=ob["name"]))
objs = expanded
objs = [o for o in objs if o.get("S")]

# bounding boxes, tower centre and the plaza datum
for o in objs:
    A = np.array(o["S"], float).reshape(-1, 3)
    o["bb"] = [float(A[:, 0].min()), float(A[:, 1].min()), float(A[:, 2].min()), float(A[:, 0].max()), float(A[:, 1].max()), float(A[:, 2].max())]
new = [o for o in objs if o["c"] > 0]
tw = [o for o in new if o["path"].startswith("Sam v14")]
zs = np.array([o["bb"][2] for o in tw]); top = max(o["bb"][5] for o in tw)
xs = np.array([(o["bb"][0] + o["bb"][3]) / 2 for o in tw]); ys = np.array([(o["bb"][1] + o["bb"][4]) / 2 for o in tw])
CEN = (0.8237421139974295, 40.0976391229841)   # tower centre, pinned (median shifts once blocks are split by layer)
zlo = min(o["bb"][2] for o in new)
print("centre", CEN, "z", zlo, top, flush=True)

# build order: ground works below the hall first, then three waves rising floor by floor
GROUND_Z = -110.0
def order_t(o):
    z = o["bb"][2]
    if z < GROUND_Z and not o["path"].startswith("Sam v14 tower::Bridge"):
        return 0.0 + 0.10 * (z - zlo) / (GROUND_Z - zlo)
    u = (z - GROUND_Z) / (top - GROUND_Z)
    u = min(1, max(0, u))
    lo, hi = {1: (0.10, 0.70), 2: (0.24, 0.86), 3: (0.36, 0.98)}[o["c"]]
    return lo + (hi - lo) * u
for o in new: o["t"] = order_t(o)
new.sort(key=lambda o: (o["t"], o["bb"][2]))
ctx = [o for o in objs if o["c"] == 0]

# quantise 0.25 ft around the centre
Q = 4.0
def q(S):
    A = np.array(S, float)
    A[:, [0, 3]] -= CEN[0]; A[:, [1, 4]] -= CEN[1]
    B = np.clip(np.round(A * Q), -32767, 32767).astype(np.int16)
    # after quantising, a plate's two faces (an inch apart) land on the same line and its thickness edges vanish: drop both
    a, b = B[:, :3], B[:, 3:]
    keep = np.any(a != b, axis=1)
    B = B[keep]
    if len(B) == 0: return B
    a, b = B[:, :3].astype(np.int64), B[:, 3:].astype(np.int64)
    ka = (a[:, 0] + 40000) * 10**10 + (a[:, 1] + 40000) * 10**5 + (a[:, 2] + 40000)
    kb = (b[:, 0] + 40000) * 10**10 + (b[:, 1] + 40000) * 10**5 + (b[:, 2] + 40000)
    k1, k2 = np.minimum(ka, kb), np.maximum(ka, kb)
    _, idx = np.unique(np.c_[k1, k2], axis=0, return_index=True)
    return B[np.sort(idx)]

layers = sorted({o["path"] for o in objs})
LI = {p: i for i, p in enumerate(layers)}
parts, meta_obj = [], []
for o in new:
    a = q(o["S"]); parts.append(a)
    b = o["bb"]
    meta_obj.append([LI[o["path"]], round(o["t"], 5), len(a), o["c"], [round(b[0] - CEN[0], 1), round(b[1] - CEN[1], 1), round(b[2], 1), round(b[3] - CEN[0], 1), round(b[4] - CEN[1], 1), round(b[5], 1)], o["name"]])
nnew = sum(len(p) for p in parts)
cparts = [q(o["S"]) for o in ctx]
nctx = sum(len(p) for p in cparts)
allA = np.concatenate(parts + cparts) if cparts else np.concatenate(parts)
raw = allA.tobytes()
with open(OUT + "/comp.segs.gz.bin", "wb") as fh:
    fh.write(gzip.compress(raw, 6))
meta = dict(src=SRC.split("/")[-1], q=Q, cen=CEN, top=top, zlo=zlo, ground_z=GROUND_Z, nseg_new=nnew, nseg_ctx=nctx,
            layers=layers, obj=meta_obj, n_ctx_obj=len(ctx),
            counts=dict(objects=len(new), structure=sum(1 for o in new if o["c"] == 1), envelope=sum(1 for o in new if o["c"] == 2), fitout=sum(1 for o in new if o["c"] == 3)))
json.dump(meta, open(OUT + "/comp.meta.json", "w", encoding="utf-8"), separators=(",", ":"))
print("new objects %d, segs new %d ctx %d, raw %.1f MB, gz %.1f MB, %.1fs" % (len(new), nnew, nctx, len(raw) / 1e6,
      __import__("os").path.getsize(OUT + "/comp.segs.gz.bin") / 1e6, time.time() - t0))
print(meta["counts"])
