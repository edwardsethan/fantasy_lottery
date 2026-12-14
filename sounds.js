(function (root) {
  "use strict";

  let context;
  let generation = 0;
  const active = new Set();

  function stop() {
    generation += 1;
    for (const oscillator of active) {
      oscillator.stop();
    }
    active.clear();
  }

  function note(frequency, start, duration, volume, type = "sine", endFrequency = frequency) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    active.add(oscillator);
    oscillator.onended = () => {
      active.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  async function play(effect) {
    const AudioContext = root.AudioContext || root.webkitAudioContext;
    if (!AudioContext) throw new Error("This browser does not support sound effects.");
    if (!context || context.state === "closed") context = new AudioContext();
    const currentGeneration = generation;
    if (context.state !== "running") await context.resume();
    if (currentGeneration !== generation) return;
    if (context.state !== "running") throw new Error("The browser could not start audio.");

    const now = context.currentTime;
    if (effect === "opening") {
      note(90, now, 1.8, 0.12, "sine", 170);
      for (let i = 0; i < 4; i += 1) note(220 + i * 35, now + i * 0.48, 0.3, 0.035, "triangle");
    } else if (effect === "reveal") {
      note(130, now, 0.65, 0.13, "sine", 65);
      [392, 523.25, 659.25].forEach((frequency, index) => note(frequency, now + index * 0.09, 0.8, 0.05, "triangle"));
    } else if (effect === "first" || effect === "finale") {
      note(110, now, 0.9, 0.13, "sine", 55);
      [261.63, 329.63, 392, 523.25].forEach((frequency, index) => {
        note(frequency, now + index * 0.12, 1.2, 0.055, "triangle");
        note(frequency * 2, now + index * 0.12, 0.8, 0.018, "sine");
      });
    } else {
      throw new Error(`Unknown sound effect: ${effect}`);
    }
  }

  root.LotterySounds = { play, stop };
})(window);
