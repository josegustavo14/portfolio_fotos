/**
 * Computes a 64-bit Difference Hash (dHash) as a 16-character lowercase hex string
 * from a 9x8 grayscale pixel array (72 luminance values in row-major order).
 * Comparing two dHashes via Hamming distance detects visually near-identical photos
 * even if re-exported with different JPEG quality or metadata.
 */
export function computeDHashFromGray9x8(gray72: ArrayLike<number>): string {
  let hi = 0;
  let lo = 0;
  let bitIdx = 0;

  for (let row = 0; row < 8; row++) {
    const rowOffset = row * 9;
    for (let col = 0; col < 8; col++) {
      const left = gray72[rowOffset + col] ?? 0;
      const right = gray72[rowOffset + col + 1] ?? 0;
      const bit = left > right ? 1 : 0;

      if (bitIdx < 32) {
        hi = (hi << 1) | bit;
      } else {
        lo = (lo << 1) | bit;
      }
      bitIdx++;
    }
  }

  return (
    (hi >>> 0).toString(16).padStart(8, "0") +
    (lo >>> 0).toString(16).padStart(8, "0")
  );
}

/**
 * Returns the Hamming distance (0..64) between two 16-char hex dHashes.
 * <= 5 typically indicates the exact same photo re-encoded or slightly adjusted.
 */
export function dHashHammingDistance(a: string, b: string): number {
  if (a.length !== 16 || b.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i += 8) {
    let xor =
      (parseInt(a.slice(i, i + 8), 16) ^ parseInt(b.slice(i, i + 8), 16)) >>> 0;
    while (xor !== 0) {
      xor &= xor - 1;
      dist++;
    }
  }
  return dist;
}

export const PERCEPTUAL_DUPLICATE_MAX_DISTANCE = 5;
