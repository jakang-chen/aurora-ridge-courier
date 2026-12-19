// Aurora Ridge Courier — fly the dawn mail route: thread eight glowing
// rings over a coastal valley, then land on the home strip before the
// harbour towns wake. Keyboard and mouse, fully offline.

import { RINGS, RING_RADIUS, RUNWAY, terrainHeight, buildScenery, windAt } from "./world.js";
import { drawScene, drawHud, W, H } from "./render.js";
import { SoundKit } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scenery = buildScenery();
const sound = new SoundKit();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

const keys = new Set();
let mouseSteer = false;
let mouseX = 0, mouseY = 0;

function freshState() {
  return {
    phase: "title",           // title | flying | landed | crashed | results
    x: 0, y: 330, z: -600,
    heading: 0, pitch: 0, roll: 0, rollInput: 0,
    speed: 46, throttle: 0.62, fuel: 1,
    vy: 0, elapsed: 0, score: 0, combo: 0,
    nextRing: 0,
    ringsDone: RINGS.map(() => false),
    ringsMissed: RINGS.map(() => false),
    message: "", messageUntil: 0,
    stalled: false, paused: false,
    landing: null, best: Number(localStorage.getItem("arc-best") || 0),
  };
}
let state = freshState();
let clock = 0;

function say(text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = clock + seconds;
}

function startRun() {
  const best = state.best;
  state = freshState();
  state.best = best;
  state.phase = "flying";
  sound.start();
  say("Dawn mail run — thread the golden rings!", 3.2);
}

function finishRun(kind, detail) {
  state.phase = "results";
  state.landing = { kind, detail };
  if (kind === "landed") {
    const timeBonus = Math.max(0, Math.round(900 - state.elapsed * 2.2));
    const fuelBonus = Math.round(state.fuel * 300);
    state.score += detail.points + timeBonus + fuelBonus;
    state.bonuses = { timeBonus, fuelBonus };
    sound.fanfare();
  } else {
    sound.thump();
  }
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem("arc-best", String(state.best));
  }
}

function step(dt) {
  if (state.phase !== "flying" || state.paused) return;
  state.elapsed += dt;

  // --- controls -----------------------------------------------------------
  let pitchIn = 0, rollIn = 0;
  if (keys.has("arrowup") || keys.has("w")) pitchIn -= 1;      // nose down
  if (keys.has("arrowdown") || keys.has("s")) pitchIn += 1;    // pull back, climb
  if (keys.has("arrowleft") || keys.has("a")) rollIn -= 1;
  if (keys.has("arrowright") || keys.has("d")) rollIn += 1;
  if (mouseSteer) {
    rollIn += Math.max(-1, Math.min(1, mouseX * 1.6));
    pitchIn += Math.max(-1, Math.min(1, mouseY * 1.6));
  }
  if (keys.has("shift")) state.throttle = Math.min(1, state.throttle + dt * 0.55);
  if (keys.has("control") || keys.has("c")) state.throttle = Math.max(0, state.throttle - dt * 0.55);
  if (keys.has(" ")) state.throttle = Math.min(1, state.throttle + dt * 0.9);
  state.rollInput = Math.max(-1, Math.min(1, rollIn));

  const targetRoll = state.rollInput * 0.85;
  state.roll += (targetRoll - state.roll) * Math.min(1, dt * 5);
  state.pitch += (pitchIn * 0.34 - state.pitch) * Math.min(1, dt * 3.2);
  state.heading += Math.sin(state.roll) * dt * 0.55;

  // --- flight model -------------------------------------------------------
  const wind = windAt(state.z, clock);
  const thrust = state.throttle * 30;
  const drag = 0.0042 * state.speed * state.speed + Math.abs(state.roll) * 2.4;
  const gravityAlong = -Math.sin(state.pitch) * 9.8;
  state.speed = Math.max(0, state.speed + (thrust - drag + gravityAlong) * dt);
  state.stalled = state.speed < 24 && state.y > terrainHeight(state.x, state.z) + 30;
  const lift = state.stalled ? -7.5 : Math.sin(state.pitch) * state.speed * 0.82;
  state.vy = lift + wind.lift;
  state.y += state.vy * dt;
  state.x += (Math.sin(state.heading) * state.speed + wind.cross * 0.35) * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;
  state.fuel = Math.max(0, state.fuel - dt * (0.0016 + state.throttle * 0.0042));
  if (state.fuel === 0) state.throttle = Math.max(0, state.throttle - dt * 0.4);
  state.y = Math.min(state.y, 1250);
  state.x = Math.max(-1900, Math.min(1900, state.x));

  // --- rings --------------------------------------------------------------
  if (state.nextRing < RINGS.length) {
    const ring = RINGS[state.nextRing];
    if (state.z >= ring.z) {
      const dx = state.x - ring.x, dy = state.y - ring.y;
      const off = Math.hypot(dx, dy);
      if (off <= RING_RADIUS) {
        state.ringsDone[state.nextRing] = true;
        state.combo += 1;
        const centre = Math.round(160 * (1 - off / RING_RADIUS));
        const gained = 220 + centre + state.combo * 25;
        state.score += gained;
        sound.chime(state.combo);
        say(off < 26 ? `Dead centre at ${ring.name}! +${gained}` : `${ring.name} delivered! +${gained}`);
      } else {
        state.ringsMissed[state.nextRing] = true;
        state.combo = 0;
        sound.miss();
        say(`Missed ${ring.name} — the next town still waits.`);
      }
      state.nextRing += 1;
      if (state.nextRing === RINGS.length) say("All mail away — line up on the home strip!", 3.4);
    }
  }

  // --- ground, runway, landing -------------------------------------------
  const ground = terrainHeight(state.x, state.z);
  const onStrip = Math.abs(state.x) < RUNWAY.width / 2 + 16
    && state.z > RUNWAY.z - 40 && state.z < RUNWAY.z + RUNWAY.length;
  if (state.y <= Math.max(ground, onStrip ? 12 : -999) + 6) {
    if (onStrip && state.nextRing >= RINGS.length - 2) {
      const sink = -state.vy;
      const centred = 1 - Math.abs(state.x) / (RUNWAY.width / 2 + 16);
      if (sink < 6.5 && state.speed < 58) {
        const quality = sink < 2.2 && centred > 0.72 ? "greased it on"
          : sink < 4 ? "a tidy arrival" : "a firm thump, but home";
        finishRun("landed", {
          quality,
          points: Math.round(500 + centred * 350 + Math.max(0, 260 - sink * 42)),
          sink, centred,
        });
      } else {
        finishRun("crashed", { quality: sink >= 6.5 ? "came down too hard" : "too fast for the strip" });
      }
    } else if (onStrip) {
      finishRun("crashed", { quality: "landed with mail still aboard" });
    } else {
      finishRun("crashed", { quality: state.x < -700 ? "ditched in the dawn sea" : "met the ridge" });
    }
  }
  if (state.z > RUNWAY.z + RUNWAY.length + 2600) {
    finishRun("crashed", { quality: "flew past home into the morning" });
  }
  sound.update(state.throttle, state.speed, state.phase === "flying");
}

// --- overlays -------------------------------------------------------------
function panel(x, y, w, h) {
  ctx.fillStyle = "rgba(8,12,32,.72)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,110,.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawTitle() {
  panel(W / 2 - 430, 92, 860, 470);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd66e";
  ctx.font = "800 62px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("AURORA RIDGE", W / 2, 182);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("COURIER", W / 2, 248);
  ctx.font = "400 21px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#dbe8ff";
  ctx.fillText("Fly the dawn mail run: thread eight golden rings over the coastal", W / 2, 300);
  ctx.fillText("valley, then land on the home strip before the towns wake.", W / 2, 330);
  ctx.font = "600 19px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#ffe9b0";
  const lines = [
    "↑ ↓  or  W S — pitch      ← →  or  A D — bank and turn",
    "Shift / Ctrl — throttle      Space — boost      Mouse — steer (click)",
    "P pause · M mute · R restart",
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 386 + i * 34));
  const pulse = 0.75 + Math.sin(clock * 3.4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = "#5eff9a";
  ctx.font = "800 27px 'Segoe UI', sans-serif";
  ctx.fillText("Press ENTER or click to take off", W / 2, 522);
  ctx.globalAlpha = 1;
  if (state.best > 0) {
    ctx.fillStyle = "#9fc2ff";
    ctx.font = "600 17px 'Segoe UI', sans-serif";
    ctx.fillText(`Best run so far: ${state.best} pts`, W / 2, 596);
  }
}

function grade() {
  const rings = state.ringsDone.filter(Boolean).length;
  if (state.landing?.kind !== "landed") return rings >= 6 ? "C" : "D";
  if (rings === 8 && state.score >= 3200) return "S";
  if (rings >= 7) return "A";
  if (rings >= 5) return "B";
  return "C";
}

function drawResults() {
  panel(W / 2 - 360, 110, 720, 470);
  ctx.textAlign = "center";
  const landed = state.landing?.kind === "landed";
  ctx.fillStyle = landed ? "#5eff9a" : "#ff8a7a";
  ctx.font = "800 48px 'Segoe UI', sans-serif";
  ctx.fillText(landed ? "MAIL DELIVERED" : "RUN OVER", W / 2, 196);
  ctx.fillStyle = "#dbe8ff";
  ctx.font = "400 22px 'Segoe UI', sans-serif";
  ctx.fillText(`You ${state.landing?.quality ?? "came home"}.`, W / 2, 240);
  const rings = state.ringsDone.filter(Boolean).length;
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  ctx.font = "600 21px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#ffffff";
  const rows = [
    `Rings threaded        ${rings} / ${RINGS.length}`,
    `Flight time           ${mins}:${String(secs).padStart(2, "0")}`,
    landed ? `Landing bonus         ${state.landing.points} pts` : "Landing bonus         —",
    landed ? `Time + fuel bonus     ${state.bonuses.timeBonus + state.bonuses.fuelBonus} pts` : "Time + fuel bonus     —",
  ];
  rows.forEach((row, i) => ctx.fillText(row, W / 2, 300 + i * 38));
  ctx.fillStyle = "#ffd66e";
  ctx.font = "800 40px 'Segoe UI', sans-serif";
  ctx.fillText(`${state.score} pts`, W / 2, 486);
  ctx.fillStyle = "#5eff9a";
  ctx.font = "800 30px 'Segoe UI', sans-serif";
  ctx.fillText(`Grade ${grade()}`, W / 2, 532);
  ctx.fillStyle = "#9fc2ff";
  ctx.font = "600 18px 'Segoe UI', sans-serif";
  ctx.fillText(`Best: ${state.best} pts   ·   Press ENTER to fly again`, W / 2, 560);
}

function draw() {
  drawScene(ctx, state, scenery, clock);
  if (state.phase === "flying" || state.phase === "results") drawHud(ctx, state, clock);
  if (state.phase === "title") drawTitle();
  if (state.phase === "results") drawResults();
  if (state.paused && state.phase === "flying") {
    panel(W / 2 - 190, H / 2 - 70, 380, 130);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 36px 'Segoe UI', sans-serif";
    ctx.fillText("PAUSED", W / 2, H / 2 - 6);
    ctx.font = "600 18px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#dbe8ff";
    ctx.fillText("Press P to keep flying", W / 2, H / 2 + 32);
  }
}

// --- input ----------------------------------------------------------------
addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) e.preventDefault();
  keys.add(key);
  if (key === "enter" && state.phase !== "flying") startRun();
  if (key === "r" && state.phase === "flying") startRun();
  if (key === "p" && state.phase === "flying") state.paused = !state.paused;
  if (key === "m") say(sound.toggleMute() ? "Sound off" : "Sound on", 1.4);
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener("pointermove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouseY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
});
canvas.addEventListener("pointerdown", () => {
  if (state.phase !== "flying") startRun();
  else { mouseSteer = !mouseSteer; say(mouseSteer ? "Mouse steering on" : "Mouse steering off", 1.4); }
});

// --- screenshot poses (real renders of this same code, fixed state) -------
if (shot) {
  clock = 4.2;
  if (shot === "flight") {
    Object.assign(state, {
      phase: "flying", x: -120, y: 455, z: 2600, heading: 0.06, pitch: 0.05,
      roll: -0.32, rollInput: -0.4, speed: 58, throttle: 0.78, elapsed: 74,
      score: 640, nextRing: 1, fuel: 0.86,
    });
    state.ringsDone[0] = true;
    say("Harbour Gate delivered! +335", 99);
  } else if (shot === "approach") {
    Object.assign(state, {
      phase: "flying", x: 36, y: 210, z: 15800, heading: -0.03, pitch: -0.07,
      roll: 0.1, rollInput: 0.12, speed: 41, throttle: 0.34, elapsed: 268,
      score: 2680, nextRing: 8, fuel: 0.41,
    });
    state.ringsDone = RINGS.map(() => true);
    say("All mail away — line up on the home strip!", 99);
  } else if (shot === "results") {
    Object.assign(state, {
      phase: "results", x: 8, y: 40, z: 17900, heading: 0, pitch: 0, roll: 0,
      speed: 22, throttle: 0.1, elapsed: 292, score: 3415, nextRing: 8, fuel: 0.36, best: 3415,
      landing: { kind: "landed", quality: "greased it on", points: 812 },
      bonuses: { timeBonus: 258, fuelBonus: 108 },
    });
    state.ringsDone = RINGS.map(() => true);
  }
  draw();
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
