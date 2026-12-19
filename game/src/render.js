// Rendering for Aurora Ridge Courier: a chase camera over a dawn valley,
// drawn entirely with canvas paths — no images, no network.

import { RINGS, RING_RADIUS, RUNWAY, terrainHeight, makeRng } from "./world.js";

export const W = 1280;
export const H = 720;
const FOCAL = 780;

function project(state, wx, wy, wz) {
  const dx = wx - state.x, dy = wy - state.y, dz = wz - state.z;
  const sin = Math.sin(state.heading), cos = Math.cos(state.heading);
  const fwd = dx * sin + dz * cos;
  const right = dx * cos - dz * sin;
  if (fwd < 8) return null;
  const sx = W / 2 + (right / fwd) * FOCAL;
  const horizon = H * 0.46 + state.pitch * 340;
  const sy = horizon - (dy / fwd) * FOCAL;
  // Bank the whole world a little against the roll for a flying feel.
  const a = -state.roll * 0.5;
  const cx = W / 2, cy = H * 0.52;
  const rx = sx - cx, ry = sy - cy;
  return {
    x: cx + rx * Math.cos(a) - ry * Math.sin(a),
    y: cy + rx * Math.sin(a) + ry * Math.cos(a),
    fwd,
    scale: FOCAL / fwd,
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = Array.isArray(p) ? p[0] : p.x;
    const y = Array.isArray(p) ? p[1] : p.y;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function groundColour(wx, wz, h, dist) {
  const fade = Math.min(1, dist / 5200);
  let base;
  if (wx < -720) base = [38, 92, 128];                       // sea
  else if (wx < -560) base = [214, 196, 150];                // beach
  else if (h > 430) base = [110, 112, 130];                  // rocky ridge
  else if (h > 130) base = [52, 96, 66];                     // pine slopes
  else {
    const field = Math.floor(wx / 260) + Math.floor(wz / 340);
    base = field % 3 === 0 ? [104, 142, 74] : field % 3 === 1 ? [128, 158, 82] : [88, 128, 70];
    const riverX = -330 + Math.sin(wz * 0.00055) * 190;
    if (Math.abs(wx - riverX) < 42) base = [64, 128, 168];  // river
  }
  const dawn = [244, 183, 140];
  const mix = fade * 0.34;
  const c = base.map((v, i) => Math.round(v + (dawn[i] - v) * mix));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function drawGround(ctx, state) {
  const sin = Math.sin(state.heading), cos = Math.cos(state.heading);
  const rows = [];
  for (let d = 30; d < 6800; d *= 1.16) rows.push(d);
  rows.push(6800);
  const cols = [];
  for (let l = -2400; l <= 2400; l += 200) cols.push(l);
  const worldAt = (d, l) => {
    const wx = state.x + sin * d + cos * l;
    const wz = state.z + cos * d - sin * l;
    return { wx, wz, wy: terrainHeight(wx, wz) };
  };
  for (let r = rows.length - 2; r >= 0; r--) {
    for (let c = 0; c < cols.length - 1; c++) {
      const corners = [
        worldAt(rows[r], cols[c]), worldAt(rows[r], cols[c + 1]),
        worldAt(rows[r + 1], cols[c + 1]), worldAt(rows[r + 1], cols[c]),
      ];
      const pts = corners.map((p) => project(state, p.wx, p.wy, p.wz));
      if (pts.some((p) => !p)) continue;
      const mid = corners[0];
      poly(ctx, pts, groundColour(mid.wx, mid.wz, mid.wy, rows[r]));
    }
  }
}

function drawRunway(ctx, state) {
  const hw = RUNWAY.width / 2;
  const corners = [
    [-hw, RUNWAY.z], [hw, RUNWAY.z],
    [hw, RUNWAY.z + RUNWAY.length], [-hw, RUNWAY.z + RUNWAY.length],
  ].map(([x, z]) => project(state, x, 10, z));
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, "#3c414d");
  // Centreline dashes and threshold bars.
  ctx.strokeStyle = "rgba(255,244,214,.92)";
  for (let i = 0; i < 12; i++) {
    const z0 = RUNWAY.z + 90 + i * 118;
    const a = project(state, 0, 11, z0);
    const b = project(state, 0, 11, z0 + 55);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(1, a.scale * 3.2);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const p = project(state, side * (hw + 14), 12, RUNWAY.z + i * (RUNWAY.length / 9));
      if (!p) continue;
      const r = Math.max(1.4, p.scale * 2.4);
      ctx.fillStyle = i % 2 ? "#ffd98a" : "#fff3cf";
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  // PAPI lights: two red, two white when on the glide path.
  for (let i = 0; i < 4; i++) {
    const p = project(state, -hw - 55 - i * 16, 14, RUNWAY.z + 260);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? "#ff5a4e" : "#ffffff";
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, p.scale * 3), 0, Math.PI * 2); ctx.fill();
  }
}

function drawSky(ctx, state, t) {
  const horizon = H * 0.46 + state.pitch * 340;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 60));
  grad.addColorStop(0, "#1d2a5e");
  grad.addColorStop(0.45, "#4a5f9e");
  grad.addColorStop(0.78, "#e88ca0");
  grad.addColorStop(1, "#f7c489");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Fading stars up top.
  const rnd = makeRng(77);
  ctx.fillStyle = "rgba(255,255,255,.75)";
  for (let i = 0; i < 90; i++) {
    const x = rnd() * W, y = rnd() * H * 0.3;
    ctx.globalAlpha = 0.25 + rnd() * 0.6;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // Aurora ribbons — the ridge's namesake.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 32) {
      const y = 52 + band * 30 + Math.sin(x * 0.004 + t * 0.25 + band * 1.6) * 26
        + Math.sin(x * 0.011 - t * 0.4) * 9;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = band === 1 ? "rgba(110,255,196,.34)" : "rgba(90,220,255,.22)";
    ctx.lineWidth = 17 - band * 4;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // Low sun over the sea, west of the route.
  const sunX = W * 0.16 - state.heading * 420;
  const sunY = horizon - 66;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  glow.addColorStop(0, "rgba(255,236,190,.95)");
  glow.addColorStop(0.18, "rgba(255,196,130,.55)");
  glow.addColorStop(1, "rgba(255,170,120,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = "#fff2cf";
  ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, Math.PI * 2); ctx.fill();

  // Far ridge silhouettes, parallaxed by heading.
  for (const [amp, colour, par] of [[120, "#5a6390", 260], [76, "#46507c", 430]]) {
    ctx.beginPath();
    ctx.moveTo(0, horizon + 4);
    for (let x = 0; x <= W; x += 26) {
      const wx = x + state.heading * par + state.x * 0.02;
      const y = horizon - 14 - Math.abs(Math.sin(wx * 0.006) * amp + Math.sin(wx * 0.017) * amp * 0.35);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, horizon + 4);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.75;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawRing(ctx, state, ring, index, t) {
  const p = project(state, ring.x, ring.y, ring.z);
  if (!p || p.fwd > 6500) return;
  const r = Math.max(4, RING_RADIUS * p.scale);
  const isNext = index === state.nextRing;
  const done = state.ringsDone[index];
  const missed = state.ringsMissed[index];
  const pulse = isNext ? 1 + Math.sin(t * 4) * 0.045 : 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-state.roll * 0.5);
  if (isNext) {
    const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.7);
    glow.addColorStop(0, "rgba(255,214,110,0)");
    glow.addColorStop(0.75, "rgba(255,214,110,.28)");
    glow.addColorStop(1, "rgba(255,214,110,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.7 * pulse, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineWidth = Math.max(2, r * 0.09);
  ctx.strokeStyle = done ? "rgba(120,255,170,.85)" : missed ? "rgba(255,110,100,.5)"
    : isNext ? "#ffd66e" : "rgba(190,220,255,.55)";
  ctx.beginPath();
  ctx.ellipse(0, 0, r * pulse, r * 0.96 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.strokeStyle = "rgba(255,255,255,.8)";
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.88 * pulse, r * 0.85 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Chevrons pointing through the ring.
  if (isNext && r > 26) {
    ctx.fillStyle = "#ffd66e";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.34, -r * 0.16);
      ctx.lineTo(s * r * 0.12, 0);
      ctx.lineTo(s * r * 0.34, r * 0.16);
      ctx.lineTo(s * r * 0.34, r * 0.05);
      ctx.lineTo(s * r * 0.24, 0);
      ctx.lineTo(s * r * 0.34, -r * 0.05);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  if (isNext) {
    ctx.font = "600 15px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(10,16,38,.55)";
    const label = `${ring.name} · ${Math.max(0, Math.round(p.fwd))} m`;
    const w = ctx.measureText(label).width + 18;
    ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - r - 34, w, 24, 12); ctx.fill();
    ctx.fillStyle = "#ffe9b0";
    ctx.fillText(label, p.x, p.y - r - 17);
  }
}

function drawScenery(ctx, state, scenery, t) {
  const items = [];
  for (const pine of scenery.pines) items.push({ kind: "pine", ...pine, y: terrainHeight(pine.x, pine.z) });
  for (const town of scenery.towns) items.push({ kind: "town", ...town, y: terrainHeight(town.x, town.z) });
  for (const b of scenery.balloons) items.push({ kind: "balloon", ...b, y: b.y + Math.sin(t * 0.5 + b.bob) * 9 });
  for (const bird of scenery.birds) {
    items.push({ kind: "bird", ...bird, x: bird.x + Math.sin(t * 0.3 + bird.phase) * 60, y: bird.y + Math.sin(t * 2 + bird.phase) * 4 });
  }
  for (const cloud of scenery.clouds) items.push({ kind: "cloud", ...cloud });
  const projected = items
    .map((it) => ({ it, p: project(state, it.x, it.y, it.z) }))
    .filter((e) => e.p && e.p.fwd < 6800 && e.p.x > -420 && e.p.x < W + 420)
    .sort((a, b) => b.p.fwd - a.p.fwd);

  for (const { it, p } of projected) {
    if (it.kind === "pine") {
      const h = it.h * p.scale;
      if (h < 2) continue;
      ctx.fillStyle = "#274d33";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h);
      ctx.lineTo(p.x - h * 0.32, p.y);
      ctx.lineTo(p.x + h * 0.32, p.y);
      ctx.closePath(); ctx.fill();
    } else if (it.kind === "town") {
      const rnd = makeRng(it.seed);
      for (let i = 0; i < it.lights; i++) {
        const lx = p.x + (rnd() - 0.5) * it.size * p.scale;
        const ly = p.y + (rnd() - 0.5) * it.size * 0.22 * p.scale;
        ctx.fillStyle = rnd() < 0.8 ? "rgba(255,205,120,.95)" : "rgba(190,225,255,.95)";
        const r = Math.max(0.8, p.scale * 1.7);
        ctx.beginPath(); ctx.arc(lx, ly, r, 0, Math.PI * 2); ctx.fill();
      }
    } else if (it.kind === "balloon") {
      const r = 26 * p.scale;
      if (r < 3) continue;
      ctx.fillStyle = `hsl(${it.hue} 72% 58%)`;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.82, r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.55)";
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.3, r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(40,30,20,.7)";
      ctx.lineWidth = Math.max(1, p.scale);
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.4, p.y + r * 0.8); ctx.lineTo(p.x - r * 0.22, p.y + r * 1.35);
      ctx.moveTo(p.x + r * 0.4, p.y + r * 0.8); ctx.lineTo(p.x + r * 0.22, p.y + r * 1.35);
      ctx.stroke();
      ctx.fillStyle = "#7a5230";
      ctx.fillRect(p.x - r * 0.26, p.y + r * 1.32, r * 0.52, r * 0.4);
    } else if (it.kind === "bird") {
      const s = Math.max(2, 7 * p.scale);
      const flap = Math.sin(t * 9 + it.phase) * s * 0.55;
      ctx.strokeStyle = "rgba(30,36,58,.85)";
      ctx.lineWidth = Math.max(1, p.scale * 1.4);
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap);
      ctx.quadraticCurveTo(p.x, p.y + s * 0.3, p.x + s, p.y - flap);
      ctx.stroke();
    } else if (it.kind === "cloud") {
      const r = it.r * p.scale * 0.62;
      if (r < 6 || p.fwd < 650) continue;
      ctx.fillStyle = it.shade < 0.5 ? "rgba(255,214,196,.34)" : "rgba(238,230,248,.3)";
      for (const [ox, oy, orr] of [[0, 0, 1], [-0.55, 0.14, 0.68], [0.55, 0.12, 0.74], [0.1, -0.22, 0.6]]) {
        ctx.beginPath();
        ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.4, r * orr, r * orr * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function drawPlane(ctx, state, t) {
  const cx = W / 2 + state.roll * 46;
  const cy = H * 0.68 + state.pitch * 58 + Math.sin(t * 7) * (state.speed > 8 ? 1.1 : 0);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.roll * 0.72);

  // Wingtip contrails.
  if (state.speed > 42) {
    ctx.strokeStyle = "rgba(255,255,255,.4)";
    ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 252, 6);
      ctx.quadraticCurveTo(s * 300, 44, s * 330, 120);
      ctx.stroke();
    }
  }

  // Tailplane and fin.
  poly(ctx, [[-86, 46], [86, 46], [64, 66], [-64, 66]], "#c94f43");
  poly(ctx, [[-7, 18], [7, 18], [16, 58], [-16, 58]], "#e8e2d4");
  poly(ctx, [[0, -2], [13, 34], [-13, 34]], "#c94f43");

  // Main wing, ailerons deflect with roll input.
  const ail = state.rollInput * 13;
  poly(ctx, [[-268, -2], [-34, -26], [34, -26], [268, -2], [252, 20 + ail], [40, 8], [-40, 8], [-252, 20 - ail]], "#f2ead8");
  poly(ctx, [[-268, -2], [-196, -13], [-192, 14 - ail * 0.6], [-252, 20 - ail]], "#c94f43");
  poly(ctx, [[268, -2], [196, -13], [192, 14 + ail * 0.6], [252, 20 + ail]], "#c94f43");
  ctx.fillStyle = "rgba(30,40,70,.16)";
  ctx.fillRect(-250, 6, 500, 5);

  // Fuselage, seen from behind and above.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, "#d8cfb8");
  body.addColorStop(0.5, "#fffaf0");
  body.addColorStop(1, "#cfc4a8");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 2, 35, 78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c94f43";
  ctx.beginPath();
  ctx.ellipse(0, 44, 30, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fffaf0";
  ctx.font = "700 17px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("✉", 0, 52);

  // Canopy with dawn glint, instruments lit inside.
  const canopy = ctx.createLinearGradient(-20, -58, 20, -6);
  canopy.addColorStop(0, "#bfe3ff");
  canopy.addColorStop(0.55, "#3d6ea8");
  canopy.addColorStop(1, "#1d3557");
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(0, -34, 21, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(140,255,190,.9)";
  ctx.fillRect(-13, -30, 7, 4);
  ctx.fillRect(5, -30, 7, 4);
  ctx.fillStyle = "rgba(255,214,110,.95)";
  ctx.fillRect(-4, -20, 8, 4);
  ctx.fillStyle = "rgba(255,255,255,.65)";
  ctx.beginPath();
  ctx.ellipse(-8, -48, 6, 15, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Propeller blur at the nose.
  if (state.throttle > 0.03 || state.speed > 6) {
    ctx.strokeStyle = "rgba(240,244,255,.4)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, -76, 74, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(60,64,80,.55)";
    ctx.lineWidth = 5;
    const pa = t * (14 + state.throttle * 40);
    ctx.beginPath();
    ctx.moveTo(Math.cos(pa) * 70, -76 + Math.sin(pa) * 13);
    ctx.lineTo(-Math.cos(pa) * 70, -76 - Math.sin(pa) * 13);
    ctx.stroke();
  }
  ctx.fillStyle = "#8a2f28";
  ctx.beginPath(); ctx.ellipse(0, -76, 11, 9, 0, 0, Math.PI * 2); ctx.fill();

  // Navigation lights and strobe.
  const blink = (t % 1.2) < 0.12;
  ctx.fillStyle = "#ff4b3e";
  ctx.beginPath(); ctx.arc(-262, 8, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3eff7a";
  ctx.beginPath(); ctx.arc(262, 8, 5.5, 0, Math.PI * 2); ctx.fill();
  if (blink) {
    ctx.fillStyle = "rgba(255,255,255,.95)";
    ctx.beginPath(); ctx.arc(0, 62, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function tape(ctx, x, y, w, h, label, value, unit, min, max, fmt) {
  ctx.fillStyle = "rgba(9,14,34,.62)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = "rgba(160,200,255,.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#9fc2ff";
  ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + 17);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 25px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(fmt(value), x + w / 2, y + 45);
  ctx.fillStyle = "#c8d8f5";
  ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(unit, x + w / 2, y + 61);
  const frac = Math.max(0, Math.min(1, (value - min) / (max - min)));
  ctx.fillStyle = "rgba(255,255,255,.18)";
  ctx.fillRect(x + 10, y + h - 12, w - 20, 4);
  ctx.fillStyle = "#ffd66e";
  ctx.fillRect(x + 10, y + h - 12, (w - 20) * frac, 4);
}

export function drawHud(ctx, state, t) {
  const headingDeg = ((state.heading * 180 / Math.PI) % 360 + 360) % 360;
  tape(ctx, 26, 24, 118, 84, "ALTITUDE", state.y, "metres", 0, 1100, (v) => String(Math.round(v)));
  tape(ctx, 158, 24, 118, 84, "AIRSPEED", state.speed * 3.6, "km/h", 0, 320, (v) => String(Math.round(v)));
  tape(ctx, W - 144, 24, 118, 84, "HEADING", headingDeg, "degrees", 0, 360,
    (v) => String(Math.round(v)).padStart(3, "0") + "°");

  // Compass strip across the top centre.
  ctx.fillStyle = "rgba(9,14,34,.62)";
  ctx.beginPath(); ctx.roundRect(W / 2 - 210, 24, 420, 44, 10); ctx.fill();
  ctx.strokeStyle = "rgba(160,200,255,.35)"; ctx.stroke();
  ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 15) {
    const deg = Math.round((headingDeg + d) / 15) * 15;
    const x = W / 2 + (deg - headingDeg) * 3.4;
    if (x < W / 2 - 200 || x > W / 2 + 200) continue;
    const norm = ((deg % 360) + 360) % 360;
    const label = norm === 0 ? "N" : norm === 90 ? "E" : norm === 180 ? "S" : norm === 270 ? "W"
      : norm % 30 === 0 ? String(norm / 10) : "";
    ctx.fillStyle = norm === 0 ? "#ffd66e" : "#dbe8ff";
    ctx.font = norm % 90 === 0 ? "700 17px 'Segoe UI', sans-serif" : "600 12px 'Segoe UI', sans-serif";
    ctx.fillText(label, x, 52);
    ctx.fillRect(x - 1, 56, 2, 7);
  }
  ctx.fillStyle = "#ffd66e";
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 24); ctx.lineTo(W / 2 + 7, 24); ctx.lineTo(W / 2, 34);
  ctx.closePath(); ctx.fill();

  // Artificial horizon, bottom left.
  const hx = 92, hy = H - 92, hr = 58;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-state.roll);
  const pitchPx = state.pitch * 130;
  ctx.fillStyle = "#3d6ea8";
  ctx.fillRect(-hr - 20, -hr - 30 + pitchPx, (hr + 20) * 2, hr + 30);
  ctx.fillStyle = "#7a5a38";
  ctx.fillRect(-hr - 20, pitchPx, (hr + 20) * 2, hr + 30);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-hr, pitchPx - 1, hr * 2, 2);
  ctx.restore();
  ctx.strokeStyle = "rgba(200,220,255,.8)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#ffd66e";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx - 34, hy); ctx.lineTo(hx - 12, hy); ctx.lineTo(hx, hy + 8);
  ctx.lineTo(hx + 12, hy); ctx.lineTo(hx + 34, hy);
  ctx.stroke();

  // Route minimap, bottom right.
  const mx = W - 196, my = H - 236, mw = 164, mh = 204;
  ctx.fillStyle = "rgba(9,14,34,.62)";
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 12); ctx.fill();
  ctx.strokeStyle = "rgba(160,200,255,.35)"; ctx.stroke();
  ctx.fillStyle = "#9fc2ff";
  ctx.font = "600 11px 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("MAIL ROUTE", mx + 14, my + 20);
  const mapX = (x) => mx + mw / 2 + x * 0.11;
  const mapY = (z) => my + mh - 16 - (z / (RUNWAY.z + RUNWAY.length)) * (mh - 48);
  ctx.strokeStyle = "rgba(140,190,255,.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mapX(0), mapY(0));
  for (const ring of RINGS) ctx.lineTo(mapX(ring.x), mapY(ring.z));
  ctx.lineTo(mapX(0), mapY(RUNWAY.z + 700));
  ctx.stroke();
  RINGS.forEach((ring, i) => {
    ctx.fillStyle = state.ringsDone[i] ? "#5eff9a" : state.ringsMissed[i] ? "#ff7a6e"
      : i === state.nextRing ? "#ffd66e" : "#bcd6ff";
    ctx.beginPath(); ctx.arc(mapX(ring.x), mapY(ring.z), i === state.nextRing ? 6 : 4, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(mapX(0) - 3, mapY(RUNWAY.z) - 12, 6, 16);
  ctx.save();
  ctx.translate(mapX(state.x), mapY(state.z));
  ctx.rotate(state.heading);
  ctx.fillStyle = "#ffd66e";
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Score block under the compass.
  ctx.fillStyle = "rgba(9,14,34,.55)";
  ctx.beginPath(); ctx.roundRect(W / 2 - 210, 78, 420, 40, 10); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 19px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  ctx.fillText(
    `✉ ${state.ringsDone.filter(Boolean).length}/${RINGS.length} rings   ·   ${state.score} pts   ·   ${mins}:${String(secs).padStart(2, "0")}`,
    W / 2, 104);

  // Throttle and fuel, right side.
  for (const [label, frac, colour, yy] of [
    ["THR", state.throttle, "#ffd66e", H - 300],
    ["FUEL", state.fuel, state.fuel < 0.22 ? "#ff7a6e" : "#5eff9a", H - 262],
  ]) {
    ctx.fillStyle = "#c8d8f5";
    ctx.font = "600 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(label, W - 158, yy + 4);
    ctx.fillStyle = "rgba(9,14,34,.6)";
    ctx.beginPath(); ctx.roundRect(W - 150, yy - 7, 118, 13, 6); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(W - 150, yy - 7, 118 * Math.max(0, Math.min(1, frac)), 13, 6); ctx.fill();
  }

  // Guidance arrow toward the next ring (or the runway).
  const target = state.nextRing < RINGS.length ? RINGS[state.nextRing]
    : { x: 0, y: 120, z: RUNWAY.z + 500 };
  const tp = project(state, target.x, target.y, target.z);
  if (tp && (tp.x < 60 || tp.x > W - 60 || tp.y < 130 || tp.y > H - 60)) {
    const ax = Math.max(70, Math.min(W - 70, tp.x));
    const ay = Math.max(150, Math.min(H - 90, tp.y));
    const ang = Math.atan2(tp.y - ay, tp.x - ax);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = "#ffd66e";
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(-12, -13); ctx.lineTo(-5, 0); ctx.lineTo(-12, 13);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  if (state.stalled && (t % 0.8) < 0.5) {
    ctx.fillStyle = "#ff5a4e";
    ctx.font = "800 30px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("STALL — NOSE DOWN", W / 2, 168);
  }
  if (state.message && t < state.messageUntil) {
    ctx.font = "700 21px 'Segoe UI', sans-serif";
    ctx.fillStyle = "rgba(9,14,34,.66)";
    const w = ctx.measureText(state.message).width + 56;
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 132, w, 42, 21); ctx.fill();
    ctx.fillStyle = "#ffe9b0";
    ctx.font = "700 21px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.message, W / 2, 160);
  }
}

export function drawScene(ctx, state, scenery, t) {
  drawSky(ctx, state, t);
  drawGround(ctx, state);
  drawRunway(ctx, state);
  drawScenery(ctx, state, scenery, t);
  RINGS.forEach((ring, i) => drawRing(ctx, state, ring, i, t));
  drawPlane(ctx, state, t);
}
