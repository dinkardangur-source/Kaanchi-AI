"""Download and verify pinned local-model assets during CI; nothing downloads at runtime."""
import hashlib
from pathlib import Path
import shutil
import tarfile
import urllib.request

FILES = [
 ("sherpa-onnx-static-link-onnxruntime-1.12.40.aar","https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.12.40/sherpa-onnx-static-link-onnxruntime-1.12.40.aar","f6c225258b8528ab7537ff92fbb452df4c68d31632c19f45c8ddb9b56eea238d"),
 ("sherpa-onnx-whisper-tiny.tar.bz2","https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-tiny.tar.bz2","c46116994e539aa165266d96b325252728429c12535eb9d8b6a2b10f129e66b1"),
 ("vits-piper-ne_NP-google-x_low.tar.bz2","https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-ne_NP-google-x_low.tar.bz2","135690fa3b6d43fe8c5f270c7bbb3fa927eed0a98d6ac07494a7ec70e7607ede"),
]
def get_pinned(tmp,name,url,digest):
    path=tmp/name
    if not path.exists():urllib.request.urlretrieve(url,path)
    with path.open("rb") as source:h=hashlib.file_digest(source,"sha256").hexdigest()
    if h!=digest:raise RuntimeError("SHA-256 mismatch: "+name)
    return path

def extract_selected(archive,prefix,out,include):
    out.mkdir(parents=True,exist_ok=True)
    with tarfile.open(archive,'r|bz2') as tar:
        for member in tar:
            if not member.isfile() or not member.name.startswith(prefix+"/"):continue
            relative=Path(member.name[len(prefix)+1:])
            if relative.is_absolute() or ".." in relative.parts:raise ValueError("Invalid model member")
            if not include(relative.as_posix()):continue
            target=out/relative;target.parent.mkdir(parents=True,exist_ok=True)
            with tar.extractfile(member) as source,target.open("wb") as destination:shutil.copyfileobj(source,destination)
def main():
    tmp=Path(".model-downloads");tmp.mkdir(exist_ok=True)
    aar,whisper,piper=[get_pinned(tmp,*spec) for spec in FILES]
    assets=Path("android/app/src/main/assets/kaanchi-models")
    asr=assets/"whisper";tts=assets/"nepali-tts"
    extract_selected(whisper,"sherpa-onnx-whisper-tiny",asr,lambda path:path in {"tiny-encoder.int8.onnx","tiny-decoder.int8.onnx","tiny-tokens.txt"})
    extract_selected(piper,"vits-piper-ne_NP-google-x_low",tts,lambda path:path in {"ne_NP-google-x_low.onnx","tokens.txt","MODEL_CARD","ne_NP-google-x_low.onnx.json"} or path.startswith("espeak-ng-data/"))
    for p in (asr/"tiny-encoder.int8.onnx",asr/"tiny-decoder.int8.onnx",asr/"tiny-tokens.txt",tts/"ne_NP-google-x_low.onnx",tts/"tokens.txt",tts/"MODEL_CARD",tts/"espeak-ng-data"):
        if not p.exists():raise RuntimeError("Missing asset "+str(p))
    lib=Path("android/app/libs");lib.mkdir(exist_ok=True);shutil.copy(aar,lib/"sherpa-onnx.aar")
    (assets/"NOTICES.txt").write_text(Path("MODEL_NOTICES.md").read_text())
    licenses=assets/"licenses";licenses.mkdir(exist_ok=True)
    for spec in [
      ("sherpa-onnx-LICENSE.txt","https://raw.githubusercontent.com/k2-fsa/sherpa-onnx/v1.12.40/LICENSE","cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"),
      ("openai-whisper-LICENSE.txt","https://raw.githubusercontent.com/openai/whisper/main/LICENSE","b5d65a59060e68c4ff940e1eddfa6f94b2d68fdf58ed7f4dd57721c997e35e9d"),
      ("espeak-ng-COPYING.txt","https://raw.githubusercontent.com/espeak-ng/espeak-ng/master/COPYING","8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903"),
      ("CC-BY-SA-4.0.txt","https://raw.githubusercontent.com/spdx/license-list-data/main/text/CC-BY-SA-4.0.txt","cde7883b9050a1104f4ac19a1572aafd6e5d7323b68351aaf51fbf4beba54966")
    ]:shutil.copy(get_pinned(tmp,*spec),licenses/spec[0])
if __name__=="__main__":main()
