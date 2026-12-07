export const DICE = [4, 6, 8, 10, 12, 20, 100];
export const MAX_PER_TYPE = 8;

export function setCount(pool, sides, count) {
  if (!DICE.includes(sides) || !Number.isInteger(count)) return;
  pool.set(sides, Math.min(MAX_PER_TYPE, Math.max(0, count)));
}

export function describePool(pool) {
  return DICE.filter(sides => pool.get(sides) > 0)
    .map(sides => `${pool.get(sides)}d${sides}`)
    .join(' + ');
}

function randomBelow(limit) {
  const sample = new Uint32Array(1);
  const threshold = 2 ** 32 - (2 ** 32 % limit);
  do {
    globalThis.crypto.getRandomValues(sample);
  } while (sample[0] >= threshold);
  return sample[0] % limit;
}

export function rollPool(pool, draw = randomBelow) {
  return DICE.flatMap(sides => Array.from({ length: pool.get(sides) ?? 0 }, () => ({
    sides,
    value: draw(sides) + 1,
  })));
}

export function sumRoll(results) {
  return results.reduce((total, die) => total + die.value, 0);
}
