# Soul Speak

A listening room for Soul Speak. It plays a local library on this computer and can connect to Spotify through Spotify’s own API. The look comes from the night path on *All Systems Flow*: deep navy, sodium amber, and a white geometric mark.

## Develop on macOS

You do not need Windows, a virtual machine, or a second operating system.

```bash
npm install
npm run dev
```

`npm run check` generates a short test tone and checks file inspection, playback decisions, ASIO fallback rules, and the Core Audio device report.

## Windows installer

Push this repository to GitHub. The workflow in `.github/workflows/windows.yml` runs on a Windows runner, builds an unsigned x64 NSIS installer, and uploads it as an Actions artifact named `SoulSpeak-Windows-x64`.

Download it from the Actions run. Windows SmartScreen will warn because the installer is not code-signed.

The Windows job does not compile an ASIO or WASAPI addon. Those native pieces are intentionally absent so `npm install` on a Mac stays ordinary.

## Audio backends

Playback today goes through Chromium’s shared output.

- On macOS that is Core Audio shared mode.
- On Windows that is WASAPI Shared.
- WASAPI Exclusive and ASIO are selectable, then fall back to WASAPI Shared because no stream host is linked.
- ASIO drivers are detected from the Windows registry. The Steinberg ASIO SDK is not in this repo. A proprietary build needs Steinberg’s royalty-free license before an ASIO-enabled installer is shared. The GPLv3 SDK would require the whole app to be GPLv3.
- Bit-perfect playback is not claimed. Nominal device rates are labels from the operating system, not a measurement of this app’s stream.

### Yamaha Steinberg UR22

The likely interface is a UR22, possibly the original model. The revision is not confirmed, and the player does not require one.

The original manual publishes 24-bit conversion and these sample rates: 44.1, 48, 88.2, 96, 176.4, and 192 kHz. Its Windows driver is Yamaha Steinberg USB Driver, and the ASIO name is Yamaha Steinberg USB ASIO. Buffer size is set in that control panel. At 44.1/48 kHz the manual lists 64–2048 samples; the range gets larger at higher rates. Soul Speak does not read or change the buffer.

The current UR22 driver download lists Yamaha Steinberg USB Driver 3.1.7 for 64-bit Windows 10 and 11. If that driver is missing, playback stays on WASAPI Shared. The original manual says Windows needs the driver before the interface can be used.

On this Mac, a connected UR22 would show up through Core Audio. ASIO is not loaded here.

## Spotify

Spotify is optional. The library on this computer plays with no Client ID, no sign-in, no Premium account, and no network.

The listener clicks **Connect Spotify**, signs in on Spotify’s own browser page, approves access, and returns. Soul Speak never asks for a Spotify password. Sign-in is Authorization Code with PKCE. Tokens are stored with Electron `safeStorage` when the operating system allows it.

A Client ID cannot be created from inside the app. The person preparing the gift does this once:

1. Create an app at the Spotify developer dashboard. For a new Development Mode app, the owner account needs Spotify Premium, and the listener’s account has to be on that app’s user allowlist.
2. Add the redirect URI `http://127.0.0.1:47831/callback`.
3. Save the Client ID without rebuilding. Either put `{ "clientId": "..." }` in `build/spotify/spotify-client.json` before packaging, set `SOULSPEAK_SPOTIFY_CLIENT_ID`, or paste it into the folded setup note on the Spotify page. A saved ID in the app’s user data overrides the packaged file.

Playback control uses Spotify Connect. The listener needs Premium to start, pause, skip, and seek Spotify playback. `GET /artists/{id}/top-tracks` is not available to new Development Mode apps, so track lists come from search. Playlist listing uses `GET /me/playlists`. Album lists use `GET /artists/{id}/albums`.

## Local files

Import FLAC, WAV, MP3, ALAC, AIFF, and M4A by dropping them on the window or using File → Import Music. The library remembers the original locations and does not copy the audio. ALAC, AIFF, and high-bit PCM are decoded with the bundled FFmpeg to 16-bit PCM so the player can open them. The signal panel still describes the original file.

## Scripts

- `npm run dev` opens the app on this Mac.
- `npm run check` runs the audio checks.
- `npm run dist:win` is what GitHub Actions runs to make the `.exe`.
- `npm run dist:mac` builds a macOS disk image on this machine.
