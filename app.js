"use strict";

const STORAGE_KEY = "fantasy-draft-lottery-v1";
const defaultNames = Array.from({ length: 6 }, (_, index) => `Team ${index + 1}`);
const saved = localStorage.getItem(STORAGE_KEY);
let state = saved ? JSON.parse(saved) : { names: defaultNames, order: null, revealed: 0 };
if (!Array.isArray(state.logos)) state.logos = Array(6).fill("");
if ("commitment" in state || "proof" in state || "voiceURI" in state) {
  delete state.commitment;
  delete state.proof;
  delete state.voiceURI;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

const board = document.getElementById("board");
const landingOdds = Lottery.landingOdds();
const actionButton = document.getElementById("action-button");
const dialog = document.getElementById("details-dialog");
const teamInputs = document.getElementById("team-inputs");
const presentation = document.getElementById("presentation");
const revealCard = document.getElementById("reveal-card");
const presentationAction = document.getElementById("presentation-action");
const soundToggle = document.getElementById("sound-toggle");
const soundStatus = document.getElementById("sound-status");
let revealTimer = null;
let showingResult = false;

function renderSound() {
  const enabled = state.soundEnabled !== false;
  soundToggle.textContent = enabled ? "SOUND ON" : "SOUND OFF";
  soundToggle.setAttribute("aria-pressed", String(enabled));
}

function playSound(effect) {
  if (state.soundEnabled === false) return;
  LotterySounds.play(effect).catch(error => {
    state.soundEnabled = false;
    save();
    renderSound();
    soundStatus.textContent = `Sound unavailable: ${error.message} You can try turning it on again.`;
  });
}

soundToggle.addEventListener("click", () => {
  state.soundEnabled = state.soundEnabled === false;
  soundStatus.textContent = "";
  if (!state.soundEnabled) LotterySounds.stop();
  save();
  renderSound();
  if (state.soundEnabled) playSound("reveal");
});

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function randomInt(max) {
  const range = 0x100000000;
  const limit = range - (range % max);
  const value = new Uint32Array(1);
  do {
    crypto.getRandomValues(value);
  } while (value[0] >= limit);
  return value[0] % max;
}

function makeLogo(index, variant, source = state.logos[index]) {
  const badge = document.createElement("span");
  badge.className = `team-logo ${variant}`;
  if (!source) {
    badge.classList.add("placeholder-logo");
    badge.textContent = String(index + 1).padStart(2, "0");
    badge.setAttribute("aria-label", `Team ${index + 1}: no logo added`);
    return badge;
  }
  const img = document.createElement("img");
  img.alt = "";
  img.addEventListener("error", () => {
    badge.classList.add("logo-error");
    badge.textContent = "LOGO UNAVAILABLE";
    badge.setAttribute("aria-label", `Logo unavailable for ${state.names[index]}. Check the image link in lottery details.`);
    badge.title = "Logo unavailable. Check the image link in lottery details.";
  });
  img.src = source;
  badge.append(img);
  return badge;
}

function render() {
  const oddsMatrix = document.getElementById("odds-matrix");
  oddsMatrix.replaceChildren();
  state.names.forEach((name, index) => {
    const bestOdds = Math.max(...landingOdds[index]);
    const row = document.createElement("tr");
    const rank = document.createElement("span");
    rank.className = "odds-rank";
    rank.textContent = String(index + 1).padStart(2, "0");
    const team = document.createElement("span");
    team.className = "odds-team-name";
    team.textContent = name;
    const identity = document.createElement("div");
    identity.className = "matrix-team";
    identity.append(makeLogo(index, "matrix-logo"), rank, team);
    const identityCell = document.createElement("th");
    identityCell.scope = "row";
    identityCell.className = "matrix-team-cell";
    identityCell.append(identity);
    row.append(identityCell);
    landingOdds[index].forEach((probability, pick) => {
      const cell = document.createElement("td");
      cell.className = `matrix-odds${pick === 0 ? " is-first-pick" : ""}${probability === bestOdds ? " is-best-odds" : ""}`;
      cell.textContent = `${(probability * 100).toFixed(1)}%`;
      row.append(cell);
    });
    oddsMatrix.append(row);
  });
  board.replaceChildren();
  for (let pick = 5; pick >= 0; pick -= 1) {
    const revealed = state.order && pick >= 6 - state.revealed;
    const card = document.createElement("div");
    card.className = `pick-card${revealed ? " is-revealed" : ""}${revealed && pick === 0 ? " is-first" : ""}`;
    const pickLabel = document.createElement("span");
    pickLabel.className = "pick-label";
    pickLabel.textContent = `PICK 1.0${pick + 1}`;
    const team = document.createElement("strong");
    team.textContent = revealed ? state.names[state.order[pick]] : "???";
    const marker = document.createElement("span");
    marker.className = "pick-marker";
    marker.textContent = revealed ? "REVEALED" : "LOCKED";
    card.append(pickLabel);
    if (revealed) card.append(makeLogo(state.order[pick], "board-logo"));
    card.append(team, marker);
    board.append(card);
  }

  document.getElementById("progress").textContent = `${state.revealed} OF 6 PICKS REVEALED`;
  document.getElementById("progress-bar").style.width = `${state.revealed / 6 * 100}%`;
  document.getElementById("status").textContent = !state.order ? "AWAITING THE DRAW" : state.revealed === 6 ? "LOTTERY COMPLETE" : "THE REVEAL IS UNDERWAY";
  if (!state.order) {
    document.getElementById("stage-label").textContent = "THE MOMENT IS ALMOST HERE";
    document.getElementById("stage-number").textContent = "✦";
    document.getElementById("stage-team").textContent = "Ready for the lottery?";
    document.getElementById("stage-caption").textContent = "Draw the results, then reveal the draft order one pick at a time.";
    actionButton.innerHTML = 'DRAW THE LOTTERY <span aria-hidden="true">→</span>';
    actionButton.disabled = false;
  } else if (state.revealed === 0) {
    document.getElementById("stage-label").textContent = "THE RESULTS ARE LOCKED IN";
    document.getElementById("stage-number").textContent = "✦";
    document.getElementById("stage-team").textContent = "Let the reveal begin.";
    document.getElementById("stage-caption").textContent = "The draft order has been drawn. First up: pick 1.06.";
    actionButton.innerHTML = 'ENTER THE PRESENTATION <span aria-hidden="true">→</span>';
    actionButton.disabled = false;
  } else {
    const pick = 6 - state.revealed;
    document.getElementById("stage-label").textContent = pick === 0 ? "THE FIRST OVERALL PICK BELONGS TO" : "THE NEXT PICK BELONGS TO";
    document.getElementById("stage-number").textContent = `1.0${pick + 1}`;
    document.getElementById("stage-team").textContent = state.names[state.order[pick]];
    document.getElementById("stage-caption").textContent = pick === 0 ? "The wait is over. Your draft order is set." : `With the 1.0${pick + 1} pick in the draft.`;
    actionButton.innerHTML = pick === 0 ? 'VIEW THE PRESENTATION <span aria-hidden="true">→</span>' : 'RESUME THE PRESENTATION <span aria-hidden="true">→</span>';
    actionButton.disabled = false;
  }
}

function renderInputs() {
  teamInputs.replaceChildren();
  state.names.forEach((name, index) => {
    const row = document.createElement("div");
    row.className = "odds-row";
    const fields = document.createElement("div");
    fields.className = "team-fields";
    const label = document.createElement("label");
    label.className = "team-field";
    const number = document.createElement("span");
    number.textContent = String(index + 1).padStart(2, "0");
    const input = document.createElement("input");
    input.value = name;
    input.maxLength = 40;
    input.required = true;
    input.className = "team-name-input";
    input.setAttribute("aria-label", `Team ${index + 1} name`);
    label.append(number, input);
    const logoField = document.createElement("div");
    logoField.className = "logo-field";
    const preview = document.createElement("span");
    preview.className = "logo-preview";
    preview.append(makeLogo(index, "preview-logo"));
    const logoInput = document.createElement("input");
    logoInput.className = "logo-input";
    logoInput.type = "text";
    logoInput.placeholder = "Logo URL or image path (optional)";
    logoInput.value = state.logos[index] || "";
    logoInput.setAttribute("aria-label", `Team ${index + 1} logo URL or image path`);
    logoInput.addEventListener("change", () => {
      preview.replaceChildren(makeLogo(index, "preview-logo", logoInput.value.trim()));
    });
    logoField.append(preview, logoInput);
    fields.append(label, logoField);
    const first = document.createElement("span");
    first.textContent = `${Lottery.firstWeights[index] / 2}%`;
    const second = document.createElement("span");
    second.textContent = `${Lottery.secondWeights[index] / 2}%`;
    row.append(fields, first, second);
    teamInputs.append(row);
  });
}

function renderPresentation() {
  const completed = state.revealed === 6 && !showingResult;
  const pick = showingResult ? 6 - state.revealed : 5 - state.revealed;
  const oddsPick = completed ? 0 : pick;
  const knownPicks = Array(6).fill(null);
  if (completed) {
    state.order.forEach((team, index) => { knownPicks[index] = team; });
  } else {
    for (let index = oddsPick + 1; index < 6; index += 1) {
      if (index >= 6 - state.revealed) knownPicks[index] = state.order[index];
    }
  }
  const conditionalOdds = Lottery.landingOdds(knownPicks);
  const scene = presentation.querySelector(".presentation-scene");
  scene.classList.toggle("is-finale", completed);
  scene.classList.toggle("is-grand-prize", showingResult && pick === 0);
  document.getElementById("presentation-round").textContent = completed ? "THE FINAL ORDER" : `PICK 0${pick + 1} / 06`;
  revealCard.className = "reveal-card";
  if (showingResult) revealCard.classList.add("revealed");
  if (showingResult && pick === 0) revealCard.classList.add("grand-prize");
  revealCard.hidden = completed;
  document.getElementById("envelope-seal").hidden = showingResult || completed;
  const finale = document.getElementById("finale");
  finale.hidden = !completed;
  const finaleBoard = document.getElementById("finale-board");
  finaleBoard.replaceChildren();
  if (completed) {
    state.order.forEach((teamIndex, index) => {
      const row = document.createElement("div");
      row.className = `finale-row${index === 0 ? " finale-first" : ""}`;
      row.style.setProperty("--row-index", index);
      const number = document.createElement("span");
      number.className = "finale-number";
      number.textContent = `1.0${index + 1}`;
      const team = document.createElement("strong");
      team.textContent = state.names[teamIndex];
      const label = document.createElement("span");
      label.className = "finale-pick-label";
      label.textContent = index === 0 ? "FIRST OVERALL" : `PICK 0${index + 1}`;
      row.append(number, makeLogo(teamIndex, "finale-logo"), team, label);
      finaleBoard.append(row);
    });
  }
  document.getElementById("presentation-title").innerHTML = completed ? 'THE ORDER IS SET<span>.</span>' : 'THE REVEAL<span>.</span>';
  document.getElementById("presentation-subtitle").textContent = completed
    ? "Six picks. Six futures. The draft starts now."
    : "Six teams. One future. Let's find out who's on the clock.";
  document.getElementById("reveal-overline").textContent = completed ? "THE LOTTERY IS COMPLETE" : showingResult ? "WITH THE PICK" : "UP NEXT";
  document.getElementById("reveal-pick").textContent = completed ? "✦" : `1.0${pick + 1}`;
  const logo = document.getElementById("reveal-logo");
  logo.replaceChildren();
  if (showingResult) logo.append(makeLogo(state.order[pick], "presentation-logo"));
  document.getElementById("reveal-team").textContent = completed ? "THE FUTURE AWAITS" : showingResult ? state.names[state.order[pick]] : "WHO WILL IT BE?";
  document.getElementById("reveal-caption").textContent = completed ? "YOUR DRAFT ORDER IS READY" : showingResult ? (pick === 0 ? "THE FIRST OVERALL PICK" : "IS ON THE CLOCK") : "THE ENVELOPE IS SEALED";
  document.getElementById("presentation-count").textContent = String(completed ? 6 : showingResult ? state.revealed : state.revealed + 1).padStart(2, "0");
  presentationAction.disabled = false;
  presentationAction.innerHTML = completed
    ? 'EXIT PRESENTATION <span aria-hidden="true">→</span>'
    : showingResult && pick === 0 ? 'REVEAL THE FINAL BOARD <span aria-hidden="true">→</span>'
    : showingResult ? `CONTINUE TO PICK 1.0${pick} <span aria-hidden="true">→</span>` : `REVEAL PICK 1.0${pick + 1} <span aria-hidden="true">→</span>`;
  document.getElementById("presentation-hint").textContent = completed
    ? "THE FUTURE IS ON THE CLOCK."
    : showingResult && pick === 0 ? "THE LOTTERY IS COMPLETE." : "ONE PICK AT A TIME. THE MOMENT IS YOURS.";
  const oddsTitle = document.getElementById("broadcast-board-title");
  oddsTitle.textContent = completed ? "FINAL ORDER" : `PICK 1.0${oddsPick + 1}`;
  document.getElementById("presentation-odds-caption").textContent = completed
    ? "The draw is complete. The 1.01 winner is confirmed."
    : "Odds update as each revealed pick narrows the field.";
  const oddsList = document.getElementById("presentation-odds");
  oddsList.replaceChildren();
  oddsList.setAttribute("aria-label", completed ? "Final lottery odds" : `Conditional odds for pick 1.0${oddsPick + 1}`);
  const candidates = state.names
    .map((name, team) => ({ name, team, probability: conditionalOdds[team][oddsPick] }))
    .filter(candidate => candidate.probability > 0)
    .sort((left, right) => right.probability - left.probability || left.team - right.team);
  candidates.forEach(candidate => {
    const row = document.createElement("div");
    const winner = (showingResult && state.order[oddsPick] === candidate.team)
      || (completed && state.order[0] === candidate.team);
    row.className = `presentation-odds-row${winner ? " is-winner" : ""}`;
    row.setAttribute("role", "listitem");
    const identity = document.createElement("div");
    identity.className = "presentation-odds-team";
    identity.append(makeLogo(candidate.team, "presentation-odds-logo"));
    const name = document.createElement("strong");
    name.textContent = candidate.name;
    identity.append(name);
    const probability = document.createElement("span");
    probability.className = "presentation-odds-value";
    probability.textContent = `${(candidate.probability * 100).toFixed(2)}%`;
    row.append(identity, probability);
    oddsList.append(row);
  });
  const steps = document.getElementById("presentation-steps");
  steps.replaceChildren();
  for (let i = 0; i < 6; i += 1) {
    const step = document.createElement("span");
    step.className = i < state.revealed ? "done" : i === state.revealed ? "current" : "";
    step.textContent = `1.0${6 - i}`;
    steps.append(step);
  }
  steps.setAttribute("aria-label", `${state.revealed} of 6 picks revealed`);
}

actionButton.addEventListener("click", () => {
  if (!state.order) {
    state.order = Lottery.draw(randomInt);
    save();
    render();
  }
  showingResult = false;
  renderPresentation();
  presentation.showModal();
  presentationAction.focus();
});

presentationAction.addEventListener("click", () => {
  if (state.revealed === 6) {
    if (showingResult) {
      showingResult = false;
      renderPresentation();
      playSound("finale");
      document.getElementById("announcement").textContent = "The complete draft order is now displayed.";
    } else {
      presentation.close();
    }
    return;
  }
  if (showingResult) {
    showingResult = false;
    document.getElementById("announcement").textContent = "";
    renderPresentation();
    return;
  }
  presentationAction.disabled = true;
  presentationAction.textContent = "OPENING THE ENVELOPE...";
  document.getElementById("reveal-overline").textContent = "THE PICK IS IN";
  document.getElementById("reveal-caption").textContent = "OPENING THE ENVELOPE";
  revealCard.classList.add("opening");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reducedMotion) playSound("opening");
  else playSound(state.revealed === 5 ? "first" : "reveal");
  revealTimer = window.setTimeout(() => {
    revealTimer = null;
    state.revealed += 1;
    showingResult = true;
    save();
    render();
    renderPresentation();
    if (!reducedMotion) playSound(state.revealed === 6 ? "first" : "reveal");
    const team = state.names[state.order[6 - state.revealed]];
    document.getElementById("announcement").textContent = `Pick 1.0${7 - state.revealed}: ${team}`;
    presentationAction.focus();
  }, reducedMotion ? 100 : 2400);
});

presentation.addEventListener("close", () => {
  LotterySounds.stop();
  if (revealTimer !== null) {
    window.clearTimeout(revealTimer);
    revealTimer = null;
  }
  document.getElementById("announcement").textContent = "";
  showingResult = false;
});
document.getElementById("leave-presentation").addEventListener("click", () => presentation.close());

document.getElementById("settings-button").addEventListener("click", () => {
  renderInputs();
  dialog.showModal();
});
document.getElementById("close-details").addEventListener("click", () => dialog.close());
document.getElementById("save-button").addEventListener("click", () => {
  const inputs = [...teamInputs.querySelectorAll(".team-name-input")];
  const invalid = inputs.find(input => !input.value.trim());
  if (invalid) {
    invalid.setCustomValidity("Please enter a team name.");
    invalid.reportValidity();
    invalid.setCustomValidity("");
    return;
  }
  state.names = inputs.map(input => input.value.trim());
  state.logos = [...teamInputs.querySelectorAll(".logo-input")].map(input => input.value.trim());
  save();
  render();
  dialog.close();
});
document.getElementById("reset-button").addEventListener("click", () => {
  if (!confirm("Start a new lottery? The current results will be cleared.")) return;
  state.order = null;
  state.revealed = 0;
  save();
  render();
  renderSound();
  dialog.close();
});

render();
renderSound();
