// Sky Courier — software-3D renderer on Canvas 2D (painter's algorithm).
// Projected terrain heightfield, water, trees, buildings, balloons, rings,
// a vector low-poly plane, weather particles. No libraries, no assets.
'use strict';
SC.view = { W: 1280, H: 720, focal: 640, cam: null, fwd: null, right: null, up: null };

const R = SC.render = (() => {
  let cv, ctx;
  const V = SC.view;
  const contrail = [];   // {x,y,z,life,max,r}
  const bursts = [];     // {x,y,z,vx,vy,vz,life,color,size}
  let precip = [];       // screen-space weather particles
  let stars = null;

  function init(canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    resize();
    const rand = SC.rng(4242);
    stars = Array.from({ length: 220 }, () => ({ x: rand(), y: rand() * 0.62, r: 0.6 + rand() * 1.5, tw: rand() * 6.28 }));
  }
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    V.W = window.innerWidth; V.H = window.innerHeight;
    cv.width = Math.round(V.W * dpr); cv.height = Math.round(V.H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    V.focal = V.H * 0.92;
  }

  // Camera sits behind/above the plane, looking ahead of it.
  function setCamera(plane, t, shake) {
    const h = plane.heading * 0.88, p = plane.pitch * 0.55;
    const fwd = [Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p)];
    const back = 25, upOff = 8.6;
    const cam = [
      plane.x - fwd[0] * back + (shake ? (Math.random() - 0.5) * shake : 0),
      plane.y - fwd[1] * back + upOff + (shake ? (Math.random() - 0.5) * shake : 0),
      plane.z - fwd[2] * back,
    ];
    // Look slightly down toward a point ahead of the plane.
    const look = [plane.x + fwd[0] * 62, plane.y + fwd[1] * 62 - 4.5, plane.z + fwd[2] * 62];
    let f = [look[0] - cam[0], look[1] - cam[1], look[2] - cam[2]];
    const fl = Math.hypot(f[0], f[1], f[2]); f = f.map((v) => v / fl);
    let r = [f[2], 0, -f[0]]; // cross(f, worldUp) normalised-ish
    const rl = Math.hypot(r[0], r[2]) || 1; r = [r[0] / rl, 0, r[2] / rl];
    const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; // up = fwd x right
    V.cam = cam; V.fwd = f; V.right = r; V.up = u;
    V.time = t;
  }
  function project(x, y, z) {
    const dx = x - V.cam[0], dy = y - V.cam[1], dz = z - V.cam[2];
    const cz = dx * V.fwd[0] + dy * V.fwd[1] + dz * V.fwd[2];
    if (cz < 1.6) return null;
    const cx = dx * V.right[0] + dy * V.right[1] + dz * V.right[2];
    const cy = dx * V.up[0] + dy * V.up[1] + dz * V.up[2];
    return { x: V.W / 2 + (cx / cz) * V.focal, y: V.H / 2 - (cy / cz) * V.focal, cz, s: V.focal / cz };
  }
  function fogMix(route, color, dist) {
    const t = 1 - Math.exp(-dist / route.fogDist);
    return t < 0.02 ? color : SC.mix(color, route.fog, Math.min(t, 0.96));
  }
  function poly(pts, fill) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // ---------- sky ----------
  function drawSky(route, plane, t) {
    const g = ctx.createLinearGradient(0, 0, 0, V.H);
    g.addColorStop(0, SC.css(route.sky[0]));
    g.addColorStop(0.52, SC.css(route.sky[1]));
    g.addColorStop(0.78, SC.css(route.sky[2]));
    g.addColorStop(1, SC.css(route.fog));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, V.W, V.H);

    const night = route.weather === 'night';
    const dusk = route.weather === 'dusk' || route.weather === 'ash';
    if (night || dusk) {
      for (const s of stars) {
        const a = (night ? 0.9 : 0.4) * (0.55 + 0.45 * Math.sin(t * 2 + s.tw)) * (1 - s.y);
        ctx.fillStyle = `rgba(255,252,235,${a.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(s.x * V.W, s.y * V.H, s.r, 0, 6.283); ctx.fill();
      }
    }
    // Sun / moon with parallax from heading.
    const sx = (((route.sun[0] - plane.heading * 0.42) % 1.3) + 1.3) % 1.3 - 0.15;
    const sunX = sx * V.W, sunY = route.sun[1] * V.H - plane.pitch * V.H * 0.16;
    const sunR = (route.moon ? 30 : 44) * (V.H / 720);
    ctx.save();
    ctx.globalAlpha = route.weather === 'storm' ? 0.22 : route.weather === 'rain' ? 0.45 : 1;
    const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 5.2);
    glow.addColorStop(0, SC.css(route.sunColor, route.moon ? 0.34 : 0.55));
    glow.addColorStop(1, SC.css(route.sunColor, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - sunR * 5.2, sunY - sunR * 5.2, sunR * 10.4, sunR * 10.4);
    ctx.fillStyle = SC.css(route.sunColor);
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 6.283); ctx.fill();
    if (route.moon) { // crescent shadow + craters
      ctx.fillStyle = SC.css(route.sky[0], 0.92);
      ctx.beginPath(); ctx.arc(sunX + sunR * 0.42, sunY - sunR * 0.22, sunR * 0.86, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(190,185,160,0.5)';
      [[-0.3, 0.25, 0.16], [-0.05, -0.35, 0.12], [-0.45, -0.1, 0.1]].forEach(([ox, oy, orr]) => {
        ctx.beginPath(); ctx.arc(sunX + ox * sunR, sunY + oy * sunR, orr * sunR, 0, 6.283); ctx.fill();
      });
    }
    ctx.restore();
    // Distant ridge silhouettes (two parallax layers).
    const horizon = project(V.cam[0] + V.fwd[0] * 900, V.cam[1], V.cam[2] + V.fwd[2] * 900);
    const hy = horizon ? horizon.y : V.H * 0.62;
    drawRidge(route, plane, hy, route.ridgeFar, 0.55, 150, 3.1);
    drawRidge(route, plane, hy + 6, route.ridgeNear, 0.8, 96, 7.7);
    return hy;
  }
  function drawRidge(route, plane, baseY, color, alpha, amp, seedOff) {
    const off = plane.heading * 420 + plane.x * 0.35;
    ctx.beginPath();
    ctx.moveTo(-4, baseY + 4);
    for (let x = -4; x <= V.W + 40; x += 36) {
      const n = SC.fbm((x + off) * 0.0016, seedOff + route.seed, route.seed + 55);
      const peak = Math.pow(Math.max(0, n - 0.18) / 0.82, 1.6) * amp * (V.H / 720);
      ctx.lineTo(x, baseY - peak);
    }
    ctx.lineTo(V.W + 4, baseY + 4);
    ctx.closePath();
    ctx.fillStyle = SC.css(SC.mix(color, route.fog, 0.42), alpha);
    ctx.fill();
  }

  // ---------- terrain ----------
  function drawTerrain(route, plane, t) {
    const camZ = V.cam[2];
    const rows = [];
    let z = Math.floor((camZ - 24) / 12) * 12, step = 12;
    while (z < camZ + 640) { rows.push(z); z += step; if (rows.length > 9) step = Math.min(48, step * 1.16); }
    const cols = [];
    const x0 = Math.floor((plane.x - 336) / 16) * 16;
    for (let x = x0; x <= plane.x + 336; x += 16) cols.push(x);
    // Vertex heights (+ water clamp) and projections.
    const verts = rows.map((rz) => cols.map((cx) => {
      const h = SC.terrainH(route, cx, rz);
      const y = route.water !== null ? Math.max(h, route.water - 0.35) : h;
      return { h, y, p: project(cx, y, rz) };
    }));
    const lightDir = [(route.sun[0] - 0.5) * 1.7, 0.95, 0.4];
    const ll = Math.hypot(lightDir[0], lightDir[1], lightDir[2]);
    const L = lightDir.map((v) => v / ll);
    for (let ri = rows.length - 2; ri >= 0; ri--) {
      const zA = rows[ri], zB = rows[ri + 1];
      // Draw columns far-from-centre first so near-centre overlaps win.
      const order = cols.map((_, i) => i).sort((a, b) =>
        Math.abs(cols[b] - plane.x) - Math.abs(cols[a] - plane.x));
      for (const ci of order) {
        if (ci >= cols.length - 1) continue;
        const v00 = verts[ri][ci], v10 = verts[ri][ci + 1];
        const v01 = verts[ri + 1][ci], v11 = verts[ri + 1][ci + 1];
        if (!v00.p || !v10.p || !v01.p || !v11.p) continue;
        const avgH = (v00.h + v10.h + v01.h + v11.h) / 4;
        const dist = (v00.p.cz + v11.p.cz) / 2;
        let color;
        if (route.water !== null && avgH < route.water + 0.15) {
          // Water / lava surface with sparkle variation.
          const sp = SC.noise(cols[ci] * 0.045, zA * 0.045 - (route.lava ? t * 0.35 : t * 0.12), route.seed + 31);
          color = SC.shade(route.waterColor, route.lava ? 0.8 + sp * 0.55 : 0.9 + sp * 0.22);
          if (route.lava) color = SC.mix(color, SC.hex('#ffd23e'), Math.max(0, sp - 0.62) * 1.6);
        } else if (route.type === 'city') {
          const block = (Math.floor(cols[ci] / 20) + Math.floor(zA / 34)) % 2 === 0;
          color = SC.shade(SC.hex(block ? '#263046' : '#212a3e'), 0.92 + SC.noise(cols[ci], zA, 9) * 0.16);
          const cxm = SC.centerX(route, zA);
          if (Math.abs(cols[ci] + 10 - cxm) < 17) color = SC.hex('#171e2e'); // the avenue
        } else {
          const slope = Math.max(Math.abs(v10.h - v00.h) / 16, Math.abs(v01.h - v00.h) / Math.max(1, zB - zA));
          color = SC.groundColor(route, avgH, slope);
          // Facet variation so flat areas still read as low-poly.
          color = SC.shade(color, 0.965 + SC.noise(cols[ci] * 0.07, zA * 0.07, route.seed + 3) * 0.07);
          // Sediment strata bands on canyon-like rock.
          if (route.type === 'canyon' || route.type === 'tour' || route.type === 'volcanic') {
            color = SC.shade(color, Math.sin(avgH * 0.52 + route.seed) > 0 ? 1.07 : 0.93);
          }
        }
        // Lighting from quad normal.
        const ax = cols[ci + 1] - cols[ci], ay = v10.y - v00.y;
        const bx = 0, by = v01.y - v00.y, bz = zB - zA;
        let nx = ay * bz, ny = -ax * bz, nz = ax * by;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny = Math.abs(ny / nl); nz /= nl;
        const bright = route.light * (0.7 + 0.46 * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]));
        color = fogMix(route, SC.shade(color, bright), dist);
        poly([v00.p, v10.p, v11.p, v01.p], SC.css(color));
      }
    }
    if (route.type === 'city') drawAvenueLights(route, plane, t);
  }
  function drawAvenueLights(route, plane, t) {
    // Glowing avenue edge lines + moving dashes toward the horizon.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      let started = false;
      for (let z = plane.z - 10; z < plane.z + 560; z += 28) {
        const p = project(SC.centerX(route, z) + side * 17, 0.4, z);
        if (!p) continue;
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = side < 0 ? 'rgba(64,224,255,0.75)' : 'rgba(255,110,199,0.75)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const z = plane.z - 6 + i * 22 + ((t * 14) % 22);
      const p = project(SC.centerX(route, z), 0.4, z);
      if (!p) continue;
      ctx.fillStyle = 'rgba(255,220,150,0.85)';
      ctx.fillRect(p.x - 1.6 * p.s * 0.12, p.y - 1, Math.max(1.4, p.s * 0.5), Math.max(1.4, p.s * 1.6));
    }
  }

  // ---------- world objects ----------
  function occluded(route, x, y, z, cz) {
    if (cz < 170 || route.type === 'city') return false;
    const mx = (V.cam[0] + x) / 2, mz = (V.cam[2] + z) / 2, my = (V.cam[1] + y) / 2;
    return SC.terrainH(route, mx, mz) > my + 5;
  }
  function drawTree(route, tr, t) {
    const base = project(tr.x, tr.y, tr.z);
    if (!base || base.x < -90 || base.x > V.W + 90) return;
    const s = base.s * tr.scale;
    const col = fogMix(route, tr.color, base.cz);
    const dark = fogMix(route, SC.shade(tr.color, 0.68), base.cz);
    if (tr.kind === 'cactus') {
      ctx.fillStyle = SC.css(col);
      const w = Math.max(2, s * 0.55), h = s * 3.4;
      ctx.beginPath(); ctx.roundRect(base.x - w / 2, base.y - h, w, h, w / 2); ctx.fill();
      ctx.beginPath(); ctx.roundRect(base.x - w * 1.7, base.y - h * 0.72, w * 0.8, h * 0.34, w * 0.4); ctx.fill();
      ctx.beginPath(); ctx.roundRect(base.x + w * 0.9, base.y - h * 0.82, w * 0.8, h * 0.4, w * 0.4); ctx.fill();
      return;
    }
    // Trunk (palm trunks lean).
    const lean = tr.kind === 'palm' ? Math.sin(tr.seed) * s * 1.1 : 0;
    const topY = base.y - s * (tr.kind === 'palm' ? 4.6 : 1.5);
    ctx.strokeStyle = SC.css(fogMix(route, SC.hex('#6e4a30'), base.cz));
    ctx.lineWidth = Math.max(1.2, s * 0.34);
    ctx.beginPath(); ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(base.x + lean * 0.4, (base.y + topY) / 2, base.x + lean, topY); ctx.stroke();
    if (tr.kind === 'pine') {
      for (let i = 0; i < 3; i++) {
        const w = s * (2.5 - i * 0.62), yb = base.y - s * (1.1 + i * 1.35), yt = yb - s * 2.1;
        poly([{ x: base.x - w / 2, y: yb }, { x: base.x, y: yt }, { x: base.x, y: yb }], SC.css(dark));
        poly([{ x: base.x, y: yt }, { x: base.x + w / 2, y: yb }, { x: base.x, y: yb }], SC.css(col));
      }
    } else if (tr.kind === 'palm') {
      ctx.strokeStyle = SC.css(col);
      ctx.lineWidth = Math.max(1.4, s * 0.3);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + tr.seed;
        const ex = base.x + lean + Math.cos(a) * s * 2.5;
        const ey = topY + Math.abs(Math.sin(a)) * s * 0.9 - s * 0.55;
        ctx.beginPath(); ctx.moveTo(base.x + lean, topY);
        ctx.quadraticCurveTo(base.x + lean + Math.cos(a) * s * 1.6, topY - s * 1.05, ex, ey); ctx.stroke();
      }
      ctx.fillStyle = SC.css(SC.hex('#8a5a2e'));
      ctx.beginPath(); ctx.arc(base.x + lean, topY + s * 0.2, Math.max(1.5, s * 0.34), 0, 6.283); ctx.fill();
    } else { // round canopy: clustered facets
      const cy = base.y - s * 3.1;
      const blobs = [[0, 0, 1.85], [-1.15, 0.55, 1.3], [1.15, 0.5, 1.35], [0.1, -1.0, 1.25]];
      blobs.forEach(([ox, oy, r], i) => {
        ctx.fillStyle = SC.css(i % 2 ? dark : col);
        ctx.beginPath(); ctx.arc(base.x + ox * s, cy + oy * s, r * s, 0, 6.283); ctx.fill();
      });
      ctx.fillStyle = SC.css(fogMix(route, SC.shade(tr.color, 1.22), base.cz), 0.8);
      ctx.beginPath(); ctx.arc(base.x - s * 0.55, cy - s * 0.85, s * 0.95, 0, 6.283); ctx.fill();
    }
  }

  function drawBuilding(route, b, t) {
    const hw = b.w / 2, hd = b.d / 2;
    const c = [
      project(b.x - hw, 0, b.z - hd), project(b.x + hw, 0, b.z - hd),
      project(b.x + hw, b.h, b.z - hd), project(b.x - hw, b.h, b.z - hd),
      project(b.x + hw, b.h, b.z + hd), project(b.x - hw, b.h, b.z + hd),
      project(b.x - hw, 0, b.z + hd), project(b.x + hw, 0, b.z + hd),
    ];
    if (c.some((p) => !p)) return;
    const dist = c[0].cz;
    const front = fogMix(route, b.color, dist);
    const side = fogMix(route, SC.shade(b.color, 0.72), dist);
    const top = fogMix(route, SC.shade(b.color, 1.28), dist);
    // Side face toward the avenue, then front, then roof.
    const sideQuad = b.x > V.cam[0] ? [c[6], c[0], c[3], c[5]] : [c[1], c[7], c[4], c[2]];
    poly(sideQuad, SC.css(side));
    poly([c[0], c[1], c[2], c[3]], SC.css(front));
    poly([c[3], c[2], c[4], c[5]], SC.css(top));
    // Lit windows on front and avenue-side faces.
    const windowGrid = (bl, br, tl, seedOff, dim) => {
      const wpx = Math.abs(br.x - bl.x);
      if (wpx <= 13 || dist >= 470) return;
      const cols = Math.max(2, Math.floor(b.w / 4.2)), rows = Math.max(3, Math.floor(b.h / 4.6));
      const ww = wpx / cols, wh = Math.abs(tl.y - bl.y) / rows;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const lit = SC.noise(i * 3.1 + b.seed * 17 + seedOff, j * 2.7 + b.seed, 77);
        if (lit < 0.42) continue;
        const warm = lit > 0.78;
        ctx.fillStyle = warm ? `rgba(255,205,120,${dim})` : `rgba(170,220,255,${dim})`;
        const x = bl.x + (br.x - bl.x) * ((i + 0.24) / cols);
        const y = tl.y + (bl.y - tl.y) * ((j + 0.28) / rows) + (br.y - bl.y) * ((i + 0.24) / cols) * 0.6;
        ctx.fillRect(x, y, Math.max(1.2, ww * 0.5), Math.max(1.2, wh * 0.46));
      }
    };
    windowGrid(sideQuad[0], sideQuad[1], sideQuad[3], 40, 0.72);
    windowGrid(c[0], c[1], c[3], 0, 0.95);
    if (b.neon) { // rooftop neon strip
      ctx.strokeStyle = b.neon;
      ctx.lineWidth = Math.max(1.2, c[0].s * 0.32);
      ctx.beginPath(); ctx.moveTo(c[3].x, c[3].y); ctx.lineTo(c[2].x, c[2].y); ctx.stroke();
    }
  }

  function drawBalloon(route, b, t) {
    const y = b.y + Math.sin(t * 0.55 + b.seed * 9) * 1.6;
    const x = b.x + Math.sin(t * 0.21 + b.seed * 5) * 2.4;
    const p = project(x, y, b.z);
    if (!p || p.x < -160 || p.x > V.W + 160) return;
    const r = p.s * 6.4;
    const c1 = fogMix(route, b.c1, p.cz), c2 = fogMix(route, b.c2, p.cz);
    ctx.save();
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.86, r, 0, 0, 6.283); ctx.clip();
    for (let i = -3; i <= 3; i++) {
      ctx.fillStyle = SC.css(i % 2 === 0 ? c1 : c2);
      ctx.fillRect(p.x + i * r * 0.3 - r * 0.15, p.y - r, r * 0.3, r * 2);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.ellipse(p.x - r * 0.34, p.y - r * 0.4, r * 0.3, r * 0.46, -0.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(p.x + r * 0.44, p.y + r * 0.3, r * 0.42, r * 0.72, 0.4, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,30,20,0.75)';
    ctx.lineWidth = Math.max(1, r * 0.045);
    const by = p.y + r * 1.52, bw = r * 0.42;
    ctx.beginPath();
    ctx.moveTo(p.x - r * 0.5, p.y + r * 0.82); ctx.lineTo(p.x - bw / 2, by);
    ctx.moveTo(p.x + r * 0.5, p.y + r * 0.82); ctx.lineTo(p.x + bw / 2, by);
    ctx.stroke();
    if (route.weather === 'night') { // burner glow
      const g = ctx.createRadialGradient(p.x, by - r * 0.18, 1, p.x, by - r * 0.18, r * 0.55);
      g.addColorStop(0, 'rgba(255,180,80,0.85)'); g.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = g; ctx.fillRect(p.x - r * 0.55, by - r * 0.73, r * 1.1, r * 1.1);
    }
    ctx.fillStyle = SC.css(fogMix(route, SC.hex('#8a5a34'), p.cz));
    ctx.beginPath(); ctx.roundRect(p.x - bw / 2, by, bw, r * 0.44, r * 0.07); ctx.fill();
    ctx.strokeStyle = 'rgba(60,38,18,0.8)';
    ctx.beginPath(); ctx.moveTo(p.x - bw / 2, by + r * 0.15); ctx.lineTo(p.x + bw / 2, by + r * 0.15); ctx.stroke();
  }

  function drawBirds(route, flock, t) {
    ctx.strokeStyle = route.weather === 'night' ? 'rgba(200,215,240,0.8)' : 'rgba(38,44,58,0.85)';
    ctx.lineWidth = 2;
    for (const bd of flock.birds) {
      const x = flock.x + bd.ox + Math.sin(t * 0.4 + bd.ph) * 2;
      const y = flock.y + bd.oy + Math.sin(t * 1.7 + bd.ph) * 0.8;
      const z = flock.z + bd.oz;
      const p = project(x, y, z);
      if (!p) continue;
      const w = Math.max(2.5, p.s * 1.5);
      const flap = Math.sin(t * 9 + bd.ph * 3) * w * 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y - flap);
      ctx.quadraticCurveTo(p.x - w * 0.4, p.y + w * 0.18, p.x, p.y);
      ctx.quadraticCurveTo(p.x + w * 0.4, p.y + w * 0.18, p.x + w, p.y - flap);
      ctx.stroke();
    }
  }

  function drawCloud(route, cl, t, dark) {
    const p = project(cl.x + Math.sin(t * 0.05 + cl.seed) * 6, cl.y, cl.z);
    if (!p || p.cz < 58 || p.x < -360 || p.x > V.W + 360) return;
    const s = p.s * cl.scale;
    const base = dark ? SC.hex('#2c3844') : route.cloudColor;
    const col = fogMix(route, base, p.cz * 0.55);
    ctx.fillStyle = SC.css(col, dark ? 0.94 : 0.78);
    for (const [ox, oy, r] of cl.puffs) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * s, p.y + oy * s, r * s, r * s * 0.46, 0, 0, 6.283); ctx.fill();
    }
    ctx.fillStyle = SC.css(SC.shade(col, dark ? 0.78 : 0.88), dark ? 0.9 : 0.7);
    ctx.beginPath(); ctx.ellipse(p.x, p.y + s * 0.34, s * 1.7, s * 0.42, 0, 0, 6.283); ctx.fill();
  }

  function ringPoints(ring, t) {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const p = project(ring.x + Math.cos(a) * ring.r, ring.y + Math.sin(a) * ring.r, ring.z);
      if (!p) return null;
      pts.push(p);
    }
    return pts;
  }
  function drawRing(route, ring, state, t) {
    const pts = ringPoints(ring, t);
    if (!pts) return;
    const c = project(ring.x, ring.y, ring.z);
    const pulse = state === 'next' ? 1 + Math.sin(t * 5) * 0.045 : 1;
    const colors = { next: '#ffd23e', todo: '#37e0c8', hit: '#52e07a', miss: '#8a8f98' };
    const col = colors[state];
    ctx.save();
    ctx.translate(c.x, c.y); ctx.scale(pulse, pulse); ctx.translate(-c.x, -c.y);
    if (state === 'next') { // translucent disc + glow
      ctx.beginPath();
      pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,210,62,0.13)'; ctx.fill();
    }
    const lw = Math.max(2, c.s * 1.15);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.strokeStyle = col; ctx.globalAlpha = state === 'miss' ? 0.4 : 0.32;
    ctx.lineWidth = lw * 2.6; ctx.stroke();
    ctx.globalAlpha = state === 'miss' ? 0.55 : 0.98;
    ctx.lineWidth = lw; ctx.stroke();
    // White core stripe + orbiting sparkles on the next ring.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1, lw * 0.34); ctx.stroke();
    ctx.globalAlpha = 1;
    if (state === 'next') {
      for (let i = 0; i < 6; i++) {
        const a = t * 2.4 + (i / 6) * Math.PI * 2;
        const p = project(ring.x + Math.cos(a) * ring.r, ring.y + Math.sin(a) * ring.r, ring.z);
        if (!p) continue;
        ctx.fillStyle = '#fff6d8';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, c.s * 0.42), 0, 6.283); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawPad(route, pad, t, active) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.31;
      const p = project(pad.x + Math.cos(a) * 21, pad.y, pad.z + Math.sin(a) * 21);
      if (!p) return;
      pts.push(p);
    }
    const c = project(pad.x, pad.y, pad.z);
    if (!c) return;
    if (active) { // beacon light column
      const top = project(pad.x, pad.y + 95, pad.z);
      if (top) {
        const g = ctx.createLinearGradient(0, top.y, 0, c.y);
        g.addColorStop(0, 'rgba(82,224,122,0)');
        g.addColorStop(1, 'rgba(82,224,122,0.34)');
        ctx.fillStyle = g;
        const wTop = Math.max(3, top.s * 7), wBot = Math.max(8, c.s * 19);
        ctx.beginPath();
        ctx.moveTo(top.x - wTop, top.y); ctx.lineTo(top.x + wTop, top.y);
        ctx.lineTo(c.x + wBot, c.y); ctx.lineTo(c.x - wBot, c.y);
        ctx.closePath(); ctx.fill();
      }
      // Expanding guide rings on the pad.
      for (let i = 0; i < 2; i++) {
        const rr = 6 + ((t * 9 + i * 8) % 16);
        ctx.beginPath();
        for (let j = 0; j <= 20; j++) {
          const a = (j / 20) * Math.PI * 2;
          const p = project(pad.x + Math.cos(a) * rr, pad.y + 0.4, pad.z + Math.sin(a) * rr);
          if (p) j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
        }
        ctx.strokeStyle = `rgba(82,224,122,${0.75 - rr / 26})`;
        ctx.lineWidth = Math.max(1.4, c.s * 0.5); ctx.stroke();
      }
    }
    poly(pts, SC.css(fogMix(route, SC.hex('#2e3a4a'), c.cz)));
    // Chequered rim
    for (let i = 0; i < 10; i++) {
      const a1 = (i / 10) * Math.PI * 2 + 0.31, a2 = ((i + 1) / 10) * Math.PI * 2 + 0.31;
      const seg = [0.8, 1].flatMap((f) => [a1, a2].map((a) =>
        project(pad.x + Math.cos(a) * 21 * f, pad.y + 0.15, pad.z + Math.sin(a) * 21 * f)));
      if (seg.every(Boolean)) poly([seg[0], seg[1], seg[3], seg[2]], i % 2 ? '#f2f2ea' : '#22262e');
    }
    // Parcel-drop marking: crate glyph.
    const s = c.s;
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = Math.max(1.6, s * 0.7);
    ctx.strokeRect(c.x - s * 4.4, c.y - s * 2.1, s * 8.8, s * 4.2);
    ctx.beginPath();
    ctx.moveTo(c.x - s * 4.4, c.y); ctx.lineTo(c.x + s * 4.4, c.y);
    ctx.moveTo(c.x, c.y - s * 2.1); ctx.lineTo(c.x, c.y + s * 2.1);
    ctx.stroke();
    // Corner flags
    for (const side of [-1, 1]) {
      const fp = project(pad.x + side * 23, pad.y, pad.z);
      const ft = project(pad.x + side * 23, pad.y + 9, pad.z);
      if (!fp || !ft) continue;
      ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = Math.max(1.2, s * 0.3);
      ctx.beginPath(); ctx.moveTo(fp.x, fp.y); ctx.lineTo(ft.x, ft.y); ctx.stroke();
      const wave = Math.sin(t * 6 + side) * s * 0.8;
      poly([{ x: ft.x, y: ft.y }, { x: ft.x + side * s * 4.6, y: ft.y + s * 1.1 + wave }, { x: ft.x, y: ft.y + s * 2.3 }],
        side < 0 ? '#52e07a' : '#ffd23e');
    }
  }

  // Ground target circle following terrain height.
  function groundCircle(route, cx, cz, r, lift) {
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const gy = Math.max(SC.terrainH(route, x, z), route.water !== null ? route.water : -99);
      const p = project(x, gy + lift, z);
      if (!p) return null;
      pts.push(p);
    }
    return pts;
  }
  function drawDropZone(route, zone, state, t) {
    const c = project(zone.x, zone.y, zone.z);
    if (!c) return;
    const active = state === 'next' || state === 'falling';
    const col = state === 'hit' ? '#52e07a' : state === 'miss' ? '#8a8f98' : '#ff5da2';
    if (active || state === 'todo') { // beacon light pillar, visible from afar
      const top = project(zone.x, zone.y + 92, zone.z);
      if (top) {
        const pulse = 0.75 + 0.25 * Math.sin(t * (state === 'next' ? 6 : 3));
        const g = ctx.createLinearGradient(0, top.y, 0, c.y);
        g.addColorStop(0, 'rgba(255,93,162,0)');
        g.addColorStop(1, `rgba(255,93,162,${(state === 'next' ? 0.46 : state === 'falling' ? 0.38 : 0.24) * pulse})`);
        ctx.fillStyle = g;
        const wTop = Math.max(2.5, top.s * 5.5), wBot = Math.max(7, c.s * 17);
        ctx.beginPath();
        ctx.moveTo(top.x - wTop, top.y); ctx.lineTo(top.x + wTop, top.y);
        ctx.lineTo(c.x + wBot, c.y); ctx.lineTo(c.x - wBot, c.y);
        ctx.closePath(); ctx.fill();
      }
    }
    // Concentric target: pink outer ring, white ring, pink disc, gold bullseye.
    const rings = [
      [zone.r, col, state === 'miss' ? 0.35 : 0.85],
      [zone.r * 0.66, '#ffffff', state === 'miss' ? 0.3 : 0.8],
      [zone.r * 0.42, col, state === 'miss' ? 0.3 : 0.9],
      [zone.r * 0.2, '#ffd23e', state === 'miss' ? 0.35 : 0.95],
    ];
    for (const [r, fill, alpha] of rings) {
      const pts = groundCircle(route, zone.x, zone.z, r, 0.55);
      if (!pts) continue;
      ctx.globalAlpha = alpha;
      poly(pts, fill);
      ctx.globalAlpha = 1;
    }
    if (state === 'next') { // expanding pulse ring + bouncing marker
      const rr = 5 + ((t * 13) % (zone.r - 3));
      const pts = groundCircle(route, zone.x, zone.z, rr, 0.8);
      if (pts) {
        ctx.beginPath();
        pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        ctx.closePath();
        ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 0.85 - rr / zone.r)})`;
        ctx.lineWidth = Math.max(1.6, c.s * 0.55); ctx.stroke();
      }
    }
    if (state === 'hit' || state === 'miss') { // result glyph over the target
      const s = Math.max(7, c.s * 5.2);
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(2.4, c.s * 1.1); ctx.lineCap = 'round';
      ctx.beginPath();
      if (state === 'hit') {
        ctx.moveTo(c.x - s, c.y - s * 0.55); ctx.lineTo(c.x - s * 0.25, c.y - s * 1.25);
        ctx.lineTo(c.x + s * 1.1, c.y - s * 2.5);
      } else {
        ctx.moveTo(c.x - s * 0.8, c.y - s * 2.1); ctx.lineTo(c.x + s * 0.8, c.y - s * 0.5);
        ctx.moveTo(c.x + s * 0.8, c.y - s * 2.1); ctx.lineTo(c.x - s * 0.8, c.y - s * 0.5);
      }
      ctx.stroke();
      return;
    }
    // Floating parachute-crate icon, bobbing above the target.
    const bob = Math.sin(t * 2.6 + zone.z * 0.01) * 1.8;
    const ip = project(zone.x, zone.y + 30 + bob, zone.z);
    if (!ip) return;
    const s = Math.max(8, ip.s * 3.4);
    ctx.fillStyle = state === 'next' ? '#ff5da2' : 'rgba(255,93,162,0.82)';
    ctx.beginPath(); ctx.arc(ip.x, ip.y, s * 1.5, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(ip.x, ip.y, s * 0.72, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,44,0.8)'; ctx.lineWidth = Math.max(1, s * 0.14);
    ctx.beginPath();
    ctx.moveTo(ip.x - s * 1.45, ip.y); ctx.lineTo(ip.x - s * 0.55, ip.y + s * 1.35);
    ctx.moveTo(ip.x + s * 1.45, ip.y); ctx.lineTo(ip.x + s * 0.55, ip.y + s * 1.35);
    ctx.stroke();
    ctx.fillStyle = '#b07a42';
    ctx.fillRect(ip.x - s * 0.62, ip.y + s * 1.3, s * 1.24, s * 1.05);
    ctx.strokeStyle = '#6e4a20'; ctx.lineWidth = Math.max(1, s * 0.13);
    ctx.strokeRect(ip.x - s * 0.62, ip.y + s * 1.3, s * 1.24, s * 1.05);
    ctx.beginPath(); ctx.moveTo(ip.x, ip.y + s * 1.3); ctx.lineTo(ip.x, ip.y + s * 2.35); ctx.stroke();
  }

  function drawCrate(route, crate, t) {
    const swayX = crate.landed ? 0 : Math.sin(t * 1.9 + crate.sway) * 1.1;
    const p = project(crate.x + swayX, crate.y, crate.z);
    if (!p) return;
    const s = Math.max(2.2, p.s * 1.55);
    // Ground shadow while falling.
    if (!crate.landed) {
      const gy = Math.max(SC.terrainH(route, crate.x, crate.z), route.water !== null ? route.water : -99);
      const sp = project(crate.x, gy + 0.4, crate.z);
      if (sp && crate.y - gy < 90) {
        ctx.fillStyle = `rgba(10,16,24,${(0.3 * (1 - (crate.y - gy) / 90)).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(sp.x, sp.y, Math.max(3, sp.s * 2.6), Math.max(1.4, sp.s * 0.9), 0, 0, 6.283); ctx.fill();
      }
    }
    if (!crate.landed && crate.t >= 0.35) { // open parachute canopy
      const cw = s * 3.1, cy = p.y - s * 3.6;
      const panels = ['#ff5da2', '#ffffff', '#ffd23e', '#ffffff', '#ff5da2'];
      for (let i = 0; i < 5; i++) {
        const a0 = Math.PI + (i / 5) * Math.PI, a1 = Math.PI + ((i + 1) / 5) * Math.PI;
        ctx.fillStyle = panels[i];
        ctx.beginPath();
        ctx.moveTo(p.x, cy);
        ctx.arc(p.x, cy, cw, a0, a1);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(60,30,44,0.75)'; ctx.lineWidth = Math.max(0.8, s * 0.16);
      ctx.beginPath();
      ctx.moveTo(p.x - cw, cy); ctx.lineTo(p.x - s * 0.9, p.y - s * 0.9);
      ctx.moveTo(p.x + cw, cy); ctx.lineTo(p.x + s * 0.9, p.y - s * 0.9);
      ctx.moveTo(p.x - cw * 0.45, cy - cw * 0.62); ctx.lineTo(p.x - s * 0.4, p.y - s * 0.9);
      ctx.moveTo(p.x + cw * 0.45, cy - cw * 0.62); ctx.lineTo(p.x + s * 0.4, p.y - s * 0.9);
      ctx.stroke();
    } else if (crate.landed) { // collapsed canopy beside the crate
      ctx.fillStyle = 'rgba(255,93,162,0.75)';
      ctx.beginPath(); ctx.ellipse(p.x + s * 1.7, p.y + s * 0.55, s * 1.7, s * 0.5, 0.25, 0, 6.283); ctx.fill();
    }
    // The crate itself.
    ctx.fillStyle = '#b07a42';
    ctx.fillRect(p.x - s, p.y - s * 0.9, s * 2, s * 1.8);
    ctx.fillStyle = '#96652f';
    ctx.fillRect(p.x - s, p.y - s * 0.9, s, s * 1.8);
    ctx.strokeStyle = '#6e4a20'; ctx.lineWidth = Math.max(1, s * 0.18);
    ctx.strokeRect(p.x - s, p.y - s * 0.9, s * 2, s * 1.8);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s * 0.9); ctx.lineTo(p.x, p.y + s * 0.9);
    ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x + s, p.y);
    ctx.stroke();
    ctx.fillStyle = '#f4ecd8';
    ctx.fillRect(p.x + s * 0.22, p.y - s * 0.55, s * 0.58, s * 0.44);
  }

  // White predicted-landing marker: where a crate dropped right now lands.
  function drawAimMarker(route, aim, ready, t) {
    const pts = groundCircle(route, aim.x, aim.z, 7.5, 0.9);
    const c = project(aim.x, aim.y, aim.z);
    if (!pts || !c) return;
    const col = ready ? '#52e07a' : '#ffffff';
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, c.s * 0.6);
    ctx.setLineDash([Math.max(4, c.s * 1.6), Math.max(3, c.s * 1.1)]);
    ctx.stroke();
    ctx.setLineDash([]);
    const s = Math.max(4, c.s * 2.2);
    ctx.beginPath();
    ctx.moveTo(c.x - s, c.y); ctx.lineTo(c.x + s, c.y);
    ctx.moveTo(c.x, c.y - s * 0.55); ctx.lineTo(c.x, c.y + s * 0.55);
    ctx.lineWidth = Math.max(1.8, c.s * 0.45); ctx.stroke();
  }

  function drawStorm(route, storm, t, flash) {
    const p = project(storm.x, storm.y, storm.z);
    if (!p) return;
    // Rain shaft
    const gnd = project(storm.x, Math.max(0, SC.terrainH(route, storm.x, storm.z)), storm.z);
    if (gnd) {
      const grad = ctx.createLinearGradient(0, p.y, 0, gnd.y);
      grad.addColorStop(0, 'rgba(70,90,110,0.42)');
      grad.addColorStop(1, 'rgba(70,90,110,0.1)');
      ctx.fillStyle = grad;
      const wTop = p.s * storm.r * 0.8, wBot = gnd.s * storm.r * 0.95;
      ctx.beginPath();
      ctx.moveTo(p.x - wTop, p.y); ctx.lineTo(p.x + wTop, p.y);
      ctx.lineTo(gnd.x + wBot, gnd.y); ctx.lineTo(gnd.x - wBot, gnd.y);
      ctx.closePath(); ctx.fill();
      if (flash > 0.55) { // lightning bolt
        const rand = SC.rng(Math.floor(t * 9) * 131 + storm.seed);
        ctx.strokeStyle = 'rgba(255,252,220,0.95)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        let bx = p.x + (rand() - 0.5) * wTop, by = p.y + 8;
        ctx.moveTo(bx, by);
        while (by < gnd.y - 6) { by += 16 + rand() * 22; bx += (rand() - 0.5) * 34; ctx.lineTo(bx, Math.min(by, gnd.y)); }
        ctx.stroke();
      }
    }
    drawCloud(route, { x: storm.x, y: storm.y + 6, z: storm.z, scale: storm.r * 0.62, seed: storm.seed,
      puffs: [[0, 0, 2.1], [-1.5, 0.3, 1.5], [1.5, 0.25, 1.6], [-0.6, -0.5, 1.4], [0.7, -0.45, 1.45]] }, t, true);
  }

  // ---------- the plane (chase view, vector low-poly) ----------
  function drawPlane(sx, sy, scale, bank, pitchVis, livery, t, opts) {
    const o = opts || {};
    const body = SC.hex(livery.body), wing = SC.hex(livery.wing);
    const stripe = SC.hex(livery.stripe), accent = SC.hex(livery.accent);
    const canopy = SC.hex(livery.canopy);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(bank);
    ctx.scale(scale, scale * (1 - Math.abs(pitchVis) * 0.14));
    ctx.translate(0, pitchVis * 14);
    const P = (pts, fill) => poly(pts.map(([x, y]) => ({ x, y })), fill);
    // Soft shadow blob is drawn in world space elsewhere; here: exhaust glow.
    if (o.boost) {
      const fl = 26 + Math.sin(t * 47) * 7;
      const g = ctx.createRadialGradient(0, 30, 2, 0, 30 + fl, fl * 1.5);
      g.addColorStop(0, 'rgba(255,220,140,0.95)');
      g.addColorStop(0.45, 'rgba(255,140,50,0.75)');
      g.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 30 + fl * 0.55, 13, fl, 0, 0, 6.283); ctx.fill();
    }
    // Tail fin + horizontal stabilisers (behind fuselage).
    P([[-4, -6], [0, -34], [5, -34], [6, -4]], SC.css(SC.shade(body, 0.92)));
    P([[0, -34], [5, -34], [6, -4], [1, -4]], SC.css(stripe));
    P([[-52, 16], [-8, 8], [-6, 20], [-46, 27]], SC.css(SC.shade(wing, 0.86)));
    P([[52, 16], [8, 8], [6, 20], [46, 27]], SC.css(SC.shade(wing, 0.95)));
    P([[-52, 16], [-46, 27], [-38, 26], [-44, 17]], SC.css(stripe));
    P([[52, 16], [46, 27], [38, 26], [44, 17]], SC.css(stripe));
    // Main wings with dihedral facets and stripe tips.
    P([[-158, -16], [-16, -26], [-13, 6], [-138, 10]], SC.css(SC.shade(wing, 0.9)));
    P([[158, -16], [16, -26], [13, 6], [138, 10]], SC.css(wing));
    P([[-158, -16], [-122, -19], [-116, 7], [-138, 10]], SC.css(stripe));
    P([[158, -16], [122, -19], [116, 7], [138, 10]], SC.css(stripe));
    P([[-96, -21], [-60, -23], [-58, 2], [-90, 4]], SC.css(SC.shade(accent, 1.05), 0.9));
    P([[96, -21], [60, -23], [58, 2], [90, 4]], SC.css(SC.shade(accent, 1.15), 0.9));
    // Wingtip navigation lights (red left, green right), blinking.
    const blink = (t * 1.4) % 1 < 0.72 ? 1 : 0.25;
    ctx.fillStyle = `rgba(255,70,60,${blink})`;
    ctx.beginPath(); ctx.arc(-156, -13, 4.6, 0, 6.283); ctx.fill();
    ctx.fillStyle = `rgba(70,255,130,${blink})`;
    ctx.beginPath(); ctx.arc(156, -13, 4.6, 0, 6.283); ctx.fill();
    // Fuselage: faceted teardrop seen from behind-above.
    P([[-15, 26], [-17, -8], [-9, -38], [0, -46], [0, 30]], SC.css(SC.shade(body, 0.82)));
    P([[15, 26], [17, -8], [9, -38], [0, -46], [0, 30]], SC.css(body));
    P([[-15, 26], [0, 30], [15, 26], [11, 34], [-11, 34]], SC.css(SC.shade(body, 0.66)));
    // Spine stripe + canopy.
    P([[-4.5, -44], [4.5, -44], [6, -16], [-6, -16]], SC.css(stripe));
    P([[-9, -34], [0, -42], [9, -34], [7, -18], [-7, -18]], SC.css(canopy));
    P([[-9, -34], [0, -42], [0, -18], [-7, -18]], SC.css(SC.shade(canopy, 0.78)));
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-3.4, -33, 2.6, 5.2, 0.35, 0, 6.283); ctx.fill();
    // Parcel crate slung under the fuselage (gone once all cargo is dropped).
    if (o.cargo !== false) {
    P([[-13, 30], [13, 30], [11, 46], [-11, 46]], '#b07a42');
    P([[-13, 30], [0, 30], [0, 46], [-11, 46]], '#96652f');
    ctx.strokeStyle = '#6e4a20'; ctx.lineWidth = 2.4;
    ctx.strokeRect(-12, 31, 24, 14);
    ctx.beginPath(); ctx.moveTo(0, 31); ctx.lineTo(0, 45); ctx.stroke();
    ctx.fillStyle = '#f4ecd8'; ctx.fillRect(3.5, 34.5, 7, 5.4);
    ctx.fillStyle = '#c23e2e'; ctx.fillRect(4.6, 35.6, 4.8, 1.5);
    }
    // Propeller blur disc at the nose (top of frame in chase view).
    ctx.save();
    ctx.translate(0, -47);
    ctx.fillStyle = 'rgba(30,34,44,0.16)';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 7.5, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(30,34,44,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 7.5, 0, 0, 6.283); ctx.stroke();
    const pa = t * 46;
    ctx.strokeStyle = 'rgba(24,28,38,0.55)'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(pa) * -28, Math.sin(pa) * -6.6);
    ctx.lineTo(Math.cos(pa) * 28, Math.sin(pa) * 6.6);
    ctx.stroke();
    ctx.fillStyle = SC.css(accent);
    ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.restore();
  }
  // Top-down mini plane for livery swatches.
  function drawPlaneTop(sx, sy, scale, livery) {
    const body = SC.hex(livery.body), wing = SC.hex(livery.wing), stripe = SC.hex(livery.stripe);
    ctx.save(); ctx.translate(sx, sy); ctx.scale(scale, scale);
    const P = (pts, fill) => poly(pts.map(([x, y]) => ({ x, y })), fill);
    P([[-30, 4], [-6, -2], [-5, 7], [-26, 10]], SC.css(wing));
    P([[30, 4], [6, -2], [5, 7], [26, 10]], SC.css(SC.shade(wing, 0.92)));
    P([[-30, 4], [-22, 2.6], [-21, 8.6], [-26, 10]], SC.css(stripe));
    P([[30, 4], [22, 2.6], [21, 8.6], [26, 10]], SC.css(stripe));
    P([[-13, 17], [-3, 13], [-3, 19], [-11, 21]], SC.css(wing));
    P([[13, 17], [3, 13], [3, 19], [11, 21]], SC.css(SC.shade(wing, 0.92)));
    P([[-4.6, 20], [-4.2, -8], [0, -19], [4.2, -8], [4.6, 20], [0, 23]], SC.css(body));
    P([[-2.2, -13], [0, -17], [2.2, -13], [1.8, -4], [-1.8, -4]], SC.css(SC.hex(livery.canopy)));
    P([[-4.4, 6], [4.4, 6], [4.5, 10], [-4.5, 10]], SC.css(stripe));
    ctx.restore();
  }

  // ---------- particles ----------
  function burst(x, y, z, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = Math.random() * 1.4 - 0.3;
      bursts.push({ x, y, z, vx: Math.cos(a) * speed * Math.random(), vy: Math.sin(e) * speed,
        vz: Math.sin(a) * speed * Math.random(), life: 0, max: 0.55 + Math.random() * 0.6,
        color, size: 0.5 + Math.random() * 0.9 });
    }
  }
  function updateParticles(G, dt) {
    const plane = G.plane;
    if (!G.frozen && (G.state === 'fly' || G.state === 'menu')) {
      const spread = 7.5;
      for (const side of [-1, 1]) {
        contrail.push({ x: plane.x + Math.cos(plane.heading) * side * spread,
          y: plane.y - 0.4, z: plane.z - Math.sin(plane.heading) * side * spread,
          life: 0, max: G.boosting ? 0.85 : 0.55, r: G.boosting ? 0.85 : 0.5 });
      }
    }
    for (let i = contrail.length - 1; i >= 0; i--) {
      contrail[i].life += dt; contrail[i].r += dt * 2.6;
      if (contrail[i].life > contrail[i].max) contrail.splice(i, 1);
    }
    if (contrail.length > 340) contrail.splice(0, contrail.length - 340);
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vy -= 22 * dt;
      if (b.life > b.max) bursts.splice(i, 1);
    }
  }
  function drawParticles(G) {
    for (const c of contrail) {
      const p = project(c.x, c.y, c.z);
      if (!p) continue;
      const a = 0.2 * (1 - c.life / c.max);
      ctx.fillStyle = G.boosting ? `rgba(255,214,170,${a})` : `rgba(255,255,255,${a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, c.r * p.s * 0.38), 0, 6.283); ctx.fill();
    }
    for (const b of bursts) {
      const p = project(b.x, b.y, b.z);
      if (!p) continue;
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 1 - b.life / b.max;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, b.size * p.s * 0.5), 0, 6.283); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  function drawPrecip(G, dt) {
    const w = G.route.weather;
    const inStorm = G.inStorm;
    let kind = null, count = 0;
    if (w === 'rain' || w === 'storm' || inStorm) { kind = 'rain'; count = inStorm || w === 'storm' ? 300 : 170; }
    else if (w === 'snow') { kind = 'snow'; count = 220; }
    else if (w === 'ash') { kind = 'ash'; count = 150; }
    if (!kind) { precip = []; return; }
    while (precip.length < count) precip.push({ x: Math.random() * V.W, y: Math.random() * V.H,
      v: 0.6 + Math.random() * 0.8, ph: Math.random() * 6.28 });
    if (precip.length > count) precip.length = count;
    const windX = (inStorm ? -260 : -70) - G.plane.bank * 160;
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(190,220,245,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const p of precip) {
        p.y += dt * 980 * p.v; p.x += dt * windX * p.v;
        if (p.y > V.H + 20) { p.y = -20; p.x = Math.random() * (V.W + 200); }
        if (p.x < -30) p.x += V.W + 60;
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - windX * 0.016, p.y - 17 * p.v);
      }
      ctx.stroke();
    } else {
      for (const p of precip) {
        p.y += dt * (kind === 'snow' ? 95 : 55) * p.v;
        p.x += dt * (windX * 0.24 + Math.sin(G.t * 2 + p.ph) * 34);
        if (p.y > V.H + 12) { p.y = -12; p.x = Math.random() * V.W; }
        if (p.x < -12) p.x += V.W + 24; if (p.x > V.W + 12) p.x -= V.W + 24;
        ctx.fillStyle = kind === 'snow' ? 'rgba(255,255,255,0.9)' : 'rgba(255,150,70,0.85)';
        ctx.beginPath(); ctx.arc(p.x, p.y, (kind === 'snow' ? 2.3 : 1.9) * p.v, 0, 6.283); ctx.fill();
      }
    }
  }

  // ---------- full scene ----------
  function drawScene(G, dt) {
    const route = G.route, plane = G.plane, world = G.world, t = G.t;
    setCamera(plane, t, G.shake > 0 ? G.shake * 1.5 : 0);
    drawSky(route, plane, t);
    // Far clouds behind terrain, near clouds in object pass.
    for (const cl of world.clouds) if (cl.z - plane.z > 300) drawCloud(route, cl, t, false);
    drawTerrain(route, plane, t);
    // Plane ground shadow.
    const gy = Math.max(SC.terrainH(route, plane.x, plane.z), route.water !== null ? route.water : -99);
    const sp = project(plane.x, gy + 0.3, plane.z);
    if (sp && plane.y - gy < 95) {
      const a = 0.34 * (1 - (plane.y - gy) / 95);
      ctx.fillStyle = `rgba(10,16,24,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, Math.max(6, sp.s * 8.5), Math.max(2.4, sp.s * 2.6), -plane.heading * 0.4, 0, 6.283);
      ctx.fill();
    }
    // Collect visible objects, draw far -> near.
    const items = [];
    const zMin = plane.z - 30, zMax = plane.z + 600;
    for (const tr of world.trees) if (tr.z > zMin && tr.z < zMax) items.push({ z: tr.z, kind: 'tree', o: tr });
    for (const b of world.buildings) if (b.z > zMin - 30 && b.z < zMax) items.push({ z: b.z, kind: 'building', o: b });
    for (const b of world.balloons) if (b.z > zMin && b.z < zMax + 120) items.push({ z: b.z, kind: 'balloon', o: b });
    for (const f of world.flocks) if (f.z > zMin && f.z < zMax) items.push({ z: f.z, kind: 'birds', o: f });
    for (const cl of world.clouds) if (cl.z > zMin && cl.z - plane.z <= 300) items.push({ z: cl.z, kind: 'cloud', o: cl });
    for (const s of world.storms) if (s.z > zMin - 60 && s.z < zMax + 160) items.push({ z: s.z, kind: 'storm', o: s });
    world.rings.forEach((ring, i) => {
      if (ring.z > plane.z - 26 && ring.z < zMax + 200) items.push({ z: ring.z, kind: 'ring', o: ring, i });
    });
    world.drops.forEach((zone, i) => {
      if (zone.z > plane.z - 60 && zone.z < zMax + 420) items.push({ z: zone.z, kind: 'drop', o: zone, i });
    });
    for (const crate of G.crates || []) {
      if (crate.z > plane.z - 40 && crate.z < zMax + 200) items.push({ z: crate.z, kind: 'crate', o: crate });
    }
    if (world.pad.z > zMin && world.pad.z < zMax + 260) items.push({ z: world.pad.z, kind: 'pad', o: world.pad });
    items.sort((a, b) => b.z - a.z);
    for (const it of items) {
      if (it.kind === 'tree') { if (!occluded(route, it.o.x, it.o.y + 6, it.o.z, it.o.z - V.cam[2])) drawTree(route, it.o, t); }
      else if (it.kind === 'building') drawBuilding(route, it.o, t);
      else if (it.kind === 'balloon') drawBalloon(route, it.o, t);
      else if (it.kind === 'birds') drawBirds(route, it.o, t);
      else if (it.kind === 'cloud') drawCloud(route, it.o, t, false);
      else if (it.kind === 'storm') drawStorm(route, it.o, t, G.flash);
      else if (it.kind === 'ring') {
        const state = it.o.state === 'hit' ? 'hit' : it.o.state === 'miss' ? 'miss'
          : it.i === G.nextRing && G.objectiveKind === 'ring' ? 'next' : 'todo';
        if (state !== 'hit' || t - it.o.hitAt < 0.9) drawRing(route, it.o, state, t);
      } else if (it.kind === 'drop') {
        const isNext = G.objectiveKind === 'drop' && G.objectives[G.nextObj] && G.objectives[G.nextObj].o === it.o;
        const state = it.o.state === 'todo' ? (isNext ? 'next' : 'todo') : it.o.state;
        drawDropZone(route, it.o, state, t);
      } else if (it.kind === 'crate') drawCrate(route, it.o, t);
      else if (it.kind === 'pad') drawPad(route, it.o, t, G.objectiveKind === 'pad');
    }
    if (G.dropAim && G.state === 'fly') drawAimMarker(route, G.dropAim, G.dropReady, t);
    drawParticles(G);
    // The plane itself, projected (sits low-centre in chase view).
    const pp = project(plane.x, plane.y, plane.z);
    if (pp && G.state !== 'crashed') {
      const scale = (V.H / 720) * 1.06;
      drawPlane(pp.x, pp.y, scale, plane.bank * 0.92, plane.pitch, G.livery, t,
        { boost: G.boosting, cargo: G.parcels > 0 });
    }
    drawPrecip(G, dt);
    if (G.flash > 0.02) {
      ctx.fillStyle = `rgba(240,246,255,${(G.flash * 0.5).toFixed(3)})`;
      ctx.fillRect(0, 0, V.W, V.H);
    }
    // Vignette + damage flash.
    const vg = ctx.createRadialGradient(V.W / 2, V.H / 2, V.H * 0.52, V.W / 2, V.H / 2, V.H * 1.05);
    vg.addColorStop(0, 'rgba(6,10,18,0)');
    vg.addColorStop(1, 'rgba(6,10,18,0.34)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, V.W, V.H);
    if (G.damageFlash > 0.02) {
      const dg = ctx.createRadialGradient(V.W / 2, V.H / 2, V.H * 0.3, V.W / 2, V.H / 2, V.H * 0.95);
      dg.addColorStop(0, 'rgba(220,40,30,0)');
      dg.addColorStop(1, `rgba(220,40,30,${(G.damageFlash * 0.55).toFixed(3)})`);
      ctx.fillStyle = dg; ctx.fillRect(0, 0, V.W, V.H);
    }
  }

  return { init, resize, drawScene, drawPlane, drawPlaneTop, project, burst, updateParticles,
    get ctx() { return ctx; } };
})();
