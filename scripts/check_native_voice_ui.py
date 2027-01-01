"""Run after installing the Android APK on an emulator. No real microphone or audio upload."""
import re
import subprocess
import time
import xml.etree.ElementTree as ET
PACKAGE="com.dinkar.kaanchiai.models.voicefix"
def adb(*args):
    return subprocess.check_output(["adb",*args],text=True,timeout=35)
def snapshot():
    adb("shell","uiautomator","dump","/sdcard/kaanchi-window.xml")
    return ET.fromstring(adb("exec-out","cat","/sdcard/kaanchi-window.xml"))
def find(fragment,timeout=90):
    fragments=(fragment,) if isinstance(fragment,str) else fragment
    until=time.monotonic()+timeout
    while time.monotonic()<until:
        try:
            root=snapshot()
            for n in root.iter("node"):
                if any(f in n.get("text","") or f in n.get("content-desc","") for f in fragments):
                    print("Found:",fragment,flush=True);return n
        except (subprocess.SubprocessError,ET.ParseError):
            pass
        time.sleep(1)
    raise RuntimeError("UI never displayed: "+str(fragment))
def tap(fragment):
    n=find(fragment)
    x1,y1,x2,y2=map(int,re.findall(r"\d+",n.attrib["bounds"]))
    adb("shell","input","tap",str((x1+x2)//2),str((y1+y2)//2))
adb("shell","am","start","-W","-n",PACKAGE+"/com.dinkar.kaanchiai.models.MainActivity")
find("Ready. Tap Listen or native VOICE TEST.")
tap("Listen once")
# Confirm the real WebView tap changes its status immediately, regardless of audio input.
find(("Preparing", "Loading offline microphone model", "Listening now", "Microphone captured silence", "Recognizing your speech"),60)
tap("Stop")
find("Stopped.",30)
tap("Native offline voice test")
find("Kaanchi offline voice 2.1.1")
tap("Test speaker")
find("Voice generated and played",180)
tap("Listen (native)")
# A virtual device normally has no spoken input; validate live recording startup or explicit silence result, not recognition accuracy.
until=time.monotonic()+180
while time.monotonic()<until:
    try:
        xml=ET.tostring(snapshot(),encoding="unicode")
        if "Listening now" in xml or "Microphone captured silence" in xml:
            print("Native microphone capture reached recording/silence stage",flush=True)
            break
        if "failed (" in xml:
            raise RuntimeError("Native microphone model or capture failed: "+xml[:2000])
    except (subprocess.SubprocessError,ET.ParseError):
        pass
    time.sleep(1)
else:
    raise RuntimeError("Native microphone did not reach recording/silence stage")
print("Android WebView tap + native speaker inference + microphone capture passed.")
