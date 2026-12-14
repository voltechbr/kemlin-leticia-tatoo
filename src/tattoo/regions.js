/* Regiões de aplicação INDEPENDENTES: braço, costas, peito, coxa e panturrilha.
   Cada região tem: (1) a sua área de projeção (limites anatômicos), (2) a sua grade UV sobre a pele da malha 3D,
   (3) a sua regra de capacidade (quanto cabe sem esticar a arte) e (4) o seu ponto de partida. Nada é compartilhado
   entre elas além das funções de arco; o enquadramento de uma não é usado em outra. */
import { PI2, wrapPi, clamp, sstep, sub3, dot3, norm3 } from './math.js';
import { buildLimb, limbPos, arcK, arcAt, circAt, limbLocate, radiusAt, sliceOk } from './limb.js';
import { buildTorso, torsoPos, torsoU, torsoV, torsoValidAt } from './torso.js';

const OFF = .0016;        /* a tinta fica 1,6 mm acima da pele (cobre as facetas da malha, abaixo da roupa que está a 2,2 mm) */
export const FACE = { frente: 0, fora: 1, tras: 2, dentro: 3 };

/* ------------------------------------------------------------------ grades */
function limbGrid(ch, opt = {}) {
  const { ns, nth } = ch, nj = nth + 1, nv = ns * nj, pos = new Float32Array(nv * 3), ok = new Uint8Array(nv), tmp = [0, 0, 0];
  for (let k = 0; k < ns; k++) for (let j = 0; j < nj; j++) {
    const q = k * nj + j, jj = j % nth; if (!ch.okSlice[k] || !ch.okBin[k * nth + jj]) continue;
    limbPos(ch, k, jj, OFF, tmp); pos[q * 3] = tmp[0]; pos[q * 3 + 1] = tmp[1]; pos[q * 3 + 2] = tmp[2]; ok[q] = 1;
  }
  return { kind: 'limb', ch, nk: ns, nj, nv, pos, ok, clip: null, ...opt };
}
function torsoGrid(ch) {
  const { nx, ny } = ch, nv = nx * ny, pos = new Float32Array(nv * 3), ok = new Uint8Array(nv), tmp = [0, 0, 0];
  for (let j = 2; j < ny - 2; j++) for (let i = 2; i < nx - 2; i++) { const q = j * nx + i; if (!ch.valid[q]) continue;
    if (!ch.valid[q - 1] || !ch.valid[q + 1] || !ch.valid[q - nx] || !ch.valid[q + nx]) continue;
    torsoPos(ch, i, j, OFF, tmp); pos[q * 3] = tmp[0]; pos[q * 3 + 1] = tmp[1]; pos[q * 3 + 2] = tmp[2]; ok[q] = 1; }
  return { kind: 'torso', ch, nk: ny, nj: nx, nv, pos, ok, clip: null };
}

/* ------------------------------------------------------------------ região de MEMBRO simples (coxa, panturrilha) */
function limbRegion(body, key, label, side, spec, win, faceDef) {
  const ch = buildLimb(body.P, body.I, spec);
  let first = -1, last = -1; for (let k = 0; k < ch.ns; k++) if (ch.okSlice[k]) { if (first < 0) first = k; last = k; }
  const lo = ch.s0 + first * ch.ds + win[0], hi = ch.s0 + last * ch.ds - win[1];
  const grid = limbGrid(ch);
  const R = {
    id: key + (side > 0 ? 'E' : 'D'), key, label, side, kind: 'limb', ch, grids: [grid], faceDef, lo, hi, wrapFrac: .88,
    cref(pl) { return circAt(ch, (pl.b - ch.s0) / ch.ds); },
    cap(pl) { return { W: R.wrapFrac * R.cref(pl), H: hi - lo }; },
    locate(p) {
      const q = limbLocate(ch, p), k = Math.floor(q.kf); if (!sliceOk(ch, k) || !sliceOk(ch, k + 1) || Math.abs(q.rad - radiusAt(ch, q.kf, q.th)) > .012) return null;
      return { a: q.th, b: q.s, inArea: q.s >= lo - .01 && q.s <= hi + .01 };
    },
    anchor(face) { const th = [0, side * Math.PI / 2, Math.PI, -side * Math.PI / 2][FACE[face] ?? faceDef]; const f = (FACE[face] ?? faceDef) === 1 ? .62 : (key === 'coxa' && !body.fem ? .34 : .5); return { a: th, b: lo + (hi - lo) * f }; },
    clampCenter(a, b, w, h) { const bl = lo + h / 2, bh = hi - h / 2; return { a: wrapPi(a), b: bl <= bh ? clamp(b, bl, bh) : (lo + hi) / 2 }; },
    /* preenche U (arco) e V (altura) em metros relativos ao centro da arte */
    coords(g, pl, U, V) {
      const { ns, nth } = ch, thc = pl.a, Cr = R.cref(pl);
      for (let k = 0; k < ns; k++) {
        if (!ch.okSlice[k]) continue; const Fc = arcK(ch, k, thc), kn = pl.norm ? Cr / ch.C[k] : 1, v = ch.s0 + k * ch.ds - pl.b;
        for (let j = 0; j <= nth; j++) { const q = k * (nth + 1) + j, th = -Math.PI + j * ch.dth, mm = Math.round((wrapPi(th - thc) + thc - th) / PI2);
          U[q] = (ch.F[k * (nth + 1) + j] + mm * ch.C[k] - Fc) * kn; V[q] = v; }
      }
    },
    seam(g, k) { return ch.C[k] * .3; },
    frame(a, b) { return limbFrame(ch, a, b); },
  };
  return R;
}
function limbFrame(ch, a, b) {
  const k = clamp(Math.round((b - ch.s0) / ch.ds), 0, ch.ns - 1), j = ((Math.round((wrapPi(a) + Math.PI) / ch.dth) % ch.nth) + ch.nth) % ch.nth, p = limbPos(ch, k, j, 0, [0, 0, 0]), c = Math.cos(a), s = Math.sin(a);
  return { p, n: [ch.R0[0] * c + ch.T0[0] * s, ch.R0[1] * c + ch.T0[1] * s, ch.R0[2] * c + ch.T0[2] * s] };
}

/* ------------------------------------------------------------------ BRAÇO: ombro → cotovelo → pulso como uma cadeia só */
function armRegion(body, side) {
  const { J, P, I } = body, m = v => [v[0] * side, v[1], v[2]];
  const S = m(J['joint-l-shoulder']), E = m(J['joint-l-elbow']), W = m(J['joint-l-hand']);
  const Au = norm3(sub3(S, E)), Af = norm3(sub3(E, W)), Lu = Math.hypot(...sub3(S, E)), Lf = Math.hypot(...sub3(E, W));
  const chU = buildLimb(P, I, { O: E, A: Au, R0: [0, 0, 1], s0: -.07, s1: Lu + .05 });
  const chF = buildLimb(P, I, { O: W, A: Af, R0: [0, 0, 1], s0: 0, s1: Lf + .07 });
  /* a referência angular do antebraço é a do braço, transportada pela dobra do cotovelo (θ=0 continua sendo "a frente do braço") */
  const B = norm3([-Au[0] - Af[0], -Au[1] - Af[1], -Au[2] - Af[2]]), MB = .05;
  const dU = p => Lu - dot3(sub3(p, E), Au), dF = p => Lu - dot3(sub3(p, E), Af), bet = p => dot3(sub3(p, E), B);
  const wU = p => 1 - sstep(bet(p), -MB, MB);
  const top = .035, bot = Lu + Lf;
  function mkGrid(own, other, isUpper) {
    const g = limbGrid(own), n = g.nv, nj = g.nj, nth = own.nth;
    g.w = new Float32Array(n); g.D = new Float32Array(n); g.okf = new Float32Array(n); g.oth = new Float32Array(n); g.needO = new Uint8Array(n);
    const p = [0, 0, 0];
    for (let k = 0; k < own.ns; k++) for (let j = 0; j < nj; j++) { const q = k * nj + j; if (!g.ok[q]) continue;
      p[0] = g.pos[q * 3]; p[1] = g.pos[q * 3 + 1]; p[2] = g.pos[q * 3 + 2]; const b = bet(p);
      if (isUpper ? b > .012 : b < -.012) { g.ok[q] = 0; continue; }
      const wu = wU(p); g.w[q] = wu; g.D[q] = wu * dU(p) + (1 - wu) * dF(p);
      if (isUpper ? wu < 1 : wu > 0) { const l = limbLocate(other, p), kk = Math.floor(l.kf);
        if (!sliceOk(other, kk) || !sliceOk(other, kk + 1) || l.s < other.s0 || l.s > other.s1 || Math.abs(l.rad - radiusAt(other, l.kf, l.th)) > .03) { g.ok[q] = 0; continue; }
        g.okf[q] = l.kf; g.oth[q] = l.th; g.needO[q] = 1; }
    }
    g.own = own; g.other = other; g.isUpper = isUpper; g.clipN = isUpper ? [-B[0], -B[1], -B[2]] : B; g.clipC = isUpper ? dot3(B, E) : -dot3(B, E);
    return g;
  }
  const gU = mkGrid(chU, chF, true), gF = mkGrid(chF, chU, false);
  const refCh = (d) => (d < Lu ? chU : chF);
  const R = {
    id: 'braco' + (side > 0 ? 'E' : 'D'), key: 'braco', label: 'Braço' + (side > 0 ? ' esquerdo' : ' direito'), side, kind: 'chain', grids: [gU, gF], chU, chF, Lu, Lf, top, bot, lo: -bot, hi: -top, wrapFrac: .88, faceDef: 1,
    cref(pl) { const d = -pl.b, c = refCh(d), s = d < Lu ? Lu - d : Lf - (d - Lu); return circAt(c, (s - c.s0) / c.ds); },
    cap(pl) { return { W: R.wrapFrac * R.cref(pl), H: bot - top }; },
    locate(p) {
      const b = bet(p), own = b < 0 ? chU : chF, l = limbLocate(own, p), kk = Math.floor(l.kf);
      if (!sliceOk(own, kk) || !sliceOk(own, kk + 1) || Math.abs(l.rad - radiusAt(own, l.kf, l.th)) > .012) return null;
      const wu = wU(p), d = wu * dU(p) + (1 - wu) * dF(p); return { a: l.th, b: -d, inArea: d >= top - .02 && d <= bot + .01 };
    },
    anchor(face) { const f = FACE[face] ?? 1; return { a: [0, side * Math.PI / 2, Math.PI, -side * Math.PI / 2][f], b: -(top + (bot - top) * .3) }; },
    clampCenter(a, b, w, h) { const bl = -bot + h / 2, bh = -top - h / 2; return { a: wrapPi(a), b: bl <= bh ? clamp(b, bl, bh) : -(top + bot) / 2 }; },
    coords(g, pl, U, V, D) {
      const own = g.own, oth = g.other, thc = pl.a, nj = g.nj, nth = own.nth, cr = R.cref(pl), arcRel = (c, kf, th) => arcAt(c, kf, thc + wrapPi(th - thc)) - arcAt(c, kf, thc);
      for (let k = 0; k < own.ns; k++) { if (!own.okSlice[k]) continue; const Fc = arcK(own, k, thc);
        for (let j = 0; j <= nth; j++) { const q = k * nj + j; if (!g.ok[q]) continue;
          const th = -Math.PI + j * own.dth, mm = Math.round((wrapPi(th - thc) + thc - th) / PI2); let uo = own.F[k * nj + j] + mm * own.C[k] - Fc;
          const wu = g.w[q]; let u;
          if (g.needO[q]) { const uo2 = arcRel(oth, g.okf[q], g.oth[q]); u = g.isUpper ? wu * uo + (1 - wu) * uo2 : wu * uo2 + (1 - wu) * uo; if (pl.norm) { const co = circAt(oth, g.okf[q]); const cm = g.isUpper ? wu * own.C[k] + (1 - wu) * co : wu * co + (1 - wu) * own.C[k]; u *= cr / cm; } }
          else { u = uo; if (pl.norm) u *= cr / own.C[k]; }
          U[q] = u; V[q] = -g.D[q] - pl.b; D[q] = g.D[q]; } }
    },
    seam(g, k) { return g.own.C[k] * .3; },
    frame(a, b) { const d = -b, up = d < Lu; return limbFrame(up ? chU : chF, a, up ? Lu - d : Lf - (d - Lu)); },
  };
  return R;
}

/* ------------------------------------------------------------------ TRONCO: peito (frente) e costas (trás) */
const WBACK_Q = .92, BACK_ARM_CUT = .8, WCHEST_Q = .97;
/* janela vertical das costas (fração da altura do corpo): da raiz do pescoço/ombros (alto) até a cintura, logo acima do short (baixo) */
const BACK_WIN_F = [.530, .845], BACK_WIN_M = [.533, .850];
/* janela vertical do peito: da base da clavícula até a base do peitoral. No feminino o top cobre a faixa .684–.742, então a janela sobe um pouco (a arte aparece inteira acima do top). */
const CHEST_WIN_F = [.688, .805], CHEST_WIN_M = [.645, .795];
function torsoRegion(body, T, key, label, yr) {
  const ch = key === 'peito' ? T.front : T.back, H = body.H, y0 = yr[0] * H, y1 = yr[1] * H, grid = torsoGrid(ch), sgn = ch.side;
  const j0 = Math.round((y0 - ch.yLo) / ch.h), j1 = Math.round((y1 - ch.yLo) / ch.h);
  const wRow = j => ch.L[j] < 0 ? 0 : ch.U[j * ch.nx + ch.R[j]] - ch.U[j * ch.nx + ch.L[j]];
  /* largura de referência da área: mediana das linhas da janela (a arte nunca pode ser mais larga que o tronco naquela altura) */
  const rows = []; for (let j = j0; j <= j1; j++) if (ch.L[j] >= 0) rows.push(wRow(j)); rows.sort((a, b) => a - b);
  const Wmed = rows.length ? rows[rows.length >> 1] : 0;
  const Wback = rows.length ? rows[Math.min(rows.length - 1, Math.floor(rows.length * WBACK_Q))] : 0;
  /* peito: a arte cobre a janela inteira, de um braço ao outro; a largura é a das linhas mais largas da janela (o que passa do tronco sai da grade, não é esticado) */
  const Wchest = rows.length ? rows[Math.min(rows.length - 1, Math.floor(rows.length * WCHEST_Q))] * 1.02 : 0;
  const R = {
    id: key, key, label, side: 0, kind: 'torso', edgeCells: key === 'peito' ? 6 : 3, ch, grids: [grid], lo: y0, hi: y1, faceDef: 0, Wmed,
    cref() { return Wmed; },
    wAt(y) { const j = clamp(Math.round((y - ch.yLo) / ch.h), 0, ch.ny - 1); return wRow(j) * .96; },
    /* costas: a arte é uma peça de costas inteira (ombro → cintura), então a largura útil é a das costas na altura dos ombros e escápulas,
       não a mediana da janela (que é puxada para baixo pela cintura). A proporção da arte continua mandando; o que passa dos flancos sai da grade, não é esticado. */
    cap(pl) {
      const H = torsoV(ch, (y1 - ch.yLo) / ch.h) - torsoV(ch, (y0 - ch.yLo) / ch.h);
      if (key === 'peito') return { W: Wchest, H, cover: true };
      return { W: (key === 'costas' ? Wback : Math.min(Wmed, R.wAt(pl.b))) * .96, H };
    },
    locate(p) { const c = torsoValidAt(ch, p[0], p[1], p[2]); if (!c) return null; if ((p[2] - (ch.Z[Math.round(c.fj) * ch.nx + Math.round(c.fi)])) * sgn < -.012) return null;
      return { a: p[0], b: p[1], inArea: p[1] >= y0 - .01 && p[1] <= y1 + .01 }; },
    anchor() { return { a: 0, b: (y0 + y1) / 2 }; },
    clampCenter(a, b, w, h) {
      const bl = y0 + h / 2, bh = y1 - h / 2;
      let bb = bl <= bh ? clamp(b, bl, bh) : (y0 + y1) / 2;
      if (key === 'peito') {   /* medido pelo arco da pele; se a arte for um pouco mais alta que a janela, o excesso desce (no feminino fica sob o top) e a borda de cima fica na clavícula */
        const fj = y => (y - ch.yLo) / ch.h, Vt = torsoV(ch, fj(y1)), Vb = torsoV(ch, fj(y0)), Vq = torsoV(ch, fj(clamp(b, y0, y1)));
        const Vc = Vb + h / 2 <= Vt - h / 2 ? clamp(Vq, Vb + h / 2, Vt - h / 2) : Vt - h / 2;
        let lo = y0 - .05, hi = y1 + .05; for (let k = 0; k < 28; k++) { const m = (lo + hi) / 2; if (torsoV(ch, fj(m)) < Vc) lo = m; else hi = m; } bb = (lo + hi) / 2;
      }
      const j = clamp(Math.round((bb - ch.yLo) / ch.h), 0, ch.ny - 1);
      const half = Math.max(0, (wRow(j) - w) / 2); if (ch.L[j] < 0) return { a: 0, b: bb };
      const Uc = torsoU(ch, a / ch.h + ch.ic, j), Ucl = clamp(Uc, -half, half); if (Ucl === Uc) return { a, b: bb };
      let i = ch.ic; if (Ucl > 0) while (i < ch.R[j] && ch.U[j * ch.nx + i] < Ucl) i++; else while (i > ch.L[j] && ch.U[j * ch.nx + i] > Ucl) i--; return { a: (i - ch.ic) * ch.h, b: bb };
    },
    coords(g, pl, U, V) {
      const { nx, ny } = ch, fi = pl.a / ch.h + ch.ic, fjc = (pl.b - ch.yLo) / ch.h, Vc = torsoV(ch, fjc);
      for (let j = 2; j < ny - 2; j++) { if (ch.L[j] < 0) continue; const Uc = torsoU(ch, fi, j), v = ch.V[j] - Vc;
        for (let i = ch.L[j]; i <= ch.R[j]; i++) { const q = j * nx + i; U[q] = sgn * (ch.U[q] - Uc); V[q] = v; } }
    },
    seam() { return 1e9; },
    frame(a, b) { const i = clamp(Math.round(a / ch.h) + ch.ic, 0, ch.nx - 1), j = clamp(Math.round((b - ch.yLo) / ch.h), 0, ch.ny - 1); return { p: [ch.X(i), ch.Y(j), ch.Z[j * ch.nx + i]], n: [0, 0, sgn] }; },
  };
  return R;
}

/* ------------------------------------------------------------------ montagem por corpo */
export function buildRegions(body) {
  const { J, P, I, armW, H, fem } = body, out = {};
  const mir = (v, s) => [v[0] * s, v[1], v[2]];
  const T = buildTorso(P, I, armW, { H, yLo: .50 * H, yHi: .87 * H, seed: [0, .70 * H, .1], cutF: .35, cutB: BACK_ARM_CUT });
  /* limites anatômicos (fração da altura): peito = clavícula → base do peitoral; costas = base do pescoço → cintura */
  out.peito = [torsoRegion(body, T, 'peito', 'Peito', fem ? CHEST_WIN_F : CHEST_WIN_M)];
  out.costas = [torsoRegion(body, T, 'costas', 'Costas', fem ? BACK_WIN_F : BACK_WIN_M)];
  out.braco = [1, -1].map(s => armRegion(body, s));
  out.coxa = [1, -1].map(s => { const ul = mir(J['joint-l-upper-leg'], s), kn = mir(J['joint-l-knee'], s), A = sub3(ul, kn), L = Math.hypot(...A);
    return limbRegion(body, 'coxa', 'Coxa' + (s > 0 ? ' esquerda' : ' direita'), s, { O: kn, A, R0: [0, 0, 1], s0: .03, s1: L }, [.04, .015], 0); });
  out.panturrilha = [1, -1].map(s => { const kn = mir(J['joint-l-knee'], s), an = mir(J['joint-l-ankle'], s), A = sub3(kn, an), L = Math.hypot(...A);
    return limbRegion(body, 'panturrilha', 'Panturrilha' + (s > 0 ? ' esquerda' : ' direita'), s, { O: an, A, R0: [0, 0, 1], s0: .05, s1: L + .01 }, [.012, .02], 2); });
  return out;
}
export const allRegions = r => Object.values(r).flat();
