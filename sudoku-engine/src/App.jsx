import { useState, useEffect, useRef } from 'react'
import Tesseract from 'tesseract.js'
import './App.css'

function App() {
  const [board, setBoard] = useState(
    Array(9).fill().map(() => Array(9).fill(0))
  );

  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(null); 
  const fileInputRef = useRef(null);
  const [wasmModule, setWasmModule] = useState(null);
  const [isSolving, setIsSolving] = useState(false);

  // Splash loader
  const [splashVisible, setSplashVisible] = useState(true);
  const [splashLeaving, setSplashLeaving] = useState(false);

  useEffect(() => {
    const leaveTimer = setTimeout(() => setSplashLeaving(true), 2900);
    const removeTimer = setTimeout(() => setSplashVisible(false), 3250);
    return () => {
      clearTimeout(leaveTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  // Persistent Tesseract worker
  const ocrWorkerRef = useRef(null);

  useEffect(() => {
    const script = document.createElement('script');
    script.src = '/solver.js';
    script.onload = () => {
      if (window.createModule) {
        window.createModule().then((Module) => {
          setWasmModule(Module);
          console.log("Wasm Engine Loaded & Ready!");
        });
      }
    };
    document.body.appendChild(script);

    return () => {
      if (ocrWorkerRef.current) {
        ocrWorkerRef.current.terminate();
        ocrWorkerRef.current = null;
      }
    };
  }, []);

  const getOcrWorker = async () => {
    if (!ocrWorkerRef.current) {
      const worker = await Tesseract.createWorker('eng');
      await worker.setParameters({
        tessedit_char_whitelist: '123456789',
        classify_bln_numeric_mode: '1',
      });
      ocrWorkerRef.current = worker;
    }
    return ocrWorkerRef.current;
  };

  const OCR_ATTEMPTS = [
    { tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK, tessedit_char_whitelist: '123456789' },
    { tessedit_pageseg_mode: Tesseract.PSM.SINGLE_CHAR, tessedit_char_whitelist: '123456789' },
    { tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK, tessedit_char_whitelist: '' },
    { tessedit_pageseg_mode: Tesseract.PSM.SINGLE_CHAR, tessedit_char_whitelist: '' },
    { tessedit_pageseg_mode: Tesseract.PSM.SINGLE_WORD, tessedit_char_whitelist: '' },
  ];

  const recognizeDigit = async (worker, imageURL) => {
    for (const params of OCR_ATTEMPTS) {
      await worker.setParameters(params);
      const { data } = await worker.recognize(imageURL);
      const match = (data.text || '').match(/[1-9]/);
      if (match) return match[0];
    }
    return null;
  };

  const handleCellChange = (row, col, value) => {
    if (value !== '' && !/^[1-9]$/.test(value)) return;
    const newBoard = board.map(r => [...r]);
    newBoard[row][col] = value === '' ? 0 : parseInt(value, 10);
    setBoard(newBoard);
  };

  const computeOtsuThreshold = (grayValues) => {
    const histogram = new Array(256).fill(0);
    for (let i = 0; i < grayValues.length; i++) {
      histogram[grayValues[i]]++;
    }
    const total = grayValues.length;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * histogram[t];

    let sumB = 0, wB = 0, maxVariance = 0, threshold = 160;
    for (let t = 0; t < 256; t++) {
      wB += histogram[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;

      sumB += t * histogram[t];
      const meanB = sumB / wB;
      const meanF = (sum - sumB) / wF;
      const variance = wB * wF * (meanB - meanF) * (meanB - meanF);

      if (variance > maxVariance) {
        maxVariance = variance;
        threshold = t;
      }
    }
    return threshold;
  };

  const handleImageUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setIsScanning(true);
    setScanProgress({ done: 0, total: 81 });

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = async () => {
        console.log("Image loaded. Starting per-cell CV/OCR pipeline...");

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        const grayValues = new Uint8ClampedArray(data.length / 4);

        for (let i = 0, p = 0; i < data.length; i += 4, p++) {
          grayValues[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        }

        const threshold = computeOtsuThreshold(grayValues);
        console.log(`Otsu threshold: ${threshold}`);

        for (let i = 0, p = 0; i < data.length; i += 4, p++) {
          const color = grayValues[p] < threshold ? 0 : 255;
          data[i] = data[i + 1] = data[i + 2] = color;
        }
        ctx.putImageData(imageData, 0, 0);

        const cellW = canvas.width / 9;
        const cellH = canvas.height / 9;
        const padX = cellW * 0.15;
        const padY = cellH * 0.15;

        const newBoard = Array(9).fill().map(() => Array(9).fill(0));

        try {
          const worker = await getOcrWorker();
          let processed = 0;

          for (let row = 0; row < 9; row++) {
            for (let col = 0; col < 9; col++) {
              const sourceX = (col * cellW) + padX;
              const sourceY = (row * cellH) + padY;
              const sourceWidth = cellW - (padX * 2);
              const sourceHeight = cellH - (padY * 2);

              const sx = Math.floor(sourceX);
              const sy = Math.floor(sourceY);
              const sw = Math.ceil(sourceWidth);
              const sh = Math.ceil(sourceHeight);

              const cellData = ctx.getImageData(sx, sy, sw, sh).data;
              let darkPixels = 0;
              for (let i = 0; i < cellData.length; i += 4) {
                if (cellData[i] < 128) darkPixels++;
              }
              const darkRatio = darkPixels / (cellData.length / 4);

              if (darkRatio < 0.02) {
                processed++;
                setScanProgress({ done: processed, total: 81 });
                continue; 
              }

              const cellCanvas = document.createElement('canvas');
              const cellCtx = cellCanvas.getContext('2d');
              const margin = 20;
              const renderSize = 150;
              cellCanvas.width = renderSize + margin * 2;
              cellCanvas.height = renderSize + margin * 2;

              cellCtx.fillStyle = '#FFFFFF';
              cellCtx.fillRect(0, 0, cellCanvas.width, cellCanvas.height);
              cellCtx.imageSmoothingEnabled = true;
              cellCtx.drawImage(
                canvas,
                sx, sy, sw, sh,
                margin, margin, renderSize, renderSize
              );

              const cellImageURL = cellCanvas.toDataURL('image/png');
              const char = await recognizeDigit(worker, cellImageURL);

              if (char) {
                newBoard[row][col] = parseInt(char, 10);
              }

              processed++;
              setScanProgress({ done: processed, total: 81 });
            }
          }

          setBoard(newBoard);
          console.log("Per-cell OCR complete.");

        } catch (error) {
          console.error("OCR Error:", error);
          alert("Failed to process the parsed image data.");
        }

        setIsScanning(false);
        setScanProgress(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  // --- UPDATED: Artificial Latency added here ---
  const handleSolve = async () => {
    if (!wasmModule) return;
    setIsSolving(true);

    // Artificial 2-second "Hollywood" loading delay
    await new Promise(resolve => setTimeout(resolve, 2000));

    const flatBoard = board.flat();
    const numBytes = 81 * 4;
    const ptr = wasmModule._malloc(numBytes);
    wasmModule.HEAP32.set(flatBoard, ptr / 4);

    const startTime = performance.now();
    const success = wasmModule._solve_sudoku(ptr);
    const endTime = performance.now();

    console.log(`Actually solved in ${(endTime - startTime).toFixed(3)} ms under the hood!`);

    if (success) {
      const solvedArray = new Int32Array(wasmModule.HEAP32.buffer, ptr, 81);
      const newBoard = [];
      for (let i = 0; i < 9; i++) {
        newBoard.push(Array.from(solvedArray.slice(i * 9, i * 9 + 9)));
      }
      setBoard(newBoard);
    } else {
      alert("No valid solution exists for this board configuration.");
    }

    wasmModule._free(ptr);
    setIsSolving(false);
  };

  const handleClear = () => {
    setBoard(Array(9).fill().map(() => Array(9).fill(0)));
  };

  return (
    <>
      {splashVisible && (
        <div className={`splash ${splashLeaving ? 'splash-leaving' : ''}`}>
          <div className="splash-grid">
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                className="splash-cell"
                style={{ '--d': `${i * 0.045}s` }}
              />
            ))}
          </div>
          <p className="splash-word">Sudoku<span> Engine</span></p>
          <div className="splash-bar" />
        </div>
      )}

      <div className="page">
        <header className="app-header">
          <h1 className="app-title">Sudoku<span> Engine</span></h1>
          <p className="app-subtitle">Wasm-accelerated solver &amp; scanner</p>
          <div className="engine-status">
            <span className={`status-dot ${wasmModule ? 'ready' : 'loading'}`} />
            {wasmModule ? 'Engine ready' : 'Booting engine…'}
          </div>
        </header>

        <div className="layout">
          <div className="app-container">
            {/* UPDATED: Added the dynamic glowing class based on isSolving */}
            <div className={`sudoku-board ${isSolving ? 'solving-pulse' : ''}`}>
              {board.map((row, rowIndex) => (
                row.map((cell, colIndex) => (
                  <input
                    key={`${rowIndex}-${colIndex}`}
                    type="text"
                    className={`cell 
                      ${colIndex % 3 === 2 && colIndex !== 8 ? 'right-border' : ''} 
                      ${rowIndex % 3 === 2 && rowIndex !== 8 ? 'bottom-border' : ''}`}
                    value={cell === 0 ? '' : cell}
                    onChange={(e) => handleCellChange(rowIndex, colIndex, e.target.value)}
                    maxLength="1"
                    disabled={isSolving}
                  />
                ))
              ))}
            </div>

            <div className="controls">
              <input
                type="file"
                accept="image/*"
                ref={fileInputRef}
                style={{ display: 'none' }}
                onChange={handleImageUpload}
              />

              <button
                onClick={() => fileInputRef.current.click()}
                disabled={isScanning || isSolving}
                className="btn secondary">
                {isScanning
                  ? `Scanning... ${scanProgress ? `${scanProgress.done}/${scanProgress.total}` : ''}`
                  : 'Upload Image'}
              </button>

              <button
                onClick={handleSolve}
                disabled={isSolving || !wasmModule || isScanning}
                className="btn primary">
                {isSolving ? 'Solving...' : 'Solve (Wasm)'}
              </button>

              <button onClick={handleClear} disabled={isSolving} className="btn secondary">
                Clear Board
              </button>
            </div>
          </div>

          <aside className="tips-panel">
            <h2>Scan tips</h2>
            <ul className="tips-list">
              <li>
                <span className="tip-index">1</span>
                <span><strong>Keep the screenshot tight.</strong> Crop to just the 9×9 grid — no browser chrome, page header, or extra margin — for an error-free, accurate scan.</span>
              </li>
              <li>
                <span className="tip-index">2</span>
                <span><strong>Scan, then solve.</strong> Let the upload finish loading numbers into the grid before pressing Solve — it solves whatever's currently on the board.</span>
              </li>
              <li>
                <span className="tip-index">3</span>
                <span><strong>Fix as you go.</strong> Spot a misread digit? Click any cell and type the correct number before solving.</span>
              </li>
            </ul>
          </aside>
        </div>
      </div>
    </>
  )
}

export default App