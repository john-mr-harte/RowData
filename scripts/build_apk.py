"""Rebuild releases/RowData.apk from the app and data in this folder.

    python scripts/build_apk.py                 test, build and check the APK
    python scripts/build_apk.py --import-data   read JHarte-Progs.xlsm into data/ first
    python scripts/build_apk.py --install       then install it on a phone connected by USB

Needs Node, JDK 21 and the Android SDK. releases/RowData.apk is only replaced
once the new APK has been built and checked.
"""
import argparse
import datetime
import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ANDROID = ROOT / "android"
WWW = ROOT / "www"
BUILT = ANDROID / "app" / "build" / "outputs" / "apk" / "debug" / "app-debug.apk"
RELEASE = ROOT / "releases" / "RowData.apk"
WORKBOOK = ROOT / "JHarte-Progs.xlsm"
WINDOWS = os.name == "nt"
JAVA_VERSION = 21  # what Capacitor 7 compiles with


def run(title, *command, cwd=ROOT, env=None):
    print(f"\n== {title}", flush=True)
    program = shutil.which(str(command[0]))
    if not program:
        raise SystemExit(f"{command[0]} was not found. Install it and try again.")
    code = subprocess.run([program, *map(str, command[1:])], cwd=cwd, env=env).returncode
    if code:
        raise SystemExit(f"\nStopped: \"{title}\" failed. {RELEASE.relative_to(ROOT)} has not been changed.")


def java_version(home):
    java = home / "bin" / ("java.exe" if WINDOWS else "java")
    if not java.exists():
        return 0
    output = subprocess.run([java, "-version"], capture_output=True, text=True).stderr
    match = re.search(r'version "(\d+)', output)
    return int(match[1]) if match else 0


def find_java():
    places = [Path(os.environ["JAVA_HOME"])] if os.environ.get("JAVA_HOME") else []
    if WINDOWS:
        programs = Path(os.environ.get("ProgramFiles", r"C:\Program Files"))
        places += sorted(programs.glob(f"Eclipse Adoptium/jdk-{JAVA_VERSION}*"), reverse=True)
        places.append(programs / "Android" / "Android Studio" / "jbr")
    for home in places:
        if java_version(home) == JAVA_VERSION:
            return home
    raise SystemExit(f"JDK {JAVA_VERSION} was not found. Install it from https://adoptium.net or set JAVA_HOME.")


def find_sdk():
    places = [Path(os.environ[name]) for name in ("ANDROID_HOME", "ANDROID_SDK_ROOT") if os.environ.get(name)]
    local = ANDROID / "local.properties"
    if local.exists():
        match = re.search(r"^sdk\.dir=(.+)$", local.read_text(encoding="utf-8"), re.M)
        if match:
            places.insert(0, Path(re.sub(r"\\(.)", r"\1", match[1].strip())))
    if os.environ.get("LOCALAPPDATA"):
        places.append(Path(os.environ["LOCALAPPDATA"]) / "Android" / "Sdk")
    places += [Path(r"C:\Android\Sdk"), Path.home() / "Android" / "Sdk"]
    for sdk in places:
        if (sdk / "platforms").is_dir():
            return sdk
    raise SystemExit("The Android SDK was not found. Install it with Android Studio or set ANDROID_HOME.")


def install_packages():
    """npm ci, but only when package-lock.json has changed since the last install."""
    installed = ROOT / "node_modules" / ".package-lock.json"
    if not installed.exists() or installed.stat().st_mtime < (ROOT / "package-lock.json").stat().st_mtime:
        run("Install Node packages", "npm", "ci")


def check_contents(apk):
    """Every web file must be in the APK exactly as it is in www/."""
    with zipfile.ZipFile(apk) as package:
        packed = set(package.namelist())
        files = [path for path in WWW.rglob("*") if path.is_file()]
        for path in files:
            name = "assets/public/" + path.relative_to(WWW).as_posix()
            if name not in packed or package.read(name) != path.read_bytes():
                raise SystemExit(f"\nStopped: {name} is missing or out of date in the new APK. {RELEASE.relative_to(ROOT)} has not been changed.")
    print(f"All {len(files)} app and data files are in the APK.")


def main():
    parser = argparse.ArgumentParser(description="Rebuild releases/RowData.apk.")
    parser.add_argument("--import-data", action="store_true", help=f"read {WORKBOOK.name} into data/ first")
    parser.add_argument("--install", action="store_true", help="install the APK on a phone connected by USB")
    options = parser.parse_args()

    java, sdk = find_java(), find_sdk()
    print(f"Java: {java}\nAndroid SDK: {sdk}")
    env = {**os.environ, "JAVA_HOME": str(java), "ANDROID_HOME": str(sdk)}
    env.pop("ANDROID_SDK_ROOT", None)  # Gradle refuses to build if the two disagree

    install_packages()
    if options.import_data:
        run("Import the workbook", sys.executable, "tools/update_data.py", WORKBOOK)
    run("Run the tests", "npm", "test")
    run("Copy the app into www/", sys.executable, "scripts/copy_web.py")
    run("Copy www/ into the Android project", "npx", "cap", "sync", "android")

    # Android refuses to install an older version over a newer one, so the number comes from the clock.
    now = datetime.datetime.now()
    version = now.strftime("%Y.%m.%d")
    run("Build the APK", ANDROID / ("gradlew.bat" if WINDOWS else "gradlew"), "assembleDebug", "--console=plain", "--quiet",
        f"-PappVersionCode={now:%y%m%d%H}", f"-PappVersionName={version}", cwd=ANDROID, env=env)

    print("\n== Check the APK")
    check_contents(BUILT)
    RELEASE.parent.mkdir(exist_ok=True)
    shutil.copy2(BUILT, RELEASE)
    print(f"\nBuilt {RELEASE} (version {version}, {RELEASE.stat().st_size / 1e6:.1f} MB)")

    if options.install:
        run("Install on the phone", sdk / "platform-tools" / ("adb.exe" if WINDOWS else "adb"), "install", "-r", RELEASE)


if __name__ == "__main__":
    main()
