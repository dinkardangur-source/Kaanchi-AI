"""Generate a manifest whose media permissions match Capacitor's capture requests."""
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ANDROID = "http://schemas.android.com/apk/res/android"
REQUIRED = (
    "android.permission.RECORD_AUDIO",
    "android.permission.MODIFY_AUDIO_SETTINGS",
    "android.permission.CAMERA",
)
ET.register_namespace("android", ANDROID)

def configure_manifest(xml_text):
    root = ET.fromstring(xml_text)
    name = "{" + ANDROID + "}name"
    declared = {node.get(name) for node in root.findall("uses-permission")}
    for permission in REQUIRED:
        if permission not in declared:
            ET.SubElement(root, "uses-permission", {name: permission})
    if not any(node.get(name) == "android.hardware.camera" for node in root.findall("uses-feature")):
        ET.SubElement(root, "uses-feature", {name: "android.hardware.camera", "{"+ANDROID+"}required": "false"})
    declared = {node.get(name) for node in root.findall("uses-permission")}
    assert set(REQUIRED) <= declared
    return ET.tostring(root, encoding="unicode", xml_declaration=True)

def main():
    p = Path("android/app/src/main/AndroidManifest.xml")
    p.write_text(configure_manifest(p.read_text()))
    g = Path("android/app/build.gradle")
    g.write_text(re.sub(r'versionName "[^"]+"', 'versionName "1.1.2"', g.read_text()))

if __name__ == "__main__":
    main()
