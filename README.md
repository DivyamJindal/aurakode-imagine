<div align="center">

# 🚀 Aurakode Imagine

### Extract, Process & Download Images from Any Website

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey.svg)]()
[![Made with Electron](https://img.shields.io/badge/Made%20with-Electron-47848F.svg)](https://www.electronjs.org/)

<img src="public/icon.png" alt="Aurakode Imagine Logo" width="120" />

**A powerful desktop app for dropshippers, designers, and marketers to bulk extract and process product images.**

[Download](#-download) • [Features](#-features) • [Installation](#-installation) • [Usage](#-usage)

</div>

---

## ✨ Features

### 🖼️ **Image Extraction**
- Extract all images from any website URL
- Smart deduplication using perceptual hashing
- Filters out icons, buttons, and low-quality images
- Supports lazy-loaded and dynamically rendered images

### 🛠️ **Built-in Image Tools**
| Tool | Description |
|------|-------------|
| **Resize** | Batch resize to Amazon, Shopify, eBay, Etsy presets |
| **White Background** | Add clean white backgrounds to product images |
| **Enhance** | Sharpen, boost contrast, and improve image quality |
| **Auto Crop** | Remove whitespace around products |
| **Remove Background** | Remove light/white backgrounds |

### 💾 **Download & Export**
- Download individual images or bulk ZIP
- Copy image URLs to clipboard
- Organized file naming

### 📊 **History & Database**
- SQLite database stores extraction history
- Quick access to previous extractions
- Track downloaded images

---

## 📥 Download

### Latest Release

| Platform | Download |
|----------|----------|
| **macOS** | [Download .dmg](https://github.com/DivyamJindal/aurakode-imagine/releases/latest) |
| **Windows** | [Download .exe](https://github.com/DivyamJindal/aurakode-imagine/releases/latest) |
| **Linux** | [Download .AppImage](https://github.com/DivyamJindal/aurakode-imagine/releases/latest) |

> **Note:** First-time users on macOS may need to right-click → Open to bypass Gatekeeper.

---

## 🏗️ Installation (For Developers)

### Prerequisites
- [Node.js](https://nodejs.org/) v18 or higher
- npm or yarn

### Setup

```bash
# Clone the repository
git clone https://github.com/DivyamJindal/aurakode-imagine.git
cd aurakode-imagine

# Install frontend dependencies
npm install

# Install backend dependencies
cd backend && npm install && cd ..

# Run in development mode
npm run dev          # Start frontend
cd backend && node index.js  # Start backend (separate terminal)

# Or run with Electron
npm run electron:dev
```

### Build for Distribution

```bash
# Build the app
npm run electron:build

# Output will be in the /release folder
```

---

## 📁 Project Structure

```
aurakode-imagine/
├── 📂 src/                    # Frontend React app
│   ├── components/            # UI components
│   │   ├── InputScreen.tsx    # URL input screen
│   │   ├── ResultsScreen.tsx  # Image gallery & tools
│   │   └── ui/                # Reusable components
│   ├── hooks/                 # Custom React hooks
│   └── lib/                   # Utilities
├── 📂 backend/                # Express.js backend
│   ├── services/
│   │   ├── imageExtractor.js  # Puppeteer image scraping
│   │   ├── imageProcessor.js  # Sharp image processing
│   │   ├── imageDeduplicator.js # Perceptual hashing
│   │   ├── database.js        # SQLite history
│   │   └── zipper.js          # ZIP creation
│   └── index.js               # API server
├── 📂 electron/               # Electron main process
│   ├── main.js                # App entry point
│   └── preload.js             # Context bridge
└── 📂 public/                 # Static assets & icons
```

---

## 🎨 Tech Stack

| Category | Technology |
|----------|------------|
| **Frontend** | React, TypeScript, Tailwind CSS, Framer Motion |
| **Backend** | Node.js, Express, Puppeteer, Sharp |
| **Desktop** | Electron |
| **Database** | SQLite (better-sqlite3) |
| **Build** | Vite, electron-builder |

---

## 🚀 Usage

1. **Paste a URL** - Enter any website URL (e.g., product page, gallery)
2. **Extract** - Click "Start Extraction" to scan for images
3. **Select** - Choose images you want to keep
4. **Process** - Use built-in tools to resize, enhance, or clean backgrounds
5. **Download** - Get your images as a ZIP file

---

## 🤝 Contributing

Contributions are welcome! Feel free to:
- Report bugs
- Suggest features
- Submit pull requests

---

## 📄 License

MIT License - feel free to use this for personal or commercial projects.

---

<div align="center">

**Built with ❤️ by [Aurakode](https://github.com/DivyamJindal)**

</div>
