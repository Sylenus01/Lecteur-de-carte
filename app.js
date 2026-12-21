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
// Application (navigateur)
// ============================================================================

function main() {
  const canvas = document.getElementById('map');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');
  const fileInput = document.getElementById('file-input');
  const fileName = document.getElementById('file-name');
  const btnCalibrate = document.getElementById('btn-calibrate');
  const showGridInput = document.getElementById('show-grid');
  const gridStatus = document.getElementById('grid-status');
  const calibrationControls = document.getElementById('calibration-controls');
  const calibrationHelp = document.getElementById('calibration-help');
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

  const fogCanvas = document.createElement('canvas');
  const fogCtx = fogCanvas.getContext('2d');

  const state = {
    img: null,
    imgName: '',
    grid: null, // { ox, oy, size, orientation } origine en pixels image
    fog: new Map(), // "q,r" -> FOG_HIDDEN | FOG_SEMI | FOG_VISIBLE
    pawn: null, // { q, r }
    showGrid: true,
    mode: 'move', // 'move' | 'mark'
    view: { scale: 1, x: 0, y: 0 },
    radii: { visible: 1, semi: 2 },
    calibration: null, // { ox, oy, size, orientation, originSet }
  };

  let hoverHex = null;
  let drag = null;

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

  // ---------- Rendu ----------

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#141519';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    updateHint();
    if (!state.img) return;

    worldTransform(ctx);
    ctx.drawImage(state.img, 0, 0);
    const rect = visibleWorldRect();

    if (state.calibration) {
      if (state.calibration.originSet) {
        drawGridLines(state.calibration, rect);
        drawOriginMarker(state.calibration);
      }
      return;
    }
    if (!state.grid) return;

    drawFog(rect);
    if (state.showGrid) drawGridLines(state.grid, rect);
    if (hoverHex && !drag) drawHexOutline(hoverHex, 'rgba(255, 255, 255, 0.85)', 2);
    if (state.pawn) drawPawn();
  }

  function drawGridLines(grid, rect) {
    if (grid.size * state.view.scale < 6) return;
    worldTransform(ctx);
    const range = hexRangeInRect(rect, grid);
    const img = state.img;
    ctx.strokeStyle = 'rgba(255, 235, 150, 0.4)';
    ctx.lineWidth = 1 / state.view.scale;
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
        if (cx < 0 || cx > img.width || cy < 0 || cy > img.height) continue;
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

  // ---------- Interactions souris ----------

  function eventWorld(e) {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    return {
      x: (mx - state.view.x) / state.view.scale,
      y: (my - state.view.y) / state.view.scale,
    };
  }

  function eventHex(e) {
    const grid = currentGrid();
    if (!grid || !state.img) return null;
    const w = eventWorld(e);
    const h = pixelToAxial(w.x - grid.ox, w.y - grid.oy, grid.orientation, grid.size);
    const p = axialToPixel(h.q, h.r, grid.orientation, grid.size);
    const cx = grid.ox + p.x;
    const cy = grid.oy + p.y;
    if (cx < 0 || cx > state.img.width || cy < 0 || cy > state.img.height) return null;
    return h;
  }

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
    if (e.target !== canvas || !state.img || state.calibration) return;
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
      state.calibration.ox = w.x;
      state.calibration.oy = w.y;
      state.calibration.originSet = true;
      calibrationHelp.textContent = 'Grille positionnée. Ajustez la taille et l\'orientation, puis cliquez sur « Valider ».';
      render();
      return;
    }
    if (!state.img || !state.grid) return;
    const h = eventHex(e);
    if (!h) return;
    if (state.mode === 'mark') {
      const key = h.q + ',' + h.r;
      const cur = state.fog.get(key) || FOG_HIDDEN;
      state.fog.set(key, cur === FOG_VISIBLE ? FOG_HIDDEN : FOG_VISIBLE);
    } else {
      state.pawn = h;
      applyReveal();
    }
    afterStateChange();
  }

  // ---------- Sauvegarde locale ----------

  function storageKey() {
    return 'lecteur-carte:' + state.imgName + ':' + state.img.width + 'x' + state.img.height;
  }

  function saveState() {
    if (!state.img) return;
    try {
      const fog = {};
      for (const [k, v] of state.fog) fog[k] = v;
      localStorage.setItem(storageKey(), JSON.stringify({
        grid: state.grid,
        fog: fog,
        pawn: state.pawn,
        radii: state.radii,
      }));
    } catch (err) {
      // Stockage local indisponible : la progression n'est pas conservée.
    }
  }

  function tryRestore() {
    try {
      const raw = localStorage.getItem(storageKey());
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.grid) state.grid = data.grid;
      if (data.fog) state.fog = new Map(Object.entries(data.fog));
      if (data.pawn) state.pawn = data.pawn;
      if (data.radii) state.radii = data.radii;
    } catch (err) {
      // Sauvegarde illisible : on ignore.
    }
  }

  // ---------- Interface ----------

  function afterStateChange() {
    saveState();
    updateUI();
    render();
  }

  function updateHint() {
    let text;
    if (!state.img) {
      text = 'Ouvrez une image de carte (JPEG ou PNG) pour commencer.';
    } else if (state.calibration) {
      text = state.calibration.originSet
        ? 'Ajustez la taille et l\'orientation des hexagones, puis cliquez sur « Valider ».'
        : 'Cliquez au centre d\'un hexagone de la carte.';
    } else if (!state.grid) {
      text = 'Calibrez la grille d\'hexagones (section 2) pour commencer l\'exploration.';
    } else if (!state.pawn) {
      text = 'Cliquez sur un hexagone pour placer le pion du groupe.';
    } else if (state.mode === 'mark') {
      text = 'Cliquez sur un hexagone pour le marquer ou le démarquer comme entièrement exploré.';
    } else {
      text = 'Cliquez sur un hexagone pour déplacer le pion du groupe. Molette : zoom. Glisser : déplacer la vue.';
    }
    hint.textContent = text;
  }

  function updateUI() {
    fileName.textContent = state.img ? state.imgName : 'Aucune image chargée.';
    gridStatus.textContent = state.grid
      ? 'Grille calibrée (taille ' + Math.round(state.grid.size) + ' px).'
      : 'Grille non calibrée.';
    pawnStatus.textContent = state.pawn
      ? 'Pion placé : hexagone ' + state.pawn.q + ', ' + state.pawn.r + '.'
      : 'Pion non placé.';
    radiusVisibleInput.value = state.radii.visible;
    radiusSemiInput.value = state.radii.semi;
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
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        state.img = img;
        state.imgName = file.name;
        state.grid = null;
        state.fog = new Map();
        state.pawn = null;
        state.calibration = null;
        hoverHex = null;
        calibrationControls.hidden = true;
        canvas.style.cursor = 'default';
        fitView();
        tryRestore();
        updateUI();
        render();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    fileInput.value = '';
  });

  btnCalibrate.addEventListener('click', () => {
    if (!state.img) {
      alert('Ouvrez d\'abord une image de carte.');
      return;
    }
    state.calibration = {
      ox: state.grid ? state.grid.ox : 0,
      oy: state.grid ? state.grid.oy : 0,
      size: state.grid ? state.grid.size : 40,
      orientation: state.grid ? state.grid.orientation : 'pointy',
      originSet: false,
    };
    calibrationControls.hidden = false;
    calibrationHelp.textContent = state.grid
      ? 'Cliquez au centre d\'un hexagone de la carte pour repositionner la grille (taille et orientation préremplies).'
      : 'Cliquez au centre d\'un hexagone de la carte.';
    hexSizeInput.value = state.calibration.size;
    hexSizeValue.textContent = state.calibration.size;
    hexOrientation.value = state.calibration.orientation;
    canvas.style.cursor = 'crosshair';
    updateHint();
    render();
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

  btnValidateGrid.addEventListener('click', () => {
    const c = state.calibration;
    if (!c || !c.originSet) return;
    if (state.fog.size > 0 && !confirm('Changer la grille effacera la progression d\'exploration. Continuer ?')) return;
    state.grid = { ox: c.ox, oy: c.oy, size: c.size, orientation: c.orientation };
    state.calibration = null;
    calibrationControls.hidden = true;
    canvas.style.cursor = 'default';
    state.fog = new Map();
    state.pawn = pixelToAxial(
      state.img.width / 2 - state.grid.ox,
      state.img.height / 2 - state.grid.oy,
      state.grid.orientation,
      state.grid.size,
    );
    applyReveal();
    afterStateChange();
  });

  btnCancelGrid.addEventListener('click', () => {
    state.calibration = null;
    calibrationControls.hidden = true;
    canvas.style.cursor = 'default';
    updateHint();
    render();
  });

  showGridInput.addEventListener('change', () => {
    state.showGrid = showGridInput.checked;
    render();
  });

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
    if (!confirm('Effacer toute la progression d\'exploration (brouillard et position du pion) ?')) return;
    state.fog = new Map();
    state.pawn = null;
    afterStateChange();
  });

  window.addEventListener('resize', resizeCanvas);

  resizeCanvas();
  updateUI();
}
