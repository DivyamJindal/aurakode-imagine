# Aura Imager

A smart image extraction and deduplication tool for dropshipping and e-commerce. Extract unique, high-resolution images from multiple product pages with automatic duplicate removal.

## Features

- **Multi-URL Processing**: Add up to 10 product URLs at once
- **Smart Extraction**: Extracts all images including lazy-loaded content
- **Perceptual Deduplication**: Removes similar/duplicate images using perceptual hashing
- **Highest Resolution**: Keeps only the highest resolution version of similar images
- **Bulk Download**: Download all unique images as a ZIP file
- **Cost-Effective**: Uses Browserbase for reliable browser automation

## Architecture

- **Frontend**: Next.js 15 with React 19, TypeScript, Tailwind CSS 4, Framer Motion
- **Backend**: Express.js with Puppeteer Core + Browserbase, Sharp for image processing

## Prerequisites

- Node.js 18+
- Browserbase account (get API key from [browserbase.com](https://browserbase.com))

## Setup

### 1. Backend Setup

```bash
cd backend
npm install

# Create .env file
cp .env.example .env
# Edit .env with your Browserbase credentials
```

### 2. Frontend Setup

```bash
cd frontend
npm install
```

### 3. Configure Environment

Edit `backend/.env`:
```
BROWSERBASE_API_KEY=your_api_key_here
BROWSERBASE_PROJECT_ID=your_project_id_here
```

## Running the Application

### Start Backend (Terminal 1)
```bash
cd backend
npm start
# Server runs on http://localhost:4000
```

### Start Frontend (Terminal 2)
```bash
cd frontend
npm run dev
# App runs on http://localhost:3000
```

## Usage

1. Open http://localhost:3000 in your browser
2. Add product URLs (up to 10)
3. Click "Process URLs"
4. Wait for extraction and deduplication
5. Review unique images
6. Select images and download as ZIP

## API Endpoints

### Backend

- `GET /` - Health check
- `POST /api/extract` - Extract and deduplicate images from URLs
  - Body: `{ urls: string[], options?: { similarityThreshold, minWidth, minHeight } }`
- `POST /api/download` - Download images as ZIP
  - Body: `{ images: ImageObject[], projectName?: string }`

## How Deduplication Works

1. **Image Extraction**: Uses Browserbase to render pages and extract all images
2. **Perceptual Hashing**: Generates pHash and dHash for each image
3. **Similarity Comparison**: Compares hashes using Hamming distance
4. **Resolution Selection**: Keeps highest resolution from similar groups
5. **Result**: Only unique, high-quality images remain

## Configuration Options

| Option | Default | Description |
|--------|---------|-------------|
| `similarityThreshold` | 10 | Hamming distance threshold (0-64, lower = stricter) |
| `minWidth` | 100 | Minimum image width in pixels |
| `minHeight` | 100 | Minimum image height in pixels |
| `maxImagesPerUrl` | 100 | Maximum images to extract per URL |

## Tech Stack

- **Frontend**: Next.js 15, React 19, TypeScript, Tailwind CSS 4, Framer Motion, Lucide Icons
- **Backend**: Express.js, Puppeteer Core, Sharp, Archiver
- **Browser Automation**: Browserbase (cloud browser service)

## License

MIT
