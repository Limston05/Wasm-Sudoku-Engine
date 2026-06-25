#  Wasm-Accelerated Sudoku Engine

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![WebAssembly](https://img.shields.io/badge/WebAssembly-654FF0?style=for-the-badge&logo=webassembly&logoColor=white)
![C++](https://img.shields.io/badge/C++-00599C?style=for-the-badge&logo=c%2B%2B&logoColor=white)
![Tesseract.js](https://img.shields.io/badge/Tesseract.js-000000?style=for-the-badge&logo=tesseract&logoColor=white)

A high-performance, browser-based Sudoku solver and scanner. This project bridges low-level C++ constraint-satisfaction algorithms with a modern React interface, utilizing a custom-built, pure-JavaScript Computer Vision pipeline for robust image parsing without heavy external dependencies.

**[Live Production Build](https://wasm-sudoku-engine.vercel.app/)**

##  System Architecture & Tech Stack

- **Core Algorithm Engine:** Written in **C++** using an object-oriented backtracking approach for optimal state-space searching.
- **Compilation:** Cross-compiled to **WebAssembly (Wasm)** via Emscripten, executing natively in the browser to bypass JavaScript's single-threaded performance bottlenecks (achieving <3ms solve times).
- **Computer Vision Pipeline:** A custom, pure-JavaScript image pre-processing engine utilizing the **HTML5 Canvas API**. It dynamically neutralizes lighting noise and isolates glyphs before passing them to **Tesseract.js** for OCR classification.
- **Frontend:** **React (Vite)** with a responsive CSS Flexbox/Grid layout, featuring asynchronous state management for solving animations.

##  Engineering Highlights & Technical Trade-offs

### 1. The Payload vs. Accuracy Trade-off (Pure JS CV Pipeline)
Standard OCR fails on raw Sudoku screenshots due to grid interference and varying grey-scale backgrounds. Integrating OpenCV for thresholding would require an unacceptable 8MB client-side payload. 
**Solution:** Engineered a custom CV pipeline in pure JavaScript. Implemented **Otsu's Method** from scratch to dynamically calculate pixel-variance thresholds, perfectly binarizing shaded cells. Built a pixel-density pre-check to skip empty cells, saving compute time and keeping the application lightweight.

### 2. Determinism over Inference (The Slicing Algorithm)
Tesseract's internal page segmentation (`PSM.SINGLE_BLOCK`) fundamentally fails at parsing sparse grids, causing severe bounding-box math errors.
**Solution:** Shifted layout responsibility from probabilistic OCR to deterministic math. The pipeline mathematically slices the canvas into 81 distinct bounding boxes, shaves the borders to destroy grid lines, upscales the glyph, and runs isolated OCR passes on the perfectly centered digits.

### 3. Asynchronous Fallback Architecture
The underlying OCR LSTM model has a documented blind spot: strict character whitelists (`123456789`) cause the engine to silently drop ambiguous shapes (like 4 or 9) instead of falling back to a second guess.
**Solution:** Designed an asynchronous retry loop. If a cell returns empty, the engine automatically falls back through less-constrained Page Segmentation Modes (`SINGLE_CHAR`, `SINGLE_WORD`), drops the whitelist entirely, and applies strict Regex validation—compounding cheap attempts into near 100% reliability.

##  Local Development Setup

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/YourUsername/wasm-sudoku-engine.git](https://github.com/YourUsername/wasm-sudoku-engine.git)
   cd wasm-sudoku-engine/sudoku-engine
