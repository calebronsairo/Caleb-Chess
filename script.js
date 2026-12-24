import { Chess } from "./chess.js";

const $ = id => document.getElementById(id);
const boardEl = $("board");
const game = new Chess();
let engine = null, engineReady = false, thinking = false;
let selected = null, legalTargets = [], flipped = false, playerColor = "w";
let history = [];

const pieces = {
  wk:"♔", wq:"♕", wr:"♖", wb:"♗", wn:"♘", wp:"♙",
  bk:"♚", bq:"♛", br:"♜", bb:"♝", bn:"♞", bp:"♟"
};
const files = "abcdefgh";
const enginePath = "engine/stockfish-18-lite-single.js";

function setStatus(text) { $("status").textContent = text; }
function setMessage(text) { $("message").textContent = text; }

function initEngine() {
  try {
    engine = new Worker(enginePath);
    engine.onmessage = e => {
      const line = String(e.data || "");
      if (line === "uciok") {
        engine.postMessage("isready");
      } else if (line === "readyok") {
        engineReady = true;
        $("engineStatus").textContent = "Stockfish 18 ready";
        setMessage("Engine ready. Your move!");
        maybeEngineMove();
      } else if (line.startsWith("bestmove")) {
        thinking = false;
        const uci = line.split(/\s+/)[1];
        if (uci && uci !== "(none)" && game.turn() !== playerColor && !game.isGameOver()) {
          const move = { from:uci.slice(0,2), to:uci.slice(2,4) };
          if (uci.length > 4) move.promotion = uci[4];
          try { game.move(move); history.push(game.history()); } catch {}
          render();
        }
      }
    };
    engine.onerror = () => {
      $("engineStatus").textContent = "Engine files missing";
      setMessage("Stockfish could not load. Add both Stockfish 18 lite single-threaded files to the engine folder. See README.txt.");
    };
    $("engineStatus").textContent = "Starting engine…";
    engine.postMessage("uci");
  } catch {
    $("engineStatus").textContent = "Engine unavailable";
    setMessage("Open this site through a local web server or hosted website. See README.txt.");
  }
}

function squareName(file, rank) { return files[file] + (8-rank); }

function render() {
  boardEl.innerHTML = "";
  const board = game.board();
  for (let r=0;r<8;r++) for (let f=0;f<8;f++) {
    const rr = flipped ? 7-r : r;
    const ff = flipped ? 7-f : f;
    const sq = squareName(ff,rr);
    const piece = board[rr][ff];
    const btn = document.createElement("button");
    btn.className = "square " + ((rr+ff)%2 ? "dark":"light");
    if (selected === sq) btn.classList.add("selected");
    if (legalTargets.includes(sq)) btn.classList.add("legal");
    if (legalTargets.includes(sq) && piece) btn.classList.add("capture");
    btn.textContent = piece ? pieces[piece.color + piece.type] : "";
    btn.setAttribute("aria-label", sq + (piece ? " " + piece.color + " " + piece.type : ""));
    btn.addEventListener("click", () => onSquare(sq));
    boardEl.appendChild(btn);
  }
  $("moves").innerHTML = "";
  const historyMoves = game.history();
  for (let i=0;i<historyMoves.length;i+=2) {
    const li = document.createElement("li");
    li.textContent = `${Math.floor(i/2)+1}. ${historyMoves[i]}${historyMoves[i+1] ? "  "+historyMoves[i+1] : ""}`;
    $("moves").appendChild(li);
  }
  if (game.isCheckmate()) setStatus(`Checkmate — ${game.turn()==="w"?"Black":"White"} wins!`);
  else if (game.isDraw()) setStatus("Draw.");
  else setStatus((game.turn()==="w"?"White":"Black") + " to move" + (game.isCheck()?" · Check":""));
  $("undo").disabled = historyMoves.length === 0 || thinking;
}

function onSquare(sq) {
  if (thinking || game.isGameOver() || game.turn() !== playerColor) return;
  const piece = game.get(sq);
  if (selected) {
    const move = {from:selected,to:sq,promotion:"q"};
    try {
      const result = game.move(move);
      if (result) {
        selected = null; legalTargets = [];
        render();
        maybeEngineMove();
        return;
      }
    } catch {}
  }
  if (piece && piece.color === playerColor) {
    selected = sq;
    legalTargets = game.moves({square:sq,verbose:true}).map(m=>m.to);
  } else {
    selected = null; legalTargets = [];
  }
  render();
}

function maybeEngineMove() {
  if (!engineReady || thinking || game.isGameOver() || game.turn() === playerColor) return;
  thinking = true;
  selected = null; legalTargets = [];
  setStatus("Stockfish is thinking…");
  $("undo").disabled = true;
  engine.postMessage("position fen " + game.fen());
  engine.postMessage("go depth " + $("level").value);
}

function newGame() {
  game.reset(); history = []; selected = null; legalTargets = [];
  playerColor = $("side").value;
  flipped = playerColor === "b";
  thinking = false;
  if (engine) engine.postMessage("stop");
  render();
  maybeEngineMove();
}
$("newGame").addEventListener("click", newGame);
$("side").addEventListener("change", newGame);
$("level").addEventListener("change", () => setMessage("Difficulty updated for the next Stockfish move."));
$("flip").addEventListener("click", () => { flipped=!flipped; render(); });
$("undo").addEventListener("click", () => {
  if (thinking) return;
  game.undo();
  if (game.history().length && game.turn() !== playerColor) game.undo();
  selected = null; legalTargets = []; render();
});
$("resign").addEventListener("click", () => {
  if (!game.isGameOver()) {
    setStatus((playerColor==="w"?"White":"Black") + " resigned.");
    setMessage("Press New game to play again.");
    if (engine) engine.postMessage("stop");
    thinking = true;
  }
});

render();
initEngine();
