/**
 * Returns the canonical UTC date seed (YYYY-MM-DD) for deterministic daily curation.
 */
export function getDailyDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic Fisher-Yates shuffle keyed by date string (YYYY-MM-DD).
 * Guarantees every visitor on the same day sees the exact same curated homepage order,
 * while refreshing automatically at midnight without DB RANDOM() overhead.
 */
export function dailyShuffle<T extends { id: string }>(
  items: readonly T[],
  dateKey: string = getDailyDateKey()
): T[] {
  return [...items]
    .map((item) => ({
      item,
      weight: fnv1a32(`${dateKey}:${item.id}`),
    }))
    .sort((a, b) => a.weight - b.weight)
    .map((entry) => entry.item);
}
