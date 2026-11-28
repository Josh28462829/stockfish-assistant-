import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const copy = (from, to) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
};
const stockfish = path.join(root, "node_modules/stockfish/bin");
const engineCandidates = [
  ["stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"],
  ["stockfish-18-lite-single.js", "stockfish-18-lite-single.wasm"]
];
let found = false;
for (const [js, wasm] of engineCandidates) {
  if (fs.existsSync(path.join(stockfish, js)) && fs.existsSync(path.join(stockfish, wasm))) {
    copy(path.join(stockfish, js), path.join(root, "public/engine", js));
    copy(path.join(stockfish, wasm), path.join(root, "public/engine", wasm));
    // The application refers to the versioned 19 filename; alias an 18 fallback if needed.
    if (js.startsWith("stockfish-18")) {
      copy(path.join(stockfish, js), path.join(root, "public/engine/stockfish-19-lite-single.js"));
      copy(path.join(stockfish, wasm), path.join(root, "public/engine/stockfish-19-lite-single.wasm"));
    }
    found = true; break;
  }
}
if (!found) throw new Error("Could not find the Stockfish lite single-threaded browser build in node_modules/stockfish/bin.");

const fenshot = path.join(root, "node_modules/@scoriiu/fenshot/model/chess-tiles-v2.onnx");
copy(fenshot, path.join(root, "public/models/chess-tiles-v2.onnx"));
const ort = path.join(root, "node_modules/onnxruntime-web/dist");
for (const asset of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  copy(path.join(ort, asset), path.join(root, "public/ort", asset));
}
console.log("Copied Stockfish, Fenshot model and ONNX Runtime assets.");
