# BGMI Esports Tactical & VOD Analysis Studio (2D + 3D)

A browser-based tactical planning and VOD review app for **BGMI esports coaches, analysts, and IGLs**. Plan drops, simulate safe zones (Circles 1–9), annotate strategies on **2D tactical maps** and **3D interactive terrain**, and keep every circle, drawing, flight path, and player marker aligned from a single normalized `(u, v)` coordinate store.

## Features

- **5 Official High-Res Maps (`4K` base + native `8K` deep-zoom tiles):**
  - **Erangel** (`8×8 km`), **Miramar** (`8×8 km`), **Sanhok** (`4×4 km`), **Vikendi** (`6×6 km` grid using Vikendi Reborn map scan), and **Rondo** (`8×8 km`).
  - Streams native `2048×2048` tiles from official `8192×8192` scans when zooming past `155%` (`8K HD` badge).
  - Includes a **Custom Map / Heightmap Loader** (IndexedDB-backed) to upload your own map PNGs and grayscale heightmaps.
- **3D Interactive Terrain (`Three.js` / `React Three Fiber`):**
  - True `1:1` physical elevation scaling (`1.0× REAL` default, adjustable `0.5×`–`3.5×`).
  - Calibrated official heightmaps & tangent-space normal maps (`Erangel`, `Miramar`, `Sanhok`), plus scan-aligned heightmaps/normal maps (`Vikendi Reborn`, `Rondo`).
  - Atmospheric sky dome, daylight hemisphere lighting, translucent ocean surface, glowing Blue Zone cylinder, terrain-conformed safe zone rings, draped grid, and **Orbit / Draw on Terrain** modes.
  - Supports **2D**, **3D**, and **Split View** side-by-side.
- **BGIS Esports Safe Zone System (Circles 1–9):**
  - Single streamlined BGIS/SUPER esports zone meta (Section `15.2.1` wait/move timings, tight `C2 = 2110m` compression on `8×8 km` maps, and fixed per-phase diameters).
  - **Custom Scrim Deployment & Circle Locks:** Pin/fix any circle (`C1`–`C9`), click to deploy & fix a circle directly on 2D/3D, or enter exact `Center X (m)` / `Center Y (m)`. Fixed circles stay locked when running **Random**, **Center**, **Hard Shift**, or **Shift Next Only**.
  - Animated Play/Pause shrink simulation (`1×` / `2×` / `4×`), water-avoidance bias, and **Free Placement** override.
- **Tactical Tools & QuickShape:**
  - Freehand Pen with **iPad-style `450ms` Hold-to-Shape** (`Line`, `Arrow`, `Circle`, `Ellipse`, `Triangle`, `Rectangle`/`Square`, `Polygon`) + live drag-to-resize/rotate before release.
  - Highlighter, Arrow, Text Callout, Object & Stroke-Segment Eraser, Plane Path with `1000m`/`1500m` drop corridors, Multi-Waypoint Rotation Ruler (Foot/UAZ/Dacia/Buggy travel times), and 6 tactical icon stamps.
- **16 Teams (Max 4 Players Each) + Vehicle Spawns:**
  - Drag-and-drop or click-place any team slot onto the **2D or 3D map**. Automatically assigns `P1` → `P2` → `P3` → `P4` (capped at 4 players per team; deleting a player reuses their number).
  - Toggleable **Vehicle Spawns** layer (`Guaranteed Garages`, `Road Spawns`, `Shoreline Boats`) in the Layers panel.
- **Persistence & Export:**
  - 50-step Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), `localStorage` auto-save, `.json` board Save/Load, and clean `2×` `.png` export (HUD hidden).

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `V` | Select / Transform |
| `H` / hold `Space` | Pan map |
| `P` | Pen (Hold `450ms` for QuickShape) |
| `A` / `T` | Arrow / Text Callout |
| `E` | Eraser (Object / Stroke Segment) |
| `M` | Distance & Rotation Ruler |
| `1`–`9` | Jump to Circle 1–9 |
| `Tab` | Toggle 2D / 3D View |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Delete` / `Backspace` | Delete selected object |
| `Esc` | Cancel zone deployment / deselect |

## Local Development

```bash
npm install
npm run dev
```

*(On Windows PowerShell if `npm.ps1` is blocked by execution policy, use `npm.cmd install` and `npm.cmd run dev`.)*

Open **http://localhost:5173/** in your browser.

### Build & Typecheck

```bash
npm run typecheck
npm run build
npm run preview
```

## Free Deployment

This is a static Vite app (`dist/` ~80 MB total, largest single file ~5.4 MB):

- **Cloudflare Pages** *(recommended — unlimited bandwidth)*: Connect repo with Build command `npm run build`, Output directory `dist` (uses `public/_headers` for immutable map tile caching).
- **Vercel**: Import repo — uses `vercel.json` automatically.
- **Netlify**: Connect repo with Build command `npm run build`, Publish directory `dist` (or drag-and-drop `dist/` to Netlify Drop).

## Asset Attribution

- Official clean `No_Text` high-resolution map scans sourced from [`pubg/api-assets`](https://github.com/pubg/api-assets).
- Official extracted grayscale heightmaps and normal maps for Erangel, Miramar, and Sanhok sourced from [`cgcostume/pubg-maps`](https://github.com/cgcostume/pubg-maps).
- Vehicle spawn road/coast points are derived from the official `4K` scans alongside curated esports garage locations.
- Map imagery and trademarks belong to KRAFTON, Inc. This is an independent community tactical/VOD analysis tool.
