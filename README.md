<div align="center">

# 🎧 LoadPleng (โหลดเพลง)

### Your soundtrack, one click away.

A clean Windows desktop app for saving audio from YouTube as MP3.

[![Download LoadPleng](https://img.shields.io/badge/Download-Windows%20x64-7C5CFC?style=for-the-badge&logo=windows11&logoColor=white)](https://github.com/Matoom-op/LoadPleng/releases/download/v0.1.0/LoadPleng_0.1.0_x64-setup.exe)
[![Latest Release](https://img.shields.io/github/v/release/Matoom-op/LoadPleng?style=for-the-badge&color=242938&label=LATEST)](https://github.com/Matoom-op/LoadPleng/releases/latest)
[![Third-party notices](https://img.shields.io/badge/THIRD--PARTY-NOTICES-242938?style=for-the-badge)](src-tauri/resources/THIRD_PARTY_NOTICES.txt)

**[Download Setup](https://github.com/Matoom-op/LoadPleng/releases/download/v0.1.0/LoadPleng_0.1.0_x64-setup.exe)** · [All releases](https://github.com/Matoom-op/LoadPleng/releases) · [ภาษาไทย](#ภาษาไทย)

</div>

---

## 👀 Preview

<div align="center">

![LoadPleng interface preview](docs/images/image.png)

*Design preview of the LoadPleng interface.*

</div>

## ✨ What is LoadPleng?

LoadPleng makes it simple to download audio from videos you own or are authorized to save. Paste a link, choose your download, and find the finished track in your folder.

### Built for a smooth experience

- 🎵 Save audio as MP3
- 🌏 Thai and English interface
- 🎨 Choose an accent color
- 🔤 Thai text styled with the Prompt font
- 📁 Open the download folder and locate your file
- 📦 yt-dlp and FFmpeg are bundled—no separate setup needed
- 🖥️ Native Windows app powered by Tauri

## 🚀 Install

1. Click the **Download for Windows** button above.
2. Run `LoadPleng_0.1.0_x64-setup.exe`.
3. Open LoadPleng, paste a video link, and download.

> LoadPleng is currently provided as a Windows x64 installer.

## 🧑‍💻 Build from source

### Requirements

- Node.js and npm
- Rust toolchain
- Visual Studio C++ Build Tools and Windows SDK
- Git LFS

The bundled media tools are stored with Git LFS. Install Git LFS before cloning to retrieve the binaries.

```powershell
git lfs install
git clone https://github.com/Matoom-op/LoadPleng.git
cd LoadPleng
npm install
npm run tauri dev
```

Create a Windows installer:

```powershell
npm run tauri build
```

The installer will be created under `src-tauri/target/release/bundle/`.

## ภาษาไทย

**LoadPleng** เป็นโปรแกรมบน Windows สำหรับดาวน์โหลดเสียงจากวิดีโอ YouTube ที่คุณเป็นเจ้าของหรือได้รับอนุญาตให้ดาวน์โหลด รองรับการบันทึกเป็น MP3 พร้อมหน้าตาภาษาไทยและอังกฤษ

- เปลี่ยนสีธีมได้
- ใช้ฟอนต์ Prompt สำหรับข้อความภาษาไทย
- เปิดโฟลเดอร์และเลือกไฟล์ที่ดาวน์โหลดได้
- รวม yt-dlp และ FFmpeg ไว้ในโปรแกรมแล้ว ไม่ต้องติดตั้งแยก

กดปุ่ม **Download for Windows** ด้านบนเพื่อดาวน์โหลด Setup

## ⚖️ Third-party notices

LoadPleng bundles yt-dlp and an FFmpeg build. Their license terms and source references are listed in [THIRD_PARTY_NOTICES.txt](src-tauri/resources/THIRD_PARTY_NOTICES.txt). Review the applicable terms before redistributing the bundled tools.

## 📜 Responsible use

Only download audio you own or are authorized to download. Respect copyright and the terms of the services you use.

<div align="center">

Made with 🎶 for music lovers

</div>
