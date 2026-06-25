#  Wasm-Accelerated Sudoku Engine

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![WebAssembly](https://img.shields.io/badge/WebAssembly-654FF0?style=for-the-badge&logo=webassembly&logoColor=white)
![C++](https://img.shields.io/badge/C++-00599C?style=for-the-badge&logo=c%2B%2B&logoColor=white)
![Tesseract.js](https://img.shields.io/badge/Tesseract.js-000000?style=for-the-badge&logo=tesseract&logoColor=white)

A high-performance, browser-based Sudoku solver and scanner. This project bridges a low-level C++ constraint-satisfaction algorithm with a modern React interface, utilizing a custom-built, pure-JavaScript Computer Vision pipeline for robust image parsing.

**[ Play the Live Production Build](https://wasm-sudoku-engine.vercel.app/)**

##  Tech Stack & Architecture
- **Core Engine:** C++ object-oriented backtracking algorithm.
- **Compilation:** WebAssembly (Wasm) via Emscripten for sub-3ms native execution in the browser.
- **Frontend:** React (Vite) with responsive CSS Grid/Flexbox layouts.
- **Computer Vision:** HTML5 Canvas API & Tesseract.js.

##  Engineering Highlights
- **Zero-Dependency CV Pipeline:** Implemented Otsu's binarization method from scratch using the Canvas API to dynamically neutralize lighting noise, explicitly avoiding an 8MB OpenCV payload.
- **Deterministic Slicing over Inference:** Bypassed Tesseract's unreliable page segmentation by mathematically slicing the canvas into 81 distinct bounding boxes, running isolated OCR passes on perfectly centered glyphs.
- **Asynchronous Fallback Architecture:** Architected a multi-pass OCR retry loop to overcome Tesseract's LSTM whitelist limitations, compounding cheap segmentation attempts to achieve near 100% extraction accuracy on ambiguous digits.
- **Compute Optimization:** Built heuristic pixel-density pre-checks to instantly bypass empty cells, drastically reducing unnecessary compute cycles.

## 💻 Local Setup

```bash
# Clone the repository
git clone [https://github.com/YourUsername/wasm-sudoku-engine.git](https://github.com/YourUsername/wasm-sudoku-engine.git)
cd wasm-sudoku-engine/sudoku-engine

# Install & Run
npm install
npm run dev
