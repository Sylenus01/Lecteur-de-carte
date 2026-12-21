(function () {
'use strict';

// ============================================================================
// Mathématiques des hexagones (fonctions pures, testables sous Node.js)
// Coordonnées axiales (q, r). Orientations : 'pointy' (pointes en haut) ou
// 'flat' (plats en haut). size = distance centre -> sommet de l'hexagone.
// ============================================================================

const SQRT3 = Math.sqrt(3);

const FOG_HIDDEN = 0;
const FOG_SEMI = 1;
const FOG_VISIBLE = 2;

function axialToPixel(q, r, orientation, size) {
  if (orientation === 'flat') {
    return { x: size * 1.5 * q, y: size * SQRT3 * (r + q / 2) };
  }
  return { x: size * SQRT3 * (q + r / 2), y: size * 1.5 * r };
}

function cubeRound(q, r) {
  const x = q;
  const z = r;
  const y = -x - z;
  let rx = Math.round(x);
  let ry = Math.round(y);
  let rz = Math.round(z);
  const dx = Math.abs(rx - x);
  const dy = Math.abs(ry - y);
  const dz = Math.abs(rz - z);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy > dz) ry = -rx - rz;
  else rz = -rx - ry;
  return { q: rx + 0, r: rz + 0 };
}

function pixelToAxial(x, y, orientation, size) {
  let q;
  let r;
  if (orientation === 'flat') {
    q = (2 / 3) * x / size;
    r = (-1 / 3 * x + SQRT3 / 3 * y) / size;
  } else {
    q = (SQRT3 / 3 * x - 1 / 3 * y) / size;
    r = 2 / 3 * y / size;
  }
  return cubeRound(q, r);
}

function hexDistance(a, b) {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

function hexCorners(cx, cy, orientation, size) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = orientation === 'flat'
      ? Math.PI / 180 * (60 * i)
      : Math.PI / 180 * (60 * i - 30);
    pts.push({ x: cx + size * Math.cos(angle), y: cy + size * Math.sin(angle) });
  }
  return pts;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SQRT3, FOG_HIDDEN, FOG_SEMI, FOG_VISIBLE,
    axialToPixel, cubeRound, pixelToAxial, hexDistance, hexCorners,
  };
}

if (typeof document !== 'undefined') {
  main();
}

// ============================================================================
// Application (navigateur / Electron)
// ============================================================================

function main() {
  const canvas = document.getElementById('map');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');
  const fileInput = document.getElementById('file-input');
  const fileName = document.getElementById('file-name');
  const mapList = document.getElementById('map-list');
  const btnCalibrate = document.getElementById('btn-calibrate');
  const showGridInput = document.getElementById('show-grid');
  const gridStatus = document.getElementById('grid-status');
  const gridFine = document.getElementById('grid-fine');
  const gridSizeInput = document.getElementById('grid-size');
  const gridThicknessInput = document.getElementById('grid-thickness');
  const gridThicknessValue = document.getElementById('grid-thickness-value');
  const gridOrientation = document.getElementById('grid-orientation');
  const gridOxInput = document.getElementById('grid-ox');
  const gridOyInput = document.getElementById('grid-oy');
  const calibrationControls = document.getElementById('calibration-controls');
  const calibrationHelp = document.getElementById('calibration-help');
  const calibrationManual = document.getElementById('calibration-manual');
  const hexSizeInput = document.getElementById('hex-size');
  const hexSizeValue = document.getElementById('hex-size-value');
  const hexOrientation = document.getElementById('hex-orientation');
  const btnValidateGrid = document.getElementById('btn-validate-grid');
  const btnCancelGrid = document.getElementById('btn-cancel-grid');
  const radiusVisibleInput = document.getElementById('radius-visible');
  const radiusSemiInput = document.getElementById('radius-semi');
  const pawnStatus = document.getElementById('pawn-status');
  const btnRecenter = document.getElementById('btn-recenter');
  const btnReset = document.getElementById('btn-reset');
  const annotationModal = document.getElementById('annotation-modal');
  const annotationTitle = document.getElementById('annotation-title');
  const annotationText = document.getElementById('annotation-text');
  const btnAnnotationValidate = document.getElementById('btn-annotation-validate');
  const btnAnnotationDelete = document.getElementById('btn-annotation-delete');
  const btnAnnotationCancel = document.getElementById('btn-annotation-cancel');

  const fogCanvas = document.createElement('canvas');
  const fogCtx = fogCanvas.getContext('2d');
  const workCanvas = document.createElement('canvas');
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });

  const ANNOTATION_FONT_SIZE = 18;

  const state = {
    maps: [], // registres IndexedDB {id, name, blob, grid, fog, pawn, radii, checks, annotations, gridStyle}
    current: null,
    img: null,
    imgUrl: null,
    grid: null, // {ox, oy, size, orientation} origine en pixels image
    fog: new Map(), // "q,r" -> FOG_HIDDEN | FOG_SEMI | FOG_VISIBLE
    pawn: null, // {q, r}
    checks: new Set(), // "q,r" hexagones marqués explorés
    annotations: [], // {id, x, y, text} en pixels image
    gridStyle: { thickness: 1 },
    radii: { visible: 1, semi: 2 },
    showGrid: true,
    mode: 'move', // 'move' | 'mark' | 'annotate'
    view: { scale: 1, x: 0, y: 0 },
    calibration: null,
    mouse: null, // position souris en pixels CSS relatively au canvas
    annotationEditing: null, // {id?, x, y}
  };

  let hoverHex = null;
  let drag = null;
  let saveTimer = null;
  let db = null;

  // ---------- IndexedDB ----------

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('lecteur-carte', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('maps', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function dbGetAll() {
    return new Promise((resolve, reject) => {
      const req = db.transaction('maps').objectStore('maps').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function dbPut(record) {
    return new Promise((resolve, reject) => {
      const req = db.transaction('maps', 'readwrite').objectStore('maps').put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  function dbDelete(id) {
    return new Promise((resolve, reject) => {
      const req = db.transaction('maps', 'readwrite').objectStore('maps').delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // ---------- Géométrie ----------

  function currentGrid() {
    if (state.calibration && state.calibration.originSet) return state.calibration;
    return state.grid;
  }

  function visibleWorldRect() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    const v = state.view;
    return {
      x1: (0 - v.x) / v.scale,
      y1: (0 - v.y) / v.scale,
      x2: (w - v.x) / v.scale,
      y2: (h - v.y) / v.scale,
    };
  }

  function hexRangeInRect(rect, grid) {
    const corners = [
      pixelToAxial(rect.x1 - grid.ox, rect.y1 - grid.oy, grid.orientation, grid.size),
      pixelToAxial(rect.x2 - grid.ox, rect.y1 - grid.oy, grid.orientation, grid.size),
      pixelToAxial(rect.x1 - grid.ox, rect.y2 - grid.oy, grid.orientation, grid.size),
      pixelToAxial(rect.x2 - grid.ox, rect.y2 - grid.oy, grid.orientation, grid.size),
    ];
    let q1 = Infinity;
    let q2 = -Infinity;
    let r1 = Infinity;
    let r2 = -Infinity;
    for (const c of corners) {
      q1 = Math.min(q1, c.q);
      q2 = Math.max(q2, c.q);
      r1 = Math.min(r1, c.r);
      r2 = Math.max(r2, c.r);
    }
    return { q1: q1 - 2, q2: q2 + 2, r1: r1 - 2, r2: r2 + 2 };
  }

  function worldTransform(c) {
    const dpr = window.devicePixelRatio || 1;
    const v = state.view;
    c.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.x, dpr * v.y);
  }

  function eventWorldFromCss(mx, my) {
    return {
      x: (mx - state.view.x) / state.view.scale,
      y: (my - state.view.y) / state.view.scale,
    };
  }

  function eventWorld(e) {
    const rect = canvas.getBoundingClientRect();
    return eventWorldFromCss(e.clientX - rect.left, e.clientY - rect.top);
  }

  function eventHex(e) {
    const grid = currentGrid();
    if (!grid || !state.img) return null;
    const w = eventWorld(e);
    const h = pixelToAxial(w.x - grid.ox, w.y - grid.oy, grid.orientation, grid.size);
    const p = axialToPixel(h.q, h.r, grid.orientation, grid.size);
    const cx = grid.ox + p.x;
    const cy = grid.oy + p.y;
    // Un hexagone est cliquable s'il intersecte l'image, même si son centre
    // est hors des limites (hexagones partiels en bordure de carte).
    if (cx + grid.size < 0 || cx - grid.size > state.img.width) return null;
    if (cy + grid.size < 0 || cy - grid.size > state.img.height) return null;
    return h;
  }

  // ---------- Rendu ----------

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#141519';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    updateHint();
    if (!state.img) {
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#9a9dab';
      ctx.font = '16px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      const rect = canvas.getBoundingClientRect();
      ctx.fillText('Aucune carte ouverte. Ajoutez une carte dans la section 1.', rect.width / 2, rect.height / 2);
      return;
    }

    worldTransform(ctx);
    ctx.drawImage(state.img, 0, 0);
    const rect = visibleWorldRect();

    if (state.calibration) {
      if (state.calibration.originSet) {
        drawGridLines(state.calibration, rect);
        drawOriginMarker(state.calibration);
      }
      drawMagnifier();
      return;
    }
    if (!state.grid) return;

    drawFog(rect);
    if (state.showGrid) drawGridLines(state.grid, rect);
    drawChecks();
    drawAnnotations();
    if (hoverHex && !drag) drawHexOutline(hoverHex, 'rgba(255, 255, 255, 0.85)', 2);
    if (state.pawn) drawPawn();
  }

  function drawGridLines(grid, rect) {
    if (grid.size * state.view.scale < 6) return;
    worldTransform(ctx);
    const range = hexRangeInRect(rect, grid);
    const img = state.img;
    const thickness = state.calibration ? 1 : state.gridStyle.thickness;
    ctx.strokeStyle = 'rgba(255, 235, 150, 0.45)';
    ctx.lineWidth = thickness;
    ctx.beginPath();
    for (let q = range.q1; q <= range.q2; q++) {
      for (let r = range.r1; r <= range.r2; r++) {
        const p = axialToPixel(q, r, grid.orientation, grid.size);
        const cx = grid.ox + p.x;
        const cy = grid.oy + p.y;
        if (cx < -grid.size || cx > img.width + grid.size) continue;
        if (cy < -grid.size || cy > img.height + grid.size) continue;
        const pts = hexCorners(cx, cy, grid.orientation, grid.size);
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
      }
    }
    ctx.stroke();
  }

  function drawFog(rect) {
    fogLayer(FOG_HIDDEN, 'rgb(8, 9, 14)', 0.96, rect, state.grid);
    fogLayer(FOG_SEMI, 'rgb(8, 9, 14)', 0.45, rect, state.grid);
    worldTransform(ctx);
  }

  function fogLayer(level, color, alpha, rect, grid) {
    const dpr = window.devicePixelRatio || 1;
    if (fogCanvas.width !== canvas.width || fogCanvas.height !== canvas.height) {
      fogCanvas.width = canvas.width;
      fogCanvas.height = canvas.height;
    }
    fogCtx.setTransform(1, 0, 0, 1, 0, 0);
    fogCtx.clearRect(0, 0, fogCanvas.width, fogCanvas.height);
    worldTransform(fogCtx);
    fogCtx.fillStyle = color;
    const range = hexRangeInRect(rect, grid);
    const img = state.img;
    for (let q = range.q1; q <= range.q2; q++) {
      for (let r = range.r1; r <= range.r2; r++) {
        const st = state.fog.get(q + ',' + r) || FOG_HIDDEN;
        if (st !== level) continue;
        const p = axialToPixel(q, r, grid.orientation, grid.size);
        const cx = grid.ox + p.x;
        const cy = grid.oy + p.y;
        // Couvre aussi les hexagones partiels en bordure d'image.
        if (cx + grid.size < 0 || cx - grid.size > img.width) continue;
        if (cy + grid.size < 0 || cy - grid.size > img.height) continue;
        const pts = hexCorners(cx, cy, grid.orientation, grid.size);
        fogCtx.beginPath();
        fogCtx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 6; i++) fogCtx.lineTo(pts[i].x, pts[i].y);
        fogCtx.closePath();
        fogCtx.fill();
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = 'blur(' + 4 * dpr + 'px)';
    ctx.globalAlpha = alpha;
    ctx.drawImage(fogCanvas, 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
  }

  function drawHexOutline(h, color, widthPx) {
    const grid = currentGrid();
    if (!grid) return;
    const p = axialToPixel(h.q, h.r, grid.orientation, grid.size);
    const pts = hexCorners(grid.ox + p.x, grid.oy + p.y, grid.orientation, grid.size);
    worldTransform(ctx);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = widthPx / state.view.scale;
    ctx.stroke();
  }

  function drawOriginMarker(c) {
    worldTransform(ctx);
    ctx.strokeStyle = '#ff7675';
    ctx.lineWidth = 2 / state.view.scale;
    const k = c.size * 0.25;
    ctx.beginPath();
    ctx.moveTo(c.ox - k, c.oy);
    ctx.lineTo(c.ox + k, c.oy);
    ctx.moveTo(c.ox, c.oy - k);
    ctx.lineTo(c.ox, c.oy + k);
    ctx.stroke();
  }

  function drawPawn() {
    const grid = state.grid;
    const p = axialToPixel(state.pawn.q, state.pawn.r, grid.orientation, grid.size);
    const cx = grid.ox + p.x;
    const cy = grid.oy + p.y;
    drawHexOutline(state.pawn, '#ffd966', 3);
    worldTransform(ctx);
    const r = grid.size * 0.62;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(25, 26, 34, 0.95)';
    ctx.fill();
    ctx.lineWidth = 2 / state.view.scale;
    ctx.strokeStyle = '#ffd966';
    ctx.stroke();
    const u = r * 0.52;
    drawPerson(cx - u * 0.85, cy + u * 0.25, u * 0.8, '#cfd3e0');
    drawPerson(cx + u * 0.85, cy + u * 0.25, u * 0.8, '#cfd3e0');
    drawPerson(cx, cy - u * 0.15, u * 0.95, '#ffd966');
  }

  function drawPerson(x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y - s * 0.55, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y + s * 0.5, s * 0.55, Math.PI, 0);
    ctx.fill();
  }

  function drawChecks() {
    if (!state.grid || state.checks.size === 0) return;
    const grid = state.grid;
    const img = state.img;
    worldTransform(ctx);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const key of state.checks) {
      const parts = key.split(',');
      const q = parseInt(parts[0], 10);
      const r = parseInt(parts[1], 10);
      const p = axialToPixel(q, r, grid.orientation, grid.size);
      const cx = grid.ox + p.x;
      const cy = grid.oy + p.y;
      if (cx + grid.size < 0 || cx - grid.size > img.width) continue;
      if (cy + grid.size < 0 || cy - grid.size > img.height) continue;
      const s = grid.size;
      const x = cx + s * 0.36;
      const y = cy - s * 0.36;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.17, y);
      ctx.lineTo(x - s * 0.04, y + s * 0.13);
      ctx.lineTo(x + s * 0.19, y - s * 0.15);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.lineWidth = Math.max(3, s * 0.11);
      ctx.stroke();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = Math.max(1.5, s * 0.07);
      ctx.stroke();
    }
  }

  function annotationFont() {
    return 'bold ' + ANNOTATION_FONT_SIZE + 'px "Segoe UI", sans-serif';
  }

  function drawAnnotations() {
    if (state.annotations.length === 0) return;
    worldTransform(ctx);
    ctx.font = annotationFont();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    for (const a of state.annotations) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(a.text, a.x, a.y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(a.text, a.x, a.y);
    }
  }

  function drawMagnifier() {
    if (!state.mouse || !state.img) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const mx = state.mouse.x;
    const my = state.mouse.y;
    const R = 70;
    const Z = 4;
    let lx = mx + 150;
    let ly = my + 150;
    lx = Math.min(Math.max(R + 4, lx), rect.width - R - 4);
    ly = Math.min(Math.max(R + 4, ly), rect.height - R - 4);
    const w = eventWorldFromCss(mx, my);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath();
    ctx.arc(lx, ly, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#141519';
    ctx.fillRect(lx - R, ly - R, 2 * R, 2 * R);
    ctx.setTransform(dpr * Z, 0, 0, dpr * Z, dpr * (lx - Z * w.x), dpr * (ly - Z * w.y));
    ctx.drawImage(state.img, 0, 0);
    ctx.restore();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = '#ffd966';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lx, ly, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ff7675';
    ctx.beginPath();
    ctx.moveTo(lx - 10, ly);
    ctx.lineTo(lx + 10, ly);
    ctx.moveTo(lx, ly - 10);
    ctx.lineTo(lx, ly + 10);
    ctx.stroke();
  }

  // ---------- Brouillard de guerre ----------

  function applyReveal() {
    if (!state.pawn) return;
    const r1 = state.radii.visible;
    const r2 = Math.max(state.radii.semi, r1);
    for (let dq = -r2; dq <= r2; dq++) {
      for (let dr = -r2; dr <= r2; dr++) {
        const h = { q: state.pawn.q + dq, r: state.pawn.r + dr };
        const d = hexDistance(state.pawn, h);
        if (d > r2) continue;
        const key = h.q + ',' + h.r;
        const cur = state.fog.get(key) || FOG_HIDDEN;
        if (d <= r1) {
          if (cur < FOG_VISIBLE) state.fog.set(key, FOG_VISIBLE);
        } else if (cur < FOG_SEMI) {
          state.fog.set(key, FOG_SEMI);
        }
      }
    }
  }

  // ---------- Sauvegarde ----------

  function saveCurrentNow() {
    if (!state.current || !db) return;
    const rec = state.current;
    rec.grid = state.grid;
    const fog = {};
    for (const [k, v] of state.fog) fog[k] = v;
    rec.fog = fog;
    rec.pawn = state.pawn;
    rec.radii = state.radii;
    rec.checks = Array.from(state.checks);
    rec.annotations = state.annotations;
    rec.gridStyle = state.gridStyle;
    rec.updatedAt = Date.now();
    dbPut(rec).catch(() => {});
  }

  function saveCurrent() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveCurrentNow, 400);
  }

  function afterStateChange() {
    saveCurrent();
    updateUI();
    render();
  }

  // ---------- Bibliothèque de cartes ----------

  function renderMapList() {
    mapList.innerHTML = '';
    const sorted = state.maps.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    for (const rec of sorted) {
      const li = document.createElement('li');
      if (state.current && state.current.id === rec.id) li.className = 'current';
      const name = document.createElement('span');
      name.className = 'map-name';
      name.textContent = rec.name;
      name.title = rec.name;
      const openBtn = document.createElement('button');
      openBtn.className = 'small';
      openBtn.textContent = 'Ouvrir';
      openBtn.addEventListener('click', () => openMap(rec));
      const delBtn = document.createElement('button');
      delBtn.className = 'small';
      delBtn.textContent = 'Supprimer';
      delBtn.addEventListener('click', () => deleteMap(rec));
      li.appendChild(name);
      li.appendChild(openBtn);
      li.appendChild(delBtn);
      mapList.appendChild(li);
    }
  }

  function openMap(rec) {
    saveCurrentNow();
    state.current = rec;
    state.grid = rec.grid || null;
    state.fog = new Map(Object.entries(rec.fog || {}));
    state.pawn = rec.pawn || null;
    state.radii = rec.radii || { visible: 1, semi: 2 };
    state.checks = new Set(rec.checks || []);
    state.annotations = rec.annotations || [];
    state.gridStyle = rec.gridStyle || { thickness: 1 };
    state.calibration = null;
    calibrationControls.hidden = true;
    hoverHex = null;
    const load = (src) => {
      const img = new Image();
      img.onload = () => {
        state.img = img;
        fitView();
        updateUI();
        renderMapList();
        render();
      };
      img.onerror = () => alert('Impossible d\'afficher l\'image de la carte « ' + rec.name + ' ».');
      img.src = src;
    };
    if (rec.image) {
      load(rec.image);
    } else if (rec.blob) {
      // Migration : les cartes enregistrées avec l'ancienne méthode (Blob)
      // sont converties en données encodées.
      const reader = new FileReader();
      reader.onload = () => {
        rec.image = reader.result;
        delete rec.blob;
        dbPut(rec).catch(() => {});
        load(rec.image);
      };
      reader.onerror = () => alert('Impossible de lire l\'image de la carte « ' + rec.name + ' ».');
      reader.readAsDataURL(rec.blob);
    } else {
      alert('Image introuvable pour la carte « ' + rec.name + ' ».');
    }
    localStorage.setItem('lecteur-carte:current', rec.id);
    calibrationControls.hidden = true;
    gridFine.hidden = !state.grid;
    updateUI();
    renderMapList();
  }

  function deleteMap(rec) {
    if (!confirm('Supprimer la carte « ' + rec.name + ' » et sa progression ?')) return;
    dbDelete(rec.id).then(() => {
      state.maps = state.maps.filter(m => m.id !== rec.id);
      if (state.current && state.current.id === rec.id) {
        state.current = null;
        state.img = null;
        state.grid = null;
        state.fog = new Map();
        state.pawn = null;
        state.checks = new Set();
        state.annotations = [];
      }
      renderMapList();
      updateUI();
      render();
    }).catch(() => {});
  }

  function addMap(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const img = new Image();
      img.onerror = () => alert('Impossible de charger l\'image sélectionnée. Vérifiez qu\'il s\'agit d\'un JPEG ou PNG valide.');
      img.onload = () => {
      const rec = {
        id: newId(),
        name: file.name,
        image: dataUrl,
        grid: null,
        fog: {},
        pawn: null,
        radii: { visible: 1, semi: 2 },
        checks: [],
        annotations: [],
        gridStyle: { thickness: 1 },
        updatedAt: Date.now(),
      };
      // Import d'une éventuelle progression de l'ancienne version (localStorage).
      try {
        const legacyKey = 'lecteur-carte:' + file.name + ':' + img.width + 'x' + img.height;
        const legacy = localStorage.getItem(legacyKey);
        if (legacy) {
          const data = JSON.parse(legacy);
          if (data.grid) rec.grid = data.grid;
          if (data.fog) rec.fog = data.fog;
          if (data.pawn) rec.pawn = data.pawn;
          if (data.radii) rec.radii = data.radii;
        }
      } catch (err) { /* import impossible, on continue */ }
      state.maps.push(rec);
      renderMapList();
      dbPut(rec).then(() => openMap(rec)).catch((err) => {
        console.error(err);
        alert('Impossible d\'enregistrer la carte dans le stockage local.');
      });
      };
      img.src = dataUrl;
    };
    reader.onerror = () => alert('Impossible de lire le fichier sélectionné.');
    reader.readAsDataURL(file);
  }

  // ---------- Calibration ----------

  function startCalibration() {
    if (!state.img) {
      alert('Ouvrez d\'abord une carte.');
      return;
    }
    state.calibration = {
      method: 'manual',
      step: 1,
      ox: 0,
      oy: 0,
      size: state.grid ? state.grid.size : 40,
      orientation: state.grid ? state.grid.orientation : 'pointy',
      originSet: false,
    };
    calibrationControls.hidden = false;
    gridFine.hidden = true;
    calibrationManual.hidden = false;
    document.querySelector('input[name="calib-method"][value="manual"]').checked = true;
    setCalibMethod('manual');
    hexSizeInput.value = Math.round(state.calibration.size);
    hexSizeValue.textContent = Math.round(state.calibration.size);
    hexOrientation.value = state.calibration.orientation;
    calibrationHelp.textContent = 'Cliquez au centre d\'un hexagone de référence.';
    canvas.style.cursor = 'crosshair';
    updateHint();
    render();
  }

  function setCalibMethod(method) {
    if (!state.calibration) return;
    state.calibration.method = method;
    state.calibration.step = 1;
    state.calibration.originSet = false;
    calibrationManual.hidden = method !== 'manual';
    if (method === 'manual') {
      calibrationHelp.textContent = 'Cliquez au centre d\'un hexagone de référence.';
    } else {
      calibrationHelp.textContent = 'Cliquez sur une zone de la carte contenant des hexagones pour lancer l\'analyse automatique.';
    }
    updateHint();
    render();
  }

  function calibrateManualClick(w) {
    const c = state.calibration;
    if (c.step === 1) {
      c.ox = w.x;
      c.oy = w.y;
      c.originSet = true;
      c.step = 2;
      calibrationHelp.textContent = 'Référence placée. Cliquez sur le centre d\'un hexagone LOINTAIN pour affiner la taille, ou validez directement.';
    } else if (c.step === 2) {
      const hB = pixelToAxial(w.x - c.ox, w.y - c.oy, c.orientation, c.size);
      const p = axialToPixel(hB.q, hB.r, c.orientation, 1);
      const K = Math.hypot(p.x, p.y);
      const D = Math.hypot(w.x - c.ox, w.y - c.oy);
      if (K > 0 && D > 0) {
        c.size = Math.min(500, Math.max(4, D / K));
        hexSizeInput.value = Math.round(c.size * 10) / 10;
        hexSizeValue.textContent = Math.round(c.size * 10) / 10;
      }
      c.step = 3;
      calibrationHelp.textContent = 'Taille affinée à ' + (Math.round(c.size * 10) / 10) + ' px. Ajustez si nécessaire, puis validez.';
    }
    render();
  }

  function calibrateAutoClick(w) {
    const c = state.calibration;
    const priorSize = state.grid ? state.grid.size : c.size;
    calibrationHelp.textContent = 'Analyse de l\'image en cours...';
    setTimeout(() => {
      const win = Math.min(768, Math.max(256, Math.round(priorSize * 8)));
      const x0 = Math.max(0, Math.min(state.img.width - win, Math.round(w.x - win / 2)));
      const y0 = Math.max(0, Math.min(state.img.height - win, Math.round(w.y - win / 2)));
      const ww = Math.min(win, state.img.width - x0);
      const hh = Math.min(win, state.img.height - y0);
      workCanvas.width = ww;
      workCanvas.height = hh;
      workCtx.drawImage(state.img, x0, y0, ww, hh, 0, 0, ww, hh);
      const imageData = workCtx.getImageData(0, 0, ww, hh);
      const gray = new Float64Array(ww * hh);
      const d = imageData.data;
      for (let i = 0; i < ww * hh; i++) {
        gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      }
      let det = null;
      try {
        det = detectGrid(gray, ww, hh, state.grid ? { size: state.grid.size } : null);
      } catch (err) {
        det = null;
      }
      if (det) {
        c.ox = x0 + det.origin.x;
        c.oy = y0 + det.origin.y;
        c.size = det.size;
        c.orientation = det.orientation;
        c.originSet = true;
        c.step = 3;
        hexOrientation.value = det.orientation;
        calibrationHelp.textContent = 'Détection : taille ' + det.size.toFixed(1) + ' px, orientation '
          + (det.orientation === 'pointy' ? 'pointes en haut' : 'plats en haut')
          + ', confiance ' + Math.round(det.confidence * 100) + ' %. Vérifiez l\'alignement, affinez en manuel si besoin, puis validez.';
      } else {
        calibrationHelp.textContent = 'Détection impossible sur cette zone. Essayez une autre zone ou la méthode manuelle précise.';
      }
      render();
    }, 50);
  }

  function validateGrid() {
    const c = state.calibration;
    if (!c || !c.originSet) return;
    const hasProgress = state.fog.size > 0 || state.checks.size > 0;
    if (hasProgress && !confirm('Recalibrer la grille effacera la progression d\'exploration (brouillard et coches). Continuer ?')) return;
    state.grid = { ox: c.ox, oy: c.oy, size: c.size, orientation: c.orientation };
    state.calibration = null;
    calibrationControls.hidden = true;
    gridFine.hidden = false;
    canvas.style.cursor = 'default';
    state.fog = new Map();
    state.checks = new Set();
    state.pawn = pixelToAxial(
      state.img.width / 2 - state.grid.ox,
      state.img.height / 2 - state.grid.oy,
      state.grid.orientation,
      state.grid.size,
    );
    applyReveal();
    afterStateChange();
  }

  function cancelCalibration() {
    state.calibration = null;
    calibrationControls.hidden = true;
    gridFine.hidden = !state.grid;
    canvas.style.cursor = 'default';
    updateHint();
    render();
  }

  // ---------- Interactions souris ----------

  canvas.addEventListener('wheel', (e) => {
    if (!state.img) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const v = state.view;
    const newScale = Math.min(12, Math.max(0.05, v.scale * factor));
    const wx = (mx - v.x) / v.scale;
    const wy = (my - v.y) / v.scale;
    v.scale = newScale;
    v.x = mx - wx * newScale;
    v.y = my - wy * newScale;
    render();
  }, { passive: false });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    drag = { x0: e.clientX, y0: e.clientY, panX0: state.view.x, panY0: state.view.y, moved: false };
  });

  window.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    if (inside && state.img) {
      state.mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    } else {
      state.mouse = null;
    }
    if (drag) {
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
      if (drag.moved) {
        state.view.x = drag.panX0 + dx;
        state.view.y = drag.panY0 + dy;
        render();
      }
      return;
    }
    if (!inside || !state.img) return;
    if (state.calibration) {
      render();
      return;
    }
    const h = eventHex(e);
    const key = h ? h.q + ',' + h.r : null;
    const prev = hoverHex ? hoverHex.q + ',' + hoverHex.r : null;
    if (key !== prev) {
      hoverHex = h;
      render();
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (!drag) return;
    const wasClick = !drag.moved;
    drag = null;
    if (wasClick && e.target === canvas) handleClick(e);
  });

  canvas.addEventListener('mouseleave', () => {
    state.mouse = null;
    if (hoverHex) {
      hoverHex = null;
      render();
    }
  });

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!state.img || !state.grid || state.calibration) return;
    const h = eventHex(e);
    if (!h) return;
    const key = h.q + ',' + h.r;
    const cur = state.fog.get(key) || FOG_HIDDEN;
    const next = cur === FOG_HIDDEN ? FOG_SEMI : cur === FOG_SEMI ? FOG_VISIBLE : FOG_HIDDEN;
    state.fog.set(key, next);
    afterStateChange();
  });

  function handleClick(e) {
    if (state.calibration) {
      const w = eventWorld(e);
      if (state.calibration.method === 'manual') calibrateManualClick(w);
      else calibrateAutoClick(w);
      return;
    }
    if (!state.img || !state.grid) return;
    if (state.mode === 'annotate') {
      handleAnnotationClick(e);
      return;
    }
    const h = eventHex(e);
    if (!h) return;
    if (state.mode === 'mark') {
      const key = h.q + ',' + h.r;
      if (state.checks.has(key)) state.checks.delete(key);
      else state.checks.add(key);
    } else if (state.mode === 'fog') {
      const key = h.q + ',' + h.r;
      const cur = state.fog.get(key) || FOG_HIDDEN;
      state.fog.set(key, cur === FOG_HIDDEN ? FOG_VISIBLE : FOG_HIDDEN);
    } else {
      state.pawn = h;
      applyReveal();
    }
    afterStateChange();
  }

  // ---------- Annotations ----------

  function annotationBounds(a) {
    ctx.save();
    ctx.font = annotationFont();
    const width = ctx.measureText(a.text).width;
    ctx.restore();
    return { x: a.x - 6, y: a.y - ANNOTATION_FONT_SIZE / 2 - 6, w: width + 12, h: ANNOTATION_FONT_SIZE + 12 };
  }

  function handleAnnotationClick(e) {
    const w = eventWorld(e);
    if (w.x < 0 || w.x > state.img.width || w.y < 0 || w.y > state.img.height) return;
    for (let i = state.annotations.length - 1; i >= 0; i--) {
      const a = state.annotations[i];
      const b = annotationBounds(a);
      if (w.x >= b.x && w.x <= b.x + b.w && w.y >= b.y && w.y <= b.y + b.h) {
        openAnnotationModal(a.id, a.x, a.y, a.text);
        return;
      }
    }
    openAnnotationModal(null, w.x, w.y, '');
  }

  function openAnnotationModal(id, x, y, text) {
    state.annotationEditing = { id, x, y };
    annotationTitle.textContent = id ? 'Modifier l\'annotation' : 'Nouvelle annotation';
    annotationText.value = text;
    btnAnnotationDelete.hidden = !id;
    annotationModal.hidden = false;
    annotationText.focus();
  }

  function closeAnnotationModal() {
    annotationModal.hidden = true;
    state.annotationEditing = null;
  }

  function validateAnnotation() {
    const ed = state.annotationEditing;
    if (!ed) return;
    const text = annotationText.value.trim();
    if (ed.id) {
      const a = state.annotations.find(x => x.id === ed.id);
      if (a) {
        if (text) a.text = text;
        else state.annotations = state.annotations.filter(x => x.id !== ed.id);
      }
    } else if (text) {
      state.annotations.push({ id: newId(), x: ed.x, y: ed.y, text });
    }
    closeAnnotationModal();
    afterStateChange();
  }

  function deleteAnnotation() {
    const ed = state.annotationEditing;
    if (!ed || !ed.id) return;
    state.annotations = state.annotations.filter(x => x.id !== ed.id);
    closeAnnotationModal();
    afterStateChange();
  }

  // ---------- Interface ----------

  function updateHint() {
    let text;
    if (!state.img) {
      text = 'Ajoutez une carte (JPEG ou PNG) dans la section 1 pour commencer.';
    } else if (state.calibration) {
      text = state.calibration.method === 'auto'
        ? 'Mode automatique : cliquez sur une zone de la carte pour analyser les hexagones.'
        : state.calibration.step === 1
          ? 'Cliquez au centre d\'un hexagone de référence. La loupe vous aide à viser précisément.'
          : 'Cliquez sur un hexagone lointain pour affiner la taille, ou validez.';
    } else if (!state.grid) {
      text = 'Calibrez la grille d\'hexagones (section 2) pour commencer l\'exploration.';
    } else if (!state.pawn && state.mode === 'move') {
      text = 'Cliquez sur un hexagone pour placer le pion du groupe.';
    } else if (state.mode === 'mark') {
      text = 'Cliquez sur un hexagone pour ajouter ou retirer la coche « exploré » (le brouillard ne change pas).';
    } else if (state.mode === 'fog') {
      text = 'Cliquez sur un hexagone pour remettre tout le brouillard dessus, ou le dévoiler s\'il est déjà couvert.';
    } else if (state.mode === 'annotate') {
      text = 'Cliquez pour ajouter un texte, ou sur un texte existant pour le modifier.';
    } else {
      text = 'Cliquez sur un hexagone pour déplacer le pion du groupe. Molette : zoom. Glisser : déplacer la vue.';
    }
    hint.textContent = text;
  }

  function setIfNotFocused(input, value) {
    if (document.activeElement !== input) input.value = value;
  }

  function updateUI() {
    fileName.textContent = state.current ? state.current.name : 'Aucune carte ouverte.';
    gridStatus.textContent = state.grid
      ? 'Grille calibrée (taille ' + (Math.round(state.grid.size * 10) / 10) + ' px).'
      : 'Grille non calibrée.';
    pawnStatus.textContent = state.pawn
      ? 'Pion placé : hexagone ' + state.pawn.q + ', ' + state.pawn.r + '.'
      : 'Pion non placé.';
    setIfNotFocused(radiusVisibleInput, state.radii.visible);
    setIfNotFocused(radiusSemiInput, state.radii.semi);
    if (state.grid) {
      setIfNotFocused(gridSizeInput, Math.round(state.grid.size * 10) / 10);
      setIfNotFocused(gridOxInput, Math.round(state.grid.ox * 10) / 10);
      setIfNotFocused(gridOyInput, Math.round(state.grid.oy * 10) / 10);
      if (document.activeElement !== gridOrientation) gridOrientation.value = state.grid.orientation;
    }
    gridThicknessInput.value = state.gridStyle.thickness;
    gridThicknessValue.textContent = state.gridStyle.thickness;
  }

  function fitView() {
    const dpr = window.devicePixelRatio || 1;
    const cw = canvas.width / dpr;
    const ch = canvas.height / dpr;
    const scale = Math.min(cw / state.img.width, ch / state.img.height) * 0.95;
    state.view.scale = scale;
    state.view.x = (cw - state.img.width * scale) / 2;
    state.view.y = (ch - state.img.height * scale) / 2;
  }

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    render();
  }

  // ---------- Événements interface ----------

  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (file) addMap(file);
    fileInput.value = '';
  });

  btnCalibrate.addEventListener('click', startCalibration);

  document.querySelectorAll('input[name="calib-method"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) setCalibMethod(radio.value);
    });
  });

  hexSizeInput.addEventListener('input', () => {
    if (!state.calibration) return;
    state.calibration.size = parseInt(hexSizeInput.value, 10);
    hexSizeValue.textContent = hexSizeInput.value;
    render();
  });

  hexOrientation.addEventListener('change', () => {
    if (!state.calibration) return;
    state.calibration.orientation = hexOrientation.value;
    render();
  });

  btnValidateGrid.addEventListener('click', validateGrid);
  btnCancelGrid.addEventListener('click', cancelCalibration);

  showGridInput.addEventListener('change', () => {
    state.showGrid = showGridInput.checked;
    render();
  });

  gridSizeInput.addEventListener('change', () => {
    if (!state.grid) return;
    let v = parseFloat(gridSizeInput.value);
    if (isNaN(v)) v = state.grid.size;
    v = Math.max(4, Math.min(500, v));
    state.grid.size = v;
    afterStateChange();
  });

  gridThicknessInput.addEventListener('input', () => {
    state.gridStyle.thickness = parseFloat(gridThicknessInput.value);
    gridThicknessValue.textContent = state.gridStyle.thickness;
    render();
    saveCurrent();
  });

  gridOrientation.addEventListener('change', () => {
    if (!state.grid) return;
    const v = gridOrientation.value;
    if (v === state.grid.orientation) return;
    const hasProgress = state.fog.size > 0 || state.checks.size > 0;
    if (hasProgress && !confirm('Changer l\'orientation effacera la progression d\'exploration. Continuer ?')) {
      gridOrientation.value = state.grid.orientation;
      return;
    }
    state.grid.orientation = v;
    state.fog = new Map();
    state.checks = new Set();
    applyReveal();
    afterStateChange();
  });

  gridOxInput.addEventListener('change', () => {
    if (!state.grid) return;
    const v = parseFloat(gridOxInput.value);
    if (!isNaN(v)) {
      state.grid.ox = v;
      afterStateChange();
    }
  });

  gridOyInput.addEventListener('change', () => {
    if (!state.grid) return;
    const v = parseFloat(gridOyInput.value);
    if (!isNaN(v)) {
      state.grid.oy = v;
      afterStateChange();
    }
  });

  function nudgeOrigin(dx, dy) {
    if (!state.grid) return;
    state.grid.ox += dx;
    state.grid.oy += dy;
    afterStateChange();
  }

  document.getElementById('btn-nudge-left').addEventListener('click', () => nudgeOrigin(-0.5, 0));
  document.getElementById('btn-nudge-right').addEventListener('click', () => nudgeOrigin(0.5, 0));
  document.getElementById('btn-nudge-up').addEventListener('click', () => nudgeOrigin(0, -0.5));
  document.getElementById('btn-nudge-down').addEventListener('click', () => nudgeOrigin(0, 0.5));

  document.querySelectorAll('input[name="mode"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        state.mode = radio.value;
        updateHint();
      }
    });
  });

  function onRadiiChange() {
    let rv = parseInt(radiusVisibleInput.value, 10);
    let rs = parseInt(radiusSemiInput.value, 10);
    if (isNaN(rv)) rv = 1;
    if (isNaN(rs)) rs = 2;
    rv = Math.max(0, Math.min(10, rv));
    rs = Math.max(0, Math.min(10, rs));
    if (rs < rv) rs = rv;
    state.radii.visible = rv;
    state.radii.semi = rs;
    radiusVisibleInput.value = rv;
    radiusSemiInput.value = rs;
    applyReveal();
    afterStateChange();
  }

  radiusVisibleInput.addEventListener('change', onRadiiChange);
  radiusSemiInput.addEventListener('change', onRadiiChange);

  btnRecenter.addEventListener('click', () => {
    if (!state.img) return;
    fitView();
    render();
  });

  btnReset.addEventListener('click', () => {
    if (!state.img) return;
    if (!confirm('Effacer toute la progression d\'exploration (brouillard, coches et position du pion) ? Les annotations texte seront conservées.')) return;
    state.fog = new Map();
    state.checks = new Set();
    state.pawn = null;
    afterStateChange();
  });

  btnAnnotationValidate.addEventListener('click', validateAnnotation);
  btnAnnotationDelete.addEventListener('click', deleteAnnotation);
  btnAnnotationCancel.addEventListener('click', closeAnnotationModal);
  annotationText.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') validateAnnotation();
    if (e.key === 'Escape') closeAnnotationModal();
  });

  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('beforeunload', saveCurrentNow);

  // ---------- Démarrage ----------

  openDB().then((database) => {
    db = database;
    return dbGetAll();
  }).then((records) => {
    state.maps = records;
    renderMapList();
    const currentId = localStorage.getItem('lecteur-carte:current');
    const rec = state.maps.find(m => m.id === currentId) || state.maps[0];
    if (rec) openMap(rec);
    else {
      updateUI();
      render();
    }
  }).catch(() => {
    updateUI();
    render();
  });

  resizeCanvas();
  updateUI();
}
})();
