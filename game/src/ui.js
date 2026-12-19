// Sky Courier — canvas UI: route menu, liveries, HUD, results, overlays.
'use strict';
SC.ui = (() => {
  const V = SC.view;
  let buttons = [];
  const mouse = { x: -99, y: -99 };
  const font = (size, weight) => `${weight || 700} ${size}px "Avenir Next","Segoe UI",system-ui,sans-serif`;

  function ctx() { return SC.render.ctx; }
  function rr(x, y, w, h, r) {
    const c = ctx();
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function text(str, x, y, size, color, align, weight) {
    const c = ctx();
    c.font = font(size, weight);
    c.textAlign = align || 'left';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(str, x, y);
  }
  function shadowText(str, x, y, size, color, align, weight) {
    const c = ctx();
    c.save();
    c.shadowColor = 'rgba(4,10,20,0.65)';
    c.shadowBlur = 6; c.shadowOffsetY = 2;
    text(str, x, y, size, color, align, weight);
    c.restore();
  }
  function stars(cx, cy, n, filled, size, color) {
    const c = ctx();
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * size * 2.25;
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
        const r = k % 2 ? size * 0.46 : size;
        const px = x + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        k ? c.lineTo(px, py) : c.moveTo(px, py);
      }
      c.closePath();
      c.fillStyle = i < filled ? (color || '#ffd23e') : 'rgba(255,255,255,0.22)';
      c.fill();
    }
  }
  function button(x, y, w, h, label, action, opts) {
    const o = opts || {};
    const c = ctx();
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    buttons.push({ x, y, w, h, action });
    rr(x, y, w, h, h * 0.32);
    c.fillStyle = o.primary
      ? (hover ? '#ffc93e' : '#f5b81e')
      : (hover ? 'rgba(70,96,138,0.92)' : 'rgba(24,38,60,0.85)');
    c.fill();
    c.strokeStyle = o.primary ? 'rgba(255,240,200,0.9)' : 'rgba(160,195,235,0.55)';
    c.lineWidth = 1.6; c.stroke();
    text(label, x + w / 2, y + h / 2 + 1, o.size || 17, o.primary ? '#3a2a08' : '#eaf2fc', 'center', 800);
    return hover;
  }
  function panel(x, y, w, h) {
    const c = ctx();
    rr(x, y, w, h, 20);
    c.fillStyle = 'rgba(10,20,38,0.88)';
    c.fill();
    c.strokeStyle = 'rgba(150,190,235,0.45)';
    c.lineWidth = 1.6; c.stroke();
  }
  function bar(x, y, w, h, frac, color, bg) {
    const c = ctx();
    rr(x, y, w, h, h / 2);
    c.fillStyle = bg || 'rgba(255,255,255,0.16)'; c.fill();
    if (frac > 0.005) {
      rr(x, y, Math.max(h, w * SC.clamp(frac, 0, 1)), h, h / 2);
      c.fillStyle = color; c.fill();
    }
  }
  const fmtTime = (s) => {
    s = Math.max(0, s);
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
  };

  // ---------------- menu ----------------
  function drawMenu(G) {
    const c = ctx(), u = V.H / 720;
    buttons = [];
    const grad = c.createLinearGradient(0, 0, 0, V.H);
    grad.addColorStop(0, 'rgba(6,14,28,0.42)');
    grad.addColorStop(0.55, 'rgba(6,14,28,0.18)');
    grad.addColorStop(1, 'rgba(6,14,28,0.62)');
    c.fillStyle = grad; c.fillRect(0, 0, V.W, V.H);

    // Title block.
    const tx = V.W / 2;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 14; c.shadowOffsetY = 4;
    const tg = c.createLinearGradient(tx - 300 * u, 0, tx + 300 * u, 0);
    tg.addColorStop(0, '#ffe9a8'); tg.addColorStop(0.5, '#ffd23e'); tg.addColorStop(1, '#ff9a3e');
    c.font = font(64 * u, 900); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = tg;
    c.fillText('SKY COURIER', tx, 52 * u);
    c.restore();
    shadowText('12 routes · ring boosts · cargo drops · storms · unlockable liveries', tx, 96 * u, 17.5 * u, '#eaf2fc', 'center', 700);
    // Parcel-wing emblem either side of subtitle.
    for (const side of [-1, 1]) {
      c.strokeStyle = 'rgba(255,210,62,0.85)'; c.lineWidth = 2.4 * u; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(tx + side * 342 * u, 96 * u); c.lineTo(tx + side * 412 * u, 96 * u);
      c.moveTo(tx + side * 352 * u, 105 * u); c.lineTo(tx + side * 398 * u, 105 * u);
      c.stroke();
    }
    // Total stars + top-right buttons.
    stars(V.W - 322 * u, 40 * u, 1, 1, 13 * u);
    shadowText(`${G.save.totalStars} / 36`, V.W - 300 * u, 41 * u, 19 * u, '#fff', 'left', 800);
    button(V.W - 196 * u, 24 * u, 82 * u, 34 * u, 'HOW TO', 'how', { size: 14 * u });
    button(V.W - 104 * u, 24 * u, 82 * u, 34 * u, G.save.muted ? 'SOUND OFF' : 'SOUND ON', 'mute', { size: 13 * u });

    // Route cards 4 x 3.
    const cols = 4, cw = Math.min(286 * u, (V.W - 90 * u) / 4), ch = 112 * u, gap = 13 * u;
    const gridW = cols * cw + (cols - 1) * gap;
    const gx = (V.W - gridW) / 2, gy = 122 * u;
    SC.ROUTES.forEach((route, i) => {
      const x = gx + (i % cols) * (cw + gap);
      const y = gy + Math.floor(i / cols) * (ch + gap);
      const unlocked = G.routeUnlocked(i);
      const rec = G.save.routes[i];
      const hover = mouse.x >= x && mouse.x <= x + cw && mouse.y >= y && mouse.y <= y + ch;
      const focused = G.menuFocus === i;
      if (unlocked) buttons.push({ x, y, w: cw, h: ch, action: 'route:' + i });
      rr(x, y, cw, ch, 14 * u);
      c.fillStyle = hover && unlocked ? 'rgba(26,44,72,0.94)' : 'rgba(12,24,44,0.88)';
      c.fill();
      c.strokeStyle = focused ? '#ffd23e' : hover && unlocked ? 'rgba(255,210,62,0.8)' : 'rgba(150,190,235,0.4)';
      c.lineWidth = focused ? 3 : 1.6; c.stroke();
      // Mini scene strip: route sky + ridge + ring.
      c.save();
      rr(x + 7 * u, y + 7 * u, cw - 14 * u, 42 * u, 9 * u); c.clip();
      const sg = c.createLinearGradient(0, y, 0, y + 52 * u);
      sg.addColorStop(0, SC.css(route.sky[0])); sg.addColorStop(1, SC.css(route.sky[2]));
      c.fillStyle = sg; c.fillRect(x + 7 * u, y + 7 * u, cw - 14 * u, 42 * u);
      c.fillStyle = SC.css(route.sunColor);
      c.beginPath(); c.arc(x + cw * route.sun[0], y + 16 * u, 7 * u, 0, 6.283); c.fill();
      c.fillStyle = SC.css(route.ridgeNear, 0.9);
      c.beginPath(); c.moveTo(x + 7 * u, y + 49 * u);
      for (let px = 0; px <= cw - 14 * u; px += 18 * u) {
        const n = SC.fbm(px * 0.02 + route.seed, route.seed, route.seed);
        c.lineTo(x + 7 * u + px, y + 49 * u - (6 + n * 26) * u);
      }
      c.lineTo(x + cw - 7 * u, y + 49 * u); c.closePath(); c.fill();
      c.strokeStyle = '#ffd23e'; c.lineWidth = 3 * u;
      c.beginPath(); c.arc(x + cw * 0.58, y + 27 * u, 10.5 * u, 0, 6.283); c.stroke();
      // Mini drop target in the scene strip.
      c.fillStyle = '#ff5da2';
      c.beginPath(); c.ellipse(x + cw * 0.8, y + 40 * u, 13 * u, 4.6 * u, 0, 0, 6.283); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.ellipse(x + cw * 0.8, y + 40 * u, 7.5 * u, 2.7 * u, 0, 0, 6.283); c.fill();
      c.fillStyle = '#ffd23e';
      c.beginPath(); c.ellipse(x + cw * 0.8, y + 40 * u, 3.2 * u, 1.3 * u, 0, 0, 6.283); c.fill();
      c.strokeStyle = 'rgba(255,93,162,0.75)'; c.lineWidth = 2.4 * u;
      c.beginPath(); c.moveTo(x + cw * 0.8, y + 38 * u); c.lineTo(x + cw * 0.8, y + 14 * u); c.stroke();
      c.restore();
      text(`${i + 1}. ${route.name}`, x + 13 * u, y + 66 * u, 17.5 * u, unlocked ? '#fff' : 'rgba(230,238,250,0.55)', 'left', 800);
      text(route.sub, x + 13 * u, y + 86 * u, 13 * u, 'rgba(190,210,235,0.85)', 'left', 600);
      stars(x + cw - 52 * u, y + 65 * u, 5, route.diff, 6.4 * u, '#ffb03a');
      const wx = SC.WEATHER[route.weather] || SC.WEATHER.clear;
      text(`${wx.icon} ${wx.label} · ◯ ${route.rings} · ▣ ${route.drops} drops · ${route.time}s`,
        x + 13 * u, y + 103 * u, 12.5 * u, 'rgba(255,220,150,0.95)', 'left', 700);
      if (rec && rec.grade) {
        const gc = { S: '#ffd23e', A: '#52e07a', B: '#4ab8e8', C: '#c8cfda' }[rec.grade];
        c.beginPath(); c.arc(x + cw - 24 * u, y + 96 * u, 13.5 * u, 0, 6.283);
        c.fillStyle = 'rgba(10,20,38,0.9)'; c.fill();
        c.strokeStyle = gc; c.lineWidth = 2.2 * u; c.stroke();
        text(rec.grade, x + cw - 24 * u, y + 97 * u, 16 * u, gc, 'center', 900);
        stars(x + cw - 66 * u, y + 96 * u, 3, rec.stars || 0, 6 * u);
      }
      if (!unlocked) {
        rr(x, y, cw, ch, 14 * u);
        c.fillStyle = 'rgba(6,12,24,0.58)'; c.fill();
        // Padlock glyph.
        const lx = x + cw / 2, ly = y + ch / 2 - 16 * u;
        c.strokeStyle = '#dfe9f5'; c.lineWidth = 3.4 * u;
        c.beginPath(); c.arc(lx, ly - 8 * u, 9 * u, Math.PI, 0); c.stroke();
        rr(lx - 13 * u, ly - 8 * u, 26 * u, 21 * u, 4 * u);
        c.fillStyle = '#dfe9f5'; c.fill();
        c.fillStyle = '#22314a';
        c.beginPath(); c.arc(lx, ly + 1 * u, 3.6 * u, 0, 6.283); c.fill();
        text('Finish the previous route', lx, ly + 30 * u, 13 * u, '#dfe9f5', 'center', 700);
      }
    });

    // Livery row.
    const ly = gy + 3 * (ch + gap) + 6 * u;
    shadowText('LIVERY', gx + 2 * u, ly + 12 * u, 14 * u, '#ffd23e', 'left', 900);
    const lw = (gridW - 5 * gap) / 6;
    SC.LIVERIES.forEach((liv, i) => {
      const x = gx + i * (lw + gap), y = ly + 24 * u, h = 74 * u;
      const unlocked = G.save.totalStars >= liv.stars;
      const selected = G.save.livery === i;
      if (unlocked) buttons.push({ x, y, w: lw, h, action: 'livery:' + i });
      rr(x, y, lw, h, 12 * u);
      c.fillStyle = selected ? 'rgba(74,58,16,0.92)' : 'rgba(12,24,44,0.85)';
      c.fill();
      c.strokeStyle = selected ? '#ffd23e' : 'rgba(150,190,235,0.38)';
      c.lineWidth = selected ? 2.8 : 1.5; c.stroke();
      c.save();
      if (!unlocked) c.globalAlpha = 0.38;
      SC.render.drawPlaneTop(x + lw / 2, y + 27 * u, 0.92 * u, liv);
      c.restore();
      text(liv.name, x + lw / 2, y + 55 * u, 13.5 * u, unlocked ? '#fff' : 'rgba(220,232,248,0.55)', 'center', 800);
      text(selected ? 'SELECTED' : unlocked ? 'Click to equip' : `★ ${liv.stars} to unlock`,
        x + lw / 2, y + 69 * u, 11 * u, selected ? '#ffd23e' : 'rgba(180,205,235,0.8)', 'center', 700);
    });
    shadowText('WASD / arrows fly · SPACE drop cargo · Shift boost · C dive · hold mouse to steer · P pause · M mute',
      V.W / 2, V.H - 17 * u, 14.5 * u, 'rgba(230,240,252,0.92)', 'center', 700);
    if (G.showHow) drawHow(G);
  }

  function drawHow(G) {
    const c = ctx(), u = V.H / 720;
    buttons = buttons.filter((b) => b.action === 'how');
    c.fillStyle = 'rgba(4,10,20,0.62)'; c.fillRect(0, 0, V.W, V.H);
    const w = 660 * u, h = 522 * u, x = (V.W - w) / 2, y = (V.H - h) / 2;
    panel(x, y, w, h);
    text('HOW TO FLY', V.W / 2, y + 42 * u, 30 * u, '#ffd23e', 'center', 900);
    const rows = [
      ['W / S or ↑ / ↓', 'Climb and dive'],
      ['A / D or ← / →', 'Bank and turn'],
      ['Space / F', 'DROP CARGO onto the pink target'],
      ['Shift', 'Boost (watch your speed)'],
      ['C', 'Dive-boost: trade altitude for speed'],
      ['Hold mouse', 'Steer toward the pointer (click DROP to drop)'],
      ['P / Esc · R · M', 'Pause · restart route · mute'],
    ];
    rows.forEach(([k, v], i) => {
      const ry = y + 88 * u + i * 33 * u;
      rr(x + 42 * u, ry - 14 * u, 196 * u, 28 * u, 8 * u);
      c.fillStyle = 'rgba(255,255,255,0.1)'; c.fill();
      text(k, x + 140 * u, ry + 1, 15 * u, '#ffe9a8', 'center', 800);
      text(v, x + 262 * u, ry + 1, 16.5 * u, '#eaf2fc', 'left', 600);
    });
    const tips = [
      'Thread gold rings for +4s and combo score. Missing one breaks the combo.',
      'Drop crates on pink targets: PERFECT +400/+6s, GOOD +200/+3s. Wind drifts the parachute —',
      'the white dashed marker shows where a crate dropped right now would land. Green means DROP!',
      'Storm cells shake the plane; balloons and birds are solid. So is the ground.',
      'Reach the green landing pad before the timer ends. Grades earn stars and unlock liveries.',
    ];
    tips.forEach((tip, i) => text(tip, V.W / 2, y + 332 * u + i * 26 * u, 15 * u, 'rgba(205,225,248,0.95)', 'center', 600));
    button(V.W / 2 - 80 * u, y + h - 58 * u, 160 * u, 42 * u, 'GOT IT', 'how', { primary: true, size: 17 * u });
  }

  // ---------------- HUD ----------------
  function drawHUD(G) {
    const c = ctx(), u = V.H / 720;
    buttons = [];
    const plane = G.plane, route = G.route;
    // Top-left: route + timer.
    panel(16 * u, 14 * u, 252 * u, 84 * u);
    text(route.name.toUpperCase(), 32 * u, 36 * u, 16 * u, '#ffd23e', 'left', 900);
    const low = G.timeLeft < 10;
    const pulse = low ? 0.72 + 0.28 * Math.sin(G.t * 9) : 1;
    c.save(); c.globalAlpha = pulse;
    text(fmtTime(G.timeLeft), 32 * u, 70 * u, 37 * u, low ? '#ff6a5a' : '#ffffff', 'left', 900);
    c.restore();
    text('TIME', 196 * u, 70 * u, 13 * u, 'rgba(180,205,235,0.85)', 'left', 800);
    // Top-right: score, rings, drops, combo.
    panel(V.W - 356 * u, 14 * u, 340 * u, 84 * u);
    text('SCORE', V.W - 340 * u, 36 * u, 13 * u, 'rgba(180,205,235,0.85)', 'left', 800);
    text(String(G.score), V.W - 32 * u, 37 * u, 24 * u, '#fff', 'right', 900);
    text(`◯ RINGS ${G.ringsHit}/${route.rings}`, V.W - 340 * u, 70 * u, 15 * u, '#7df0d8', 'left', 800);
    text(`▣ DROPS ${G.dropsHit}/${route.drops}`, V.W - 224 * u, 70 * u, 15 * u, '#ff9ecb', 'left', 800);
    if (G.combo >= 2) {
      const s = 1 + Math.max(0, G.comboPop) * 0.3;
      c.save();
      c.translate(V.W - 32 * u, 70 * u); c.scale(s, s);
      text(`COMBO ×${G.combo}`, 0, 0, 16 * u, '#ffd23e', 'right', 900);
      c.restore();
    } else {
      text('COMBO ×1', V.W - 32 * u, 70 * u, 14.5 * u, 'rgba(200,215,238,0.6)', 'right', 800);
    }
    drawCompass(G, u);
    drawGuide(G, u);
    // Bottom-left gauges: speed + altitude.
    panel(16 * u, V.H - 118 * u, 252 * u, 102 * u);
    const kmh = Math.round(plane.speed * 3.1);
    text('SPEED', 32 * u, V.H - 96 * u, 12.5 * u, 'rgba(180,205,235,0.85)', 'left', 800);
    text(`${kmh}`, 32 * u, V.H - 70 * u, 31 * u, G.boosting ? '#ffb03a' : '#fff', 'left', 900);
    text('km/h', 118 * u, V.H - 62 * u, 13 * u, 'rgba(180,205,235,0.85)', 'left', 700);
    bar(32 * u, V.H - 48 * u, 220 * u, 9 * u, plane.speed / 125, G.boosting ? '#ff9a3e' : '#4ab8e8');
    const alt = Math.max(0, Math.round((plane.y - G.groundBelow) * 3));
    text('ALTITUDE', 32 * u, V.H - 30 * u, 12.5 * u, 'rgba(180,205,235,0.85)', 'left', 800);
    text(`${alt} m`, 252 * u, V.H - 30 * u, 16 * u, '#fff', 'right', 800);
    if (G.stalling) text('STALL — DIVE!', 142 * u, V.H - 96 * u, 15 * u, '#ff6a5a', 'center', 900);
    // Bottom-right: hull + parcel.
    panel(V.W - 268 * u, V.H - 118 * u, 252 * u, 102 * u);
    text('HULL', V.W - 252 * u, V.H - 96 * u, 12.5 * u, 'rgba(180,205,235,0.85)', 'left', 800);
    text(`${Math.ceil(G.hull)}%`, V.W - 32 * u, V.H - 96 * u, 15 * u, '#fff', 'right', 800);
    bar(V.W - 252 * u, V.H - 84 * u, 220 * u, 11 * u, G.hull / 100,
      G.hull > 45 ? '#52e07a' : G.hull > 22 ? '#ffb03a' : '#ff5a4a');
    text('PARCEL', V.W - 252 * u, V.H - 56 * u, 12.5 * u, 'rgba(180,205,235,0.85)', 'left', 800);
    text(`${Math.ceil(G.parcel)}%`, V.W - 32 * u, V.H - 56 * u, 15 * u, '#fff', 'right', 800);
    bar(V.W - 252 * u, V.H - 44 * u, 220 * u, 11 * u, G.parcel / 100,
      G.parcel > 45 ? '#ffd23e' : G.parcel > 22 ? '#ffb03a' : '#ff5a4a');
    text(G.save.muted ? 'M: sound off' : 'P pause · R restart · M mute',
      V.W - 142 * u, V.H - 24 * u, 12 * u, 'rgba(180,205,235,0.7)', 'center', 600);
    drawProgress(G, u);
    drawPopups(G, u);
    drawDropPrompt(G, u);
    drawDropButton(G, u);
    if (G.warning) {
      const w = 430 * u;
      rr((V.W - w) / 2, 104 * u, w, 38 * u, 12 * u);
      c.fillStyle = 'rgba(120,26,18,0.85)'; c.fill();
      c.strokeStyle = 'rgba(255,150,130,0.8)'; c.lineWidth = 1.6; c.stroke();
      text(G.warning, V.W / 2, 124 * u, 17 * u, '#ffe2da', 'center', 900);
    }
    if (G.countdown > 0) {
      const n = Math.ceil(G.countdown);
      const frac = G.countdown - Math.floor(G.countdown);
      c.save();
      c.globalAlpha = Math.min(1, frac * 2.2);
      const s = 1 + (1 - frac) * 0.25;
      c.translate(V.W / 2, V.H * 0.36); c.scale(s, s);
      shadowText(n > 0 ? String(n) : 'GO!', 0, 0, 92 * u, '#ffd23e', 'center', 900);
      c.restore();
      shadowText(route.desc, V.W / 2, V.H * 0.36 + 72 * u, 19 * u, '#fff', 'center', 700);
    }
  }
  function drawDropPrompt(G, u) {
    if (G.countdown > 0 || G.warning || G.objectiveKind !== 'drop' || G.parcels <= 0) return;
    const dz = G.objective.z - G.plane.z;
    if (dz > 360 || dz < -20) return;
    const c = ctx();
    const first = G.dropsResolved === 0 && G.crates.length === 0;
    const wind = G.world.wind.x;
    const windTxt = Math.abs(wind) > 1.5 ? ` · wind ${wind > 0 ? '→' : '←'}` : '';
    const label = G.dropReady
      ? '▣ DROP NOW!  Press SPACE'
      : first
        ? `▣ DROP ZONE AHEAD — press SPACE when the marker turns green${windTxt}`
        : `▣ Press SPACE to drop cargo${windTxt}`;
    const w = (G.dropReady ? 360 : first ? 640 : 440) * u;
    const pulse = G.dropReady ? 0.82 + 0.18 * Math.sin(G.t * 10) : 1;
    c.save(); c.globalAlpha = pulse;
    rr((V.W - w) / 2, 104 * u, w, 40 * u, 12 * u);
    c.fillStyle = G.dropReady ? 'rgba(22,110,52,0.92)' : 'rgba(120,24,70,0.88)'; c.fill();
    c.strokeStyle = G.dropReady ? '#52e07a' : '#ff9ecb'; c.lineWidth = 2 * u; c.stroke();
    text(label, V.W / 2, 125 * u, (G.dropReady ? 20 : 16.5) * u, '#fff', 'center', 900);
    c.restore();
  }
  function drawDropButton(G, u) {
    const c = ctx();
    const x = V.W - 268 * u, y = V.H - 170 * u, w = 252 * u, h = 42 * u;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    if (G.parcels > 0 && G.countdown <= 0) buttons.push({ x, y, w, h, action: 'drop' });
    rr(x, y, w, h, 13 * u);
    c.fillStyle = G.parcels <= 0 ? 'rgba(40,50,66,0.8)'
      : G.dropReady ? (hover ? '#2fae5c' : '#1f9d4d')
      : hover ? 'rgba(190,44,110,0.95)' : 'rgba(150,30,86,0.9)';
    c.fill();
    c.strokeStyle = G.parcels <= 0 ? 'rgba(160,180,205,0.4)' : G.dropReady ? '#a8f0c0' : '#ffb7d9';
    c.lineWidth = 2 * u; c.stroke();
    // Parcel pips: one crate icon per parcel still aboard.
    for (let i = 0; i < G.route.drops; i++) {
      const px = x + 24 * u + i * 26 * u, py = y + h / 2;
      c.fillStyle = i < G.parcels ? '#ffd9a8' : 'rgba(255,255,255,0.22)';
      c.fillRect(px - 8 * u, py - 8 * u, 16 * u, 16 * u);
      c.strokeStyle = 'rgba(90,55,20,0.85)'; c.lineWidth = 1.6 * u;
      c.strokeRect(px - 8 * u, py - 8 * u, 16 * u, 16 * u);
      c.beginPath();
      c.moveTo(px, py - 8 * u); c.lineTo(px, py + 8 * u);
      c.moveTo(px - 8 * u, py); c.lineTo(px + 8 * u, py);
      c.stroke();
    }
    text(G.parcels > 0 ? 'DROP  [SPACE]' : 'CARGO EMPTY',
      x + w - 16 * u, y + h / 2 + 1, 17 * u, '#fff', 'right', 900);
  }
  function drawCompass(G, u) {
    const c = ctx();
    const w = 360 * u, x = (V.W - w) / 2, y = 14 * u, h = 44 * u;
    panel(x, y, w, h);
    const headingDeg = ((G.plane.heading * 180 / Math.PI) % 360 + 360) % 360;
    c.save();
    rr(x + 4, y + 4, w - 8, h - 8, 10 * u); c.clip();
    for (let d = -60; d <= 60; d += 15) {
      const deg = Math.round((headingDeg + d) / 15) * 15;
      const px = V.W / 2 + (deg - headingDeg) * (w / 130);
      const label = ((deg % 360) + 360) % 360;
      const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[label];
      c.fillStyle = 'rgba(220,235,252,0.85)';
      c.fillRect(px - 1, y + 8 * u, 2, card ? 13 * u : 8 * u);
      if (card) text(card, px, y + 32 * u, 14 * u, '#ffd23e', 'center', 900);
      else if (label % 45 === 0) text(String(label), px, y + 32 * u, 11 * u, 'rgba(200,220,245,0.8)', 'center', 700);
    }
    // Objective bearing marker.
    const obj = G.objective;
    if (obj) {
      const bearing = Math.atan2(obj.x - G.plane.x, obj.z - G.plane.z) * 180 / Math.PI;
      let rel = bearing - headingDeg;
      while (rel > 180) rel -= 360; while (rel < -180) rel += 360;
      const px = V.W / 2 + SC.clamp(rel, -62, 62) * (w / 130);
      c.fillStyle = G.objectiveKind === 'drop' ? '#ff5da2'
        : G.objectiveKind === 'pad' ? '#52e07a' : '#ffd23e';
      c.beginPath();
      c.moveTo(px, y + 7 * u); c.lineTo(px + 7 * u, y + 16 * u);
      c.lineTo(px, y + 25 * u); c.lineTo(px - 7 * u, y + 16 * u);
      c.closePath(); c.fill();
    }
    c.restore();
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(V.W / 2, y + h - 3 * u); c.lineTo(V.W / 2 - 6 * u, y + h - 13 * u);
    c.lineTo(V.W / 2 + 6 * u, y + h - 13 * u); c.closePath(); c.fill();
  }
  function drawGuide(G, u) {
    const obj = G.objective;
    if (!obj || G.countdown > 0) return;
    const c = ctx();
    const p = SC.render.project(obj.x, obj.y, obj.z);
    const dist = Math.round(Math.hypot(obj.x - G.plane.x, obj.z - G.plane.z) * 2);
    const kind = G.objectiveKind;
    const col = kind === 'pad' ? '#52e07a' : kind === 'drop' ? '#ff5da2' : '#ffd23e';
    const label = kind === 'pad' ? `PAD ${dist}m`
      : kind === 'drop' ? `▣ DROP ${dist}m`
      : G.nextObj === 0 ? `FIRST RING ${dist}m` : `${dist}m`;
    if (p && p.x > 60 && p.x < V.W - 60 && p.y > 90 * u && p.y < V.H - 90 * u) {
      // Diamond reticle on the objective itself (bigger for the first one).
      const big = G.nextObj === 0 || kind === 'drop';
      const r = (big ? 21 : 15) * u + Math.sin(G.t * 5) * 2.6 * u;
      c.strokeStyle = col; c.lineWidth = 2.6 * u;
      c.beginPath();
      c.moveTo(p.x, p.y - r); c.lineTo(p.x + r, p.y); c.lineTo(p.x, p.y + r); c.lineTo(p.x - r, p.y);
      c.closePath(); c.stroke();
      if (big) { // outer pulse ring so the first objective cannot be missed
        const r2 = r + 9 * u + Math.sin(G.t * 5) * 3 * u;
        c.globalAlpha = 0.55;
        c.beginPath();
        c.moveTo(p.x, p.y - r2); c.lineTo(p.x + r2, p.y); c.lineTo(p.x, p.y + r2); c.lineTo(p.x - r2, p.y);
        c.closePath(); c.stroke();
        c.globalAlpha = 1;
      }
      shadowText(label, p.x, p.y + r + 16 * u, 14.5 * u, col, 'center', 800);
    } else {
      // Edge chevron pointing the way.
      const bearing = Math.atan2(obj.x - G.plane.x, obj.z - G.plane.z);
      let rel = bearing - G.plane.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const vert = SC.clamp((obj.y - G.plane.y) / 60, -0.7, 0.7);
      const ang = Math.atan2(-vert, Math.sin(rel)) + (Math.cos(rel) < 0 ? Math.PI : 0);
      const cx = V.W / 2 + Math.cos(ang) * 168 * u;
      const cy = V.H * 0.44 + Math.sin(ang) * 118 * u;
      c.save();
      c.translate(cx, cy); c.rotate(ang);
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(20 * u, 0); c.lineTo(-10 * u, -13 * u); c.lineTo(-4 * u, 0); c.lineTo(-10 * u, 13 * u);
      c.closePath(); c.fill();
      c.restore();
      shadowText(label, cx, cy + 30 * u, 14.5 * u, col, 'center', 800);
    }
  }
  function drawProgress(G, u) {
    const c = ctx();
    const w = Math.min(560 * u, V.W - 560 * u), x = (V.W - w) / 2, y = V.H - 44 * u;
    if (w < 180 * u) return;
    panel(x - 14 * u, y - 16 * u, w + 28 * u, 46 * u);
    bar(x, y, w, 8 * u, G.plane.z / G.route.length, '#4ab8e8', 'rgba(255,255,255,0.18)');
    for (const ring of G.world.rings) {
      const px = x + w * (ring.z / G.route.length);
      c.fillStyle = ring.state === 'hit' ? '#52e07a' : ring.state === 'miss' ? '#ff6a5a' : '#ffd23e';
      c.beginPath(); c.arc(px, y + 4 * u, 4.4 * u, 0, 6.283); c.fill();
    }
    for (const zone of G.world.drops) { // pink diamonds for drop zones
      const px = x + w * (zone.z / G.route.length);
      c.fillStyle = zone.state === 'hit' ? '#52e07a' : zone.state === 'miss' ? '#ff6a5a' : '#ff5da2';
      c.beginPath();
      c.moveTo(px, y - 3 * u); c.lineTo(px + 5.5 * u, y + 4 * u);
      c.lineTo(px, y + 11 * u); c.lineTo(px - 5.5 * u, y + 4 * u);
      c.closePath(); c.fill();
    }
    const px = x + w * SC.clamp(G.plane.z / G.route.length, 0, 1);
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(px, y - 9 * u); c.lineTo(px - 6 * u, y - 19 * u); c.lineTo(px + 6 * u, y - 19 * u);
    c.closePath(); c.fill();
    // Finish flag.
    c.strokeStyle = '#dfe6ee'; c.lineWidth = 2 * u;
    c.beginPath(); c.moveTo(x + w, y + 8 * u); c.lineTo(x + w, y - 16 * u); c.stroke();
    c.fillStyle = '#52e07a';
    c.beginPath();
    c.moveTo(x + w, y - 16 * u); c.lineTo(x + w + 15 * u, y - 11.5 * u); c.lineTo(x + w, y - 7 * u);
    c.closePath(); c.fill();
    text('ROUTE', x, y + 21 * u, 11 * u, 'rgba(180,205,235,0.75)', 'left', 800);
  }
  function drawPopups(G, u) {
    G.popups.forEach((p, i) => {
      const t = p.t / p.life;
      const c = ctx();
      c.save();
      c.globalAlpha = t < 0.15 ? t / 0.15 : 1 - Math.max(0, (t - 0.62) / 0.38);
      const y = V.H * 0.3 - t * 54 * u + i * 4 * u;
      const s = 1 + Math.max(0, 0.24 - t) * 1.1;
      c.translate(V.W / 2, y); c.scale(s, s);
      shadowText(p.text, 0, 0, (p.big ? 40 : 27) * u, p.color, 'center', 900);
      if (p.sub) shadowText(p.sub, 0, 34 * u, 17 * u, '#eaf2fc', 'center', 700);
      c.restore();
    });
  }

  // ---------------- overlays ----------------
  function dim(alpha) {
    const c = ctx();
    c.fillStyle = `rgba(4,10,20,${alpha})`;
    c.fillRect(0, 0, V.W, V.H);
  }
  function drawPause(G) {
    const u = V.H / 720;
    buttons = [];
    dim(0.55);
    const w = 380 * u, h = 340 * u, x = (V.W - w) / 2, y = (V.H - h) / 2;
    panel(x, y, w, h);
    text('PAUSED', V.W / 2, y + 52 * u, 34 * u, '#ffd23e', 'center', 900);
    text(G.route.name, V.W / 2, y + 88 * u, 16 * u, 'rgba(205,225,248,0.9)', 'center', 700);
    button(V.W / 2 - 130 * u, y + 118 * u, 260 * u, 48 * u, 'RESUME', 'resume', { primary: true, size: 18 * u });
    button(V.W / 2 - 130 * u, y + 180 * u, 260 * u, 48 * u, 'RESTART ROUTE', 'restart', { size: 17 * u });
    button(V.W / 2 - 130 * u, y + 242 * u, 260 * u, 48 * u, G.save.muted ? 'SOUND: OFF' : 'SOUND: ON', 'mute', { size: 17 * u });
    button(V.W / 2 - 130 * u, y + 304 * u - 24 * u, 260 * u, 44 * u, 'ROUTE MENU', 'menu', { size: 16 * u });
  }
  function drawFail(G) {
    const u = V.H / 720;
    buttons = [];
    dim(0.5);
    const w = 470 * u, h = 360 * u, x = (V.W - w) / 2, y = (V.H - h) / 2;
    panel(x, y, w, h);
    text(G.failTitle, V.W / 2, y + 54 * u, 36 * u, '#ff7a68', 'center', 900);
    text(G.failReason, V.W / 2, y + 94 * u, 16.5 * u, '#eaf2fc', 'center', 600);
    const rows = [
      ['Rings threaded', `${G.ringsHit} / ${G.route.rings}`],
      ['Cargo drops', `${G.dropsHit} / ${G.route.drops}`],
      ['Distance flown', `${Math.round(G.plane.z * 2)} m`],
      ['Score', String(G.score)],
    ];
    rows.forEach(([k, v], i) => {
      const ry = y + 140 * u + i * 36 * u;
      text(k, x + 56 * u, ry, 16.5 * u, 'rgba(190,212,238,0.9)', 'left', 600);
      text(v, x + w - 56 * u, ry, 17.5 * u, '#fff', 'right', 800);
    });
    button(V.W / 2 - 196 * u, y + h - 72 * u, 186 * u, 50 * u, 'TRY AGAIN', 'restart', { primary: true, size: 18 * u });
    button(V.W / 2 + 10 * u, y + h - 72 * u, 186 * u, 50 * u, 'ROUTE MENU', 'menu', { size: 17 * u });
  }
  function drawResults(G) {
    const u = V.H / 720, c = ctx(), r = G.result;
    buttons = [];
    dim(0.42);
    const w = 560 * u, h = 562 * u, x = (V.W - w) / 2, y = (V.H - h) / 2;
    panel(x, y, w, h);
    text('DELIVERED!', V.W / 2, y + 40 * u, 32 * u, '#52e07a', 'center', 900);
    text(`${G.route.name} · ${G.livery.name}`, V.W / 2, y + 70 * u, 15.5 * u, 'rgba(205,225,248,0.9)', 'center', 700);
    // Grade medallion.
    const gc = { S: '#ffd23e', A: '#52e07a', B: '#4ab8e8', C: '#c8cfda' }[r.grade];
    const pop = 1 + Math.max(0, 0.5 - G.stateT) * 0.5;
    c.save();
    c.translate(V.W / 2, y + 138 * u); c.scale(pop, pop);
    c.beginPath(); c.arc(0, 0, 47 * u, 0, 6.283);
    c.fillStyle = 'rgba(16,30,52,0.95)'; c.fill();
    c.strokeStyle = gc; c.lineWidth = 4.5 * u; c.stroke();
    c.beginPath(); c.arc(0, 0, 38 * u, 0, 6.283);
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1.6 * u; c.stroke();
    text(r.grade, 0, 2 * u, 56 * u, gc, 'center', 900);
    c.restore();
    const shownStars = G.stateT > 0.55 ? r.stars : G.stateT > 0.35 ? Math.min(2, r.stars) : Math.min(1, r.stars);
    stars(V.W / 2, y + 208 * u, 3, shownStars, 15 * u);
    const rows = [
      ['Flight time', fmtTime(r.time), `best ${r.bestTime ? fmtTime(r.bestTime) : '—'}`],
      ['Rings threaded', `${G.ringsHit} / ${G.route.rings}`, `+${r.ringScore}`],
      ['Cargo drops', `${r.dropsHit} / ${r.dropsTotal} · ${r.accuracy}% accuracy`, `+${r.dropScore}`],
      ['Parcel integrity', `${Math.round(G.parcel)}%`, `+${r.parcelScore}`],
      ['Hull remaining', `${Math.round(G.hull)}%`, `+${r.hullScore}`],
      ['Time bonus', `${Math.max(0, G.timeLeft).toFixed(1)}s left`, `+${r.timeScore}`],
    ];
    rows.forEach(([k, v, extra], i) => {
      const ry = y + 242 * u + i * 31 * u;
      if (i % 2 === 0) { rr(x + 34 * u, ry - 15 * u, w - 68 * u, 30 * u, 8 * u); c.fillStyle = 'rgba(255,255,255,0.055)'; c.fill(); }
      text(k, x + 52 * u, ry, 16 * u, 'rgba(190,212,238,0.92)', 'left', 600);
      text(v, x + w - 150 * u, ry, 16.5 * u, '#fff', 'right', 800);
      text(extra, x + w - 52 * u, ry, 14.5 * u, '#ffd98a', 'right', 700);
    });
    text('TOTAL SCORE', x + 52 * u, y + 438 * u, 16 * u, '#ffd23e', 'left', 900);
    text(String(r.total), x + w - 52 * u, y + 438 * u, 27 * u, '#fff', 'right', 900);
    if (r.unlocks.length) {
      const uy = y + 468 * u;
      rr(x + 34 * u, uy - 17 * u, w - 68 * u, 34 * u, 10 * u);
      c.fillStyle = 'rgba(245,184,30,0.18)'; c.fill();
      c.strokeStyle = 'rgba(255,210,62,0.75)'; c.lineWidth = 1.6; c.stroke();
      text('UNLOCKED: ' + r.unlocks.join('  ·  '), V.W / 2, uy, 15.5 * u, '#ffe9a8', 'center', 800);
    }
    const by = y + h - 62 * u;
    const hasNext = G.routeIdx < SC.ROUTES.length - 1;
    button(x + 34 * u, by, 152 * u, 48 * u, 'RETRY', 'restart', { size: 17 * u });
    if (hasNext) button(x + 198 * u, by, 176 * u, 48 * u, 'NEXT ROUTE ▸', 'next', { primary: true, size: 17 * u });
    button(x + w - 186 * u, by, 152 * u, 48 * u, 'MENU', 'menu', { size: 17 * u });
  }

  return {
    mouse, fmtTime,
    get buttons() { return buttons; },
    drawMenu, drawHUD, drawPause, drawFail, drawResults,
    resetButtons() { buttons = []; },
  };
})();
