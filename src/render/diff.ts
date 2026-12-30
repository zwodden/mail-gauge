import { readFileSync } from "node:fs";

export function comparePngBytes(leftPath: string, rightPath: string): { ratio: number; bytes: number } {
  const left = readFileSync(leftPath);
  const right = readFileSync(rightPath);
  const length = Math.max(left.length, right.length);
  if (length === 0) return { ratio: 0, bytes: 0 };
  let different = Math.abs(left.length - right.length);
  const shared = Math.min(left.length, right.length);
  for (let i = 0; i < shared; i += 1) {
    if (left[i] !== right[i]) different += 1;
  }
  return { ratio: different / length, bytes: different };
}
