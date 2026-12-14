(function (root) {
  "use strict";

  const firstWeights = [120, 60, 12, 5, 2, 1];
  const secondWeights = [90, 60, 24, 13, 8, 5];

  function choose(weights, randomInt) {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let ticket = randomInt(total);
    if (!Number.isInteger(ticket) || ticket < 0 || ticket >= total) {
      throw new RangeError("Random ticket is outside the lottery range.");
    }
    for (let i = 0; i < weights.length; i += 1) {
      if (ticket < weights[i]) return i;
      ticket -= weights[i];
    }
    throw new Error("Unable to select a lottery winner.");
  }

  function draw(randomInt) {
    const first = choose(firstWeights, randomInt);
    const remainingWeights = secondWeights.map((weight, index) => index === first ? 0 : weight);
    const second = choose(remainingWeights, randomInt);
    const remaining = firstWeights.map((_, index) => index).filter(index => index !== first && index !== second);
    return [first, second, ...remaining];
  }

  function landingOdds(knownPicks = []) {
    if (!Array.isArray(knownPicks) || knownPicks.length > firstWeights.length) {
      throw new TypeError("Known picks must be an array of team indexes.");
    }

    const observed = Array(firstWeights.length).fill(null);
    const usedTeams = new Set();
    knownPicks.forEach((team, pick) => {
      if (team === undefined || team === null) return;
      if (!Number.isInteger(team) || team < 0 || team >= firstWeights.length) {
        throw new RangeError("Known pick contains an invalid team index.");
      }
      if (usedTeams.has(team)) {
        throw new RangeError("A team cannot occupy multiple known picks.");
      }
      observed[pick] = team;
      usedTeams.add(team);
    });

    const odds = firstWeights.map(() => Array(firstWeights.length).fill(0));
    const firstTotal = firstWeights.reduce((sum, weight) => sum + weight, 0);
    const secondTotal = secondWeights.reduce((sum, weight) => sum + weight, 0);
    let matchingProbability = 0;

    for (let first = 0; first < firstWeights.length; first += 1) {
      const firstProbability = firstWeights[first] / firstTotal;
      const remainingSecondTotal = secondTotal - secondWeights[first];
      for (let second = 0; second < secondWeights.length; second += 1) {
        if (second === first) continue;
        const probability = firstProbability * secondWeights[second] / remainingSecondTotal;
        const remaining = firstWeights
          .map((_, index) => index)
          .filter(index => index !== first && index !== second);
        const order = [first, second, ...remaining];
        if (observed.some((team, pick) => team !== null && order[pick] !== team)) continue;
        matchingProbability += probability;
        order.forEach((team, pick) => {
          odds[team][pick] += probability;
        });
      }
    }

    if (matchingProbability === 0) {
      throw new RangeError("Known picks cannot occur in this lottery.");
    }

    odds.forEach(teamOdds => {
      teamOdds.forEach((probability, pick) => {
        teamOdds[pick] = probability / matchingProbability;
      });
    });
    return odds;
  }

  const lottery = { firstWeights, secondWeights, choose, draw, landingOdds };
  if (typeof module !== "undefined" && module.exports) module.exports = lottery;
  else root.Lottery = lottery;
})(typeof globalThis !== "undefined" ? globalThis : this);
