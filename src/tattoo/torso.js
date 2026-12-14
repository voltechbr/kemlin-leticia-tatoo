/* Sistema de projeção para o TRONCO (peito e costas).
   O tronco não é um membro: não se "enrola" ao redor de um eixo. Peito e costas são duas faces (frente/trás) que
   viram mapas de profundidade z(x,y) rasterizados dos TRIÂNGULOS REAIS (sem arredondar por vértices). O UV é
   (u = comprimento de arco a partir da linha média ao longo da linha horizontal, v = comprimento de arco ao longo
   da linha média vertical). Os braços ficam de fora: só entram triângulos do tronco ligados ao esterno. */
import { clamp } from './math.js';

export function buildTorso(P, I, armW, spec) {
  const { H, h = .003, yLo, yHi, xm = .27, seed, cutF = .35, cutB = .35 } = spec;   /* cutF/cutB: peso de braço máximo aceito na frente / nas costas (por pixel, borda suave) */
  const n = P.length / 3, nt = I.length / 3;
  /* 1) triângulos elegíveis (sem peso de braço, dentro da faixa de altura) e componente conexa a partir do esterno */
  const ok = new Uint8Array(nt), okF = new Uint8Array(nt), cutMax = Math.max(cutF, cutB);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    if (Math.min(armW[a], armW[b], armW[c]) > cutMax) continue;
    if (Math.max(armW[a], armW[b], armW[c]) <= cutF) okF[t] = 1;
    const y = (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3; if (y < yLo - .03 || y > yHi + .03) continue;
    ok[t] = 1;
  }
  const v2t = Array.from({ length: n }, () => []);
  for (let t = 0; t < nt; t++) if (ok[t]) for (let e = 0; e < 3; e++) v2t[I[t * 3 + e]].push(t);
  let sv = -1, bd = 1e9;
  for (let i = 0; i < n; i++) { if (!v2t[i].length) continue; const d = Math.hypot(P[i * 3] - seed[0], P[i * 3 + 1] - seed[1], P[i * 3 + 2] - seed[2]); if (d < bd) { bd = d; sv = i; } }
  const inC = new Uint8Array(nt), stack = [sv], seenV = new Uint8Array(n); seenV[sv] = 1;
  while (stack.length) { const v = stack.pop(); for (const t of v2t[v]) { if (inC[t]) continue; inC[t] = 1; for (let e = 0; e < 3; e++) { const w = I[t * 3 + e]; if (!seenV[w]) { seenV[w] = 1; stack.push(w); } } } }

  /* 2) rasteriza z máximo (frente) e mínimo (costas) */
  const nx = Math.floor(2 * xm / h) | 1, ic = (nx - 1) >> 1, ny = Math.ceil((yHi - yLo) / h) + 1;
  const zf = new Float32Array(nx * ny).fill(-Infinity), zb = new Float32Array(nx * ny).fill(Infinity);
  const X = i => (i - ic) * h, Y = j => yLo + j * h;
  for (let t = 0; t < nt; t++) {
    if (!inC[t]) continue;
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const x0 = P[a], y0 = P[a + 1], z0 = P[a + 2], x1 = P[b], y1 = P[b + 1], z1 = P[b + 2], x2 = P[c], y2 = P[c + 1], z2 = P[c + 2];
    const den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (Math.abs(den) < 1e-12) continue;
    const i0 = Math.max(0, Math.floor(Math.min(x0, x1, x2) / h) + ic), i1 = Math.min(nx - 1, Math.ceil(Math.max(x0, x1, x2) / h) + ic);
    const j0 = Math.max(0, Math.floor((Math.min(y0, y1, y2) - yLo) / h)), j1 = Math.min(ny - 1, Math.ceil((Math.max(y0, y1, y2) - yLo) / h));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = X(i), py = Y(j), l0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / den, l1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / den, l2 = 1 - l0 - l1;
      if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
      const z = l0 * z0 + l1 * z1 + l2 * z2, q = j * nx + i, aw = l0 * armW[I[t * 3]] + l1 * armW[I[t * 3 + 1]] + l2 * armW[I[t * 3 + 2]];
      if (okF[t] && z > zf[q]) zf[q] = z; if (aw <= cutB && z < zb[q]) zb[q] = z;
    }
  }
  /* 3) validade: dentro da silhueta, sem inclinação extrema, corrida contínua a partir da linha média */
  const lim = 2.6;
  const mk = Z => {
    const valid = new Uint8Array(nx * ny), L = new Int16Array(ny).fill(-1), R = new Int16Array(ny).fill(-1);
    const good = (i, j) => { const q = j * nx + i; if (!(Z[q] > -1e8 && Z[q] < 1e8) || (zf[q] > -1e8 && zb[q] < 1e8 && zf[q] - zb[q] < .03)) return false;
      if (i < 2 || i > nx - 3 || j < 2 || j > ny - 3) return false;
      const dzx = (Z[q + 2] - Z[q - 2]) / (4 * h), dzy = (Z[q + 2 * nx] - Z[q - 2 * nx]) / (4 * h); return Math.abs(dzx) < lim && Math.abs(dzy) < lim && isFinite(dzx) && isFinite(dzy); };
    for (let j = 0; j < ny; j++) {
      if (!good(ic, j)) continue; let l = ic, r = ic; while (l > 0 && good(l - 1, j)) l--; while (r < nx - 1 && good(r + 1, j)) r++;
      L[j] = l; R[j] = r; for (let i = l; i <= r; i++) valid[j * nx + i] = 1;
    }
    /* U: arco desde a linha média, com sinal (+ é +x); V: arco ao longo da linha média, crescendo para cima */
    const U = new Float32Array(nx * ny), V = new Float32Array(ny);
    for (let j = 0; j < ny; j++) { if (L[j] < 0) continue; for (let i = ic + 1; i <= R[j]; i++) U[j * nx + i] = U[j * nx + i - 1] + Math.hypot(h, Z[j * nx + i] - Z[j * nx + i - 1]);
      for (let i = ic - 1; i >= L[j]; i--) U[j * nx + i] = U[j * nx + i + 1] - Math.hypot(h, Z[j * nx + i] - Z[j * nx + i + 1]); }
    let jPrev = -1; for (let j = 0; j < ny; j++) { if (L[j] < 0) { jPrev = -1; continue; } if (jPrev >= 0) V[j] = V[jPrev] + Math.hypot(h, Z[j * nx + ic] - Z[jPrev * nx + ic]); jPrev = j; }
    return { Z, valid, L, R, U, V };
  };
  const common = { nx, ny, ic, h, yLo, X, Y, H };
  return { front: { ...common, side: 1, ...mk(zf) }, back: { ...common, side: -1, ...mk(zb) } };
}

/* grade → posição 3D deslocada `off` metros para fora */
export function torsoPos(ch, i, j, off = 0, out = [0, 0, 0]) {
  const { nx, h, Z } = ch, q = j * nx + i, zx = (Z[q + 1] - Z[q - 1]) / (2 * h), zy = (Z[q + nx] - Z[q - nx]) / (2 * h), s = ch.side;
  let nxv = -zx * s, nyv = -zy * s, nzv = s; const l = Math.hypot(nxv, nyv, nzv); nxv /= l; nyv /= l; nzv /= l;
  out[0] = ch.X(i) + nxv * off; out[1] = ch.Y(j) + nyv * off; out[2] = Z[q] + nzv * off; return out;
}
export const torsoCell = (ch, x, y) => ({ fi: x / ch.h + ch.ic, fj: (y - ch.yLo) / ch.h });
/* valor interpolado de uma tabela (U) na posição fracionária */
export function torsoU(ch, fi, fj) {
  const { nx, U } = ch, j = clamp(Math.round(fj), 0, ch.ny - 1), i0 = clamp(Math.floor(fi), 0, nx - 2), w = fi - i0; return U[j * nx + i0] * (1 - w) + U[j * nx + i0 + 1] * w;
}
export function torsoV(ch, fj) { const j0 = clamp(Math.floor(fj), 0, ch.ny - 2), w = fj - j0; return ch.V[j0] * (1 - w) + ch.V[j0 + 1] * w; }
export function torsoValidAt(ch, x, y, z, tol = .008) {
  const fi = x / ch.h + ch.ic, fj = (y - ch.yLo) / ch.h, i = Math.round(fi), j = Math.round(fj);
  if (i < 1 || i >= ch.nx - 1 || j < 1 || j >= ch.ny - 1 || !ch.valid[j * ch.nx + i]) return null;
  return Math.abs(ch.Z[j * ch.nx + i] - z) < tol + Math.abs(ch.Z[j * ch.nx + i + 1] - ch.Z[j * ch.nx + i - 1]) * .5 ? { fi, fj } : null;
}
