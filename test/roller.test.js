import assert from 'node:assert/strict';
import test from 'node:test';
import { DICE, MAX_PER_TYPE, describePool, rollPool, setCount, sumRoll } from '../src/roller.js';

test('rolls two d20s as separate dice and adds their values', () => {
  const draws = [6, 19];
  const pool = new Map([[20, 2]]);
  const results = rollPool(pool, () => draws.shift());
  assert.equal(describePool(pool), '2d20');
  assert.deepEqual(results, [{ sides: 20, value: 7 }, { sides: 20, value: 20 }]);
  assert.equal(sumRoll(results), 27);
});

test('limits each type independently and rolls the full 56-die pool', () => {
  const pool = new Map();
  for (const sides of DICE) setCount(pool, sides, 10);
  setCount(pool, 3, 7);
  setCount(pool, 100, 1.5);
  const results = rollPool(pool, sides => sides - 1);
  assert.equal(pool.size, DICE.length);
  assert.equal(results.length, DICE.length * MAX_PER_TYPE);
  assert.equal(results.at(-1).value, 100);
  assert.equal(sumRoll(results), 1280);

  setCount(pool, 4, -1);
  assert.equal(pool.get(4), 0);
  assert.equal(rollPool(pool).length, 48);
});

test('real random results stay within the requested range for all die shapes', () => {
  const pool = new Map(DICE.map(sides => [sides, MAX_PER_TYPE]));
  for (let turn = 0; turn < 100; turn += 1) {
    for (const { sides, value } of rollPool(pool)) {
      assert.ok(Number.isInteger(value) && value >= 1 && value <= sides);
    }
  }
});
