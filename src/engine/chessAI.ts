import { Chess, Move, PieceSymbol, Square } from 'chess.js';

export type AIDifficulty = 'casual' | 'club' | 'master';

export type MoveGrade = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export interface MoveAnalysis {
  playedSan: string;
  playedFrom: Square;
  playedTo: Square;
  bestSan: string;
  bestFrom: Square;
  bestTo: Square;
  evalAfterCp: number; // from White's perspective
  cpLoss: number;
  grade: MoveGrade;
  tip: string;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_TABLE = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_TABLE = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_TABLE = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_TABLE = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const QUEEN_TABLE = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_TABLE = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const TABLES: Record<PieceSymbol, number[]> = {
  p: PAWN_TABLE,
  n: KNIGHT_TABLE,
  b: BISHOP_TABLE,
  r: ROOK_TABLE,
  q: QUEEN_TABLE,
  k: KING_TABLE,
};

export function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const baseVal = PIECE_VALUES[piece.type];
      const table = TABLES[piece.type];
      const tableIdx = piece.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
      const posVal = table[tableIdx];
      if (piece.color === 'w') {
        score += baseVal + posVal;
      } else {
        score -= baseVal + posVal;
      }
    }
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => {
    const scoreMove = (m: Move) => {
      let s = 0;
      if (m.captured) {
        s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
      }
      if (m.promotion) s += 800;
      if (m.san.includes('+')) s += 50;
      return s;
    };
    return scoreMove(b) - scoreMove(a);
  });
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));

  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const evalScore = minimax(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (evalScore > maxEval) maxEval = evalScore;
      if (evalScore > alpha) alpha = evalScore;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const evalScore = minimax(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (evalScore < minEval) minEval = evalScore;
      if (evalScore < beta) beta = evalScore;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function getBestMoveWithEval(
  fen: string,
  depth = 2
): { move: Move; scoreCp: number } | null {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const isWhiteTurn = chess.turn() === 'w';
  let bestMove = moves[0];
  let bestScore = isWhiteTurn ? -Infinity : Infinity;

  for (const move of moves) {
    chess.move(move);
    const score = minimax(chess, depth - 1, -Infinity, Infinity, !isWhiteTurn);
    chess.undo();
    if (isWhiteTurn ? score > bestScore : score < bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return { move: bestMove, scoreCp: bestScore };
}

export function getBestAIMove(fen: string, difficulty: AIDifficulty): Move | null {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const isWhiteTurn = chess.turn() === 'w';

  if (difficulty === 'casual') {
    const scored = moves.map((move) => {
      chess.move(move);
      const score = evaluateBoard(chess) + (Math.random() - 0.5) * 90;
      chess.undo();
      return { move, score };
    });
    scored.sort((a, b) => (isWhiteTurn ? b.score - a.score : a.score - b.score));
    const topPool = scored.slice(0, Math.min(3, scored.length));
    return topPool[Math.floor(Math.random() * topPool.length)].move;
  }

  const depth = difficulty === 'club' ? 2 : 3;
  let bestMove = moves[0];
  let bestScore = isWhiteTurn ? -Infinity : Infinity;

  for (const move of moves) {
    chess.move(move);
    const score = minimax(chess, depth - 1, -Infinity, Infinity, !isWhiteTurn);
    chess.undo();

    const jitter = (Math.random() - 0.5) * (difficulty === 'club' ? 12 : 3);
    const adjusted = score + jitter;

    if (isWhiteTurn ? adjusted > bestScore : adjusted < bestScore) {
      bestScore = adjusted;
      bestMove = move;
    }
  }

  return bestMove;
}

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5', 'c4', 'f4', 'c5', 'f5']);

export function describeMoveReason(move: Move): string {
  if (move.san.includes('#')) return 'Delivers checkmate!';
  if (move.san.includes('+')) return 'Checks the opponent king to seize initiative.';
  if (move.flags.includes('k') || move.flags.includes('q')) {
    return 'Castles to safeguard your king and activate the rook.';
  }
  if (move.promotion) return 'Promotes the pawn into a powerful queen.';
  if (move.captured) {
    const names: Record<PieceSymbol, string> = {
      p: 'pawn',
      n: 'knight',
      b: 'bishop',
      r: 'rook',
      q: 'queen',
      k: 'king',
    };
    return `Captures the opponent's ${names[move.captured]} to win material.`;
  }
  if (CENTER_SQUARES.has(move.to)) {
    return 'Fights for control of the center squares.';
  }
  if ((move.piece === 'n' || move.piece === 'b') && (move.from[1] === '1' || move.from[1] === '8')) {
    return 'Develops a minor piece into an active square.';
  }
  return 'Improves piece coordination and board pressure.';
}

export function analyzePlayerMove(fenBefore: string, playedMove: Move): MoveAnalysis | null {
  const bestResult = getBestMoveWithEval(fenBefore, 2);
  if (!bestResult) return null;

  const afterChess = new Chess(fenBefore);
  afterChess.move(playedMove);
  const isWhiteMover = playedMove.color === 'w';
  const playedEval = minimax(afterChess, 1, -Infinity, Infinity, !isWhiteMover);

  const bestEvalForMover = isWhiteMover ? bestResult.scoreCp : -bestResult.scoreCp;
  const playedEvalForMover = isWhiteMover ? playedEval : -playedEval;
  const cpLoss = Math.max(0, Math.round(bestEvalForMover - playedEvalForMover));

  let grade: MoveGrade = 'best';
  if (playedMove.from === bestResult.move.from && playedMove.to === bestResult.move.to) {
    grade = 'best';
  } else if (cpLoss <= 25) {
    grade = 'best';
  } else if (cpLoss <= 70) {
    grade = 'good';
  } else if (cpLoss <= 160) {
    grade = 'inaccuracy';
  } else if (cpLoss <= 300) {
    grade = 'mistake';
  } else {
    grade = 'blunder';
  }

  const tip =
    grade === 'best' || grade === 'good'
      ? describeMoveReason(playedMove)
      : `${bestResult.move.san} was stronger — ${describeMoveReason(bestResult.move).toLowerCase()}`;

  return {
    playedSan: playedMove.san,
    playedFrom: playedMove.from,
    playedTo: playedMove.to,
    bestSan: bestResult.move.san,
    bestFrom: bestResult.move.from,
    bestTo: bestResult.move.to,
    evalAfterCp: playedEval,
    cpLoss,
    grade,
    tip,
  };
}
