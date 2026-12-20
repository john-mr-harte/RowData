import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "www"

PUBLIC = [
    "index.html",
    "manifest.webmanifest",
    "sw.js",
    "css",
    "js",
    "data",
    "icons",
]

if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir()
for name in PUBLIC:
    source = ROOT / name
    if source.is_dir():
        shutil.copytree(source, OUT / name)
    else:
        shutil.copy2(source, OUT / name)

print(f"Prepared mobile web assets in {OUT}")
