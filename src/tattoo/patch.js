/* Malha de aplicação (decal) de uma região: uma grade que já está sobre a pele, com UV exato por vértice.
   Mudar tamanho, rotação, espelho ou posição só recalcula UV e índices (não refaz a geometria). */
import * as THREE from 'three';
import { clamp } from './math.js';

/* esmaecimento da borda: nos torsos a grade termina em degraus de célula; a tinta some suavemente nas últimas células (1 = tinta cheia, 0 = sem tinta) */
const EDGE_CELLS = 3;
function edgeFade(g, extra, cells = EDGE_CELLS) {
  const out = new Float32Array(g.nv + extra).fill(1);
  if (g.kind !== 'torso') return out;
  const nk = g.nk, nj = g.nj, INF = 99, d = new Float32Array(g.nv);
  for (let q = 0; q < g.nv; q++) d[q] = g.ok[q] ? INF : 0;
  const rel = (q, r) => { if (r + 1 < d[q]) d[q] = r + 1; };
  for (let k = 0; k < nk; k++) for (let j = 0; j < nj; j++) { const q = k * nj + j; if (!d[q]) continue;     /* passada ↓→ */
    if (j > 0) rel(q, d[q - 1]); if (k > 0) { rel(q, d[q - nj]); if (j > 0) rel(q, d[q - nj - 1] + .41); if (j < nj - 1) rel(q, d[q - nj + 1] + .41); } }
  for (let k = nk - 1; k >= 0; k--) for (let j = nj - 1; j >= 0; j--) { const q = k * nj + j; if (!d[q]) continue;   /* passada ↑← */
    if (j < nj - 1) rel(q, d[q + 1]); if (k < nk - 1) { rel(q, d[q + nj]); if (j < nj - 1) rel(q, d[q + nj + 1] + .41); if (j > 0) rel(q, d[q + nj - 1] + .41); } }
  for (let q = 0; q < g.nv; q++) { const t = Math.min(1, Math.max(0, (d[q] - 1) / cells)); out[q] = t * t * (3 - 2 * t); }
  return out;
}

export function makePatch(region, material, hook) {
  const group = new THREE.Group(), parts = [];
  for (const g of region.grids) {
    const geo = new THREE.BufferGeometry(), nq = (g.nk - 1) * (g.nj - 1) * 2, nx = g.kind === 'limb' ? g.nk * 8 : 0;   /* nx: vértices extras para a costura do cilindro */
    const pos = new Float32Array((g.nv + nx) * 3); pos.set(g.pos);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((g.nv + nx) * 2), 2).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array((nq + nx) * 3), 1).setUsage(THREE.DynamicDrawUsage)); geo.setDrawRange(0, 0);
    geo.setAttribute('aEdge', new THREE.BufferAttribute(edgeFade(g, nx, region.edgeCells), 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 3);
    const mat = material.clone(); if (hook) hook(mat); if (g.clipN) { mat.clippingPlanes = [new THREE.Plane(new THREE.Vector3(...g.clipN), g.clipC)]; }
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 3; mesh.frustumCulled = false;
    group.add(mesh); parts.push({ g, geo, mesh, nx, U: new Float32Array(g.nv), V: new Float32Array(g.nv), D: new Float32Array(g.nv) });
  }
  const tc = new Float32Array(2);
  function map(pl, art, U, V, D, q) {
    if (pl.wrap) {                     /* fechamento: constante em escala, com espelho na borda da silhueta da arte (nunca estica) */
      const w = art.wrap, n = w.cx.length, qq = (D - pl.top) / pl.len, fr = clamp(qq, 0, 1) * (n - 1), k = Math.min(n - 2, Math.floor(fr)), f = fr - k;
      const cxr = w.cx[k] + (w.cx[k + 1] - w.cx[k]) * f, hwp = (w.hw[k] + (w.hw[k + 1] - w.hw[k]) * f) * w.w * .96, kv = pl.len / ((w.bot - w.top) * w.h);
      const per = 4 * hwp, z = (((U * pl.flip / kv + hwp) % per) + per) % per, xp = z < 2 * hwp ? z - hwp : 3 * hwp - z;
      const xf = cxr + xp / w.w, yf = w.top + qq * (w.bot - w.top); tc[0] = (xf * art.aw + art.pad) / art.cw; tc[1] = 1 - (yf * art.ah + art.pad) / art.ch; return qq;
    }
    const cr = Math.cos(pl.rot), sr = Math.sin(pl.rot), xd = (U * cr + V * sr) * pl.flip, yd = -U * sr + V * cr;
    tc[0] = ((.5 + xd / pl.w) * art.aw + art.pad) / art.cw; tc[1] = 1 - ((.5 - yd / pl.h) * art.ah + art.pad) / art.ch; return 0;
  }
  function update(pl, art) {
    let tris = 0;
    for (const p of parts) {
      const { g, geo } = p, { U, V, D } = p; region.coords(g, pl, U, V, D);
      const uv = geo.attributes.uv.array, idx = geo.index.array, nj = g.nj, inT = new Float32Array(g.nv * 2), qqv = pl.wrap ? new Float32Array(g.nv) : null;
      for (let q = 0; q < g.nv; q++) { if (!g.ok[q]) continue; const qq = map(pl, art, U[q], V[q], D[q], q); uv[q * 2] = inT[q * 2] = tc[0]; uv[q * 2 + 1] = inT[q * 2 + 1] = tc[1]; if (qqv) qqv[q] = qq; }
      let n = 0; const m = .03, seamQ = [];
      for (let k = 0; k < g.nk - 1; k++) { const lim = region.seam(g, k);
        for (let j = 0; j < nj - 1; j++) {
          const a = k * nj + j, b = a + 1, c = a + nj, d = c + 1; if (!(g.ok[a] && g.ok[b] && g.ok[c] && g.ok[d])) continue;
          const x0 = inT[a * 2], x1 = inT[b * 2], x2 = inT[c * 2], x3 = inT[d * 2], y0 = inT[a * 2 + 1], y1 = inT[b * 2 + 1], y2 = inT[c * 2 + 1], y3 = inT[d * 2 + 1];
          if (Math.min(x0, x1, x2, x3) > 1 + m || Math.max(x0, x1, x2, x3) < -m || Math.min(y0, y1, y2, y3) > 1 + m || Math.max(y0, y1, y2, y3) < -m) continue;
          if (pl.wrap) { const lo = Math.min(qqv[a], qqv[b], qqv[c], qqv[d]), hi = Math.max(qqv[a], qqv[b], qqv[c], qqv[d]); if (hi < -.03 || lo > 1.03) continue; }
          if (Math.max(U[a], U[b], U[c], U[d]) - Math.min(U[a], U[b], U[c], U[d]) > lim) { seamQ.push(a, b, c, d, lim / .3); continue; }   /* costura do cilindro: tratada abaixo */
          idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
        } }
      /* cada quadrado da costura ganha 4 vértices próprios, com o arco desenrolado para o lado do primeiro: some o vão sem borrar a arte */
      const posA = geo.attributes.position.array; let ex = g.nv;
      for (let s = 0; s < seamQ.length && ex + 4 <= g.nv + p.nx; s += 5) {
        const vs = [seamQ[s], seamQ[s + 1], seamQ[s + 2], seamQ[s + 3]], C = seamQ[s + 4], u0 = U[vs[0]], nv4 = [];
        for (const v of vs) { const uu = U[v] + Math.round((u0 - U[v]) / C) * C, q = ex++; posA[q * 3] = g.pos[v * 3]; posA[q * 3 + 1] = g.pos[v * 3 + 1]; posA[q * 3 + 2] = g.pos[v * 3 + 2];
          map(pl, art, uu, V[v], D[v], q); uv[q * 2] = tc[0]; uv[q * 2 + 1] = tc[1]; nv4.push(q); }
        const xs = nv4.map(q => uv[q * 2]), ys = nv4.map(q => uv[q * 2 + 1]); if (Math.min(...xs) > 1 + m || Math.max(...xs) < -m || Math.min(...ys) > 1 + m || Math.max(...ys) < -m) { ex -= 4; continue; }
        idx[n++] = nv4[0]; idx[n++] = nv4[2]; idx[n++] = nv4[1]; idx[n++] = nv4[1]; idx[n++] = nv4[2]; idx[n++] = nv4[3];
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.uv.needsUpdate = true; geo.index.needsUpdate = true; geo.setDrawRange(0, n); tris += n / 3;
    }
    return tris;
  }
  function dispose() { for (const p of parts) { p.geo.dispose(); p.mesh.material.dispose(); } }
  return { group, parts, update, dispose };
}
