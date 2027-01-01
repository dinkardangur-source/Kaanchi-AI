# Kaanchi AI

Installable progressive web app for Windows, Android and iOS with optional ElevenLabs voice support. Voice requires microphone permission and an online connection. Local notes and timers work without sending those stored notes to any server by the app itself; the live voice service receives the user's speech and action results. No API key is embedded.

Install using the browser's Install app or Add to Home Screen action. This is a PWA, not a Windows EXE or Android APK. Voice tool `kaanchi_basic_command` allows time, timer operations, and device-local notes only. It does not execute shell commands, launch native apps, or operate external accounts. Timers report expiration while open or upon reopening, not guaranteed background alarms.

Run `npm test` from the project root.

## Device and Office commands (v1.1)

The agent's allowlisted client tool `kaanchi_device_command` prepares a review dialog for messages, local folder/image selection, camera/photo, opening Word/Excel online, creating real DOCX/XLSX downloads, or simple PNG text cards. It requires user interaction to proceed. It never sends a message, uploads a photo, reads file contents or runs shell commands. Camera video is stopped on close or when the app is hidden; photos stay local unless the user downloads or shares them. Folder support depends on the device/browser. Voice requires ElevenLabs connectivity; native OS app control remains out of scope for a PWA. Test device permissions on the actual phone or PC.

## Run locally

```sh
npm test
python -m http.server 8000 --directory dist
```

Open http://localhost:8000. For device installation or microphone/camera access, serve the dist directory over HTTPS (localhost also works for development). Typed commands work without a voice service. For live voice, enter an authorized agent ID in the Voice agent ID field; it is saved in your browser only. Configure the agent client tools according to the app source. Do not commit agent IDs, API keys, account credentials, or private hosting files. This public source does not include the owner’s live private voice agent.

## Android APK

The Android GitHub Actions workflow builds a separate installable debug-signed test APK (package `com.dinkar.kaanchiai`). Download the `Kaanchi-AI-Android-test` artifact from the successful workflow run and unzip it. This is not a production signing baseline; use a permanent owner-controlled signing key before distributing a production APK. The app requires an authorized voice agent ID for optional ElevenLabs calls. Verify microphone/camera permissions, file picker and share/export behavior on the actual device. Typed time, notes, timer and Office commands work locally.

## Android microphone test v1.1.1

A separate debug-signed package (`com.dinkar.kaanchiai.micfix`, Kaanchi AI Mic Test) can be installed alongside v1.1.0 without deleting old data. The native build bundles the ElevenLabs JavaScript voice SDK and requests the microphone on the trusted app page before initiating an audio conversation. It preserves the browser widget for web use. Voice ID remains locally configured. Verify microphone/permissions and real conversation on Android before treating this as a production app.

## Android audio-permission fix v1.1.2

Capacitor's Android WebChromeClient requests both RECORD_AUDIO and MODIFY_AUDIO_SETTINGS for an audio capture request. The former test APK omitted MODIFY_AUDIO_SETTINGS, even though Android Settings showed microphone access allowed. Every new APK build explicitly declares and verifies both permissions (and CAMERA) in the final package. This side-by-side debug test uses package `com.dinkar.kaanchiai.audiofix`. The permanent source fix is committed; on-device verification is still required before promoting a production signed build.

## Kaanchi AI Offline (Android)

The separate Offline Android APK uses package `com.dinkar.kaanchiai.offline` and does not have Android INTERNET permission. It does not load ElevenLabs or cloud AI. Local commands work by typing; on Android 12+ the app can explicitly use the phone's on-device speech recognizer if installed and supported for the chosen Nepali or English language. Speech replies select only an installed voice that does not require network access. Import the user's own MP3 privately via the audio picker; the original audio is stored in local IndexedDB, not committed to GitHub or uploaded by the app. Camera, image, message, notes, timer and Office file exports remain local, and opening installed Word/Excel requests an allowlisted Android app after review. External apps may have their own network usage. No open-ended generative chatbot is included. Android permission and language/model behavior must be verified on a device. Debug-signed APK is for personal testing, not a production update baseline.

## Kaanchi AI Local Models v2.1.0

This separate Android test APK embeds quantized Whisper tiny for Nepali/English speech recognition and Piper Nepali (18 local speakers) for speech output. It does not depend on Android offline language packs or cloud providers. Recording is explicitly triggered, short and not persisted. First model load may be slow; review recognized commands before executing. Model downloads are SHA-256 pinned and the exact models are exercised with a local Nepali audio smoke test in CI, no Internet permission or runtime download in the APK. The larger installation needs additional storage and RAM. See MODEL_NOTICES.md. It is not an exact clone of Kaanchi's ElevenLabs voice or a general-purpose chatbot.
