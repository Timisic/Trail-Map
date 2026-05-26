export function stableHash(input: string): string {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function normalizeForHash(input: string): string {
  return input.replace(/\s+/g, " ").trim().toLowerCase();
}

export function makeId(prefix: string, seed: string): string {
  return `${prefix}_${stableHash(normalizeForHash(seed))}`;
}
