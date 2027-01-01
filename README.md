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
