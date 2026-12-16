// Pure puzzle logic (no DOM). Same rules as the Unity version's Puzzle.cs.
export const SYMBOLS = [
  { id: 'armchair', name: 'Armchair' },
  { id: 'bed', name: 'Bed' },
  { id: 'whip', name: 'Whip' },
  { id: 'handcuffs', name: 'Handcuffs' },
  { id: 'heel', name: 'High heel' },
  { id: 'mouth', name: 'Mouth' }, // only at K = 6
];
export const K_OPTIONS = [5, 6];
export const N_OPTIONS = [4, 5, 6, 7];

/** Random secret of length n over k symbols, repeats allowed. */
export function makeSecret(k, n, rand = Math.random) {
  return Array.from({ length: n }, () => Math.floor(rand() * k));
}

/** exact = same symbol on same dial; misplaced = remaining symbol overlap. */
export function score(secret, guess, k) {
  let exact = 0;
  const cs = new Array(k).fill(0), cg = new Array(k).fill(0);
  for (let i = 0; i < secret.length; i++) {
    if (secret[i] === guess[i]) exact++;
    cs[secret[i]]++;
    cg[guess[i]]++;
  }
  let common = 0;
  for (let s = 0; s < k; s++) common += Math.min(cs[s], cg[s]);
  return { exact, misplaced: common - exact };
}

/** A code consistent with all hints so far, or null (used by the self-test). */
export function findConsistent(k, n, history, rand = Math.random) {
  const total = k ** n;
  const start = Math.floor(rand() * total);
  const cand = new Array(n);
  for (let off = 0; off < total; off++) {
    let code = (start + off) % total;
    for (let i = 0; i < n; i++) { cand[i] = code % k; code = Math.floor(code / k); }
    if (history.every(h => {
      const t = score(cand, h.guess, k);
      return t.exact === h.exact && t.misplaced === h.misplaced;
    })) return cand.slice();
  }
  return null;
}
