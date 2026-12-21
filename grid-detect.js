(function () {
'use strict';

// ============================================================================
// Détection automatique (expérimentale) de grille d'hexagones dans une image.
// Fonctions pures, testables sous Node.js, aucune dépendance au DOM.
//
// Principe : les traits d'une grille hexagonale forment 3 familles de droites
// parallèles (directions séparées de 60°). On détecte les contours (Sobel), on
// projette les contours sur la normale de chaque famille, puis on recherche la
// période commune (l'apothème) par autocorrélation. L'origine est optimisée par
// correspondance de phase coarse-to-fine.
// ============================================================================

const SQRT3 = Math.sqrt(3);

// Normales des 3 familles de droites pour une orientation donnée.
// 'flat' : directions des droites 0°, 60°, 120° ; 'pointy' : 30°, 90°, 150°.
function familyNormals(orientation) {
  const base = orientation === 'flat' ? 0 : 30;
  const normals = [];
  for (let k = 0; k < 3; k++) {
    const angle = (base + 60 * k + 90) * Math.PI / 180;
    normals.push({ x: Math.cos(angle), y: Math.sin(angle) });
  }
  return normals;
}

// Contours de Sobel : pixels de contour avec leur poids.
function sobelEdges(gray, w, h, threshold) {
  const pts = [];
  const th = threshold == null ? 25 : threshold;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx =
        -gray[i - w - 1] + gray[i - w + 1]
        - 2 * gray[i - 1] + 2 * gray[i + 1]
        - gray[i + w - 1] + gray[i + w + 1];
      const gy =
        -gray[i - w - 1] - 2 * gray[i - w] - gray[i - w + 1]
        + gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1];
      const mag = Math.abs(gx) + Math.abs(gy);
      if (mag > th) pts.push({ x, y, w: mag });
    }
  }
  return pts;
}

// Histogramme lissé des projections des contours sur une normale.
function buildHistogram(pts, n, bin) {
  let tMin = Infinity;
  let tMax = -Infinity;
  for (const p of pts) {
    const t = p.x * n.x + p.y * n.y;
    if (t < tMin) tMin = t;
    if (t > tMax) tMax = t;
  }
  if (!isFinite(tMin) || tMax - tMin < 4) return null;
  const bins = new Float64Array(Math.ceil((tMax - tMin) / bin) + 2);
  for (const p of pts) {
    const t = p.x * n.x + p.y * n.y;
    bins[Math.floor((t - tMin) / bin)] += p.w;
  }
  const smoothed = new Float64Array(bins.length);
  for (let i = 0; i < bins.length; i++) {
    const a = bins[Math.max(0, i - 1)];
    const b = bins[i];
    const c = bins[Math.min(bins.length - 1, i + 1)];
    smoothed[i] = 0.25 * a + 0.5 * b + 0.25 * c;
  }
  return { t0: tMin, bin, values: smoothed };
}

// Autocorrélation normalisée d'un histogramme pour un décalage en bins.
function autocorr(h, lag) {
  const v = h.values;
  let sum = 0;
  let e1 = 0;
  let e2 = 0;
  for (let i = 0; i + lag < v.length; i++) {
    sum += v[i] * v[i + lag];
    e1 += v[i] * v[i];
    e2 += v[i + lag] * v[i + lag];
  }
  const denom = Math.sqrt(e1 * e2);
  return denom > 0 ? sum / denom : 0;
}

function scoreAt(hists, period, bin) {
  const lag = period / bin;
  const l0 = Math.floor(lag);
  const f = lag - l0;
  let s = 0;
  for (const h of hists) {
    s += autocorr(h, l0) * (1 - f) + autocorr(h, l0 + 1) * f;
  }
  return s / hists.length;
}

// Replie un histogramme sur une période en « steps » phases.
function foldHistogram(hist, period, steps) {
  const F = new Float64Array(steps);
  const v = hist.values;
  for (let i = 0; i < v.length; i++) {
    if (v[i] === 0) continue;
    const t = hist.t0 + (i + 0.5) * hist.bin;
    let phase = t % period;
    if (phase < 0) phase += period;
    const pos = phase / period * steps;
    const j = Math.floor(pos) % steps;
    const f = pos - Math.floor(pos);
    F[j] += v[i] * (1 - f);
    F[(j + 1) % steps] += v[i] * f;
  }
  return F;
}

// Profil de phase par convolution circulaire avec un noyau gaussien normalisé.
function phaseProfile(F, period, sigma) {
  const steps = F.length;
  const binWidth = period / steps;
  const radius = Math.max(1, Math.ceil(3 * sigma / binWidth));
  const kernel = [];
  let sum = 0;
  for (let m = -radius; m <= radius; m++) {
    const k = Math.exp(-((m * binWidth) * (m * binWidth)) / (2 * sigma * sigma));
    kernel.push(k);
    sum += k;
  }
  const S = new Float64Array(steps);
  for (let j = 0; j < steps; j++) {
    let acc = 0;
    for (let m = -radius; m <= radius; m++) {
      const idx = ((j + m) % steps + steps) % steps;
      acc += F[idx] * kernel[m + radius];
    }
    S[j] = acc / sum;
  }
  return S;
}

function phaseScore(profile, period, phase) {
  const steps = profile.length;
  const p = ((phase % period) + period) % period;
  const pos = p / period * steps;
  const i0 = Math.floor(pos) % steps;
  const i1 = (i0 + 1) % steps;
  const f = pos - Math.floor(pos);
  return profile[i0] * (1 - f) + profile[i1] * f;
}

// Détection complète. gray : tableau gris (w*h). prior : estimation initiale
// facultative {size}. Retourne {size, orientation, origin, confidence} ou null.
function detectGrid(gray, w, h, prior) {
  const pts = sobelEdges(gray, w, h, 25);
  if (pts.length < 50) return null;
  const bin = 0.5;
  const priorPeriod = prior && prior.size ? prior.size * SQRT3 / 2 : null;
  const minPeriod = priorPeriod ? Math.max(6, priorPeriod * 0.6) : 8;
  const maxPeriod = priorPeriod ? priorPeriod * 1.5 : Math.min(150, (w + h) / 6);

  let best = null;
  for (const orientation of ['flat', 'pointy']) {
    const normals = familyNormals(orientation);
    const hists = normals.map(n => buildHistogram(pts, n, bin));
    if (hists.some(x => x === null)) continue;
    let bestP = null;
    for (let p = minPeriod; p <= maxPeriod; p += 0.5) {
      const s = scoreAt(hists, p, bin);
      if (!bestP || s > bestP.score) bestP = { period: p, score: s };
    }
    if (!bestP) continue;
    // Correction des harmoniques.
    let p = bestP.period;
    while (p / 2 >= minPeriod && scoreAt(hists, p / 2, bin) >= 0.75 * bestP.score) {
      p /= 2;
      bestP = { period: p, score: scoreAt(hists, p, bin) };
    }
    for (let q = Math.max(minPeriod, p - 1); q <= Math.min(maxPeriod, p + 1); q += 0.1) {
      const s = scoreAt(hists, q, bin);
      if (s > bestP.score) bestP = { period: q, score: s };
    }
    if (!best || bestP.score > best.score) {
      best = { orientation, normals, hists, period: bestP.period, score: bestP.score };
    }
  }
  if (!best || best.score < 0.2) return null;

  const period = best.period;
  const sigma = 1.2;
  const steps = 48;
  const profiles = best.hists.map(hist => phaseProfile(foldHistogram(hist, period, steps), period, sigma));
  const scoreOrigin = (ox, oy) => {
    let s = 0;
    for (let k = 0; k < 3; k++) {
      s += phaseScore(profiles[k], period, ox * best.normals[k].x + oy * best.normals[k].y);
    }
    return s;
  };

  // Recherche de l'origine : coarse-to-fine sur toute la fenêtre.
  let step = period / 4;
  let bx = w / 2;
  let by = h / 2;
  let bs = -Infinity;
  for (let ox = 0; ox <= w; ox += step) {
    for (let oy = 0; oy <= h; oy += step) {
      const s = scoreOrigin(ox, oy);
      if (s > bs) { bs = s; bx = ox; by = oy; }
    }
  }
  for (let iter = 0; iter < 5; iter++) {
    step /= 4;
    const range = step * 4;
    const cx = bx;
    const cy = by;
    for (let ox = cx - range; ox <= cx + range; ox += step) {
      for (let oy = cy - range; oy <= cy + range; oy += step) {
        const s = scoreOrigin(ox, oy);
        if (s > bs) { bs = s; bx = ox; by = oy; }
      }
    }
  }

  return {
    size: 2 * period / SQRT3,
    orientation: best.orientation,
    origin: { x: bx, y: by },
    confidence: best.score,
    period,
  };
}

if (typeof window !== 'undefined') { window.detectGrid = detectGrid; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { detectGrid, sobelEdges, familyNormals, buildHistogram };
}
})();
