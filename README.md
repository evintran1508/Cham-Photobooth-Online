# CHẠM — Photobooth Online

CHẠM is a browser-based photobooth web application for solo sessions, live WebRTC video calls with friends, and asynchronous two-person photo strips via shareable links. Customize your strip with multiple layouts, solid or themed frame overlays, film-inspired G'MIC color presets, pose guides, and print-style photo reveal animations.

Live Demo: https://cham-photobooth-online.vercel.app

## Features

- **Capture Modes**
  - **Solo**: Local camera capture with automatic sequence or manual per-cell shutter, optional 3s / 5s / 10s countdown, front/rear camera toggle, and cell retakes.
  - **Live**: WebRTC video and audio with synchronized shooting, invitations by room code, link or QR, shared turn and editor permissions, and collaborative draft syncing.
  - **Relay**: Asynchronous two-person strips where the first participant shoots selected cells and shares a 7-day invitation by link or QR so a friend can complete the remaining cells.
- **Layouts & Frames**
  - **9 Strip Layouts**: `1x4`, `1x3`, `1p3`, `2x1`, `1p2`, `2p4`, `2x2`, `2x3`, and `3x3`.
  - **11 Solid Color Frames**: Customizable bottom captions, automatic date stamp, and randomized decorative elements.
  - **25 Special Theme Overlays**: Custom illustrated overlays aligned to layout geometry (`1x4`, `1x3`, `2x2`, `2x3`).
- **Color Filters**
  - 7 curated presets powered by CSS filters and G'MIC Color Presets HaldCLUT LUTs: `Original`, `Black & White`, `Film 35mm`, `Kodak Portra 400`, `Fuji Classic Chrome`, `Polaroid PX-70`, and `Soft Warming`.
- **Pose Guides**
  - Built-in solo and couple pose references available across all modes, plus custom reference image upload.
- **Export & Local Gallery**
  - Interactive Konva strip editor with drag-and-drop photo swapping between cells.
  - Animated dispenser reveal modal with shutter, room, and printing sound effects.
  - Download, copy, or share the finished photobooth strip. Download individual photos from the album.
  - IndexedDB-backed local gallery (`/history`) with zoomed photo inspection and configurable auto-save or manual save modes.
- **Responsive Design**
  - Adaptive layouts tailored for mobile, tablet, and desktop viewports.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS 4, Konva (`react-konva`), Framer Motion, Zustand, React Router, Lucide Icons
- **Backend & Realtime**: Node.js HTTP server, Socket.IO, WebRTC (STUN/TURN)
- **Tooling & Testing**: Oxlint, Node.js test runner (`node --test`)

## Getting Started

Node.js 22.18 or newer is required, because the tests import `.ts` files directly.

```bash
git clone https://github.com/evintran1508/Cham-Photobooth-Online.git
cd Cham-Photobooth-Online
npm install
npm run dev
```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Node dev server alongside Vite |
| `npm run dev:client` | Start the Vite client dev server only |
| `npm run dev:server` | Run the Node server with `--watch` |
| `npm run start` | Start the production Node server |
| `npm run build` | Type-check (`tsc -b`) and build with Vite |
| `npm run lint` | Run Oxlint across the repository |
| `npm run preview` | Preview the built production bundle |
| `npm test` | Run unit and integration tests (`node --test tests/*.test.mjs`) |

## Environment Variables

All core Solo features work without extra configuration. To enable TURN relay fallback for WebRTC calls across strict NATs or external S3-compatible storage for Relay sessions, configure the following optional variables:

- **Server**: `PORT`
- **WebRTC TURN**: `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN`, `METERED_TURN_DOMAIN`, `METERED_TURN_API_KEY`, `ICE_SERVERS_JSON`
- **Relay S3 Storage**: `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL`, `UPLOAD_SIGNING_SECRET`

## Project Structure

- `src/pages/` — Route views (`Home`, `Setup`, `Booth`, `LiveBooth`, `Editor`, `History`, `Share`, `Join`)
- `src/features/` — Feature modules (`camera`, `export-reveal`, `frames-filters`, `live-webrtc`, `meme-pose`, `wysiwyg-booth`)
- `src/lib/` — Frame definitions, layouts, HaldCLUT filter pipeline, IndexedDB history, sound effects, and strip PNG renderer
- `server/` — Node server, Socket.IO signaling, Relay session store, and storage adapter
- `api/` — Vercel serverless entrypoints
- `public/` — Static frame overlays, HaldCLUT PNGs, pose images, sounds, and branding assets
- `tests/` — Automated tests for LUT parsing, Relay API, Live WebRTC signaling, pose plans, and local history

## Author

Designed and built by **Evin Tran**

- Facebook: https://www.facebook.com/tran.hung.687701/
- Instagram: https://www.instagram.com/_hng.evn/
