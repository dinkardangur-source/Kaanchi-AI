"""Configure only the offline Android package, without Internet permission."""
from pathlib import Path
import xml.etree.ElementTree as ET
import shutil
import re
from configure_android import configure_manifest, ANDROID, REQUIRED
TOOLS = "http://schemas.android.com/tools"
ET.register_namespace("android", ANDROID)
ET.register_namespace("tools", TOOLS)
NAME = "{"+ANDROID+"}name"

def configure_offline(xml):
    root=ET.fromstring(configure_manifest(xml))
    internet="android.permission.INTERNET"
    for node in list(root.findall("uses-permission")):
        if node.get(NAME)==internet: root.remove(node)
    ET.SubElement(root,"uses-permission",{NAME:internet,"{"+TOOLS+"}node":"remove"})
    queries=root.find("queries")
    if queries is None:queries=ET.SubElement(root,"queries")
    for action in ("android.speech.RecognitionService","android.intent.action.TTS_SERVICE"):
        intent=ET.SubElement(queries,"intent");ET.SubElement(intent,"action",{NAME:action})
    for pkg in ("com.microsoft.office.word","com.microsoft.office.excel","com.microsoft.office.officehubrow"):
        ET.SubElement(queries,"package",{NAME:pkg})
    return ET.tostring(root,encoding="unicode",xml_declaration=True)

def main():
    manifest=Path("android/app/src/main/AndroidManifest.xml")
    manifest.write_text(configure_offline(manifest.read_text()))
    g=Path("android/app/build.gradle")
    g.write_text(re.sub(r'versionCode \d+', 'versionCode 211', re.sub(r'versionName "[^"]+"', 'versionName "2.1.1"',g.read_text())))
    with g.open("a") as gradle:
        gradle.write("\nandroid { buildTypes { debug { applicationIdSuffix '.voicefix' } } }\ndependencies { implementation files('libs/sherpa-onnx.aar'); implementation 'org.jetbrains.kotlin:kotlin-stdlib:2.1.21' }\n")
    target=Path("android/app/src/main/java/com/dinkar/kaanchiai/models")
    target.mkdir(parents=True,exist_ok=True)
    for java in Path("native/models").glob("*.java"): shutil.copyfile(java,target/java.name)
    for icon in Path("android/app/src/main/res").rglob("ic_launcher*.png"):
        shutil.copyfile("dist/icon-192.png",icon)

if __name__=="__main__":main()
