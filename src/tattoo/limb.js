/* Sistema de projeção para MEMBROS (braço, antebraço, coxa, panturrilha).
   Em vez de adivinhar o contorno por vértices esparsos, a malha é FATIADA: cada plano perpendicular ao eixo do
   membro corta os triângulos reais e dá o contorno exato da pele. De cada centro lançamos raios (um por ângulo) e
   guardamos o raio r(θ,s) e o comprimento de arco acumulado F(θ,s). O "UV" do membro é (arco, altura) e a malha de
   aplicação é uma grade (fatia × ângulo) que fica exatamente sobre a pele. */
import { PI2, wrapPi, clamp, cross3, norm3 } from './math.js';

export function buildLimb(P, I, spec) {
  const { O, s0, s1, rmax = .14, ds = .004, nth = 96 } = spec;
  const A = norm3(spec.A);
  let R0 = spec.R0; const aR = R0[0] * A[0] + R0[1] * A[1] + R0[2] * A[2];
  R0 = norm3([R0[0] - A[0] * aR, R0[1] - A[1] * aR, R0[2] - A[2] * aR]);
  const T0 = cross3(A, R0);          /* θ cresce para a direita de quem olha o membro de fora (A aponta para cima) */
  const n = P.length / 3, ns = Math.floor((s1 - s0) / ds) + 1, dth = PI2 / nth;
  const ls = new Float32Array(n), lx = new Float32Array(n), ly = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dx = P[i * 3] - O[0], dy = P[i * 3 + 1] - O[1], dz = P[i * 3 + 2] - O[2];
    ls[i] = dx * A[0] + dy * A[1] + dz * A[2]; lx[i] = dx * R0[0] + dy * R0[1] + dz * R0[2]; ly[i] = dx * T0[0] + dy * T0[1] + dz * T0[2];
  }
  /* segmentos de corte por fatia (só triângulos próximos do eixo) */
  const segs = Array.from({ length: ns }, () => []);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const smin = Math.min(ls[a], ls[b], ls[c]), smax = Math.max(ls[a], ls[b], ls[c]);
    if (smax < s0 || smin > s1) continue;
    if (Math.min(Math.hypot(lx[a], ly[a]), Math.hypot(lx[b], ly[b]), Math.hypot(lx[c], ly[c])) > rmax + .1) continue;
    const k0 = Math.max(0, Math.ceil((smin - s0) / ds)), k1 = Math.min(ns - 1, Math.floor((smax - s0) / ds));
    const V = [a, b, c];
    for (let k = k0; k <= k1; k++) {
      const sk = s0 + k * ds, pts = [];
      for (let e = 0; e < 3; e++) {
        const u = V[e], v = V[(e + 1) % 3], su = ls[u], sv = ls[v];
        if ((su < sk) !== (sv < sk)) { const q = (sk - su) / (sv - su); pts.push(lx[u] + q * (lx[v] - lx[u]), ly[u] + q * (ly[v] - ly[u])); }
      }
      if (pts.length === 4) segs[k].push(pts[0], pts[1], pts[2], pts[3]);
    }
  }
  const cth = new Float32Array(nth), sth = new Float32Array(nth);
  for (let j = 0; j < nth; j++) { const th = -Math.PI + j * dth; cth[j] = Math.cos(th); sth[j] = Math.sin(th); }
  const cx = new Float32Array(ns), cy = new Float32Array(ns), r = new Float32Array(ns * nth).fill(NaN);
  const okSlice = new Uint8Array(ns);

  function cast(k) {          /* primeiro contato de cada raio com o contorno da fatia k */
    const S = segs[k], ox = cx[k], oy = cy[k];
    for (let j = 0; j < nth; j++) {
      const dx = cth[j], dy = sth[j]; let best = Infinity;
      for (let q = 0; q < S.length; q += 4) {
        const ex = S[q + 2] - S[q], ey = S[q + 3] - S[q + 1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue;
        const px = S[q] - ox, py = S[q + 1] - oy, t = (px * ey - py * ex) / den, u = (px * dy - py * dx) / den;
        if (t > 1e-5 && u > -1e-6 && u < 1 + 1e-6 && t < best) best = t;
      }
      r[k * nth + j] = best < rmax ? best : NaN;
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 0; k < ns; k++) cast(k);
    if (pass === 2) break;
    const mx = new Float32Array(ns), my = new Float32Array(ns), has = new Uint8Array(ns);
    for (let k = 0; k < ns; k++) {
      let sx = 0, sy = 0, m = 0;
      for (let j = 0; j < nth; j++) { const rr = r[k * nth + j]; if (rr === rr) { sx += cx[k] + rr * cth[j]; sy += cy[k] + rr * sth[j]; m++; } }
      if (m > nth * .6) { mx[k] = sx / m; my[k] = sy / m; has[k] = 1; }
    }
    for (let k = 0; k < ns; k++) {      /* centros suavizados ao longo do eixo; fatias sem dado herdam o vizinho */
      let sx = 0, sy = 0, m = 0;
      for (let q = Math.max(0, k - 3); q <= Math.min(ns - 1, k + 3); q++) if (has[q]) { sx += mx[q]; sy += my[q]; m++; }
      if (m) { cx[k] = sx / m; cy[k] = sy / m; }
    }
  }
  /* limpeza: raios muito fora da mediana (atravessaram o corpo) viram buracos; buracos pequenos são preenchidos */
  const F = new Float32Array(ns * (nth + 1)), C = new Float32Array(ns), okBin = new Uint8Array(ns * nth);
  for (let k = 0; k < ns; k++) {
    const row = []; for (let j = 0; j < nth; j++) { const v = r[k * nth + j]; if (v === v) row.push(v); }
    if (row.length < nth * .6) continue;
    row.sort((p, q) => p - q); const med = row[row.length >> 1];
    let good = 0;
    for (let j = 0; j < nth; j++) { const v = r[k * nth + j]; if (v === v && v < med * 1.9 && v > med * .45) { okBin[k * nth + j] = 1; good++; } else r[k * nth + j] = NaN; }
    if (good < nth * .6) { okBin.fill(0, k * nth, k * nth + nth); continue; }
    for (let j = 0; j < nth; j++) if (!okBin[k * nth + j]) {        /* preenche por interpolação circular (só serve à medida do arco) */
      let a = 1, c = 1; while (!okBin[k * nth + ((j - a + nth * 4) % nth)]) a++; while (!okBin[k * nth + ((j + c) % nth)]) c++;
      const ia = (j - a + nth * 4) % nth, ic = (j + c) % nth; r[k * nth + j] = (r[k * nth + ia] * c + r[k * nth + ic] * a) / (a + c);
    }
    okSlice[k] = 1;
    let acc = 0; F[k * (nth + 1)] = 0;
    for (let j = 0; j < nth; j++) {
      const j2 = (j + 1) % nth, r0 = r[k * nth + j], r1 = r[k * nth + j2];
      acc += Math.hypot(r1 * cth[j2] - r0 * cth[j], r1 * sth[j2] - r0 * sth[j]); F[k * (nth + 1) + j + 1] = acc;
    }
    C[k] = acc;
  }
  /* o que importa: fatias úteis contíguas a partir da maior corrida */
  const ch = { O, A, R0, T0, s0, s1, ds, ns, nth, dth, cx, cy, r, F, C, okBin, okSlice, cth, sth };
  return ch;
}

/* ponto 3D da grade (fatia k, ângulo j), deslocado `off` metros para fora */
export function limbPos(ch, k, j, off = 0, out = [0, 0, 0]) {
  const { O, A, R0, T0, s0, ds, nth } = ch, rr = ch.r[k * nth + j] + off, s = s0 + k * ds, x = ch.cx[k] + rr * ch.cth[j], y = ch.cy[k] + rr * ch.sth[j];
  out[0] = O[0] + A[0] * s + R0[0] * x + T0[0] * y; out[1] = O[1] + A[1] * s + R0[1] * x + T0[1] * y; out[2] = O[2] + A[2] * s + R0[2] * x + T0[2] * y; return out;
}
/* arco acumulado do contorno k até o ângulo th (periódico) */
export function arcK(ch, k, th) {
  const { nth, dth, F, C } = ch; let w = (th + Math.PI) / dth; const wr = Math.floor(w / nth); w -= wr * nth; let j = Math.floor(w); if (j >= nth) j = nth - 1;
  const o = k * (nth + 1); return F[o + j] + (F[o + j + 1] - F[o + j]) * (w - j) + wr * C[k];
}
export const arcAt = (ch, kf, th) => { kf = clamp(kf, 0, ch.ns - 1.0001); const k = Math.floor(kf), w = kf - k; const a = arcK(ch, k, th); return a + (arcK(ch, k + 1, th) - a) * w; };
export const circAt = (ch, kf) => { kf = clamp(kf, 0, ch.ns - 1.0001); const k = Math.floor(kf), w = kf - k; return ch.C[k] + (ch.C[k + 1] - ch.C[k]) * w; };
/* coordenadas do cilindro de um ponto 3D */
export function limbLocate(ch, p) {
  const { O, A, R0, T0, s0, ds } = ch, dx = p[0] - O[0], dy = p[1] - O[1], dz = p[2] - O[2];
  const s = dx * A[0] + dy * A[1] + dz * A[2], x = dx * R0[0] + dy * R0[1] + dz * R0[2], y = dx * T0[0] + dy * T0[1] + dz * T0[2];
  const kf = clamp((s - s0) / ds, 0, ch.ns - 1.0001), k = Math.floor(kf), w = kf - k;
  const ox = ch.cx[k] + (ch.cx[k + 1] - ch.cx[k]) * w, oy = ch.cy[k] + (ch.cy[k + 1] - ch.cy[k]) * w;
  return { s, kf, th: Math.atan2(y - oy, x - ox), rad: Math.hypot(x - ox, y - oy) };
}
/* raio da pele nessa fatia/ângulo (interpolado) */
export function radiusAt(ch, kf, th) {
  kf = clamp(kf, 0, ch.ns - 1.0001); const k = Math.floor(kf), w = kf - k; let q = (th + Math.PI) / ch.dth; q -= Math.floor(q / ch.nth) * ch.nth; const j = Math.floor(q) % ch.nth, j2 = (j + 1) % ch.nth, f = q - Math.floor(q), n = ch.nth;
  const a = ch.r[k * n + j] * (1 - f) + ch.r[k * n + j2] * f, b = ch.r[(k + 1) * n + j] * (1 - f) + ch.r[(k + 1) * n + j2] * f; return a + (b - a) * w;
}
export const sliceOk = (ch, k) => k >= 0 && k < ch.ns && ch.okSlice[k] === 1;
