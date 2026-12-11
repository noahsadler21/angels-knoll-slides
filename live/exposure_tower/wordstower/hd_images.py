# HD copies (256 px) of every image on Words on the Tower, in the page's order: REFS (Noah's attachments) then SRCS (files Claude opened).
# REFS come from the full-size pastes in the transcripts (matched by time + original size), SRCS from the files on disk (matched by path suffix).
# python -I hd_images.py WEBDIR      -> WEBDIR/hd/i000.jpg ...   (read-only on transcripts and source files)
import json, glob, os, re, io, base64, hashlib, sys, datetime as dt
from PIL import Image
WEB = sys.argv[1]; OUT = os.path.join(WEB, "hd"); os.makedirs(OUT, exist_ok=True)
def load(js, var):
    t = open(os.path.join(WEB, js), encoding="utf-8").read(); return json.loads(t[t.index("["):t.rindex("]") + 1])
REFS, SRCS = load("refs.js", "REFS"), load("srcs.js", "SRCS")
SZ = 256
def save(im, k):
    im = im.convert("RGB"); im.thumbnail((SZ, SZ), Image.LANCZOS); im.save(os.path.join(OUT, f"i{k:03d}.jpg"), quality=86); return im.size
ROOT = os.path.expanduser("~/.claude/projects")
files = [f for d in glob.glob(ROOT + "/C--Users-noahs-OneDrive---Syracuse-University-LA-Studio*") for f in glob.glob(d + "/*.jsonl") + glob.glob(d + "/*/subagents/*.jsonl")]
want = {}
for k, r in enumerate(REFS): want.setdefault((r["t"], r["src"][0], r["src"][1]), k)
got = {}; reads = set(); seen = set()
for f in files:
    for line in open(f, encoding="utf-8", errors="replace"):
        if '"image"' in line and '"user"' in line and len(got) < len(REFS):
            try: j = json.loads(line)
            except Exception: j = None
            if j and j.get("type") == "user" and isinstance((j.get("message") or {}).get("content"), list):
                for b in j["message"]["content"]:
                    if isinstance(b, dict) and b.get("type") == "image" and b.get("source", {}).get("data"):
                        data = b["source"]["data"]; h = hashlib.md5(data.encode()).hexdigest()
                        if h in seen: continue
                        seen.add(h)
                        try: im = Image.open(io.BytesIO(base64.b64decode(data)))
                        except Exception: continue
                        ts = dt.datetime.fromisoformat(j["timestamp"].replace("Z", "+00:00")).astimezone().replace(tzinfo=None).strftime("%Y-%m-%d %H:%M")
                        k = want.get((ts, im.size[0], im.size[1]))
                        if k is not None and k not in got: got[k] = save(im, k)
        if '"Read"' in line:
            for p in re.findall(r'"file_path":\s*"([^"]+\.(?:png|jpg|jpeg|webp))"', line, re.I):
                reads.add(p.encode().decode("unicode_escape") if "\\\\" in p else p)
print("refs", len(got), "/", len(REFS))
suf = {}
for p in reads:
    q = p.replace("\\", "/"); s = q.split("LA Studio/")[-1][-90:]; suf.setdefault(s, p)
miss = 0
for j, s in enumerate(SRCS):
    k = len(REFS) + j; p = suf.get(s["p"])
    try:
        if not p or not os.path.exists(p): raise FileNotFoundError
        save(Image.open(p), k)
    except Exception:
        miss += 1; Image.open(io.BytesIO(base64.b64decode(s["d"].split(",", 1)[1]))).save(os.path.join(OUT, f"i{k:03d}.jpg"), quality=86)
for k in range(len(REFS)):
    if k not in got: Image.open(io.BytesIO(base64.b64decode(REFS[k]["d"].split(",", 1)[1]))).save(os.path.join(OUT, f"i{k:03d}.jpg"), quality=86); miss += 1
print("srcs from disk", len(SRCS) - (miss - (len(REFS) - len(got))), "/", len(SRCS), " fell back to the old thumbnail:", miss)
