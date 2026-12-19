/**
 * Gradient pairs for initials avatars on dark surfaces. The pair is picked
 * from a hash of the name, so the same person always gets the same colour
 * and lists of people do not all look identical.
 */
const GRADIENTS = [
  ['#1558c9', '#5f8fff'],
  ['#0f766e', '#34d399'],
  ['#7c3aed', '#c084fc'],
  ['#c2410c', '#fb923c'],
  ['#be185d', '#f472b6'],
  ['#0369a1', '#38bdf8'],
  ['#4d7c0f', '#a3e635'],
] as const;

export function avatarGradient(name: string): string {
  // FNV-1a with a final avalanche step: a plain `h * 31` hash clusters
  // similar names (common Ugandan surnames) onto the same colour.
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x2c1b3c6d);
  hash ^= hash >>> 12;
  const [from, to] = GRADIENTS[(hash >>> 0) % GRADIENTS.length];
  return `linear-gradient(135deg, ${from} 0%, ${to} 100%)`;
}
