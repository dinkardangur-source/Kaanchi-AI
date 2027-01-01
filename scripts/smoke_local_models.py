"""Exercise the exact packaged model weights on CI's CPU before the Android build."""
from pathlib import Path
import numpy as np
import sherpa_onnx
base=Path("android/app/src/main/assets/kaanchi-models").resolve()
asr=base/"whisper";v=base/"nepali-tts"
config=sherpa_onnx.OfflineTtsConfig(
    model=sherpa_onnx.OfflineTtsModelConfig(
        vits=sherpa_onnx.OfflineTtsVitsModelConfig(
            model=str(v/"ne_NP-google-x_low.onnx"),data_dir=str(v/"espeak-ng-data"),tokens=str(v/"tokens.txt")),
        num_threads=2,debug=False))
assert config.validate()
tts=sherpa_onnx.OfflineTts(config)
audio=tts.generate("अहिले कति बज्यो?",sid=0,speed=1.0)
samples=np.asarray(audio.samples,dtype=np.float32)
assert len(samples)>1000 and np.max(np.abs(samples))>0.001,"Piper returned silent/empty audio"
print("Nepali TTS generated nonempty waveform:",len(samples),audio.sample_rate)
rec=sherpa_onnx.OfflineRecognizer.from_whisper(
    encoder=str(asr/"tiny-encoder.int8.onnx"),decoder=str(asr/"tiny-decoder.int8.onnx"),
    tokens=str(asr/"tiny-tokens.txt"),language="ne",task="transcribe",num_threads=2,debug=False)
stream=rec.create_stream()
stream.accept_waveform(audio.sample_rate,samples)
rec.decode_stream(stream)
assert stream.result.text.strip(),"Local ASR returned no text"
print("Local ASR decoded test input. Accuracy is not asserted; user reviews transcript.")
