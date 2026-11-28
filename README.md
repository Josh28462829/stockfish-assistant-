# Stockfish Assistant

A mobile-friendly chess analysis PWA with on-device screenshot recognition, an interactive board, and local Stockfish analysis.

## What is included

- Cream / pastel interface with eight colour themes and custom accent colour.
- Interactive chessboard: select a piece, then its destination; promotions default to queen.
- Undo, reset, board flip, move history and FEN import.
- Screenshot recognition using Fenshot + ONNX Runtime Web.
- Local Stockfish WebAssembly engine (single-threaded build for iPhone Safari compatibility).
- MultiPV candidate lines, depth selection and stop control.
- PWA manifest and service worker.
- Netlify build configuration.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Build for Netlify

```bash
npm install
npm run build
```

The build script copies the Stockfish engine, Fenshot model and ONNX Runtime WebAssembly assets into `public/`. Vite outputs the deployable site to `dist/`.

Netlify settings:
- Build command: `npm run build`
- Publish directory: `dist`

The included `netlify.toml` already supplies these settings.

## Deploy using Netlify

1. Extract the project ZIP.
2. Upload the project folder to a Git repository (recommended), or run the build locally and deploy the `dist` folder using Netlify manual deploy.
3. For Git-based deployment, import the repository in Netlify. Netlify runs `npm run build` and publishes `dist`.
4. Open the resulting HTTPS URL in Safari on iPhone.
5. Use Share → Add to Home Screen.

**Important:** Netlify's manual drag-and-drop deploy expects the built output folder (`dist`), not the unbuilt source folder. If using drag-and-drop, run `npm install` and `npm run build` first on a computer. Git-based deployment is easier because Netlify builds it for you.

## Screenshot recognition notes

Fenshot supports 2D, roughly axis-aligned chessboard screenshots. It may not reliably recognise 3D perspective boards, cropped boards, unusual piece sets or low-resolution images. The app rejects results flagged as unreliable. Always inspect the reconstructed position before analysis.

The scanner can identify piece placement and orientation, but a screenshot does not reliably encode all game-state metadata. The app asks you to choose the side to move and defaults castling/en-passant rights to none. For an exact game state, use FEN import.

## Engine notes

Stockfish runs on the device in a Web Worker. The first engine use downloads the engine assets; analysis can use CPU and battery and may warm the phone. The single-threaded lite build is selected for broad browser compatibility and smaller download size. Deeper analysis takes longer.

The "close alternative" label means an engine candidate is within the configured evaluation window; it does **not** prove the move is a sound sacrifice or a strategically brave move. Treat engine lines as analysis, not a guarantee.

## Privacy

Screenshot recognition and engine analysis are designed to run in the browser. The app does not include an application server or upload endpoint. The initial install and model/engine downloads require internet access. The Google Fonts stylesheet is an optional third-party font request; if you want no third-party font request, remove the `@import` line from `src/style.css`.

## Known limitations in this first build

- No OCR for side-to-move, castling rights, move number or en-passant state; confirm these manually or use FEN.
- Promotion currently defaults to queen; a promotion picker is a follow-up improvement.
- The move explorer is a single live line with undo, rather than a saved branching variation tree.
- Candidate move display currently shows UCI principal variations. It is not yet a natural-language chess coach.
- "Risky move" / sacrifice judgement is deliberately conservative: engine alternatives are compared, but a proper tactical sacrifice classifier and explanation layer are not included yet.
- Please test on your specific iPhone and chess screenshot sources before relying on it.

## Licences

See `LICENSES.md`. Stockfish.js is GPL-3.0; commercial distribution requires careful GPL compliance, including the corresponding source and notices.