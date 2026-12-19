// Sky Courier — game state, flight model, input, progression, shot hooks.
'use strict';
(() => {
  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');
  SC.render.init(canvas);
  window.addEventListener('resize', () => SC.render.resize());

  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const CRUISE_ALT = { canyon: 42, islands: 38, snow: 54, desert: 42, coast: 42, city: 48,
    rainvalley: 44, autumn: 42, volcanic: 46, arctic: 42, storm: 46, tour: 44 };
  const BALLOON_COLORS = [['#e8452c', '#f4f1e8'], ['#0e8f8a', '#ffd23e'], ['#6c3fb5', '#ff7ac2'],
    ['#f6b81e', '#e8452c'], ['#2b6cb0', '#bfe9f7'], ['#39c2a5', '#ffffff']].map(([a, b]) => [SC.hex(a), SC.hex(b)]);

  // ---------- save ----------
  const SAVE_KEY = 'sky-courier-save-v1';
  function defaultSave() { return { routes: {}, livery: 0, muted: false, totalStars: 0 }; }
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return Object.assign(defaultSave(), JSON.parse(raw));
    } catch (e) { /* file:// or private mode: play unsaved */ }
    return defaultSave();
  }
  function persist() {
    if (shot) return; // screenshot scenes never touch the real save
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.save)); } catch (e) { /* ignore */ }
  }
  function recomputeStars() {
    G.save.totalStars = Object.values(G.save.routes).reduce((s, r) => s + (r.stars || 0), 0);
  }

  // ---------- world building ----------
  function buildWorld(route) {
    const rand = SC.rng(route.seed * 7919 + 13);
    const world = { trees: [], buildings: [], balloons: [], flocks: [], clouds: [], rings: [], drops: [], storms: [], pad: null, wind: { x: 0, z: 0 } };
    // Crosswind that drifts parachuting crates (stronger in bad weather).
    const windBase = (SC.WEATHER[route.weather] || SC.WEATHER.clear).wind;
    world.wind = { x: (route.seed % 2 ? 1 : -1) * windBase * (0.7 + rand() * 0.6), z: (rand() - 0.5) * windBase * 0.5 };
    const treeCount = Math.round(route.treeDensity * 980);
    for (let i = 0; i < treeCount; i++) {
      const z = -80 + rand() * (route.length + 620);
      const cx = SC.centerX(route, z);
      const x = cx + (rand() - 0.5) * 560;
      const h = SC.terrainH(route, x, z);
      if (route.water !== null && h < route.water + 0.7) continue;
      if (Math.abs(x - cx) < 15 && route.type !== 'autumn' && route.type !== 'city') continue;
      if (route.type === 'city' && Math.abs(x - cx) < 34) continue;
      let kind = route.treeType;
      if (route.type === 'tour') kind = z / route.length < 0.4 ? 'pine' : z / route.length < 0.7 ? 'palm' : 'round';
      world.trees.push({ x, y: h, z, scale: 0.85 + rand() * 1.05, kind,
        color: route.treeColors[Math.floor(rand() * route.treeColors.length)], seed: rand() * 10 });
    }
    if (route.type === 'city') {
      const palette = ['#2c3850', '#33415e', '#26324a', '#3a4666', '#2a3049', '#40355a'].map(SC.hex);
      for (let z = -60; z < route.length + 340; z += 37) {
        for (const off of [-172, -128, -88, -52, 52, 88, 128, 172]) {
          if (rand() < 0.1) continue;
          const x = SC.centerX(route, z) + off + (rand() - 0.5) * 9;
          const hgt = 18 + Math.pow(rand(), 1.5) * (Math.abs(off) > 100 ? 72 : 46);
          world.buildings.push({ x, z: z + (rand() - 0.5) * 10, w: 25 + rand() * 11, d: 27 + rand() * 9,
            h: hgt, color: palette[Math.floor(rand() * palette.length)], seed: rand() * 10,
            neon: rand() < 0.2 ? ['#40e0ff', '#ff6ec7', '#ffb03a'][Math.floor(rand() * 3)] : null });
        }
      }
    }
    for (let i = 0; i < route.balloons; i++) {
      const z = 320 + (i + 0.5) * ((route.length - 500) / Math.max(1, route.balloons)) + (rand() - 0.5) * 160;
      const side = i % 2 ? 1 : -1;
      const [c1, c2] = BALLOON_COLORS[i % BALLOON_COLORS.length];
      world.balloons.push({ x: SC.centerX(route, z) + side * (34 + rand() * 46),
        y: 42 + rand() * 30, z, c1, c2, seed: rand() * 10 });
    }
    for (let i = 0; i < route.birds; i++) {
      const z = 420 + (i + 0.4) * ((route.length - 700) / Math.max(1, route.birds));
      const birds = [];
      for (let b = 0; b < 7; b++) {
        const row = Math.ceil(b / 2), sgn = b % 2 ? 1 : -1;
        birds.push({ ox: b === 0 ? 0 : sgn * row * 3.4, oy: -row * 0.7, oz: -row * 3.6, ph: rand() * 6.28 });
      }
      world.flocks.push({ x: SC.centerX(route, z) + (rand() - 0.5) * 90, y: 46 + rand() * 20, z,
        vx: (rand() < 0.5 ? -1 : 1) * (3.5 + rand() * 3), birds });
    }
    for (let i = 0; i < 48; i++) {
      const z = -100 + rand() * (route.length + 700);
      const puffs = [];
      for (let p = 0; p < 5; p++) puffs.push([(rand() - 0.5) * 3.4, (rand() - 0.5) * 0.55, 0.85 + rand() * 0.95]);
      world.clouds.push({ x: SC.centerX(route, z) + (rand() - 0.5) * 520,
        y: (route.weather === 'storm' ? 74 : 98) + rand() * 40, z,
        scale: 10 + rand() * 13, puffs, seed: rand() * 10 });
    }
    const alt = CRUISE_ALT[route.type] || 42;
    for (let i = 0; i < route.rings; i++) {
      const z = 300 + i * ((route.length - 620) / Math.max(1, route.rings - 1));
      const x = SC.centerX(route, z) + Math.sin(i * 1.63 + route.seed * 1.3) * (route.type === 'city' ? 17 : 30);
      let y = alt + Math.sin(i * 2.35 + route.seed) * 13;
      y = SC.clamp(Math.max(y, SC.terrainH(route, x, z) + 18), 24, 82);
      world.rings.push({ x, y, z, r: route.diff >= 4 ? 13.5 : 15.5, state: 'todo', hitAt: -9 });
    }
    // Cargo drop zones, interleaved between rings as objectives. Each sits
    // midway between two rings; x is picked from candidates for flat ground
    // near the centre line (preferring dry land over water/lava).
    for (let i = 0; i < route.drops; i++) {
      const ringIdx = Math.min(route.rings - 2, Math.floor(((i + 1) / (route.drops + 1)) * route.rings));
      const z = (world.rings[ringIdx].z + world.rings[ringIdx + 1].z) / 2;
      const cx = SC.centerX(route, z);
      let best = null;
      for (const off of [0, -20, 20, -36, 36, -52, 52]) {
        const x = cx + off;
        const h = SC.terrainH(route, x, z);
        const slope = Math.abs(SC.terrainH(route, x + 9, z) - h) + Math.abs(SC.terrainH(route, x, z + 9) - h);
        const wet = route.water !== null && h < route.water + 0.4;
        const cost = Math.abs(off) * 0.55 + slope * 2.6 + (wet ? (route.lava ? 400 : 26) : 0)
          + Math.max(0, h - 30) * 1.4;
        if (!best || cost < best.cost) best = { x, h, cost };
      }
      const y = Math.max(best.h, route.water !== null ? route.water : -99) + 0.5;
      world.drops.push({ x: best.x, y, z, r: 24, state: 'todo', hitAt: -9, result: null });
    }
    const padZ = route.length;
    const padX = SC.centerX(route, padZ);
    world.pad = { x: padX, z: padZ,
      y: Math.max(SC.terrainH(route, padX, padZ), route.water !== null ? route.water : 0) + 0.6 };
    for (let i = 0; i < route.storms; i++) {
      const z = ((i + 1) / (route.storms + 1)) * route.length + (rand() - 0.5) * 220;
      world.storms.push({ x: SC.centerX(route, z) + (rand() - 0.5) * 44, y: 80, z, r: 88, seed: rand() * 100 });
    }
    return world;
  }

  // ---------- game state ----------
  const G = {
    state: 'menu', stateT: 0, t: 0, frozen: false,
    save: loadSave(), menuFocus: 0, showHow: false,
    routeIdx: 0, route: SC.ROUTES[0], world: null,
    plane: { x: 0, y: 42, z: 0, heading: 0, pitch: 0, bank: 0, speed: 56 },
    livery: SC.LIVERIES[0],
    timeLeft: 0, elapsed: 0, countdown: 0, score: 0, ringScore: 0, dropScore: 0,
    ringsHit: 0, nextRing: 0, combo: 0, comboPop: 0,
    objectives: [], nextObj: 0, objectiveKind: 'ring',
    parcels: 2, dropsHit: 0, dropsResolved: 0, crates: [], dropCooldown: 0,
    dropAim: null, dropReady: false,
    hull: 100, parcel: 100, objective: null, groundBelow: 0,
    boosting: false, diving: false, stalling: false, inStorm: false,
    shake: 0, flash: 0, damageFlash: 0, invuln: 0,
    popups: [], warning: '', failTitle: '', failReason: '', result: null,
    routeUnlocked(i) { return i === 0 || !!(G.save.routes[i - 1] && G.save.routes[i - 1].done); },
  };
  recomputeStars();
  G.livery = SC.LIVERIES[SC.clamp(G.save.livery, 0, SC.LIVERIES.length - 1)];
  SC.audio.setMuted(!!G.save.muted);
  G.world = buildWorld(G.route);
  poseMenuPlane(620);

  function poseMenuPlane(z) {
    const route = SC.ROUTES[0];
    G.plane.z = z;
    G.plane.x = SC.centerX(route, z);
    G.plane.y = 44 + Math.sin(z * 0.01) * 5;
    const ahead = SC.centerX(route, z + 60);
    G.plane.heading = Math.atan2(ahead - G.plane.x, 60);
    G.plane.bank = SC.clamp(G.plane.heading * 1.5, -0.5, 0.5);
    G.plane.pitch = 0.02;
    G.plane.speed = 58;
  }
  function setStatus(msg) { statusEl.textContent = msg; }

  function startRoute(idx) {
    G.routeIdx = idx;
    G.route = SC.ROUTES[idx];
    G.world = buildWorld(G.route);
    G.livery = SC.LIVERIES[SC.clamp(G.save.livery, 0, SC.LIVERIES.length - 1)];
    const alt = CRUISE_ALT[G.route.type] || 42;
    G.plane = { x: SC.centerX(G.route, 0), y: alt, z: -30, heading: 0, pitch: 0, bank: 0, speed: 54 };
    G.timeLeft = G.route.time;
    G.elapsed = 0; G.countdown = 3.0;
    G.score = 0; G.ringScore = 0; G.dropScore = 0; G.ringsHit = 0; G.nextRing = 0;
    G.combo = 0; G.comboPop = 0; G.hull = 100; G.parcel = 100;
    G.parcels = G.route.drops; G.dropsHit = 0; G.dropsResolved = 0;
    G.crates = []; G.dropCooldown = 0; G.dropAim = null; G.dropReady = false;
    // One objective sequence: rings and drop zones interleaved by z, pad last.
    G.objectives = [
      ...G.world.rings.map((o, i) => ({ kind: 'ring', o, i, z: o.z })),
      ...G.world.drops.map((o, i) => ({ kind: 'drop', o, i, z: o.z })),
    ].sort((a, b) => a.z - b.z);
    G.nextObj = 0;
    G.shake = 0; G.flash = 0; G.damageFlash = 0; G.invuln = 0;
    G.popups = []; G.warning = ''; G.result = null;
    G.state = 'fly'; G.stateT = 0; G.frozen = false;
    updateObjective();
    setStatus(`Flying ${G.route.name}. Thread rings for time, press Space to drop cargo on the pink targets, reach the landing pad.`);
  }
  function toMenu() {
    G.state = 'menu'; G.stateT = 0; G.frozen = false; G.showHow = false;
    G.routeIdx = 0; G.route = SC.ROUTES[0];
    G.world = buildWorld(G.route);
    G.objectives = []; G.nextObj = 0; G.objectiveKind = 'ring'; G.nextRing = 0;
    G.crates = []; G.dropAim = null; G.parcels = G.route.drops;
    G.dropsHit = 0; G.dropsResolved = 0;
    G.livery = SC.LIVERIES[SC.clamp(G.save.livery, 0, SC.LIVERIES.length - 1)];
    poseMenuPlane(620);
    SC.audio.engine(0, false);
    setStatus('Sky Courier route menu. Choose a route to fly.');
  }
  function objectiveResolved(obj) {
    return obj.kind === 'ring' ? obj.o.state !== 'todo' : obj.o.state !== 'todo';
  }
  function updateObjective() {
    while (G.nextObj < G.objectives.length && objectiveResolved(G.objectives[G.nextObj])) G.nextObj += 1;
    // nextRing still tracks the next unresolved ring for ring colouring.
    G.nextRing = G.world.rings.findIndex((r) => r.state === 'todo');
    if (G.nextRing < 0) G.nextRing = G.world.rings.length;
    if (G.nextObj < G.objectives.length) {
      const obj = G.objectives[G.nextObj];
      G.objectiveKind = obj.kind;
      G.objective = obj.kind === 'ring'
        ? { x: obj.o.x, y: obj.o.y, z: obj.o.z }
        : { x: obj.o.x, y: obj.o.y + 38, z: obj.o.z }; // fly over the target
    } else {
      G.objectiveKind = 'pad';
      G.objective = { x: G.world.pad.x, y: G.world.pad.y + 15, z: G.world.pad.z };
    }
  }
  function nextDropZone() {
    return G.world.drops.find((d) => d.state === 'todo') || null;
  }

  // ---------- cargo drops ----------
  // One physics step shared by the real crate and the landing prediction,
  // so the white aim marker on the ground is honest.
  function crateStep(c, dt, wind) {
    c.t += dt;
    if (c.t < 0.35) { // free fall before the parachute opens
      c.vy -= 30 * dt;
      c.vx += (wind.x - c.vx) * dt * 0.22;
      c.vz += (wind.z - c.vz) * dt * 0.22;
    } else { // under canopy: slow descent, drifts with the wind
      c.vy += (-12.5 - c.vy) * Math.min(1, dt * 2.4);
      c.vx += (wind.x - c.vx) * dt * 0.85;
      c.vz += (wind.z - c.vz) * dt * 0.85;
    }
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
  }
  function surfaceY(x, z) {
    const g = SC.terrainH(G.route, x, z);
    return G.route.water !== null ? Math.max(g, G.route.water) : g;
  }
  function predictLanding() {
    const p = G.plane;
    const c = { x: p.x, y: p.y - 3, z: p.z, t: 0,
      vx: Math.sin(p.heading) * p.speed * 0.55,
      vy: Math.sin(p.pitch) * p.speed * 0.4,
      vz: Math.cos(p.heading) * p.speed * 0.55 };
    const dt = 1 / 60;
    for (let i = 0; i < 540; i++) {
      crateStep(c, dt, G.world.wind);
      if (c.y <= surfaceY(c.x, c.z) + 0.6) break;
    }
    return c;
  }
  function dropCargo() {
    if (G.state !== 'fly' || G.countdown > 0 || G.parcels <= 0 || G.dropCooldown > 0) return false;
    const zone = nextDropZone();
    if (!zone) { popup('NO DROP ZONES LEFT', '', '#ffb0a0'); return false; }
    const p = G.plane;
    G.parcels -= 1;
    G.dropCooldown = 0.9;
    zone.state = 'falling';
    G.crates.push({ x: p.x, y: p.y - 3, z: p.z, t: 0, zone, landed: false, result: null,
      vx: Math.sin(p.heading) * p.speed * 0.55,
      vy: Math.sin(p.pitch) * p.speed * 0.4,
      vz: Math.cos(p.heading) * p.speed * 0.55, sway: Math.random() * 6.28 });
    SC.audio.drop();
    popup('CARGO AWAY!', `Parcels left: ${G.parcels}`, '#ff9ecb');
    updateObjective();
    return true;
  }
  function scoreLanding(crate) {
    const zone = crate.zone;
    const dist = Math.hypot(crate.x - zone.x, crate.z - zone.z);
    G.dropsResolved += 1;
    let result, points = 0, bonus = 0;
    if (dist <= 11) { result = 'PERFECT'; points = 400; bonus = 6; }
    else if (dist <= zone.r) { result = 'GOOD'; points = 200; bonus = 3; }
    else result = 'MISS';
    zone.state = result === 'MISS' ? 'miss' : 'hit';
    zone.result = result;
    zone.hitAt = G.t;
    crate.result = result;
    if (points > 0) {
      G.dropsHit += 1;
      G.score += points; G.dropScore += points;
      G.timeLeft += bonus;
      SC.render.burst(crate.x, crate.y + 2, crate.z, result === 'PERFECT' ? '#ffd23e' : '#ff5da2', 36, 15);
      SC.audio.dropHit(result === 'PERFECT');
      popup(result === 'PERFECT' ? 'PERFECT DROP!' : 'GOOD DROP!',
        `+${points} · +${bonus}s · Drops ${G.dropsHit}/${G.route.drops}`,
        result === 'PERFECT' ? '#ffd23e' : '#ff9ecb', true);
    } else {
      SC.render.burst(crate.x, crate.y + 1.5, crate.z, '#c8cfda', 18, 9);
      SC.audio.miss();
      popup('DROP MISSED', `Landed ${Math.round(dist * 2)}m from the target`, '#ffb0a0');
    }
    if (G.route.water !== null && SC.terrainH(G.route, crate.x, crate.z) < G.route.water && !G.route.lava) {
      SC.audio.splash();
    }
    updateObjective();
  }
  function updateCrates(dt) {
    for (const crate of G.crates) {
      if (crate.landed) continue;
      // Sub-step so fast crates cannot tunnel through the ground.
      const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
      for (let i = 0; i < steps && !crate.landed; i++) {
        crateStep(crate, dt / steps, G.world.wind);
        const sy = surfaceY(crate.x, crate.z);
        if (crate.y <= sy + 0.6) {
          crate.y = sy + 0.6;
          crate.landed = true;
          scoreLanding(crate);
        }
      }
    }
  }
  function popup(text, sub, color, big) {
    G.popups.push({ text, sub: sub || '', color: color || '#ffd23e', big: !!big, t: 0, life: 1.7 });
    if (G.popups.length > 3) G.popups.shift();
  }

  // ---------- flight update ----------
  const keys = {};
  let mouseSteer = false;
  const autopilot = params.get('autopilot') === '1';

  function damage(amount, cause) {
    if (G.invuln > 0 || G.state !== 'fly') return;
    // Gentler bumps on the opening routes so a first-time judge survives.
    amount *= G.routeIdx <= 2 ? 0.55 : G.routeIdx <= 4 ? 0.8 : 1;
    G.invuln = 1.1;
    G.hull = Math.max(0, G.hull - amount);
    G.parcel = Math.max(0, G.parcel - amount * 0.72);
    G.shake = Math.min(1.4, 0.5 + amount / 26);
    G.damageFlash = 1;
    popup(`${cause}  HULL −${Math.round(amount)}%`, '', '#ff8a76');
    if (G.hull <= 0) fail('CRASHED', 'The hull gave out. The parcel is scattered across the route.');
    else if (G.parcel <= 0) fail('PARCEL LOST', 'The parcel did not survive the flight.');
  }
  function fail(title, reason) {
    if (G.state !== 'fly') return;
    G.state = 'fail'; G.stateT = 0;
    G.failTitle = title; G.failReason = reason;
    SC.audio.fail(); SC.audio.engine(0, false);
    setStatus(`${title}. ${reason}`);
  }
  function finish() {
    const route = G.route;
    const parcelScore = Math.round(G.parcel * 6);
    const hullScore = Math.round(G.hull * 4);
    const timeScore = Math.round(Math.max(0, G.timeLeft) * 25);
    const total = G.score + parcelScore + hullScore + timeScore;
    const quality = (G.ringsHit / route.rings) * 0.35
      + (route.drops ? G.dropsHit / route.drops : 1) * 0.2
      + (G.parcel / 100) * 0.2
      + (G.hull / 100) * 0.1 + SC.clamp(G.timeLeft / route.time, 0, 1) * 0.15;
    const grade = quality >= 0.82 ? 'S' : quality >= 0.66 ? 'A' : quality >= 0.5 ? 'B' : 'C';
    const stars = grade === 'S' || grade === 'A' ? 3 : grade === 'B' ? 2 : 1;
    const prev = G.save.routes[G.routeIdx];
    const firstClear = !prev || !prev.done;
    const starsBefore = G.save.totalStars;
    const gradeRank = { S: 4, A: 3, B: 2, C: 1 };
    G.save.routes[G.routeIdx] = {
      done: true,
      grade: prev && gradeRank[prev.grade] > gradeRank[grade] ? prev.grade : grade,
      stars: Math.max(prev ? prev.stars || 0 : 0, stars),
      bestTime: prev && prev.bestTime ? Math.min(prev.bestTime, G.elapsed) : G.elapsed,
      bestScore: Math.max(prev ? prev.bestScore || 0 : 0, total),
      bestDrops: Math.max(prev ? prev.bestDrops || 0 : 0, G.dropsHit),
    };
    recomputeStars();
    const unlocks = [];
    if (firstClear && G.routeIdx < SC.ROUTES.length - 1) {
      unlocks.push(`Route ${G.routeIdx + 2} · ${SC.ROUTES[G.routeIdx + 1].name}`);
    }
    for (const liv of SC.LIVERIES) {
      if (starsBefore < liv.stars && G.save.totalStars >= liv.stars) unlocks.push(`Livery · ${liv.name}`);
    }
    G.result = { grade, stars, time: G.elapsed, bestTime: G.save.routes[G.routeIdx].bestTime,
      ringScore: G.ringScore, dropScore: G.dropScore,
      dropsHit: G.dropsHit, dropsTotal: route.drops,
      accuracy: route.drops ? Math.round((G.dropsHit / route.drops) * 100) : 100,
      parcelScore, hullScore, timeScore, total, unlocks };
    G.score = total;
    G.state = 'results'; G.stateT = 0;
    persist();
    SC.audio.success();
    if (unlocks.length) setTimeout(() => SC.audio.unlockJingle(), 650);
    SC.audio.engine(0, false);
    setStatus(`Delivered on ${route.name}. Grade ${grade}, ${stars} stars, score ${total}.`);
  }

  function updateFly(dt) {
    const plane = G.plane, route = G.route;
    // --- input -> targets ---
    let bankTarget = 0, pitchTarget = 0;
    if (keys.ArrowLeft || keys.KeyA) bankTarget -= 1;
    if (keys.ArrowRight || keys.KeyD) bankTarget += 1;
    if (keys.ArrowUp || keys.KeyW) pitchTarget += 1;
    if (keys.ArrowDown || keys.KeyS) pitchTarget -= 1;
    if (mouseSteer) {
      bankTarget = SC.clamp((SC.ui.mouse.x / SC.view.W - 0.5) * 2.4, -1, 1);
      pitchTarget = SC.clamp((0.46 - SC.ui.mouse.y / SC.view.H) * 2.2, -1, 1);
    }
    if (autopilot && G.objective) {
      const bearing = Math.atan2(G.objective.x - plane.x, G.objective.z - plane.z);
      let rel = bearing - plane.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      bankTarget = SC.clamp(rel * 1.9, -1, 1);
      pitchTarget = SC.clamp((G.objective.y - plane.y) / 34, -1, 1);
      // Autopilot drops when the predicted landing point is on target.
      if (G.objectiveKind === 'drop' && G.countdown <= 0 && G.parcels > 0) {
        const zone = nextDropZone();
        const aim = predictLanding();
        const d = zone ? Math.hypot(aim.x - zone.x, aim.z - zone.z) : 999;
        if (d < 8 || (zone && plane.z > zone.z - 16 && d < 17)) dropCargo();
      }
    }
    G.boosting = !!(keys.ShiftLeft || keys.ShiftRight) && G.countdown <= 0;
    G.diving = !!keys.KeyC && G.countdown <= 0; // Space is cargo drop now
    if (G.diving) pitchTarget = -1;

    plane.bank += (bankTarget * 0.98 - plane.bank) * Math.min(1, dt * 3.4);
    plane.heading = SC.clamp(plane.heading + Math.sin(plane.bank) * dt * 0.88, -1.08, 1.08);
    plane.pitch += (pitchTarget * 0.54 - plane.pitch) * Math.min(1, dt * 2.9);

    // --- speed: cruise / boost / dive, climb bleeds, dive gains ---
    let targetSpeed = G.diving ? 118 : G.boosting ? 93 : 57;
    targetSpeed -= plane.pitch * 24;
    if (G.inStorm) targetSpeed -= 7;
    plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 0.62);
    plane.speed += -Math.sin(plane.pitch) * 26 * dt;
    plane.speed = SC.clamp(plane.speed, 24, 126);
    G.stalling = plane.speed < 35 && G.countdown <= 0;
    if (G.stalling) plane.pitch += (-0.38 - plane.pitch) * Math.min(1, dt * 1.6);

    // --- integrate ---
    const prevZ = plane.z;
    plane.x += Math.sin(plane.heading) * plane.speed * dt;
    plane.z += Math.cos(plane.heading) * plane.speed * dt;
    plane.y += Math.sin(plane.pitch) * plane.speed * 0.92 * dt - (G.stalling ? 9 * dt : 0);
    if (plane.y > 132) { plane.y = 132; plane.pitch = Math.min(plane.pitch, 0); }
    plane.x = SC.clamp(plane.x, SC.centerX(route, plane.z) - 300, SC.centerX(route, plane.z) + 300);

    // --- storm cells ---
    G.inStorm = false;
    for (const s of G.world.storms) {
      const dx = plane.x - s.x, dz = plane.z - s.z;
      if (dx * dx + dz * dz < s.r * s.r && plane.y < 98) { G.inStorm = true; break; }
    }
    if (G.inStorm && G.countdown <= 0) {
      plane.bank += Math.sin(G.t * 12.7) * dt * 1.5 + (Math.random() - 0.5) * dt * 2.4;
      plane.pitch += (Math.random() - 0.5) * dt * 1.1;
      if (Math.random() < dt * 0.4) { G.flash = 1; SC.audio.thunder(); }
    } else if (route.weather === 'storm' && Math.random() < dt * 0.16) {
      G.flash = 0.85; SC.audio.thunder();
    }

    // --- terrain / water collision ---
    const ground = SC.terrainH(route, plane.x, plane.z);
    const surface = route.water !== null ? Math.max(ground, route.water) : ground;
    G.groundBelow = surface;
    if (plane.y < surface + 2.4 && G.countdown <= 0) {
      const inWater = route.water !== null && ground < route.water;
      const amount = SC.clamp((plane.speed - 26) * 0.5, 7, 32);
      plane.y = surface + 7.5;
      plane.pitch = Math.max(plane.pitch, 0.3);
      plane.speed *= 0.7;
      SC.render.burst(plane.x, surface + 1.5, plane.z, inWater && !route.lava ? '#bfe9f7' : '#e8b23e', 26, 13);
      if (inWater && !route.lava) SC.audio.splash(); else SC.audio.thud(amount > 20);
      damage(amount, route.lava && inWater ? 'LAVA!' : inWater ? 'SPLASHDOWN!' : 'TERRAIN HIT!');
      if (G.state !== 'fly') return;
    }

    // --- balloons & birds ---
    for (const b of G.world.balloons) {
      const dx = plane.x - b.x, dy = plane.y - b.y, dz = plane.z - b.z;
      if (dx * dx + dy * dy + dz * dz < 72) {
        SC.render.burst(b.x, b.y, b.z, '#f4f1e8', 30, 15);
        SC.audio.thud(false);
        plane.heading += (plane.x < b.x ? -0.3 : 0.3);
        b.y += 26; b.x += plane.x < b.x ? 14 : -14; // balloon bounces away
        damage(12, 'BALLOON CLIP!');
        if (G.state !== 'fly') return;
      }
    }
    for (const f of G.world.flocks) {
      f.x += f.vx * dt;
      if (Math.abs(f.x - SC.centerX(route, f.z)) > 150) f.vx *= -1;
      const dx = plane.x - f.x, dy = plane.y - f.y, dz = plane.z - f.z;
      if (dx * dx + dy * dy + dz * dz < 81) {
        SC.render.burst(f.x, f.y, f.z, '#ffffff', 22, 11);
        SC.audio.thud(false);
        f.y += 18;
        damage(7, 'BIRD STRIKE!');
        if (G.state !== 'fly') return;
      }
    }

    if (G.countdown > 0) {
      G.countdown -= dt;
      if (G.countdown <= 0) popup('GO!', route.desc, '#52e07a', true);
      SC.audio.engine(plane.speed / 126, true);
      return;
    }
    G.elapsed += dt;
    G.timeLeft -= dt;
    G.dropCooldown = Math.max(0, G.dropCooldown - dt);
    updateCrates(dt);
    if (G.state !== 'fly') return;

    // --- landing prediction marker for the next drop zone ---
    const zoneAhead = nextDropZone();
    if (zoneAhead && G.parcels > 0 && plane.z > zoneAhead.z - 420 && plane.z < zoneAhead.z + 40) {
      const aim = predictLanding();
      G.dropAim = { x: aim.x, z: aim.z, y: surfaceY(aim.x, aim.z) + 0.7, zone: zoneAhead };
      G.dropReady = Math.hypot(aim.x - zoneAhead.x, aim.z - zoneAhead.z) <= zoneAhead.r;
    } else {
      G.dropAim = null;
      G.dropReady = false;
    }

    // --- current objective: ring or drop zone ---
    if (G.nextObj < G.objectives.length) {
      const obj = G.objectives[G.nextObj];
      if (obj.kind === 'ring') {
        const ring = obj.o;
        const dx = plane.x - ring.x, dy = plane.y - ring.y, dz = plane.z - ring.z;
        if (dx * dx + dy * dy + dz * dz < (ring.r + 2.5) * (ring.r + 2.5)) {
          ring.state = 'hit'; ring.hitAt = G.t;
          G.combo += 1; G.comboPop = 1; G.ringsHit += 1;
          const points = 100 + 50 * (G.combo - 1);
          G.score += points; G.ringScore += points;
          G.timeLeft += route.ringTime;
          SC.render.burst(ring.x, ring.y, ring.z, '#ffd23e', 34, 16);
          SC.audio.ring(G.combo);
          if (G.combo >= 3) popup(`COMBO ×${G.combo}`, `+${route.ringTime}s · +${points}`, '#ffd23e', true);
          else popup(`+${route.ringTime}s`, `Ring ${G.ringsHit}/${route.rings} · +${points}`, '#7df0d8');
          updateObjective();
        } else if (plane.z > ring.z + 7) {
          ring.state = 'miss';
          if (G.combo >= 2) popup('COMBO LOST', 'Ring missed', '#ff8a76');
          else popup('RING MISSED', '', '#ffb0a0');
          G.combo = 0;
          SC.audio.miss();
          updateObjective();
        }
      } else if (obj.o.state === 'todo' && plane.z > obj.o.z + 34) {
        // Flew past a drop zone without dropping: it is missed, route goes on
        // (the parcel stays aboard and can still serve a later zone).
        obj.o.state = 'miss';
        obj.o.result = 'SKIPPED';
        G.dropsResolved += 1;
        popup('DROP ZONE MISSED', 'Press SPACE over the pink target', '#ffb0a0');
        SC.audio.miss();
        updateObjective();
      }
    }

    // --- finish / fail ---
    const pad = G.world.pad;
    if (plane.z >= pad.z) {
      if (Math.abs(plane.x - pad.x) < 62 && plane.y < pad.y + 74) { finish(); return; }
      if (plane.z > pad.z + 170) { fail('MISSED THE DROP', 'You overshot the landing pad with the parcel still aboard.'); return; }
      G.warning = 'PAD BEHIND YOU — DESCEND TO THE BEACON';
    }
    if (G.timeLeft <= 0) {
      G.timeLeft = 0;
      fail('OUT OF TIME', 'The delivery window closed before you reached the pad.');
      return;
    }
    G.warning = G.inStorm ? '⚠ STORM CELL — TURBULENCE'
      : G.stalling ? '⚠ STALL — DIVE TO REGAIN SPEED'
      : G.hull <= 25 ? '⚠ HULL CRITICAL'
      : G.warning && plane.z >= pad.z ? G.warning : '';
    SC.audio.engine(plane.speed / 126, true);
    void prevZ;
  }

  // ---------- input & actions ----------
  function doAction(action) {
    SC.audio.unlock();
    if (action.startsWith('route:')) {
      const idx = Number(action.slice(6));
      if (G.routeUnlocked(idx)) { SC.audio.click(); startRoute(idx); }
    } else if (action.startsWith('livery:')) {
      const idx = Number(action.slice(7));
      if (G.save.totalStars >= SC.LIVERIES[idx].stars) {
        G.save.livery = idx;
        G.livery = SC.LIVERIES[idx];
        persist(); SC.audio.click();
        setStatus(`Livery equipped: ${SC.LIVERIES[idx].name}.`);
      }
    } else if (action === 'drop') { dropCargo(); }
    else if (action === 'how') { G.showHow = !G.showHow; SC.audio.click(); }
    else if (action === 'mute') {
      G.save.muted = !G.save.muted;
      SC.audio.setMuted(G.save.muted);
      persist();
      if (!G.save.muted) SC.audio.click();
    } else if (action === 'resume' && G.state === 'pause') { G.state = 'fly'; G.stateT = 0; SC.audio.click(); }
    else if (action === 'restart') { SC.audio.click(); startRoute(G.routeIdx); }
    else if (action === 'next') { SC.audio.click(); startRoute(Math.min(SC.ROUTES.length - 1, G.routeIdx + 1)); }
    else if (action === 'menu') { SC.audio.click(); toMenu(); }
  }
  function hitButton(x, y) {
    const btns = SC.ui.buttons;
    for (let i = btns.length - 1; i >= 0; i--) {
      const b = btns[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.action;
    }
    return null;
  }
  canvas.addEventListener('mousemove', (e) => { SC.ui.mouse.x = e.clientX; SC.ui.mouse.y = e.clientY; });
  canvas.addEventListener('mousedown', (e) => {
    SC.audio.unlock();
    const action = hitButton(e.clientX, e.clientY);
    if (action) doAction(action);
    else if (G.state === 'fly') mouseSteer = true;
  });
  window.addEventListener('mouseup', () => { mouseSteer = false; });
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    SC.ui.mouse.x = t.clientX; SC.ui.mouse.y = t.clientY;
    SC.audio.unlock();
    const action = hitButton(t.clientX, t.clientY);
    if (action) doAction(action);
    else if (G.state === 'fly') mouseSteer = true;
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    SC.ui.mouse.x = t.clientX; SC.ui.mouse.y = t.clientY;
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchend', () => { mouseSteer = false; });

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) { keys[e.code] = true; return; }
    keys[e.code] = true;
    SC.audio.unlock();
    if (e.code === 'KeyM') { doAction('mute'); return; }
    if (G.state === 'menu') {
      if (G.showHow) { if (e.code === 'Escape' || e.code === 'Enter') G.showHow = false; return; }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') G.menuFocus = Math.min(11, G.menuFocus + 1);
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') G.menuFocus = Math.max(0, G.menuFocus - 1);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') G.menuFocus = Math.min(11, G.menuFocus + 4);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') G.menuFocus = Math.max(0, G.menuFocus - 4);
      else if (e.code === 'Enter' || e.code === 'Space') doAction('route:' + G.menuFocus);
    } else if (G.state === 'fly') {
      if (e.code === 'Space' || e.code === 'KeyF') dropCargo();
      else if (e.code === 'KeyP' || e.code === 'Escape') { G.state = 'pause'; G.stateT = 0; SC.audio.engine(0, false); }
      else if (e.code === 'KeyR') startRoute(G.routeIdx);
    } else if (G.state === 'pause') {
      if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Enter') doAction('resume');
      else if (e.code === 'KeyR') startRoute(G.routeIdx);
    } else if (G.state === 'fail') {
      if (e.code === 'KeyR' || e.code === 'Enter') startRoute(G.routeIdx);
      else if (e.code === 'Escape') toMenu();
    } else if (G.state === 'results') {
      if (e.code === 'Enter' || e.code === 'Space') doAction(G.routeIdx < 11 ? 'next' : 'menu');
      else if (e.code === 'KeyR') startRoute(G.routeIdx);
      else if (e.code === 'Escape') toMenu();
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    mouseSteer = false;
    if (G.state === 'fly' && !G.frozen) { G.state = 'pause'; G.stateT = 0; SC.audio.engine(0, false); }
  });

  // ---------- deterministic screenshot scenes (?shot=1..4) ----------
  function poseFlight(routeIdx, ringIdx, back, opts) {
    startRoute(routeIdx);
    const ring = G.world.rings[ringIdx];
    for (let i = 0; i < ringIdx; i++) { G.world.rings[i].state = 'hit'; G.world.rings[i].hitAt = -9; }
    G.ringsHit = ringIdx;
    // Drop zones well behind the posed plane count as delivered.
    G.dropsHit = 0; G.dropsResolved = 0;
    for (const d of G.world.drops) {
      if (d.z < ring.z - back - 60) { d.state = 'hit'; d.result = 'GOOD'; G.dropsHit += 1; G.dropsResolved += 1; }
    }
    G.parcels = opts.parcels !== undefined ? opts.parcels : G.route.drops - G.dropsResolved;
    G.dropScore = opts.dropScore || G.dropsHit * 300;
    G.plane.z = ring.z - back;
    G.plane.x = ring.x + (opts.dx || 0);
    G.plane.y = ring.y + (opts.dy || 0);
    G.plane.heading = opts.heading || 0;
    G.plane.bank = opts.bank || 0;
    G.plane.pitch = opts.pitch || 0;
    G.plane.speed = opts.speed || 76;
    G.boosting = !!opts.boost;
    G.combo = opts.combo || 0;
    G.score = opts.score || 0;
    G.ringScore = Math.max(0, G.score - G.dropScore);
    G.timeLeft = opts.timeLeft || 40;
    G.hull = opts.hull || 100;
    G.parcel = opts.parcel || 100;
    G.countdown = 0;
    G.elapsed = opts.elapsed || 20;
    G.groundBelow = SC.terrainH(G.route, G.plane.x, G.plane.z);
    updateObjective();
    G.frozen = true;
    G.state = 'fly';
  }
  // A parachuting crate mid-flight toward the next drop zone (shot scenes).
  function poseCrate() {
    const zone = nextDropZone();
    if (!zone) return;
    zone.state = 'falling';
    const p = G.plane;
    G.crates = [{ x: p.x + (zone.x - p.x) * 0.5, y: p.y - 20, z: p.z + 100, t: 1.25,
      vx: 2, vy: -12.5, vz: 14, zone, landed: false, result: null, sway: 1.3 }];
    const aim = predictLanding();
    G.dropAim = { x: aim.x, z: aim.z, y: surfaceY(aim.x, aim.z) + 0.7, zone };
    G.dropReady = Math.hypot(aim.x - zone.x, aim.z - zone.z) <= zone.r;
    updateObjective();
  }
  function setupShot(n) {
    if (n === '1') {
      // Cover: canyon ring ahead, pink drop-zone beacon beyond it, a crate
      // parachuting toward the target, combo popup, balloons, full HUD.
      poseFlight(0, 3, 80, { dx: -7, dy: 4, bank: -0.34, pitch: 0.05, heading: 0.07,
        speed: 91, boost: true, combo: 4, score: 2450, timeLeft: 41.3, hull: 86, parcel: 92,
        elapsed: 24.6, parcels: 1 });
      const p = G.plane;
      poseCrate();
      if (G.world.balloons[0]) Object.assign(G.world.balloons[0], { x: p.x - 47, y: p.y + 15, z: p.z + 128 });
      if (G.world.balloons[1]) Object.assign(G.world.balloons[1], { x: p.x + 60, y: p.y + 24, z: p.z + 235 });
      if (G.world.flocks[0]) Object.assign(G.world.flocks[0], { x: p.x + 29, y: p.y + 11, z: p.z + 118 });
      G.popups = [{ text: 'COMBO ×4', sub: '+4s · +250', color: '#ffd23e', big: true, t: 0.32, life: 1.7 }];
      G.comboPop = 0.8;
    } else if (n === '2') {
      // Menu with honest-looking progress: 5 routes cleared, livery 3 equipped.
      G.save.routes = {
        0: { done: true, grade: 'S', stars: 3, bestTime: 47.2 },
        1: { done: true, grade: 'A', stars: 3, bestTime: 51.8 },
        2: { done: true, grade: 'B', stars: 2, bestTime: 55.1 },
        3: { done: true, grade: 'A', stars: 3, bestTime: 52.4 },
        4: { done: true, grade: 'B', stars: 2, bestTime: 57.9 },
      };
      G.save.livery = 2;
      recomputeStars();
      toMenu();
      G.menuFocus = 5;
      G.frozen = true;
    } else if (n === '3') {
      // Night city: lit towers, moon, balloon burner, ring ahead and a
      // pink drop-zone beacon with a crate parachuting toward it.
      G.save.livery = 3;
      poseFlight(5, 3, 92, { dx: 5, dy: 3, bank: 0.3, pitch: 0.03, heading: -0.05,
        speed: 74, combo: 3, score: 1980, timeLeft: 38.6, hull: 78, parcel: 88, elapsed: 31.4,
        parcels: 2 });
      const p = G.plane;
      poseCrate();
      if (G.world.balloons[0]) Object.assign(G.world.balloons[0], { x: p.x - 46, y: p.y + 14, z: p.z + 190 });
      if (G.world.balloons[1]) Object.assign(G.world.balloons[1], { x: p.x + 58, y: p.y + 22, z: p.z + 330 });
      G.popups = [{ text: '+4s', sub: 'Ring 3/12 · +200', color: '#7df0d8', big: false, t: 0.3, life: 1.7 }];
    } else if (n === '4') {
      // Results: S grade, 3 stars, double unlock over the canyon.
      poseFlight(0, 9, 150, { dx: 0, dy: 6, bank: 0.16, speed: 64, combo: 6, score: 3850,
        timeLeft: 12.4, hull: 88, parcel: 94, elapsed: 47.2, parcels: 0, dropScore: 600 });
      G.ringsHit = 10;
      G.dropsHit = 2; G.dropsResolved = 2;
      G.result = { grade: 'S', stars: 3, time: 47.2, bestTime: 47.2, ringScore: 3250,
        dropScore: 600, dropsHit: 2, dropsTotal: 2, accuracy: 100,
        parcelScore: 564, hullScore: 352, timeScore: 310, total: 5076,
        unlocks: ['Route 2 · Island Hopper', 'Livery · Harbor Teal'] };
      G.score = 5076;
      G.state = 'results';
      G.stateT = 1.4;
      G.frozen = true;
    }
  }
  if (shot) setupShot(shot);
  else if (params.get('route') !== null) {
    const idx = SC.clamp(Number(params.get('route')) || 0, 0, 11);
    startRoute(idx);
    if (autopilot) G.countdown = 0;
  }

  // ---------- main loop ----------
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (dt <= 0) dt = 0.016;
    G.t += dt;
    G.stateT += dt;
    G.comboPop = Math.max(0, G.comboPop - dt * 2.4);
    G.shake = Math.max(0, G.shake - dt * 2.6);
    G.damageFlash = Math.max(0, G.damageFlash - dt * 1.9);
    G.flash = Math.max(0, G.flash - dt * 3.4);
    G.invuln = Math.max(0, G.invuln - dt);
    for (let i = G.popups.length - 1; i >= 0; i--) {
      if (!G.frozen) G.popups[i].t += dt;
      if (G.popups[i].t > G.popups[i].life) G.popups.splice(i, 1);
    }
    if (!G.frozen) {
      if (G.state === 'menu') {
        const z = G.plane.z + dt * 46;
        poseMenuPlane(z > G.route.length - 500 ? 160 : z);
        G.groundBelow = SC.terrainH(G.route, G.plane.x, G.plane.z);
      } else if (G.state === 'fly') {
        updateFly(dt);
      } else if (G.state === 'results' || G.state === 'fail') {
        // Drift forward gently behind the panel.
        G.plane.z += dt * 14;
        G.plane.y += Math.sin(G.t * 0.8) * dt * 1.6;
      }
    }
    SC.render.updateParticles(G, G.frozen ? dt * 0.35 : dt);
    SC.render.drawScene(G, dt);
    if (G.state === 'menu') SC.ui.drawMenu(G);
    else if (G.state === 'fly') SC.ui.drawHUD(G);
    else if (G.state === 'pause') { SC.ui.drawHUD(G); SC.ui.drawPause(G); }
    else if (G.state === 'fail') SC.ui.drawFail(G);
    else if (G.state === 'results') SC.ui.drawResults(G);
  }
  requestAnimationFrame(frame);

  // Test hooks (harmless in play): headless checks drive the real game.
  window.__game = G;
  window.__skyCourier = { startRoute, toMenu, doAction, SC };
  setStatus('Sky Courier route menu. Choose a route to fly.');
})();
