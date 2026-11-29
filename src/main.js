import "./style.css";
import { Chess } from "chess.js";
import { createRecognizer, resolveOrientation, placementToFen } from "@scoriiu/fenshot";

const $ = (id) => document.getElementById(id);
const PIECES = { wk:"♔", wq:"♕", wr:"♖", wb:"♗", wn:"♘", wp:"♙", bk:"♚", bq:"♛", br:"♜", bb:"♝", bn:"♞", bp:"♟" };
const themes = {
  sage:["#f6f3e9","#e8e7d9","#8ca88d"], forest:["#f1f2e9","#dce5d5","#52785d"],
  olive:["#f5f1df","#e8e1c6","#89904f"], mint:["#eff6ef","#dcefe4","#72a88b"],
  sky:["#f1f4f5","#dce8ed","#7da6bb"], lavender:["#f4f0f7","#e8e0ef","#a18ab7"],
  clay:["#f7f0e9","#ebddd0","#bd8d70"], butter:["#faf5df","#f0e8c4","#c2a64e"]
};
let game = new Chess();
let history = [];
let flipped = false;
let selected = null;
let legalTargets = [];
let engine = null;
let engineReady = false;
let analysing = false;
let currentMultiPV = new Map();
let pendingScanFen = null;
let scanOrientation = "white";
let recognizer = null;
let pieceStyle = loadSetting("sa-piece-style", "classic");
let selectedAnalysisRank = 1;
function saveSetting(key, value) { try { localStorage.setItem(key, value); } catch {} }
function loadSetting(key, fallback) { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } }
function setTheme(name) {
  const palette = themes[name] || themes.sage;
  document.documentElement.style.setProperty("--page", palette[0]);
  document.documentElement.style.setProperty("--surface-soft", palette[1]);
  document.documentElement.style.setProperty("--accent", palette[2]);
  document.documentElement.style.setProperty("--accent-dark", shade(palette[2], -25));
  document.querySelectorAll(".theme-choice").forEach(b => b.classList.toggle("selected", b.dataset.theme === name));
  saveSetting("sa-theme", name); saveSetting("sa-custom", "");
  $("custom-accent").value = palette[2];
}
function shade(hex, amount) {
  const n = parseInt(hex.slice(1),16); const r=Math.max(0,Math.min(255,(n>>16)+amount));
  const g=Math.max(0,Math.min(255,((n>>8)&255)+amount)); const b=Math.max(0,Math.min(255,(n&255)+amount));
  return `#${[r,g,b].map(x=>x.toString(16).padStart(2,"0")).join("")}`;
}
function setCustomAccent(hex) {
  document.documentElement.style.setProperty("--accent", hex);
  document.documentElement.style.setProperty("--accent-dark", shade(hex,-25));
  saveSetting("sa-custom", hex); saveSetting("sa-theme", "");
  document.querySelectorAll(".theme-choice").forEach(b=>b.classList.remove("selected"));
}
function setPieceStyle(style) {
  pieceStyle = style;
  saveSetting("sa-piece-style", style);

  document.querySelectorAll(".piece-style-choice").forEach(button => {
    button.classList.toggle("selected", button.dataset.pieceStyle === style);
  });

  renderBoard();
}

function applyPieceStyle(piece) {
  const image = document.createElement("img");

  const pieceSets = {
    classic: "cburnett",
    chessnut: "chessnut",
    celtic: "celtic",
    fantasy: "fantasy"
  };

  const set = pieceSets[pieceStyle] || "cburnett";
  const code = piece.color + piece.type.toUpperCase();

  image.className = "piece-image";
  image.alt = piece.color === "w" ? "White piece" : "Black piece";
  image.draggable = false;
  image.src = `https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/${set}/${code}.svg`;

  image.onerror = () => {
    const fallback = document.createElement("span");
    fallback.className = "piece";
    fallback.textContent = PIECES[piece.color + piece.type];
    image.replaceWith(fallback);
  };

  return image;
}
function squareName(file, rank) { return "abcdefgh"[file] + rank; }
function renderBoard() {
  const board = $("board"); board.innerHTML = "";
  const position = game.board();
  for (let r=0;r<8;r++) for (let f=0;f<8;f++) {
    const rank = flipped ? r+1 : 8-r, file = flipped ? 7-f : f;
    const piece = position[8-rank][file];
    const square = squareName(file, rank);
    const cell = document.createElement("button");
    cell.type="button"; cell.className=`square ${(file+(rank))%2===0?"light":"dark"}`;
    cell.dataset.square=square; cell.setAttribute("role","gridcell");
    if (selected===square) cell.classList.add("selected-square");
    if (legalTargets.includes(square)) cell.classList.add("legal-target");
    if (piece) {
  cell.append(applyPieceStyle(piece));
}
    if ((flipped ? rank===1 : rank===8)) { const c=document.createElement("small"); c.className="coord file-coord"; c.textContent="abcdefgh"[file]; cell.append(c); }
    if ((flipped ? file===7 : file===0)) { const c=document.createElement("small"); c.className="coord rank-coord"; c.textContent=rank; cell.append(c); }
    cell.addEventListener("click",()=>onSquare(square)); board.append(cell);
  }
  $("turn-pill").textContent = game.turn()==="w" ? "White to move" : "Black to move";
  $("fen-input").value=game.fen();
  renderHistory();
}
function onSquare(square) {
  if (selected) {
    try {
      const move=game.move({from:selected,to:square,promotion:"q"});
      if (move) { history.push(move); selected=null; legalTargets=[]; renderBoard(); stopEngine(); return; }
    } catch {}
  }
  const piece=game.get(square);
  if (piece && piece.color===game.turn()) {
    selected=square; legalTargets=game.moves({square, verbose:true}).map(m=>m.to);
  } else { selected=null; legalTargets=[]; }
  renderBoard();
}
function renderHistory() {
  const el=$("move-history");
  if (!history.length) { el.textContent="No moves yet"; return; }
  el.innerHTML=history.map((m,i)=>`${i%2===0?`<b>${Math.floor(i/2)+1}.</b> `:""}${escapeHTML(m.san)} `).join("");
}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function loadPosition(fen) {
  try { const next=new Chess(fen); game=next; history=[]; selected=null; legalTargets=[]; renderBoard(); stopEngine(); $("move-status").textContent="Position loaded. Check that the board and side to move are correct."; return true; }
  catch { $("move-status").textContent="That FEN is invalid. Please check it and try again."; return false; }
}
function undoMove(){if(game.undo()){history.pop();renderBoard();stopEngine();}}
function setEngineState(text){$("engine-state").textContent=text;}
function ensureEngine() {
  if (engine) return Promise.resolve(engineReady);
  return new Promise((resolve,reject)=>{
    try {
      engine=new Worker("/engine/stockfish-19-lite-single.js");
      const timeout=setTimeout(()=>reject(new Error("Stockfish took too long to start. Check your connection and try again.")),30000);
      engine.onmessage=(event)=>{
        const line=String(event.data||"");
        if(line==="uciok"){engine.postMessage("isready");}
        if(line==="readyok"){engineReady=true;clearTimeout(timeout);setEngineState("Ready");resolve(true);}
        if(line.startsWith("info ")) parseEngineInfo(line);
        if(line.startsWith("bestmove ")) finishEngineLine(line);
      };
      engine.onerror=()=>{clearTimeout(timeout);setEngineState("Engine failed to load");reject(new Error("Could not load the local Stockfish engine."));};
      setEngineState("Loading engine…"); engine.postMessage("uci");
    } catch(e){reject(e);}
  });
}
function parseEngineInfo(line) {
  const depth=+(line.match(/\bdepth (\d+)/)||[])[1]||0;
  const multipv=+(line.match(/\bmultipv (\d+)/)||[])[1]||1;
  const cpMatch=line.match(/\bscore cp (-?\d+)/), mateMatch=line.match(/\bscore mate (-?\d+)/);
  const pv=(line.match(/\bpv (.+)$/)||[])[1];
  if(!pv || (!cpMatch&&!mateMatch)) return;
  const cp=cpMatch?+cpMatch[1]:null, mate=mateMatch?+mateMatch[1]:null;
  currentMultiPV.set(multipv,{depth,cp,mate,pv});
  renderAnalysis();
}
function finishEngineLine(line) {
  analysing=false; $("analyse").disabled=false; $("stop-analysis").disabled=true;
  const best=(line.match(/\bbestmove (\S+)/)||[])[1];
  if(best && best!=="(none)") $("move-status").textContent=`Engine search complete. Best move: ${best}.`;
  setEngineState("Analysis complete"); renderAnalysis();
}
function stopEngine() {
  if(engine && analysing){engine.postMessage("stop");analysing=false;$("analyse").disabled=false;$("stop-analysis").disabled=true;setEngineState("Stopped");}
}
async function analyse() {
  if(game.isGameOver()){ $("move-status").textContent="This position is game over: "+(game.isCheckmate()?"checkmate":game.isDraw()?"draw":"no legal moves") ; return; }
  $("analyse").disabled=true; $("stop-analysis").disabled=false; currentMultiPV.clear(); analysing=true;
  $("analysis-results").innerHTML='<div class="empty-analysis">Starting Stockfish…</div>';
  try {
    await ensureEngine();
    engine.postMessage("stop");
    engine.postMessage("setoption name MultiPV value 3");
    engine.postMessage("ucinewgame");
    engine.postMessage("position fen "+game.fen());
    engine.postMessage("go depth "+$("strength").value);
    setEngineState("Thinking…");
  } catch(e) {
    analysing=false;$("analyse").disabled=false;$("stop-analysis").disabled=true;
    $("analysis-results").textContent=e.message;setEngineState("Unavailable");
  }
}
function highlightRecommendedMove(move) {
  document.querySelectorAll(".square").forEach(square => {
    square.classList.remove("recommended-from", "recommended-to");
  });

  if (!move || move.length < 4) return;

  const from = move.slice(0, 2);
  const to = move.slice(2, 4);

  document.querySelector(`[data-square="${from}"]`)?.classList.add("recommended-from");
  document.querySelector(`[data-square="${to}"]`)?.classList.add("recommended-to");
}
function renderAnalysis() {
  const rows=[...currentMultiPV.entries()].sort((a,b)=>a[0]-b[0]);
  if(!rows.length)return;
  const whitePerspective=game.turn()==="w";
  $("analysis-results").innerHTML=rows.map(([rank,v])=>{
    const evalText=v.mate!==null?`M${v.mate}`:`${((v.cp||0)/100*(whitePerspective?1:-1)).toFixed(2)}`;
    const first=v.pv.split(" ")[0];
    let san=first;
    try { const temp=new Chess(game.fen()); const m=temp.move({from:first.slice(0,2),to:first.slice(2,4),promotion:first[4]||"q"}); if(m) san=m.san; } catch {}
    const label=rank===1?"Engine's top choice":rank===2?"Alternative":"Alternative";
    const brave=rank>1 && (v.mate===null && Math.abs(v.cp||0)<90);
   return `<div class="candidate ${rank===1?"best-candidate":""} ${selectedAnalysisRank===rank?"selected-candidate":""}" data-rank="${rank}" data-move="${escapeHTML(first)}" role="button" tabindex="0"><div class="candidate-top"><strong>${rank}. ${escapeHTML(san)}</strong><span class="eval">${escapeHTML(evalText)}</span></div><div class="candidate-label">${label}${brave?" · close alternative":""} · depth ${v.depth}</div><div class="pv">${escapeHTML(v.pv)}</div></div>`;
  }).join("");
  const best=rows[0][1];
  if(best){const move=best.pv.split(" ")[0]; $("analysis-results").insertAdjacentHTML("afterbegin",`<div class="best-banner"><span>BEST MOVE</span><strong>${escapeHTML(move)}</strong></div>`);}
  $("analysis-results").querySelectorAll(".candidate").forEach(card => {
  card.addEventListener("click", () => {
    selectedAnalysisRank = Number(card.dataset.rank);

    $("analysis-results").querySelectorAll(".candidate").forEach(item => {
      item.classList.toggle(
        "selected-candidate",
        Number(item.dataset.rank) === selectedAnalysisRank
      );
    });

    highlightRecommendedMove(card.dataset.move);
  });
});

const selectedCard = $("analysis-results").querySelector(
  `.candidate[data-rank="${selectedAnalysisRank}"]`
);

if (selectedCard) {
  highlightRecommendedMove(selectedCard.dataset.move);
} else {
  selectedAnalysisRank = 1;
  highlightRecommendedMove(rows[0][1].pv.split(" ")[0]);
}
}
async function scanScreenshot(file) {
  $("scan-status").textContent="Loading recognition model…";
  $("scan-review").classList.add("hidden");
  try {
    if(!recognizer) recognizer=createRecognizer({modelUrl:"/models/chess-tiles-v2.onnx",wasmPaths:"/ort/"});
    const result=await recognizer.recognize(file);
    if(!result){$("scan-status").textContent="No chessboard was found. Try a clear, straight-on screenshot with the whole board visible.";return;}
    if(!result.reliable){$("scan-status").textContent="A board was found, but recognition confidence is low. Try another screenshot or use FEN/manual correction.";return;}
    const resolved=resolveOrientation(result.placement);
    scanOrientation=resolved.orientation||"white";
    pendingScanFen=placementToFen(resolved.placement,$("scan-turn").value);
    const confidence=result.confidence;
    $("scan-confidence").textContent=typeof confidence==="number"?`Recognition confidence: ${Math.round(confidence*100)}%. Please inspect every square before using the position.`:"Board recognised. Please inspect every square before using the position.";
    $("scan-status").textContent="Screenshot recognised. Confirm the side to move, then apply the position.";
    $("scan-review").classList.remove("hidden");
  } catch(e) {
    console.error(e); $("scan-status").textContent="Recognition could not start. Please check your connection and try again. "+(e?.message||"");
  }
}
$("apply-scan").addEventListener("click",()=>{
  if(!pendingScanFen)return;
  const fields=pendingScanFen.split(" ");
  fields[1]=$("scan-turn").value; fields[2]="-"; fields[3]="-"; fields[4]="0"; fields[5]="1";
  if(loadPosition(fields.join(" "))) {flipped=scanOrientation==="black";renderBoard();$("scan-review").classList.add("hidden");$("scan-status").textContent="Position applied. Please verify the pieces and game state before analysis.";}
});
$("screenshot-input").addEventListener("change",e=>{const file=e.target.files?.[0];if(file)scanScreenshot(file);e.target.value="";});
$("load-fen").addEventListener("click",()=>loadPosition($("fen-input").value.trim()));
$("flip-board").addEventListener("click",()=>{flipped=!flipped;renderBoard();});
$("reset-board").addEventListener("click",()=>{game=new Chess();history=[];renderBoard();stopEngine();});
$("undo-move").addEventListener("click",undoMove);
$("analyse").addEventListener("click",analyse);
$("stop-analysis").addEventListener("click",stopEngine);
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{
  document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("active",x===b));
  document.querySelectorAll(".panel").forEach(x=>x.classList.toggle("active",x.id===`${b.dataset.tab}-panel`));
}));
document.querySelectorAll(".theme-choice").forEach(b=>b.addEventListener("click",()=>setTheme(b.dataset.theme)));
document.querySelectorAll(".piece-style-choice").forEach(b =>
  b.addEventListener("click", () => setPieceStyle(b.dataset.pieceStyle))
);
setPieceStyle(loadSetting("sa-piece-style", "classic"));
$("custom-accent").addEventListener("input",e=>setCustomAccent(e.target.value));
$("reset-theme").addEventListener("click",()=>setTheme("sage"));
$("clear-settings").addEventListener("click",()=>{localStorage.removeItem("sa-theme");localStorage.removeItem("sa-custom");setTheme("sage");});
const custom=loadSetting("sa-custom","");
if(custom)setCustomAccent(custom);else setTheme(loadSetting("sa-theme","sage"));
renderBoard();
if("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(console.warn));
