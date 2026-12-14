/* Corpo posado (braços mais junto ao tronco), sem nada de THREE.js além de matemática.
   Usado pelo simulador e pelos testes: posição dos vértices, índices, peso de braço e articulações. */
import { clamp, sstep } from './math.js';

const dec = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dotv = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function segDist(q, a, b) {
  const ab = sub(b, a), t = clamp(dotv(sub(q, a), ab) / dotv(ab, ab), 0, 1);
  return len([q[0] - a[0] - ab[0] * t, q[1] - a[1] - ab[1] * t, q[2] - a[2] - ab[2] * t]);
}

export function poseBody(D) {
  const P = dec(D.body.p, Float32Array).slice(), I = dec(D.body.i, Uint16Array), n = P.length / 3;
  const J = {}; for (const nm in D.J) J[nm] = D.J[nm].slice();
  const S = J['joint-l-shoulder'], E = J['joint-l-elbow'], Hd = J['joint-l-hand'];
  const u1 = nrm(sub(E, S)), fd = nrm(sub(Hd, E));
  const S0 = [S[0] - u1[0] * .03, S[1] - u1[1] * .03, S[2] - u1[2] * .03], E1 = [Hd[0] + fd[0] * .22, Hd[1] + fd[1] * .22, Hd[2] + fd[2] * .22];
  const HC = [Hd[0] + fd[0] * .09, Hd[1] + fd[1] * .09, Hd[2] + fd[2] * .09];
  const ANG = -11 * Math.PI / 180, cs = Math.cos(ANG), sn = Math.sin(ANG);
  const armW = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], sx = x < 0 ? -1 : 1, q = [Math.abs(x), y, z];
    const d = dotv(sub(q, S), u1), e = Math.min(segDist(q, S0, E), segDist(q, E, E1));
    const t0 = .047 + .02 * (1 - sstep(d, 0, .08)), we = 1 - sstep(e, t0, t0 + .03), wd = sstep(d, -.015, .04), hw = (1 - sstep(len(sub(q, HC)), .125, .165)) * sstep(dotv(sub(q, Hd), fd), -.035, -.005), w = Math.max(we, hw) * wd; armW[i] = w;   /* a mão gira inteira (rígida): sem rasgar polegar e dedos */
    if (w > .001) { const a = ANG * w, c = Math.cos(a), s = Math.sin(a), rx = q[0] - S[0], ry = q[1] - S[1]; P[i * 3] = (S[0] + rx * c - ry * s) * sx; P[i * 3 + 1] = S[1] + rx * s + ry * c; }
  }
  const rot = v => { const rx = v[0] - S[0], ry = v[1] - S[1]; return [S[0] + rx * cs - ry * sn, S[1] + rx * sn + ry * cs, v[2]]; };
  const Er = rot(E), Hr = rot(Hd);
  J['joint-l-elbow'] = Er; J['joint-l-hand'] = Hr;
  return { P, I, n, armW, J, H: D.H };
}
