# Kaanchi bundled-model notices

- OpenAI Whisper tiny multilingual ASR: MIT model/code license, https://github.com/openai/whisper. Quantized conversion distributed by sherpa-onnx, https://github.com/k2-fsa/sherpa-onnx (Apache 2.0).
- Sherpa-ONNX Android runtime v1.12.40, Apache 2.0, https://github.com/k2-fsa/sherpa-onnx/tree/v1.12.40.
- Piper Nepali Google x_low, 18 speakers, model card included in packaged asset. Original model https://huggingface.co/rhasspy/piper-voices/tree/main/ne/ne_NP/google/x_low. Nepali speech corpus from OpenSLR 43 https://www.openslr.org/43/ (CC BY-SA 4.0); acknowledge Google and contributing speakers as in the dataset. Converted model is redistributed with the model card and dataset attribution.
- eSpeak NG data, https://github.com/espeak-ng/espeak-ng (GPL-3.0-or-later); data from official sherpa-onnx Piper model archive. Corresponding source: upstream eSpeak NG repository.
- Kaanchi recording supplied by the user is not bundled or shared. The bundled local synthesis model is distinct from the ElevenLabs voice.

The runtime is pinned at v1.12.40 because its bundled Piper phonemizer supports the included data directory without an external phonemization API.
