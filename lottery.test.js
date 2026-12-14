"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { choose, draw, firstWeights, secondWeights, landingOdds } = require("./lottery.js");

const teams = firstWeights.map((_, team) => team);
const weightTotal = weights => weights.reduce((sum, weight) => sum + weight, 0);
const remainingTeams = (first, second) => teams.filter(team => team !== first && team !== second);
const drawProbability = (first, second) => {
  const remainingSecondTotal = weightTotal(secondWeights) - secondWeights[first];
  return firstWeights[first] / weightTotal(firstWeights) * secondWeights[second] / remainingSecondTotal;
};

test("first and second draw weights match the supplied odds", () => {
  assert.deepEqual(firstWeights, [120, 60, 12, 5, 2, 1]);
  assert.deepEqual(secondWeights, [90, 60, 24, 13, 8, 5]);
  assert.equal(weightTotal(firstWeights), 200);
  assert.equal(weightTotal(secondWeights), 200);
});

test("every ticket maps to its team according to its weight", () => {
  for (const weights of [firstWeights, secondWeights]) {
    const counts = weights.map(() => 0);
    for (let ticket = 0; ticket < 200; ticket += 1) counts[choose(weights, () => ticket)] += 1;
    assert.deepEqual(counts, weights);
  }
});

test("landing odds matrix reflects the draw rules and totals 100% for every pick", () => {
  const matrix = landingOdds();
  const expected = firstWeights.map(() => Array(firstWeights.length).fill(0));

  for (let first = 0; first < firstWeights.length; first += 1) {
    for (let second = 0; second < secondWeights.length; second += 1) {
      if (first === second) continue;
      const probability = drawProbability(first, second);
      [first, second, ...remainingTeams(first, second)].forEach((team, pick) => {
        expected[team][pick] += probability;
      });
    }
  }

  assert.equal(matrix.length, teams.length);
  matrix.forEach((row, team) => {
    assert.equal(row.length, teams.length);
    row.forEach((probability, pick) => {
      assert.ok(Math.abs(probability - expected[team][pick]) < 1e-12,
        `Team ${team + 1}, pick 1.0${pick + 1}: expected ${expected[team][pick]}, got ${probability}`);
    });
  });
  for (let pick = 0; pick < teams.length; pick += 1) {
    const total = matrix.reduce((sum, row) => sum + row[pick], 0);
    assert.ok(Math.abs(total - 1) < 1e-12, `Pick 1.0${pick + 1} totals ${total}`);
  }
});

test("landing odds update conditionally after picks are revealed", () => {
  const matrix = landingOdds([null, null, null, null, null, 5]);

  assert.equal(matrix[teams.length - 1][teams.length - 1], 1);
  assert.equal(matrix[teams.length - 1][0], 0);
  for (let pick = 0; pick < teams.length; pick += 1) {
    const total = matrix.reduce((sum, row) => sum + row[pick], 0);
    assert.ok(Math.abs(total - 1) < 1e-12, `Pick 1.0${pick + 1} totals ${total}`);
  }
  assert.throws(() => landingOdds([0, 0]), RangeError);
  assert.throws(() => landingOdds([null, null, null, null, null, 0]), RangeError);
});

test("every possible draw removes the winner and preserves the remaining order", () => {
  for (let firstTicket = 0; firstTicket < 200; firstTicket += 1) {
    const first = choose(firstWeights, () => firstTicket);
    const secondTotal = 200 - secondWeights[first];
    for (let secondTicket = 0; secondTicket < secondTotal; secondTicket += 1) {
      const tickets = [firstTicket, secondTicket];
      const totals = [];
      const result = draw(total => { totals.push(total); return tickets.shift(); });
      assert.deepEqual(totals, [200, secondTotal]);
      assert.equal(result[0], first);
      assert.equal(new Set(result).size, teams.length);
      assert.deepEqual(result.slice(2), remainingTeams(result[0], result[1]));
      assert.ok(result.indexOf(0) <= 2);
    }
  }
});

test("invalid random tickets fail explicitly", () => {
  assert.throws(() => choose(firstWeights, () => 200), RangeError);
  assert.throws(() => choose(firstWeights, () => -1), RangeError);
});

test("10,000 simulated lotteries match expected landing probabilities", t => {
  const simulations = 10000;
  const counts = teams.map(() => teams.map(() => 0));
  const expected = teams.map(() => teams.map(() => 0));
  const initialSeed = randomBytes(4).readUInt32LE();
  let seed = initialSeed;
  const randomInt = max => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return Math.floor(((value ^ (value >>> 14)) >>> 0) / 0x100000000 * max);
  };

  for (let i = 0; i < simulations; i += 1) {
    draw(randomInt).forEach((team, pick) => { counts[team][pick] += 1; });
  }

  for (let first = 0; first < teams.length; first += 1) {
    for (let second = 0; second < teams.length; second += 1) {
      if (first === second) continue;
      const probability = drawProbability(first, second);
      [first, second, ...remainingTeams(first, second)].forEach((team, pick) => {
        expected[team][pick] += probability;
      });
    }
  }

  const graph = [`10,000 simulations (seed: ${initialSeed}); each = represents approximately 2.5 percentage points:`];
  counts.forEach((picks, team) => {
    graph.push(`Team ${team + 1}`);
    picks.forEach((count, pick) => {
      const percentage = count / simulations * 100;
      graph.push(`  1.0${pick + 1} | ${"=".repeat(Math.round(percentage / 2.5)).padEnd(40)} ${percentage.toFixed(2).padStart(6)}%`);
    });
  });
  graph.forEach(line => t.diagnostic(line));

  counts.forEach((picks, team) => {
    assert.equal(picks.reduce((sum, count) => sum + count, 0), simulations);
    picks.forEach((count, pick) => {
      assert.ok(Math.abs(count / simulations - expected[team][pick]) < 0.03,
        `Seed ${initialSeed}, team ${team + 1}, pick 1.0${pick + 1}: simulated ${(count / simulations * 100).toFixed(2)}%, expected ${(expected[team][pick] * 100).toFixed(2)}%`);
    });
  });
});
