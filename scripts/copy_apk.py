import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
source = ROOT / "android" / "app" / "build" / "outputs" / "apk" / "debug" / "app-debug.apk"
destination = ROOT / "releases" / "Rowing-Progs.apk"

if not source.exists():
    raise SystemExit(f"APK not found: {source}")
destination.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(source, destination)
print(destination)
