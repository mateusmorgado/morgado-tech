// morgado.tech/login: a huge 3D Alex (the character from the hero loader) guards the admin door.
// His head, eyes and upper body follow the pointer; his shirt carries the m. logo in the site colours, the night sky glows.
// Google sign-in happens in login.html; this module exposes window.alexStage for the page script
// (scan / approve / reject / say). Three.js r170, self-hosted in assets/vendor/three.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('stage');
const isDark = () => root.dataset.theme === 'dark';

let R;
try {
  R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { root.classList.add('no-webgl'); throw e; }
R.setPixelRatio(Math.min(devicePixelRatio, 1.75));
R.toneMapping = THREE.ACESFilmicToneMapping;
R.toneMappingExposure = 1.05;
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;

const S = new THREE.Scene();
S.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), .04).texture;
const cam = new THREE.PerspectiveCamera(30, 1, .1, 200);

// ---------- palette (day / night) ----------
const PAL = {
  light: { top: 0xF7E3D3, bot: 0xF4F4F1, corner: 0xF2B48A, grain: .05, stars: 0, hemi: [0xffffff, 0xE9D6C8, .9], key: 2.4, rim: 1.0, bloom: .12, thr: 1.0, disc: 0xFFFFFF, exposure: .92 },
  dark: { top: 0x0C1733, bot: 0x070B16, corner: 0x5A3A26, grain: .07, stars: 1, hemi: [0x9FB4FF, 0x1A1410, .5], key: 1.6, rim: 1.4, bloom: .25, thr: 1.0, disc: 0x141B2E, exposure: .95 },
};
const C = k => new THREE.Color(k);

// ---------- background: gradient + coffee corner + grain, drawn behind everything ----------
const bgMat = new THREE.ShaderMaterial({
  depthWrite: false, depthTest: false,
  uniforms: { uTop: { value: C(0) }, uBot: { value: C(0) }, uCorner: { value: C(0) }, uGrain: { value: .05 }, uTime: { value: 0 }, uAspect: { value: 1 }, uMouse: { value: new THREE.Vector2() } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, .9999, 1.); }`,
  fragmentShader: `varying vec2 vUv; uniform vec3 uTop, uBot, uCorner; uniform float uGrain, uTime, uAspect; uniform vec2 uMouse;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = mix(uBot, uTop, smoothstep(0., 1., vUv.y));
      vec2 p = vec2((vUv.x - 1.) * uAspect, vUv.y - 1.) + uMouse * .04;
      c = mix(c, uCorner, smoothstep(1.25, .0, length(p)) * .85);
      vec2 q = vec2(vUv.x * uAspect, vUv.y) - vec2(.12 * uAspect, .05);
      c += uCorner * .25 * smoothstep(.7, .0, length(q));
      c += (h(vUv * 900. + fract(uTime) * 37.) - .5) * uGrain;
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
});
const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
bg.frustumCulled = false; bg.renderOrder = -10; S.add(bg);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(0xffffff, 0xddccbb, 1); S.add(hemi);
const key = new THREE.DirectionalLight(0xFFF1E4, 2.4);
key.position.set(-3, 6, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = key.shadow.camera.bottom = -3; key.shadow.camera.right = key.shadow.camera.top = 3;
key.shadow.radius = 6; key.shadow.normalBias = .02; S.add(key);
const rimA = new THREE.PointLight(0xF2B48A, 6, 12, 1.6); rimA.position.set(-2.4, 2.4, -1.6); S.add(rimA);
const rimB = new THREE.PointLight(0x7FA6FF, 5, 12, 1.6); rimB.position.set(2.6, 1.8, -1.2); S.add(rimB);

// ---------- stage: glossy disc, glowing ring ----------
const stage = new THREE.Group(); S.add(stage);
const discMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .25, metalness: .1, clearcoat: 1, clearcoatRoughness: .15 });
const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, .12, 96), discMat);
disc.position.y = -.06; disc.receiveShadow = true; stage.add(disc);
const ringMat = new THREE.MeshBasicMaterial({ color: C(0xF2B48A).multiplyScalar(3.2), toneMapped: false });
const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, .018, 16, 160), ringMat);
ring.rotation.x = Math.PI / 2; ring.position.y = .005; stage.add(ring);
// scanner: a rising glowing ring used while Google answers
const scanMat = new THREE.MeshBasicMaterial({ color: C(0x9FE8FF).multiplyScalar(3), toneMapped: false, transparent: true, opacity: 0 });
const scan = new THREE.Mesh(new THREE.TorusGeometry(.78, .012, 12, 120), scanMat);
scan.rotation.x = Math.PI / 2; stage.add(scan);
const beamMat = new THREE.MeshBasicMaterial({ color: 0x9FE8FF, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
const beam = new THREE.Mesh(new THREE.CylinderGeometry(.78, .78, 2.3, 64, 1, true), beamMat);
beam.position.y = 1.15; stage.add(beam);

// ---------- stars + the binary suns of the hero ----------
const starGeo = new THREE.BufferGeometry(); {
  const n = 2600, p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = 40 + Math.random() * 50, t = Math.random() * Math.PI * 2, u = Math.random() * .9 + .05;
    p.set([Math.cos(t) * r * Math.sin(u * Math.PI), Math.cos(u * Math.PI) * r * .7 + 8, -Math.abs(Math.sin(t) * r * Math.sin(u * Math.PI)) - 10], i * 3);
    s[i] = Math.random();
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); starGeo.setAttribute('seed', new THREE.BufferAttribute(s, 1));
}
const starMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uOn: { value: 1 }, uPx: { value: R.getPixelRatio() } },
  vertexShader: `attribute float seed; uniform float uTime, uPx; varying float vA;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
      vA = .35 + .65 * (.5 + .5 * sin(uTime * (.6 + seed * 2.2) + seed * 40.));
      gl_PointSize = (1. + seed * seed * 2.6) * uPx; }`,
  fragmentShader: `uniform float uOn; varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .96, .92), smoothstep(.5, .0, d) * vA * uOn); }`,
});
const stars = new THREE.Points(starGeo, starMat); S.add(stars);
const sunMat = (c, k) => new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(k), toneMapped: false });
const sunBig = new THREE.Mesh(new THREE.SphereGeometry(2.2, 48, 24), sunMat(0x8A5A3A, 1.6)); sunBig.position.set(12, 9.5, -34); S.add(sunBig);
const sunSmall = new THREE.Mesh(new THREE.SphereGeometry(.9, 32, 16), sunMat(0xF2B48A, 2.4)); sunSmall.position.set(-8.5, 1.4, -16); S.add(sunSmall);

// floating dust that drifts toward the pointer
const dustGeo = new THREE.BufferGeometry(); {
  const n = 260, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(Math.random() - .5) * 7, Math.random() * 3.4, (Math.random() - .5) * 4 - .5], i * 3);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
}
const dustMat = new THREE.PointsMaterial({ size: .025, color: 0xF8DCC8, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending });
const dust = new THREE.Points(dustGeo, dustMat); S.add(dust);

// ---------- confetti: tiny m. dots + peach/white pieces on success ----------
const confetti = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, .05, .012), new THREE.MeshStandardMaterial({ roughness: .4, metalness: .3 }), 220);
confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage); confetti.visible = false; S.add(confetti);
const conf = []; {
  const cols = [0xF2B48A, 0xF4F7FF, 0xF8DCC8, 0x7FA6FF, 0x1E3A8A];
  for (let i = 0; i < 220; i++) { conf.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }); confetti.setColorAt(i, C(cols[i % cols.length])); }
}
function burst() {
  confetti.visible = true;
  conf.forEach(c => {
    c.p.set((Math.random() - .5) * .3, 2.2, (Math.random() - .5) * .3);
    const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 2.5;
    c.v.set(Math.cos(a) * s * .6, 2.5 + Math.random() * 3, Math.sin(a) * s * .6);
    c.w.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
  });
}

// ---------- the shirt print: the m. logo in the site colours (white-beige stroke, salmon dot) ----------
function shirtLogoTexture() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 608;   // logo box x 3..40, y 9.5..31.5
  const x = cv.getContext('2d'); x.scale(1024 / 37, 608 / 22); x.translate(-3, -9.5);
  const g = x.createLinearGradient(5, 0, 27, 0); g.addColorStop(0, '#F4F1EA'); g.addColorStop(1, '#F8DCC8');
  x.strokeStyle = g; x.lineWidth = 4.2; x.lineCap = x.lineJoin = 'round';
  x.stroke(new Path2D('M5.5 28V17a5.25 5.25 0 0 1 10.5 0v11M16 17a5.25 5.25 0 0 1 10.5 0v11'));
  x.fillStyle = '#F2B48A'; x.beginPath(); x.arc(34.2, 26.9, 3.2, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- Alex ----------
const alex = new THREE.Group(); stage.add(alex);
const rig = {};
let ready = false;
new GLTFLoader().load('/assets/login/alex.glb?v=2', g => {
  const m = g.scene;
  m.traverse(o => {
    if (o.name) rig[o.name] = o;
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) o.material.envMapIntensity = .35; }
  });
  if (rig.badge) rig.badge.visible = false;            // the yellow check badge is not Mateus's brand
  // brand colours: shirt in the site ink, collar trim in the salmon accent
  const tint = (o, hex) => o && o.traverse(n => { if (n.isMesh) { n.material = n.material.clone(); n.material.color.set(hex); } });
  tint(rig.shirt, 0x14151A); tint(rig.sleeveL, 0x14151A); tint(rig.sleeveR, 0x14151A); tint(rig.collar, 0xF2B48A);
  for (const k of ['shirt', 'sleeveL', 'sleeveR']) rig[k] && rig[k].traverse(n => { if (n.isMesh && n.material.sheen) n.material.sheen = .35; });
  m.scale.setScalar(.8);                                // this Alex is taller than the old one; keep him framed like before
  // the m. logo printed on the chest where the badge was (viewer's right, like the memoji shirt)
  const print = new THREE.Mesh(new THREE.PlaneGeometry(.25, .25 * 22 / 37), new THREE.MeshStandardMaterial({ map: shirtLogoTexture(), color: 0xE6E1D8, transparent: true, roughness: .85, polygonOffset: true, polygonOffsetFactor: -2 }));
  print.position.set(.2, .8, .2915);
  (rig.upper || m).add(print);
  alex.add(m);
  // eyes: remember rest positions so they can look around inside the face
  for (const k of ['eyeL', 'eyeR', 'browL', 'browR']) if (rig[k]) rig[k].userData.rest = rig[k].position.clone();
  ready = true;
  root.classList.add('alex-ready');
}, undefined, () => root.classList.add('no-webgl'));

// ---------- composer ----------
const composer = new EffectComposer(R);
composer.addPass(new RenderPass(S, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .9, .42, .82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- theme ----------
function applyTheme() {
  const p = PAL[isDark() ? 'dark' : 'light'];
  bgMat.uniforms.uTop.value.set(p.top); bgMat.uniforms.uBot.value.set(p.bot); bgMat.uniforms.uCorner.value.set(p.corner);
  bgMat.uniforms.uGrain.value = p.grain;
  starMat.uniforms.uOn.value = p.stars;
  hemi.color.set(p.hemi[0]); hemi.groundColor.set(p.hemi[1]); hemi.intensity = p.hemi[2];
  key.intensity = p.key; rimA.intensity = p.rim * 3; rimB.intensity = p.rim * 2.4;
  bloom.strength = p.bloom; bloom.threshold = p.thr;
  discMat.color.set(p.disc);
  R.toneMappingExposure = p.exposure;
  sunBig.visible = sunSmall.visible = isDark();
  dustMat.color.set(isDark() ? 0xF8DCC8 : 0xF2B48A); dustMat.blending = isDark() ? THREE.AdditiveBlending : THREE.NormalBlending; dustMat.opacity = isDark() ? .8 : .5;
}
new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
applyTheme();

// ---------- layout: Alex left of the card on wide screens, centred above it on phones ----------
let W = 1, H = 1, portrait = false;
const look = new THREE.Vector3();
function resize() {
  W = innerWidth; H = innerHeight; portrait = W / H < .9;
  R.setSize(W, H, false); composer.setSize(W, H); bloom.setSize(W, H);
  cam.aspect = W / H;
  if (portrait) { cam.fov = 34; cam.position.set(0, 1.55, 5.6); look.set(0, 1.05, 0); stage.position.set(0, .15, 0); }
  else { cam.fov = 30; cam.position.set(0, 1.25, 4.6); look.set(0, 1.12, 0); stage.position.set(W / H > 1.5 ? -.95 : -.6, 0, 0); }
  cam.updateProjectionMatrix();
  bgMat.uniforms.uAspect.value = W / H;
}
addEventListener('resize', resize); resize();

// ---------- pointer ----------
const ptr = new THREE.Vector2(0, 0), sm = new THREE.Vector2(0, 0);
let lastMove = performance.now();
addEventListener('pointermove', e => { ptr.set(e.clientX / W * 2 - 1, -(e.clientY / H * 2 - 1)); lastMove = performance.now(); });
addEventListener('pointerdown', e => { ptr.set(e.clientX / W * 2 - 1, -(e.clientY / H * 2 - 1)); lastMove = performance.now(); });

// where on screen is Alex's head? (for the speech bubble and for aiming his gaze)
const headWorld = new THREE.Vector3();
function headScreen() {
  if (!rig.head) return null;
  rig.head.getWorldPosition(headWorld);
  const v = headWorld.clone().project(cam);
  return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, nx: v.x, ny: v.y };
}

// ---------- moods ----------
const mood = { kind: 'idle', t0: 0 };
const setMood = k => { mood.kind = k; mood.t0 = clock.elapsedTime; };
const ray = new THREE.Raycaster();
canvas.addEventListener('click', e => {
  if (!ready) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / W * 2 - 1, -(e.clientY / H * 2 - 1)), cam);
  if (ray.intersectObject(alex, true).length) { setMood('hop'); window.dispatchEvent(new CustomEvent('alex:poke')); }
});

// ---------- loop ----------
const clock = new THREE.Clock();
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const lerp = (a, b, t) => a + (b - a) * t;
let blinkAt = 2;
function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  // idle: when the pointer rests, Alex glances around by himself
  const idle = performance.now() - lastMove > 4000;
  const target = idle ? new THREE.Vector2(Math.sin(t * .5) * .6, Math.sin(t * .37) * .25 + .1) : ptr;
  sm.lerp(target, 1 - Math.pow(.0008, dt));
  bgMat.uniforms.uTime.value = t; bgMat.uniforms.uMouse.value.copy(sm);
  starMat.uniforms.uTime.value = t;

  // camera parallax
  if (!reduce) {
    const base = portrait ? [0, 1.55, 5.6] : [0, 1.25, 4.6];
    cam.position.set(base[0] + sm.x * .25, base[1] + sm.y * .12, base[2]);
  }
  cam.lookAt(look);

  ring.material.color.setHex(0xF2B48A).multiplyScalar(2.6 + Math.sin(t * 1.6) * .8);
  stars.rotation.y = t * .004;
  sunBig.position.x = 12 + Math.cos(t * .05) * .6; sunSmall.position.x = -8.5 - Math.cos(t * .05) * 1.6;
  { const p = dustGeo.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * (.05 + (i % 7) * .012); if (y > 3.4) y = 0; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * .02 + sm.x * dt * .01); } p.needsUpdate = true; }

  if (ready) {
    const h = rig.head, up = rig.upper, k = mood.kind, mt = t - mood.t0;
    // aim: turn toward the pointer relative to where the head is on screen
    const hs = headScreen();
    const ax = THREE.MathUtils.clamp(sm.x - (hs ? hs.nx : 0), -1.3, 1.3), ay = THREE.MathUtils.clamp(sm.y - (hs ? hs.ny : 0), -1.2, 1.2);
    let yaw = ax * .75, pitch = -ay * .45, roll = -ax * .08;
    let bodyY = ax * .22, jump = 0, squash = 1;
    alex.rotation.y = 0;
    // breathing
    const br = Math.sin(t * 1.8);
    if (k === 'hop') { const u = Math.min(1, mt / .6); jump = Math.sin(u * Math.PI) * .35; squash = 1 + Math.sin(u * Math.PI * 2) * .06; if (u >= 1) setMood('idle'); }
    if (k === 'scan') { yaw *= .2; pitch = -.05 + Math.sin(mt * 6) * .02; }
    if (k === 'no') { yaw = Math.sin(mt * 14) * .55 * Math.max(0, 1 - mt / 1.3); pitch = .12; if (mt > 2.2) setMood('idle'); }
    if (k === 'yes') { pitch = Math.sin(mt * 9) * .25 * Math.max(0, 1 - mt / 1.2) - .1; const u = Math.min(1, mt / .7); jump = Math.sin(Math.min(1, mt / .55) * Math.PI) * .45; alex.rotation.y = ease(u) * Math.PI * 2; }
    if (k === 'peek') { pitch -= .12; yaw *= 1.1; }
    h.rotation.set(lerp(h.rotation.x, pitch, .15), lerp(h.rotation.y, yaw, .15), lerp(h.rotation.z, roll, .1));
    if (up) up.rotation.y = lerp(up.rotation.y, bodyY, .08);
    alex.position.y = jump;
    alex.scale.set(1 / Math.sqrt(squash), squash + br * .006, 1 / Math.sqrt(squash));
    // arms: idle sway, wave when approved, cover when scanning
    if (rig.armR) {
      let z = .12 + br * .02, x = 0;
      if (k === 'yes' || k === 'wave') { z = 2.6 + Math.sin(mt * 12) * .35; }
      if (k === 'scan') { z = .3; x = -.4; }
      rig.armR.rotation.z = lerp(rig.armR.rotation.z, z, .15); rig.armR.rotation.x = lerp(rig.armR.rotation.x, x, .15);
    }
    if (rig.armL) {
      let z = -.12 - br * .02;
      if (k === 'no') z = -.5 - Math.sin(mt * 14) * .1;
      rig.armL.rotation.z = lerp(rig.armL.rotation.z, z, .15);
    }
    // eyes follow inside the face, brows rise when he's curious, blink now and then
    const ex = THREE.MathUtils.clamp(ax, -1, 1) * .014, ey = THREE.MathUtils.clamp(ay, -1, 1) * .01;   // small: the eyes sit on a curved face
    for (const n of ['eyeL', 'eyeR']) { const e = rig[n]; if (!e) continue; e.position.x = e.userData.rest.x + ex; e.position.y = e.userData.rest.y + ey; }
    const browUp = (k === 'peek' || k === 'scan' ? .04 : 0) + Math.max(0, ay) * .02 + (k === 'no' ? -.02 : 0);
    for (const n of ['browL', 'browR']) { const b = rig[n]; if (b) b.position.y = lerp(b.position.y, b.userData.rest.y + browUp, .2); }
    if (t > blinkAt) { blinkAt = t + 2.5 + Math.random() * 3.5; }
    const bl = blinkAt - t < .14 ? Math.abs(Math.sin((blinkAt - t) / .14 * Math.PI)) : 1;
    for (const n of ['eyeL', 'eyeR']) if (rig[n]) rig[n].scale.y = Math.max(.08, bl);
  }

  // scanner
  if (mood.kind === 'scan') {
    const u = ((t - mood.t0) * .8) % 1;
    scan.position.y = .1 + Math.sin(u * Math.PI) * 2.15; scanMat.opacity = .95; beamMat.opacity = .07 + Math.sin(t * 8) * .02;
  } else { scanMat.opacity *= .9; beamMat.opacity *= .9; }

  // confetti
  if (confetti.visible) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    let alive = 0;
    conf.forEach((c, i) => {
      c.v.y -= 6 * dt; c.v.multiplyScalar(1 - .9 * dt); c.p.addScaledVector(c.v, dt);
      c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
      if (c.p.y > -.2) alive++;
      m4.compose(c.p, q.setFromEuler(c.r), one); confetti.setMatrixAt(i, m4);
    });
    confetti.position.copy(stage.position); confetti.instanceMatrix.needsUpdate = true;
    if (!alive) confetti.visible = false;
  }

  composer.render();
  window.dispatchEvent(new CustomEvent('alex:frame', { detail: headScreen() }));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.alexStage = {
  scan: () => setMood('scan'),
  approve: () => { setMood('yes'); burst(); setTimeout(() => setMood('wave'), 900); },
  reject: () => setMood('no'),
  peek: on => setMood(on ? 'peek' : 'idle'),
  idle: () => setMood('idle'),
};
