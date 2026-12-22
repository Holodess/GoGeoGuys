import { BingoSize } from '../types';

export function getBingoWinningLines(size: BingoSize): number[][] {
  const lines: number[][] = [];
  for (let r = 0; r < size; r++) {
    const row: number[] = [];
    for (let c = 0; c < size; c++) row.push(r * size + c);
    lines.push(row);
  }
  for (let c = 0; c < size; c++) {
    const col: number[] = [];
    for (let r = 0; r < size; r++) col.push(r * size + c);
    lines.push(col);
  }
  const d1: number[] = [];
  const d2: number[] = [];
  for (let i = 0; i < size; i++) {
    d1.push(i * size + i);
    d2.push(i * size + (size - 1 - i));
  }
  lines.push(d1, d2);
  return lines;
}

export function getCompletedLinesForIndices(size: BingoSize, ownedIndices: Set<number>): number[][] {
  return getBingoWinningLines(size).filter((line) => line.every((idx) => ownedIndices.has(idx)));
}
