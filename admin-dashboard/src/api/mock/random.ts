// Deterministic pseudo-random generator so the fictional data set is identical
// on every load (stable screenshots, reproducible tests).

export function createRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!,
    chance: (p: number) => next() < p,
    /** Pick by weights: [[value, weight], ...] */
    weighted: <T>(entries: readonly (readonly [T, number])[]): T => {
      const total = entries.reduce((s, [, w]) => s + w, 0);
      let r = next() * total;
      for (const [value, weight] of entries) {
        r -= weight;
        if (r <= 0) return value;
      }
      return entries[entries.length - 1]![0];
    },
    digits: (n: number) => Array.from({ length: n }, () => Math.floor(next() * 10)).join(''),
  };
}

export type Rng = ReturnType<typeof createRng>;

// Fictional people. First names and family names are combined at random, so no
// generated person corresponds to a real individual. No real photos are used anywhere.
export const GIVEN_NAMES = [
  'Aline', 'Eric', 'Diane', 'Jean Claude', 'Grace', 'Patrick', 'Divine', 'Olivier', 'Clarisse', 'Emmanuel',
  'Josiane', 'Fabrice', 'Sandrine', 'Thierry', 'Ange', 'Kevin', 'Esther', 'Yves', 'Nadine', 'Samuel',
  'Chantal', 'Didier', 'Solange', 'Innocent', 'Gloria', 'Pacifique', 'Liliane', 'Gilbert', 'Vestine', 'Arsène',
] as const;

export const FAMILY_NAMES = [
  'Uwase', 'Mugisha', 'Niyonzima', 'Ishimwe', 'Habimana', 'Mukamana', 'Nshimiyimana', 'Uwimana',
  'Iradukunda', 'Hakizimana', 'Umutoni', 'Ndayisaba', 'Ingabire', 'Tuyishime', 'Nsengiyumva', 'Umuhoza',
  'Bizimana', 'Mutesi', 'Nkurunziza', 'Uwamahoro', 'Twagirayezu', 'Kayitesi', 'Manzi', 'Gatete',
] as const;
