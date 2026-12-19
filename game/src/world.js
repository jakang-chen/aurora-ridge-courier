// Aurora Ridge Courier — the dawn mail route over a coastal ridge.
// The world is a long valley running north: sea on the west, pine ridge on
// the east, a river and a string of harbour towns below, and the home
// airstrip at the far end. Everything is generated from a fixed seed so a
// run (and a screenshot) is reproducible.

export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// The eight mail rings, in route order. x is metres east of the valley
// centreline, y is altitude in metres, z is metres along the route.
export const RINGS = [
  { x: 0,    y: 320, z: 1400,  name: "Harbour Gate" },
  { x: -260, y: 430, z: 3200,  name: "Lighthouse Turn" },
  { x: 300,  y: 520, z: 5100,  name: "Pine Saddle" },
  { x: -180, y: 610, z: 7100,  name: "Aurora Shelf" },
  { x: 240,  y: 480, z: 9200,  name: "River Bend" },
  { x: -320, y: 560, z: 11300, name: "Fog Bell" },
  { x: 120,  y: 400, z: 13400, name: "Orchard Row" },
  { x: 0,    y: 300, z: 15200, name: "Homecoming" },
];

export const RING_RADIUS = 95;      // metres — generous, this is a mail run
export const RUNWAY = { z: 17200, length: 1500, width: 90, heading: 0 };
export const ROUTE_END = RUNWAY.z + RUNWAY.length;

// Ground height under a point: valley floor near x=0, rising to the ridge
// in the east and falling to the sea in the west.
export function terrainHeight(x, z) {
  const ridge = Math.max(0, (x - 420) / 1500);
  const hills = Math.sin(z * 0.00045 + 1.7) * 60 + Math.sin(z * 0.0016) * 26;
  const east = ridge * ridge * 760 + Math.max(0, ridge) * hills;
  const west = x < -650 ? -40 : Math.max(0, (-x - 350) / 300) * -18;
  return Math.max(-40, east + west + 8);
}

export function buildScenery(seed = 20261219) {
  const rnd = makeRng(seed);
  const towns = [];
  for (let i = 0; i < 26; i++) {
    towns.push({
      x: -520 + rnd() * 760,
      z: 500 + rnd() * 16500,
      size: 60 + rnd() * 150,
      lights: 14 + Math.floor(rnd() * 30),
      seed: Math.floor(rnd() * 1e9),
    });
  }
  const pines = [];
  for (let i = 0; i < 420; i++) {
    const east = rnd() < 0.72;
    pines.push({
      x: east ? 260 + rnd() * 1050 : -620 + rnd() * 500,
      z: rnd() * 18500,
      h: 16 + rnd() * 26,
    });
  }
  const clouds = [];
  for (let i = 0; i < 70; i++) {
    clouds.push({
      x: -2600 + rnd() * 5200,
      y: 720 + rnd() * 620,
      z: rnd() * 19000,
      r: 130 + rnd() * 300,
      shade: rnd(),
    });
  }
  const balloons = [];
  for (let i = 0; i < 7; i++) {
    balloons.push({
      x: -700 + rnd() * 1400,
      y: 380 + rnd() * 420,
      z: 2400 + i * 2300 + rnd() * 900,
      hue: Math.floor(rnd() * 360),
      bob: rnd() * Math.PI * 2,
    });
  }
  const birds = [];
  for (let i = 0; i < 9; i++) {
    birds.push({ x: -500 + rnd() * 1000, y: 300 + rnd() * 350, z: 1500 + rnd() * 15000, phase: rnd() * 9 });
  }
  return { towns, pines, clouds, balloons, birds };
}

// Wind along the route: a gentle sea breeze with gusts near the ridge.
export function windAt(z, t) {
  const gust = Math.sin(t * 0.7 + z * 0.0004) + Math.sin(t * 1.9) * 0.5;
  return { cross: -3.2 + gust * 1.6, lift: Math.sin(t * 1.3 + z * 0.0008) * 0.9 };
}
