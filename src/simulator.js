/* Simulador de tatuagem — Kemlin Leticia Tattoo
   Palco de estúdio, modelo em destaque, controles mínimos.
   A tatuagem é projetada em volta do membro/tronco (mapeamento cilíndrico, comprimento de arco),
   e entra na pele por multiplicação — escurece conforme o tom e a luz do corpo. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import BODIES from './bodies.js';
import logoUrl from '../assets/logo-240.webp';
import sleeveUrl from '../assets/tattoos/fechamento-braco.webp';
import leaoUrl from '../assets/tattoos/costas-leao.webp';
import leaoMUrl from '../assets/tattoos/costas-leao-m.webp';
import lotusUrl from '../assets/tattoos/peito-lotus.webp';
import lotusMUrl from '../assets/tattoos/peito-lotus-m.webp';
import mandalaUrl from '../assets/tattoos/perna-mandala.webp';
import daliaUrl from '../assets/tattoos/coxa-dalia.webp';
import sleeveInfo from './fechamento-braco.json';
import { poseBody } from './tattoo/pose.js';
import { buildRegions } from './tattoo/regions.js';
import { makePatch } from './tattoo/patch.js';
import { wrapPi } from './tattoo/math.js';

const el = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, smoothstep: sstep, degToRad } = THREE.MathUtils;
const dec = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

const TONES = ['#f0d7c8', '#e2bca3', '#c6946d', '#98694b', '#6b4630', '#44291d'];
const TONE_NAMES = ['Muito clara', 'Clara', 'Média', 'Morena', 'Escura', 'Muito escura'];
const CLOTH = 0x2b2623;

/* linha do cabelo: ângulo ao redor da cabeça (0 = testa, π = nuca) → altura relativa ao olho */
const HX = [0, .55, .95, 1.45, 1.75, 2.35, Math.PI], HY = [.078, .062, .032, .022, .004, -.05, -.092];
const hairRel = f => { for (let i = 0; i < 6; i++) if (f < HX[i + 1]) { const t = (f - HX[i]) / (HX[i + 1] - HX[i]); return HY[i] + (HY[i + 1] - HY[i]) * t; } return HY[6]; };

/* campo da roupa (metros; >0 = dentro do tecido). Espelhado no GLSL abaixo. */
const FEM_K = { waist: .538, leg: .452, bt: .742, bb: .684, sh: .835, sl: .45 }, MAL_K = { waist: .545, hem: .415 };
function clothFieldJS(p, H, fem) {
  const y = p.y / H, ax = Math.abs(p.x);
  if (!fem) return Math.min(MAL_K.waist - y, y - MAL_K.hem) * H;
  const db = Math.min(FEM_K.waist * H - p.y, (p.y - (FEM_K.leg * H + FEM_K.sl * ax)) * .88);
  /* nas costas o top é só uma faixa fina (fecho) e as alças não descem: a arte das costas fica à mostra */
  const fz = sstep(p.z, -.04, .02), mid = (FEM_K.bt + FEM_K.bb) * .5 * H, tb = .008;
  const dt = fz * Math.min(p.y - FEM_K.bb * H, FEM_K.bt * H - p.y) + (1 - fz) * Math.min(p.y - (mid - tb), mid + tb - p.y);
  const ds = Math.min(.0125 - Math.abs(ax - .082), FEM_K.sh * H - p.y, p.y - (FEM_K.bt * H - .02), (p.z + .035) * 1.5);   /* alças sobre os ombros */
  return Math.max(db, dt, ds);
}

/* ------------------------------------------------------------------ GLSL */
const GLSL_COMMON = /* glsl */`
uniform float uH, uFem; uniform vec3 uHead; uniform vec3 uKeyW;
varying vec3 vLP; varying float vArm; varying float vM;
float hsh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hsh(i),hsh(i+vec3(1,0,0)),f.x),mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x),mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float hairRel(float f){
 const float X[7]=float[7](0.,.55,.95,1.45,1.75,2.35,3.14159);
 const float Y[7]=float[7](.078,.062,.032,.022,.004,-.05,-.092);
 float r=Y[6]; for(int i=0;i<6;i++){ if(f<X[i+1]){ float t=(f-X[i])/(X[i+1]-X[i]); r=mix(Y[i],Y[i+1],t); break; } } return r; }
float hairM(vec3 p){ float phi=atan(abs(p.x),p.z-uHead.z); return p.y-(uHead.y+hairRel(phi)); }
/* x = distância dentro do tecido (m), y = distância às bordas elásticas */
vec2 cloth(vec3 p,float arm){
 float H=uH,y=p.y/H,ax=abs(p.x);
 float armT=min((.55-arm)*.05,.255-ax);
 float dm=min(.545-y,y-.415)*H; float em=(.545-y)*H;
 float db=min(.538*H-p.y,(p.y-(.452*H+.45*ax))*.88);
 float fz=smoothstep(-.04,.02,p.z), mid=.713*H;
 float dt=fz*min(p.y-.684*H,.742*H-p.y)+(1.-fz)*min(p.y-(mid-.008),mid+.008-p.y);
 dt=max(dt,min(min(.0125-abs(ax-.082),(p.z+.035)*1.5),min(.835*H-p.y,p.y-(.742*H-.02))));
 float ef=(y>.6)?min(p.y-.684*H,.742*H-p.y):(.538*H-p.y); if(y>.742&&uFem>.5) ef=.02;
 float d=mix(dm,max(db,dt),uFem); float e=mix(em,ef,uFem);
 return vec2(min(d,armT),e);
}`;

function patch(mat, { vert = '', vertDecl = '', frag, fragDecl = '', uniforms }) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'attribute float aArm; attribute float aM;\n' + GLSL_COMMON + vertDecl + '\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP=position; vArm=aArm; vM=aM;' + vert);
    sh.fragmentShader = GLSL_COMMON + fragDecl + '\n' + sh.fragmentShader;
    for (const k in frag) sh.fragmentShader = sh.fragmentShader.replace(k, frag[k]);
  };
  mat.customProgramCacheKey = () => mat.userData.key || 'x';
  return mat;
}

/* ------------------------------------------------------------------ desenhos */
const designs = [];
function line(label, draw) {
  const c = mk(512, 512), x = c.getContext('2d');
  x.strokeStyle = x.fillStyle = '#000'; x.lineCap = x.lineJoin = 'round'; x.lineWidth = 5.5; draw(x);
  designs.push({ label, src: c, mode: 'alpha' });
}
const leaf = (x, cx, cy, ang, len, wid) => { x.save(); x.translate(cx, cy); x.rotate(ang); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * .5, -wid, len, 0); x.quadraticCurveTo(len * .5, wid, 0, 0); x.stroke(); x.beginPath(); x.moveTo(len * .08, 0); x.lineTo(len * .8, 0); x.lineWidth = 2.6; x.stroke(); x.restore(); x.lineWidth = 5.5; };
line('Ramo', x => {
  const pt = t => { const u = 1 - t; return [u * u * 190 + 2 * u * t * 150 + t * t * 330, u * u * 470 + 2 * u * t * 250 + t * t * 50]; };
  x.beginPath(); x.moveTo(...pt(0)); for (let t = .02; t <= 1.001; t += .02) x.lineTo(...pt(t)); x.stroke();
  for (let i = 1; i <= 7; i++) { const t = i / 8.4, [px, py] = pt(t), s = i % 2 ? 1 : -1, a = -Math.PI / 2 + s * 1.0 - .25 + t * .5; leaf(x, px, py, a, 78 - i * 4, 15 - i * .6); }
  leaf(x, ...pt(1), -Math.PI / 2 + .35, 54, 11);
});
line('Lua', x => {
  const a = Math.atan2(130.5, 74), b = Math.atan2(130.5, 20); x.save(); x.translate(34, 0);
  x.beginPath(); x.arc(236, 256, 150, a, 2 * Math.PI - a); x.arc(290, 256, 132, 2 * Math.PI - b, b, true); x.closePath(); x.stroke(); x.restore();
  const star = (cx, cy, r) => { x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx, cy + r); x.moveTo(cx - r, cy); x.lineTo(cx + r, cy); x.stroke(); };
  star(372, 150, 26); star(420, 264, 14); star(350, 372, 18);
  [[330, 90], [440, 190], [400, 340]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 3.5, 0, 7); x.fill(); });
});
line('Sol', x => {
  x.beginPath(); x.arc(256, 256, 70, 0, 7); x.stroke();
  x.beginPath(); x.arc(256, 256, 94, 0, 7); x.lineWidth = 2.8; x.stroke(); x.lineWidth = 5.5;
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r1 = 116, r2 = i % 2 ? 160 : 205; x.beginPath(); x.moveTo(256 + Math.cos(a) * r1, 256 + Math.sin(a) * r1); x.lineTo(256 + Math.cos(a) * r2, 256 + Math.sin(a) * r2); x.stroke(); }
});
line('Ondas', x => { for (let k = 0; k < 3; k++) { x.beginPath(); for (let i = 0; i <= 100; i++) { const t = i / 100, px = 50 + t * 412, py = 175 + k * 80 + Math.sin(t * Math.PI * 4 + k * .5) * 26; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); } });
line('Flor', x => {
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.save(); x.translate(256, 256); x.rotate(a); x.beginPath(); x.moveTo(38, 0); x.quadraticCurveTo(110, -62, 190, 0); x.quadraticCurveTo(110, 62, 38, 0); x.stroke(); x.restore(); }
  x.beginPath(); x.arc(256, 256, 26, 0, 7); x.stroke();
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2; x.beginPath(); x.arc(256 + Math.cos(a) * 218, 256 + Math.sin(a) * 218, 4, 0, 7); x.fill(); }
});
line('Constelação', x => {
  const P = [[90, 380], [170, 250], [265, 300], [350, 170], [430, 100], [300, 60]];
  x.lineWidth = 3; x.beginPath(); P.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke(); x.beginPath(); x.moveTo(...P[3]); x.lineTo(...P[5]); x.stroke(); x.lineWidth = 5.5;
  P.forEach(([a, b], i) => { x.save(); x.fillStyle = '#fff'; x.beginPath(); x.arc(a, b, 13 + (i % 3) * 3, 0, 7); x.fill(); x.restore(); x.beginPath(); x.arc(a, b, 13 + (i % 3) * 3, 0, 7); x.stroke(); });
});

/* desenho → textura de tinta: fundo branco, tinta azul-grafite. Multiplicada sobre a pele. */
const INK = [64, 70, 88];
function makeInk(d) {
  if (d.ink) return d.ink;
  const sw = d.src.naturalWidth || d.src.width, sh = d.src.naturalHeight || d.src.height, k = Math.min(1, (d.maxRes || 900) / Math.max(sw, sh));
  const w = Math.max(8, Math.round(sw * k)), h = Math.max(8, Math.round(sh * k)), pad = 14;
  const t = mk(w, h), tx = t.getContext('2d', { willReadFrequently: true }); tx.drawImage(d.src, 0, 0, w, h);
  const im = tx.getImageData(0, 0, w, h), p = im.data;
  for (let i = 0; i < p.length; i += 4) {
    const a = p[i + 3] / 255; let cov, r, g, b;
    if (d.mode === 'gray') { cov = 1; r = g = b = p[i]; }   /* arte já convertida em densidade de tinta sobre branco */
    else if (d.mode === 'shade') { cov = 1; r = p[i] * .96; g = p[i + 1] * .96; b = p[i + 2]; }   /* sombras da própria arte, multiplicadas sobre a pele */
    else if (d.mode === 'color') { cov = a; r = p[i] * .82; g = p[i + 1] * .82; b = p[i + 2] * .82; }
    else { const lum = (p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114) / 255; cov = d.mode === 'alpha' ? a : clamp((.9 - lum) * 1.55, 0, 1) * a; r = INK[0]; g = INK[1]; b = INK[2]; }
    p[i] = 255 + (r - 255) * cov; p[i + 1] = 255 + (g - 255) * cov; p[i + 2] = 255 + (b - 255) * cov; p[i + 3] = 255;
  }
  tx.putImageData(im, 0, 0);
  const c = mk(w + pad * 2, h + pad * 2), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  try { x.filter = 'blur(.55px)'; } catch (e) { /* sem filtro */ }
  x.drawImage(t, pad, pad); x.filter = 'none';
  d.ink = c; d.aw = w; d.ah = h; d.pad = pad; return c;
}

/* ------------------------------------------------------------------ cena */
function init() {
  const wrap = el('simView'); if (!wrap) return;
  const canvas = el('simCanvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { el('simFallback').hidden = false; return; }
  renderer.localClippingEnabled = true;
  const coarse = matchMedia('(pointer:coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();

  /* estúdio: softbox grande à esquerda, preenchimento frio à direita, tiras de contraluz */
  const pm = new THREE.PMREMGenerator(renderer);
  (() => {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7a6e66).multiplyScalar(.55), side: THREE.BackSide })));
    const panel = (w, h, pos, col, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 1, 0); s.add(m); };
    panel(5, 5.5, [-4.2, 2.4, 4.2], 0xfff0e0, 6.5);
    panel(3, 4.5, [5.2, 1.6, 3.4], 0xe3ebff, 1.8);
    panel(.9, 6, [-4.6, 2, -4.4], 0xffffff, 7);
    panel(.9, 6, [4.8, 2, -4.2], 0xffe6d4, 6);
    panel(7, 2.2, [0, 6.5, .5], 0xffffff, 1.8);
    panel(8, 8, [0, -2.4, 1], 0xd9c3b0, .9);
    scene.environment = pm.fromScene(s, .035).texture; scene.environmentIntensity = .85;
  })();

  const camera = new THREE.PerspectiveCamera(26, 1, .05, 40);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = .085; controls.enablePan = false;
  controls.minDistance = .32; controls.maxDistance = 6; controls.minPolarAngle = .85; controls.maxPolarAngle = 1.72;
  controls.rotateSpeed = .8;
  if (!coarse) controls.enableZoom = false; else canvas.style.touchAction = 'pan-y';

  const key = new THREE.DirectionalLight(0xfff1e4, 1.25); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .004; key.shadow.radius = 5;
  const sc = key.shadow.camera; sc.left = -1.3; sc.right = 1.3; sc.top = 1.3; sc.bottom = -1.3; sc.near = .5; sc.far = 9;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xdfe6ff, .22); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffe0cc, .5); scene.add(rim);

  /* sombra de contato no chão */
  const floorTex = (() => { const c = mk(256, 256), x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 4, 128, 128, 126); g.addColorStop(0, 'rgba(40,25,18,.55)'); g.addColorStop(.45, 'rgba(40,25,18,.22)'); g.addColorStop(1, 'rgba(40,25,18,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false, toneMapped: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = .002; scene.add(floor);

  /* ---------- materiais ---------- */
  const U = { uH: { value: 1.7 }, uFem: { value: 1 }, uHead: { value: V(0, 1.48, .04) }, uKeyW: { value: V(-1, 1, 1).normalize() },
    uEye: { value: V(.028, 1.486, .11) }, uMouth: { value: 1.41 }, uHairCol: { value: new THREE.Color(0x2a1a12) } };
  const skinMat = patch(new THREE.MeshPhysicalMaterial({ color: TONES[1], roughness: .56, sheen: .55, sheenRoughness: .5, sheenColor: new THREE.Color(0xffd5c2), specularIntensity: .55 }), {
    uniforms: U, fragDecl: 'uniform vec3 uEye; uniform float uMouth; uniform vec3 uHairCol;',
    frag: {
      '#include <color_fragment>': `#include <color_fragment>
        vec3 P=vLP;
        float nL=vn(P*8.)-.5, nM=vn(P*64.)-.5, nH=vn(P*300.)-.5;
        diffuseColor.rgb*=1.+.008*nL+.01*nM+.008*nH;
        /* rosto: sobrancelhas, pálpebras fechadas, lábios */
        vec3 ev=vec3(abs(P.x)-uEye.x,P.y-uEye.y,P.z-uEye.z);
        float fr=smoothstep(uEye.z-.07,uEye.z-.025,P.z)*step(uEye.y-.14,P.y)*step(P.y,uEye.y+.07);
        { float bx=ev.x-.011, t=clamp((bx+.026)/.06,0.,1.);
          float by=.0205+.0105*sin(t*3.1416)-.006*t*t; float th=mix(.0046,.0013,pow(t,1.2));
          float bm=(1.-smoothstep(th*.4,th,abs(ev.y-by)))*smoothstep(-.027,-.021,bx)*(1.-smoothstep(.019,.027,bx))*fr;
          bm*=.72+.28*vn(P*vec3(1100.,260.,1100.));
          diffuseColor.rgb=mix(diffuseColor.rgb,uHairCol*1.5+.012,bm*.82); }
        { float hw=.0185, ex=ev.x/hw; float lid=-.0016-.0044*(1.-ex*ex);
          float inE=(1.-smoothstep(.9,1.08,abs(ex)));
          float ll=(1.-smoothstep(.0003,.0012,abs(ev.y-lid)))*inE*fr;
          float up=smoothstep(.012,0.,ev.y-lid)*step(lid,ev.y)*inE*fr;
          diffuseColor.rgb*=1.-.085*up; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.045,.04),ll*.75); }
        { vec3 mv=vec3(P.x,P.y-uMouth,P.z); float lw=mix(.03,.0265,uFem); float nx=mv.x/lw;
          float lm=(1.-smoothstep(.82,1.,sqrt(nx*nx+pow((mv.y+.0008)/.0112,2.))))*smoothstep(uEye.z-.02,uEye.z+.012,P.z)*step(abs(P.y-uMouth),.02);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.95,.62,.6),lm*mix(.55,.8,uFem));
          float ml=(1.-smoothstep(.00025,.0009,abs(mv.y+.0004)))*(1.-smoothstep(.7,.95,abs(nx)))*step(uEye.z-.02,P.z);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.55,.38,.38),ml*.7); }
        /* couro cabeludo sob o cabelo */
        float hm=hairM(P); float sc=smoothstep(-.004,.003,hm)*step(uHead.y-.12,P.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,uHairCol*.9,sc);
        /* contato da roupa: sombra suave na pele junto à borda */
        float cd=cloth(P,vArm).x; diffuseColor.rgb*=1.-.42*exp(-max(-cd,0.)/.0065);`,
      '#include <roughnessmap_fragment>': '#include <roughnessmap_fragment>\nroughnessFactor=mix(.64,.46,smoothstep(.25,.75,vn(vLP*13.)))*(1.-.12*smoothstep(0.,1.,vn(vLP*3.)));',
      '#include <normal_fragment_maps>': `#include <normal_fragment_maps>
        { vec3 q=vLP*260.; float b0=vn(q); vec3 g=vec3(vn(q+vec3(1.3,0.,0.))-b0,vn(q+vec3(0.,1.3,0.))-b0,vn(q+vec3(0.,0.,1.3))-b0);
          vec3 gv=mat3(viewMatrix)*g; gv-=dot(gv,normal)*normal; normal=normalize(normal-.06*gv); }`,
      '#include <opaque_fragment>': `{ float ndl=dot(normal,normalize((viewMatrix*vec4(uKeyW,0.)).xyz));
          float band=smoothstep(-.4,.2,ndl)*(1.-smoothstep(.2,.8,ndl));
          outgoingLight+=band*diffuseColor.rgb*vec3(.6,.15,.09)*.3;
          float fr2=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
          outgoingLight+=fr2*vec3(.85,.42,.32)*.05; }
        #include <opaque_fragment>`
    }
  });
  skinMat.userData.key = 'skin';

  const clothMat = patch(new THREE.MeshPhysicalMaterial({ color: CLOTH, roughness: .82, sheen: 1, sheenRoughness: .55, sheenColor: new THREE.Color(0x6b5e57), side: THREE.FrontSide, alphaToCoverage: true }), {
    uniforms: U,
    frag: {
      '#include <color_fragment>': `#include <color_fragment>
        vec2 cf=cloth(vLP,vArm); float cd=cf.x;
        diffuseColor.a*=smoothstep(-.0006,.0006,cd); if(diffuseColor.a<.02) discard;
        float wv=vn(vLP*vec3(900.,900.,900.))*.5+vn(vLP*vec3(1900.,300.,1900.))*.5;
        diffuseColor.rgb*=.9+.2*wv;
        float eb=cf.y; float band=smoothstep(.0,.002,eb)*(1.-smoothstep(.015,.0165,eb));
        float rib=.5+.5*sin(eb*1500.);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*(1.18+.1*rib),band);
        diffuseColor.rgb*=.75+.25*smoothstep(0.,.004,cd);`,
      '#include <normal_fragment_maps>': `#include <normal_fragment_maps>
        { vec3 q=vLP*700.; float b0=vn(q); vec3 g=vec3(vn(q+vec3(1.3,0.,0.))-b0,vn(q+vec3(0.,1.3,0.))-b0,vn(q+vec3(0.,0.,1.3))-b0);
          vec3 gv=mat3(viewMatrix)*g; gv-=dot(gv,normal)*normal; normal=normalize(normal-.28*gv); }`
    }
  });
  clothMat.userData.key = 'cloth';

  const hairMat = patch(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .46, sheen: .35, sheenRoughness: .4, sheenColor: new THREE.Color(0x6b4a38), alphaToCoverage: true, specularIntensity: .5 }), {
    uniforms: U, fragDecl: 'uniform vec3 uHairCol;',
    frag: {
      '#include <color_fragment>': `#include <color_fragment>
        float a=smoothstep(.0,.007,vM+(vn(vLP*90.)-.5)*.007);
        diffuseColor.a*=a; if(diffuseColor.a<.03) discard;
        float phi=atan(vLP.x,vLP.z-uHead.z);
        float s1=vn(vec3(phi*150.,vLP.y*5.,0.)), s2=vn(vec3(phi*520.,vLP.y*9.,1.));
        float str=.78+.3*s1+.22*(s2-.5);
        float hl=smoothstep(.55,.95,vn(vec3(phi*7.,vLP.y*14.,3.)));
        diffuseColor.rgb=uHairCol*str*(1.+.55*hl);`
    }
  });
  hairMat.userData.key = 'hair';
  const bunMat = hairMat.clone(); bunMat.userData.key = 'bun';
  patch(bunMat, { uniforms: U, fragDecl: 'uniform vec3 uHairCol;', frag: { '#include <color_fragment>': `#include <color_fragment>
      float sw=atan(vLP.x,vLP.y-uHead.y-.05); float r=length(vec2(vLP.x,vLP.y-uHead.y-.05));
      float s1=vn(vec3(sw*60.+r*80.,r*30.,0.)), s2=vn(vec3(sw*220.+r*200.,r*60.,1.));
      float hl=smoothstep(.55,.95,vn(vec3(sw*5.,r*20.,3.)));
      diffuseColor.rgb=uHairCol*(.78+.3*s1+.22*(s2-.5))*(1.+.5*hl);` } });

  /* ---------- corpos ---------- */
  function buildBody(k) {
    const D = BODIES[k], fem = k === 'f', pb = poseBody(D), { P, I, n, armW, J, H } = pb;
    const gSkin = new THREE.BufferGeometry();
    gSkin.setAttribute('position', new THREE.BufferAttribute(P, 3)); gSkin.setIndex(new THREE.BufferAttribute(I, 1));
    gSkin.setAttribute('aArm', new THREE.BufferAttribute(armW, 1)); gSkin.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(n), 1));
    gSkin.computeVertexNormals(); gSkin.computeBoundingSphere();
    const N = gSkin.attributes.normal.array;
    const group = new THREE.Group();
    const skin = new THREE.Mesh(gSkin, skinMat); skin.castShadow = skin.receiveShadow = true; group.add(skin);

    /* olhos fechados: esferas de pele preenchem a órbita e viram pálpebras */
    [D.le, D.re].forEach(e => { const g = new THREE.SphereGeometry(e.r * 1.02, 32, 24); g.translate(e.c[0], e.c[1], e.c[2] - .001);
      g.setAttribute('aArm', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); g.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
      const m = new THREE.Mesh(g, skinMat); m.receiveShadow = true; group.add(m); });

    /* subconjunto de triângulos deslocado ao longo da normal */
    function shell(pred, off, mAttr) {
      const map = new Int32Array(n).fill(-1), pos = [], nor = [], arm = [], mm = [], idx = [];
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t], b = I[t + 1], c = I[t + 2]; if (!pred(a, b, c)) continue;
        for (const v of [a, b, c]) { if (map[v] < 0) { map[v] = pos.length / 3; const o = typeof off === 'function' ? off(v) : off;
          pos.push(P[v * 3] + N[v * 3] * o, P[v * 3 + 1] + N[v * 3 + 1] * o, P[v * 3 + 2] + N[v * 3 + 2] * o); nor.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); arm.push(armW[v]); mm.push(mAttr ? mAttr(v) : 0); } idx.push(map[v]); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('aArm', new THREE.Float32BufferAttribute(arm, 1)); g.setAttribute('aM', new THREE.Float32BufferAttribute(mm, 1)); g.setIndex(idx); return g;
    }
    /* roupa */
    const y0 = fem ? .40 : .39, y1 = fem ? .86 : .565;
    const cloth = new THREE.Mesh(shell((a, b, c) => { for (const v of [a, b, c]) { const hh = P[v * 3 + 1] / H; if (hh < y0 || hh > y1 || armW[v] > .35) return false; } return true; }, fem ? .0022 : v => .0022 + .011 * sstep(P[v * 3 + 1] / H, .5, .415)), clothMat);
    cloth.castShadow = cloth.receiveShadow = true; group.add(cloth);

    /* cabelo: casquete com contorno suave + volume na coroa; coque no feminino */
    const eyeY = D.le.c[1], hz = J['joint-head'][2];
    const mOf = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; mOf[i] = y > eyeY - .13 ? y - (eyeY + hairRel(Math.atan2(Math.abs(x), z - hz))) : -1; }
    const T = fem ? .0062 : .0028, crown = fem ? .0075 : .0035;
    const hairG = shell((a, b, c) => mOf[a] > -.006 && mOf[b] > -.006 && mOf[c] > -.006, v => { const m = mOf[v], y = P[v * 3 + 1]; return .0014 + T * sstep(m, -.002, .02) + crown * sstep(y, eyeY + .06, eyeY + .115) * sstep(m, .01, .05); }, v => mOf[v]);
    const hair = new THREE.Mesh(hairG, hairMat); hair.castShadow = true; group.add(hair);
    let bun = null;
    if (fem) { const g = new THREE.SphereGeometry(1, 40, 28); g.scale(.046, .04, .042); g.translate(0, eyeY + .07, hz - .108);
      g.setAttribute('aArm', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); g.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      bun = new THREE.Mesh(g, bunMat); bun.castShadow = true; group.add(bun); }

    const body = { k, fem, H, group, skin, cloth, hair, bun, P, I, armW, J, eye: D.le.c, hz };
    /* cada região é um sistema próprio: área de projeção + grade UV sobre a pele (src/tattoo/regions.js) */
    body.regions = buildRegions(body);
    body.regList = [...body.regions.braco, ...body.regions.coxa, ...body.regions.panturrilha, ...body.regions.peito, ...body.regions.costas];
    return body;
  }

  /* ---------- estado ---------- */
  const bodies = {}; let body = null, sex = 'f', toneIx = 1;
  const tattoos = []; let active = null, pending = false, curDesign = null, interacted = false, hover = false;
  const ray = new THREE.Raycaster();
  const covered = (h, b) => h.object === b.cloth && clothFieldJS(h.point, b.H, b.fem) > .0004;
  function pickSkin() {   /* primeiro ponto de pele visível (ignora o que está sob a roupa) */
    const hs = ray.intersectObjects([body.skin, body.cloth], false);
    for (const h of hs) { if (h.object === body.cloth) { if (covered(h, body)) return { covered: true, hit: h }; continue; } return { hit: h }; }
    return null;
  }

  /* ---------- tatuagem: um sistema de aplicação por região ----------
     Braço, costas, peito, coxa e panturrilha têm cada um a sua área, a sua grade UV e a sua capacidade (src/tattoo/regions.js).
     Aqui só há as regras comuns: a arte NUNCA é esticada nem girada à força, e um desenho só entra onde a proporção dele cabe. */
  const WHERE = { braco: 'no braço', costas: 'nas costas', peito: 'no peito', coxa: 'na coxa', panturrilha: 'na panturrilha' };
  const REG_NAME = { braco: 'braço', costas: 'costas', peito: 'peito', coxa: 'coxa', panturrilha: 'panturrilha' };
  const cm = m => Math.round(m * 100);
  const aspectOf = d => { makeInk(d); return d.aw / d.ah; };
  const artOf = d => { const ink = makeInk(d); return { aw: d.aw, ah: d.ah, pad: d.pad, cw: ink.width, ch: ink.height, wrap: d.wrap }; };
  const homeRegion = d => body.regions[d.home][0];

  /* maior tamanho que cabe na região mantendo a proporção da arte (S = lado maior, em metros) */
  function fitSize(r, d, at) {
    if (d.wrap) { const L = r.bot - r.top; return { S: L, w: L * .5, h: L }; }
    const asp = aspectOf(d), cap = r.cap(at);
    /* regiões "cover" (peito): a arte cobre a área inteira; só passa do limite o que a grade da pele corta (nunca é esticada) */
    const h = cap.cover ? Math.max(cap.H, cap.W / asp) * 1.01 : Math.min(cap.H, cap.W / asp) * .97, w = h * asp; return { S: Math.max(w, h), w, h, cap };
  }
  /* o desenho pode ir nesta região? (a proporção decide, não só o nome da região) */
  function compat(r, d) {
    if (d.regions && !d.regions.includes(r.key)) return { ok: false, msg: '“' + d.label + '” só se aplica ' + d.regions.map(k => WHERE[k]).join(' ou ') + '. Toque numa dessas áreas do corpo.' };
    const f = fitSize(r, d, r.anchor(d.face));
    if (!d.home) return f.S < .03 ? { ok: false, msg: 'A área de ' + REG_NAME[r.key] + ' é pequena demais para este desenho.' } : { ok: true, f };
    if (r.key === d.home) return { ok: true, f };
    const H = homeRegion(d), fh = fitSize(H, d, H.anchor(d.face)), q = f.S / fh.S;
    if (q < .6) return { ok: false, msg: 'Em ' + REG_NAME[r.key] + ' este desenho ficaria com só ' + cm(f.S) + ' cm (o ideal é ' + cm(fh.S) + ' cm) e perderia a proporção. Prefira ' + WHERE[d.home] + '.' };
    return { ok: true, f, note: q < .92 ? 'Cabe com ' + Math.round(q * 100) + '% do tamanho ideal em ' + REG_NAME[r.key] + '.' : null };
  }
  function regionAt(point) {
    const p = [point.x, point.y, point.z]; let best = null;
    for (const r of body.regList) { const loc = r.locate(p); if (!loc) continue; if (loc.inArea) return { r, loc }; best = best || { r, loc }; }
    return best;
  }
  /* ponto de partida da região: ela decide o centro e o tamanho; nada é herdado de outra região */
  function setDefaults(t, loc) {
    const d = t.design, r = t.region, anc = r.anchor(d.face); t.flip = false; t.rot = 0;
    if (d.wrap) { t.a = 0; t.b = anc.b; t.top = r.top; t.size = Math.floor((r.bot - r.top) * 100); return; }
    const c = d.fill || !loc ? anc : { a: loc.a, b: loc.b }, f = fitSize(r, d, c);
    t.a = c.a; t.b = c.b; t.size = clamp(Math.floor((d.fill ? f.S : Math.min(f.S, d.defCm ? d.defCm / 100 : .10)) * 100), 3, 60);
  }
  const maxSize = t => t.design.wrap ? 70 : clamp(Math.floor(fitSize(t.region, t.design, t).S * 100), 3, 60);
  function plOf(t) {
    const d = t.design, S = t.size / 100, asp = aspectOf(d), fl = t.flip ? -1 : 1;
    if (d.wrap) return { wrap: true, a: wrapPi(degToRad(t.rot)), b: t.b, top: t.top, len: S, flip: fl, norm: false, rot: 0, w: S * .5, h: S };
    return { wrap: false, a: t.a, b: t.b, w: asp >= 1 ? S : S * asp, h: asp >= 1 ? S / asp : S, rot: degToRad(t.rot), flip: fl, norm: true };
  }
  function ensureObj(t) {
    if (t.patch && t.patchRegion === t.region && t.texDesign === t.design) return;
    disposeObj(t);
    const tex = new THREE.CanvasTexture(makeInk(t.design)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.MeshBasicMaterial({ map: tex, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, toneMapped: false, side: THREE.DoubleSide });
    t.tex = tex; t.patch = makePatch(t.region, mat, t.region.key === 'braco' ? null : hideUnderCloth); mat.dispose(); t.patch.parts.forEach(p => { p.mesh.userData.t = t; }); body.group.add(t.patch.group); t.texDesign = t.design; t.patchRegion = t.region;
  }
  /* a arte não aparece por cima do tecido: onde há roupa (top, calção, short), o fragmento é descartado. Braços ficam de fora. */
  function hideUnderCloth(m) {
    patch(m, { uniforms: U, vertDecl: 'attribute float aEdge; varying float vEdge;', vert: '\nvEdge=aEdge;', fragDecl: 'varying float vEdge;',
      frag: { '#include <color_fragment>': '#include <color_fragment>\n diffuseColor.rgb = mix(vec3(1.), diffuseColor.rgb, vEdge);\n if(cloth(vLP,0.).x>.0006) discard;' } });
    m.userData.key = 'tattoo-cloth';
  }
  function disposeObj(t) { if (t.patch) { body.group.remove(t.patch.group); t.patch.dispose(); t.patch = null; } if (t.tex) { t.tex.dispose(); t.tex = null; } t.texDesign = t.patchRegion = null; }
  function applyT(t) {
    const d = t.design, r = t.region, pl = plOf(t);
    t.size = Math.min(t.size, maxSize(t)); const pl2 = plOf(t); Object.assign(pl, pl2);
    if (!d.wrap) { const c = Math.cos(pl.rot), s = Math.sin(pl.rot), we = Math.abs(pl.w * c) + Math.abs(pl.h * s), he = Math.abs(pl.w * s) + Math.abs(pl.h * c), cc = r.clampCenter(t.a, t.b, we, he); t.a = pl.a = cc.a; t.b = pl.b = cc.b; t.ext = { w: we, h: he }; }
    else { t.top = clamp(t.top, r.top - .12, r.bot - .1); pl.top = t.top; t.ext = { w: pl.len * .45, h: pl.len }; }
    ensureObj(t); t.pl = pl; t.patch.update(pl, artOf(d)); t.label = r.label;
  }
  function clothNote(t) {   /* peça de roupa do modelo cobrindo parte da arte */
    if (!body.fem || (t.region.key !== 'peito' && t.region.key !== 'costas') || !t.ext) return null;
    const y0 = t.b - t.ext.h / 2, y1 = t.b + t.ext.h / 2; return y0 < .742 * body.H && y1 > .684 * body.H ? 'Parte do desenho fica sob o top do modelo.' : null;
  }
  /* aplica o desenho atual na região (toque, ponto-guia ou troca de desenho) */
  function place(r, loc, hitOnly) {
    const d = curDesign; if (!d || !r) return null;
    const c = compat(r, d); if (!c.ok) { toast(c.msg); return null; }
    let t = active && !pending ? active : null;
    if (t) { if (t.region !== r || t.design !== d) disposeObj(t); } else { t = { flip: false }; tattoos.push(t); active = t; pending = false; }
    t.design = d; t.region = r; setDefaults(t, loc); applyT(t); interacted = true; setAuto(false); sync(); t.note = c.note || clothNote(t); return t;
  }
  function fit(t) { if (!t) return false; setDefaults(t, null); applyT(t); return true; }

  /* troca de corpo: cada tatuagem volta ao mesmo ponto anatômico, recalculado pela região do novo corpo */
  function remap() {
    [...tattoos].forEach(t => { const o = t.region, r2 = body.regList.find(r => r.key === o.key && r.side === o.side);
      if (!r2) { tattoos.splice(tattoos.indexOf(t), 1); if (active === t) active = null; return; }
      const fb = (t.b - o.lo) / (o.hi - o.lo), a0 = t.a, d = t.design; t.region = r2;
      if (d.fill || d.wrap) setDefaults(t, null); else { t.b = r2.lo + fb * (r2.hi - r2.lo); t.a = o.kind === 'torso' ? a0 * (r2.Wmed / o.Wmed) : a0; }
      applyT(t); });
    syncHots();
  }
  /* algumas artes têm uma versão para cada corpo (as costas femininas e masculinas têm proporções diferentes) */
  function useBodyArt(k) { designs.forEach(d => { if (d.byBody && d.src !== d.byBody[k]) { d.src = d.byBody[k]; d.ink = null; } }); }
  function setBody(k) {
    sex = k; useBodyArt(k); if (body) { tattoos.forEach(disposeObj); scene.remove(body.group); }
    body = bodies[k] || (bodies[k] = buildBody(k)); scene.add(body.group);
    U.uH.value = body.H; U.uFem.value = k === 'f' ? 1 : 0; U.uEye.value.set(...body.eye); U.uHead.value.set(0, body.eye[1], body.hz);
    U.uMouth.value = body.eye[1] - .069; U.uHairCol.value.set(k === 'f' ? 0x33201a : 0x2b1c14);
    if (tattoos.length) remap();
    floor.scale.setScalar(k === 'f' ? .9 : 1);
    fitCamera(true); buildHots(); sync();
  }
  function setTone(i) { toneIx = i; skinMat.color.set(TONES[i]); [...el('simTones').children].forEach((b, j) => b.classList.toggle('is-on', j === i)); }

  /* ---------- câmera ---------- */
  let tween = null, homeD = 3;
  const mobile = () => wrap.clientWidth < 720;
  function fitCamera(snap) {
    const w = wrap.clientWidth, h = wrap.clientHeight, tf = Math.tan(degToRad(camera.fov / 2)), top = 52, bot = mobile() ? 96 : 100;
    const zone = Math.max(h - top - bot, h * .5), H = body.H;
    const dV = (H * 1.0) * (h / zone) / (2 * tf), dH = 1.05 / (2 * tf * (w / h));
    homeD = Math.max(dV, dH); const wpp = 2 * tf * homeD / h, shift = (top - bot) / 2;   /* o corpo ocupa a faixa entre os controles */
    HOME.t.set(0, H * .5 + shift * wpp, 0); HOME.p.set(0, HOME.t.y + .06, homeD);
    BACK.t.copy(HOME.t); BACK.p.set(0, HOME.t.y + .06, -homeD);
    if (snap && !interacted) { controls.target.copy(HOME.t); camera.position.copy(HOME.p); }
    controls.maxDistance = homeD * 1.25; sc.far = homeD + 6;
  }
  const HOME = { t: V(), p: V() }, BACK = { t: V(), p: V() };
  function fly(t, p, ms = 900) {
    const a = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), b = new THREE.Spherical().setFromVector3(p.clone().sub(t));
    let dth = b.theta - a.theta; while (dth > Math.PI) dth -= 2 * Math.PI; while (dth < -Math.PI) dth += 2 * Math.PI; if (Math.abs(Math.abs(dth) - Math.PI) < 1e-3) dth = Math.PI;
    tween = { t0: performance.now(), ms, a, b, dth, t0v: controls.target.clone(), t1: t.clone() };
  }
  function focusPoint(P, dir, d) { fly(P, P.clone().addScaledVector(dir, d)); }
  function zoomBy(k) { const off = camera.position.clone().sub(controls.target); fly(controls.target.clone(), controls.target.clone().add(off.setLength(clamp(off.length() * k, .34, homeD * 1.2))), 420); setAuto(false); }
  function flipView() { const az = controls.getAzimuthalAngle(), front = Math.abs(az) < Math.PI / 2; setAuto(false); const T = front ? BACK : HOME; fly(T.t, T.p); }
  function setAuto(on) { if (!on) interacted = true; }


  /* ---------- pontos-guia sobre o corpo ---------- */
  const hotBox = el('simHots'); let hots = [];
  function buildHots() {
    hotBox.innerHTML = ''; hots = [];
    body.regList.forEach(r => { const f = r.frame(...Object.values(r.anchor(null))); if (!f) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hot'; b.innerHTML = '<span>' + r.label + '</span>'; b.setAttribute('aria-label', 'Aplicar em ' + r.label);
      b.onclick = () => { const t = place(r, null); if (t) announce(t); };
      hotBox.appendChild(b); hots.push({ b, p: V(...f.p), n: V(...f.n) }); });
  }
  const vp = V(), vn2 = V(), cam2 = V();
  function syncHots() {
    const show = !tattoos.length || pending; hotBox.classList.toggle('on', show);
    if (!show) return;
    const w = wrap.clientWidth, h = wrap.clientHeight; camera.getWorldPosition(cam2);
    hots.forEach(o => { vp.copy(o.p).project(camera); vn2.copy(cam2).sub(o.p).normalize(); const f = o.n.dot(vn2);
      const vis = f > .25 && Math.abs(vp.x) < 1.05; o.b.style.transform = `translate(${((vp.x + 1) / 2 * w).toFixed(1)}px,${((1 - vp.y) / 2 * h).toFixed(1)}px)`; o.b.style.opacity = vis ? clamp((f - .25) * 2.2, 0, 1).toFixed(2) : 0; o.b.style.pointerEvents = vis && f > .45 ? 'auto' : 'none'; });
  }

  /* ---------- interface ---------- */
  let tt = 0; function toast(m) { const t = el('simToast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 4200); }
  /* avisa onde caiu; a câmera nunca se mexe sozinha */
  const facing = t => { const f = t.region.frame(t.a, t.b); camera.getWorldPosition(cam2); return V(...f.n).dot(cam2.clone().sub(V(...f.p)).normalize()); };
  function announce(t) { const base = facing(t) < .2 ? t.label + ': gire o modelo para ver a tatuagem.' : 'Aplicada em ' + t.label + '.'; toast(t.note ? base + ' ' + t.note : base); }
  const tools = el('simTools');
  function sync() {
    const has = !!(active && !pending);
    tools.classList.toggle('on', has);
    el('simSize').disabled = el('simRot').disabled = el('simFit').disabled = !has;
    if (has) { const t = active, mx = maxSize(t), pl = t.pl;
      el('simSize').max = Math.max(mx, 4); el('simSize').value = t.size; el('simSizeV').textContent = Math.round(t.size) + ' cm';
      const rd = Math.round(wrapPi(degToRad(t.rot)) * 180 / Math.PI); el('simRot').value = clamp(rd, -180, 180); el('simRotV').textContent = rd + '°';
      el('simWhere').textContent = t.label + (pl && !t.design.wrap ? ' · ' + cm(pl.w) + '×' + cm(pl.h) + ' cm' : t.design.wrap ? ' · ' + t.size + ' cm' : '') + (t.size >= mx && !t.design.wrap ? ' · limite da área' : '');
      el('simFit').hidden = false; }
    el('simGuide').classList.toggle('off', !!tattoos.length && !pending);
    el('simClear').hidden = !tattoos.length;
    el('simCount').textContent = tattoos.length > 1 ? tattoos.length + ' tatuagens' : '';
    [...el('simSex').children].forEach(b => b.classList.toggle('is-on', b.dataset.sex === sex));
    el('simGuide').firstElementChild.textContent = pending ? 'Toque no corpo para a nova tatuagem' : 'Toque no corpo para aplicar a tatuagem';
    syncHots();
  }
  function renderDesigns() {
    const box = el('simDesigns'); box.innerHTML = '';
    designs.forEach(d => { const b = document.createElement('button'); b.type = 'button'; b.className = 'dz' + (d === curDesign ? ' is-on' : ''); b.title = d.label + (d.regions ? ' — ' + d.regions.map(k => REG_NAME[k]).join(' / ') : ''); b.setAttribute('aria-label', b.title);
      if (d.regions) b.dataset.r = REG_NAME[d.home];
      const ink = makeInk(d), c = mk(96, 96), x = c.getContext('2d'), k = Math.min(80 / ink.width, 80 / ink.height); x.drawImage(ink, (96 - ink.width * k) / 2, (96 - ink.height * k) / 2, ink.width * k, ink.height * k); b.appendChild(c);
      b.onclick = () => { curDesign = d;
        if (active && !pending) { const c = compat(active.region, d); if (!c.ok) toast(c.msg); else { active.design = d; setDefaults(active, null); applyT(active); sync(); if (c.note) toast(c.note); } }
        renderDesigns(); }; box.appendChild(b); });
    const u = document.createElement('label'); u.className = 'dz dz--up'; u.title = 'Enviar um desenho'; u.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Meu desenho</span><input type="file" accept="image/*" id="simUpload" aria-label="Enviar um desenho">'; box.appendChild(u);
    u.querySelector('input').onchange = upload;
  }
  function upload(e) {
    const f = e.target.files[0]; if (!f) return;
    if (!/^image\//.test(f.type) || f.size > 8e6) { toast('Envie uma imagem de até 8 MB.'); return; }
    const im = new Image(), u = URL.createObjectURL(f);
    im.onload = () => { const c = mk(Math.min(64, im.width), Math.min(64, im.height)), x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height); const a = x.getImageData(0, 0, c.width, c.height).data; let alpha = false; for (let i = 3; i < a.length; i += 4) if (a[i] < 250) { alpha = true; break; }
      const d = { label: f.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Meu desenho', src: im, mode: alpha ? 'color' : 'lum' }; designs.push(d); curDesign = d; makeInk(d); URL.revokeObjectURL(u); renderDesigns();
      if (active && !pending) { const c = compat(active.region, d); if (c.ok) { active.design = d; setDefaults(active, null); applyT(active); sync(); } else toast(c.msg); } toast('Desenho carregado: a proporção original é mantida.'); };
    im.onerror = () => toast('Não consegui abrir essa imagem.'); im.src = u; e.target.value = '';
  }
  const adj = fn => { if (active && !pending) { fn(active); applyT(active); sync(); } };
  el('simSize').oninput = e => { if (active) { active.size = +e.target.value; applyT(active); sync(); } };
  el('simRot').oninput = e => { if (active) { active.rot = +e.target.value; applyT(active); sync(); } };
  el('simFit').onclick = () => { if (!active || pending) return; fit(active); sync(); toast('Enquadrada em ' + active.label + ' (' + (active.design.wrap ? 'braço inteiro' : cm(active.pl.w) + '×' + cm(active.pl.h) + ' cm') + ').'); };
  el('simFlip').onclick = () => adj(t => t.flip = !t.flip);
  el('simFocus').onclick = () => { if (active) { const f = active.region.frame(active.a, active.b); focusPoint(V(...f.p), V(...f.n), clamp((active.pl ? Math.max(active.pl.w, active.pl.h) : .1) * 2.4 + .3, .45, 1.4)); } setAuto(false); };
  el('simDel').onclick = () => { if (!active) return; disposeObj(active); tattoos.splice(tattoos.indexOf(active), 1); active = null; pending = false; sync(); };
  el('simNew').onclick = () => { pending = true; active = null; sync(); toast('Toque no corpo para a nova tatuagem.'); };
  el('simClear').onclick = () => { tattoos.splice(0).forEach(disposeObj); active = null; pending = false; sync(); };
  el('simIn').onclick = () => zoomBy(.72); el('simOut').onclick = () => zoomBy(1.38); el('simTurn').onclick = flipView;
  [...el('simSex').children].forEach(b => b.onclick = () => { if (b.dataset.sex !== sex) setBody(b.dataset.sex); });
  const tn = el('simTones'); TONES.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--c', c); b.title = TONE_NAMES[i]; b.setAttribute('aria-label', 'Tom de pele: ' + TONE_NAMES[i]); b.onclick = () => setTone(i); tn.appendChild(b); });
  el('simShot').onclick = () => { renderer.render(scene, camera); const w = canvas.width, h = canvas.height, c = mk(w, h), x = c.getContext('2d');
    const g = x.createRadialGradient(w * .5, h * .3, 0, w * .5, h * .3, Math.hypot(w, h) * .62); g.addColorStop(0, '#f3ebe1'); g.addColorStop(.55, '#ded1c2'); g.addColorStop(1, '#c5b5a3'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.drawImage(canvas, 0, 0); x.fillStyle = 'rgba(60,40,32,.55)'; x.font = `${Math.round(h * .018)}px system-ui,sans-serif`; x.textAlign = 'center'; x.fillText('Kemlin Leticia Tattoo — prévia da simulação', w / 2, h - h * .022);
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'simulacao-kemlin-leticia.png'; a.click(); };
  canvas.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomBy(e.deltaY > 0 ? 1.12 : .89); } }, { passive: false });
  wrap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hover = true; } }); wrap.addEventListener('pointerleave', () => { hover = false; });


  /* ---------- toque / arrasto ---------- */
  let down = null, drag = null, dq = false, grab = null;
  const ndc = e => { const r = canvas.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  const hitTattoo = e => { ray.setFromCamera(ndc(e), camera); const hs = ray.intersectObjects(tattoos.flatMap(t => t.patch ? t.patch.parts.map(p => p.mesh) : []), false);
    for (const h of hs) { const uv = h.uv; if (uv && uv.x > 0 && uv.x < 1 && uv.y > 0 && uv.y < 1) return h; } return null; };
  const skinLoc = (t) => { const sk = pickSkin(); if (!sk || sk.covered) return null; return t.region.locate([sk.hit.point.x, sk.hit.point.y, sk.hit.point.z]); };
  canvas.addEventListener('pointerdown', e => {
    down = [e.clientX, e.clientY]; interacted = true; setAuto(false); tween = null;
    const h = hitTattoo(e);
    if (h) { drag = h.object.userData.t; active = drag; pending = false; const l = skinLoc(drag);
      grab = l ? { a: l.a, b: l.b, ta: drag.a, tb: drag.b, rot: drag.rot, top: drag.top } : null;   /* mantém o ponto onde pegou */
      controls.enabled = false; canvas.setPointerCapture(e.pointerId); sync(); }
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag || dq) return; dq = true;
    requestAnimationFrame(() => { dq = false; if (!drag) return; ray.setFromCamera(ndc(e), camera);
      const l = grab && skinLoc(drag); if (!l) return;      /* só arrasta dentro da própria região */
      if (drag.design.wrap) { drag.rot = Math.round(wrapPi(degToRad(grab.rot) + wrapPi(l.a - grab.a)) * 180 / Math.PI); drag.top = grab.top + (-(l.b) - (-grab.b)); }
      else { drag.a = grab.ta + (drag.region.kind === 'torso' ? l.a - grab.a : wrapPi(l.a - grab.a)); drag.b = grab.tb + (l.b - grab.b); }
      applyT(drag); sync(); });
  });
  const endDrag = () => { if (drag) { drag = null; controls.enabled = true; return true; } return false; };
  canvas.addEventListener('pointerup', e => {
    if (endDrag()) return;
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    ray.setFromCamera(ndc(e), camera);
    const r = pickSkin();
    if (!r) { if (active) { active = null; sync(); } return; }          /* toque no fundo: solta a seleção */
    if (r.covered) { toast('Esse trecho está coberto pela roupa.'); return; }
    if (!curDesign) return;
    const g = regionAt(r.hit.point);
    if (!g) { toast('Aqui não há área de aplicação. Toque no braço, peito, costas, coxa ou panturrilha.'); return; }
    if (!g.loc.inArea) { toast('Fora da área de projeção de ' + g.r.label.toLowerCase() + '. Toque mais ao centro da região.'); return; }
    const t = place(g.r, g.loc); if (t) announce(t);
  });
  canvas.addEventListener('pointercancel', endDrag);

  /* ---------- laço ---------- */
  let vis = false, raf = 0;
  function size() { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (body) fitCamera(true); }
  new ResizeObserver(size).observe(wrap);
  const kOff = V(), kd = V(), sph = new THREE.Spherical();
  function loop(now) {
    raf = vis ? requestAnimationFrame(loop) : 0;
    if (tween) { let k = Math.min(1, (now - tween.t0) / tween.ms); k = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; const T = tween;
      controls.target.lerpVectors(T.t0v, T.t1, k); sph.set(T.a.radius + (T.b.radius - T.a.radius) * k, T.a.phi + (T.b.phi - T.a.phi) * k, T.a.theta + T.dth * k);
      camera.position.setFromSpherical(sph).add(controls.target); if (now - T.t0 >= T.ms) tween = null; }
    controls.autoRotate = !interacted && !hover && !tattoos.length; controls.autoRotateSpeed = .9;
    controls.update();
    const az = controls.getAzimuthalAngle(); scene.environmentRotation.y = az;
    kOff.set(-1.5, 1.7, 1.25).applyQuaternion(camera.quaternion); key.position.copy(controls.target).add(kOff); key.target.position.copy(controls.target); key.target.updateMatrixWorld();
    kd.copy(key.position).sub(controls.target).normalize(); U.uKeyW.value.copy(kd);
    fill.position.copy(controls.target).add(V(2.2, .6, 1.4).applyQuaternion(camera.quaternion)); rim.position.copy(controls.target).add(V(1.6, 1.8, -2.8).applyQuaternion(camera.quaternion));
    syncHots(); renderer.render(scene, camera);
  }
  new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis && !raf) raf = requestAnimationFrame(loop); }, { rootMargin: '120px' }).observe(wrap);

  /* ---------- partida ---------- */
  /* peças de referência: cada uma nasce de uma região e só entra onde a proporção dela cabe */
  const REF = [
    { label: 'Fechamento de braço', url: sleeveUrl, mode: 'shade', wrap: sleeveInfo, maxRes: 1400, home: 'braco', regions: ['braco'], fill: true, face: 'frente' },
    { label: 'Leão geométrico', url: leaoUrl, urlM: leaoMUrl, mode: 'gray', maxRes: 1000, home: 'costas', regions: ['costas'], fill: true },
    { label: 'Lótus de peito', url: lotusUrl, urlM: lotusMUrl, mode: 'gray', maxRes: 1000, home: 'peito', regions: ['peito'], fill: true },
    { label: 'Mandala de perna', url: mandalaUrl, mode: 'gray', maxRes: 1000, home: 'panturrilha', regions: ['panturrilha', 'coxa', 'braco'], fill: true, face: 'frente' },
    { label: 'Dália de coxa', url: daliaUrl, mode: 'gray', maxRes: 1000, home: 'coxa', regions: ['coxa', 'braco', 'panturrilha'], fill: true, face: 'fora' },
  ];
  const loadImg = url => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.src = url; });
  Promise.all([loadImg(logoUrl), ...REF.map(r => loadImg(r.url)), ...REF.map(r => r.urlM ? loadImg(r.urlM) : null)]).then(([logo, ...ims]) => {
    const ims0 = ims.slice(0, REF.length), imsM = ims.slice(REF.length);
    designs.unshift({ label: 'Logo Kemlin', src: logo, mode: 'lum' });
    designs.splice(1, 0, ...REF.map((r, i) => { const { url, urlM, ...d } = r; return urlM ? { ...d, src: ims0[i], byBody: { f: ims0[i], m: imsM[i] } } : { ...d, src: ims0[i] }; }));
    useBodyArt(sex);
    if (!curDesign || curDesign.src instanceof HTMLCanvasElement) curDesign = designs[0]; renderDesigns(); sync();
  });
  curDesign = designs[0]; renderDesigns(); setTone(1); setBody('f'); size(); sync();
  window.__sim = { regions: () => body.regList, get body() { return body; }, get tattoos() { return tattoos; }, get designs() { return designs; }, set design(d) { curDesign = d; }, get design() { return curDesign; },
    place, fit, applyT, compat, fitSize, regionAt, setBody, setTone, controls, camera, scene, renderer, wrap, flipView, zoomBy, maxSize, get active() { return active; },
    apply(id, label, o = {}) { const r = body.regList.find(x => x.id === id), d = designs.find(x => x.label === label); curDesign = d; tattoos.splice(0).forEach(disposeObj); active = null; pending = false;
      const t = place(r, o.loc || null); if (t && o) { if (o.size) t.size = o.size; if (o.rot != null) t.rot = o.rot; if (o.flip) t.flip = true; if (o.a != null) t.a = o.a; if (o.b != null) t.b = o.b; applyT(t); sync(); } return t && { label: t.label, size: t.size, a: t.a, b: t.b, ext: t.ext, note: t.note, tris: t.patch.parts.reduce((s, p) => s + p.geo.drawRange.count / 3, 0) }; } };
}
init();
