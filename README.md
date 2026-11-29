# LoadPleng

A Windows desktop app for downloading audio from YouTube with yt-dlp and FFmpeg. Use it only for content you own or are authorized to download.

## Features

- Desktop interface built with React, TypeScript, and Tauri
- Thai and English interface, accent color setting, and Prompt Thai font
- Bundled yt-dlp and FFmpeg executables
- MP3 audio downloads and download-folder actions

## Build on Windows

Prerequisites: Node.js, Rust, and the Visual Studio C++ build tools with the Windows SDK.

This repository stores the bundled media tools with Git LFS. Install Git LFS before cloning so the real binaries are fetched:

```powershell
git lfs install
git clone https://github.com/<owner>/LoadPleng.git
cd LoadPleng
npm install
npm run tauri dev
```

To create a Windows installer:

```powershell
npm run tauri build
```

The installer is written under `src-tauri/target/release/bundle/`.

## Third-party notices

The bundled yt-dlp standalone executable and FFmpeg build have GPL terms. See [THIRD_PARTY_NOTICES.txt](src-tauri/resources/THIRD_PARTY_NOTICES.txt) for versions, upstream projects, and license references. Check the applicable license terms and source availability before redistributing builds.
