// 한 층(floorgen.ts)을 캐릭터의 성 분위기로 그린다. 층을 내려가면 dispose() 후 새로 만든다.
// 지하: 허공에 떠 있는 방들 + 장식. 바깥: 땅·나무·멀리 보이는 성.
import * as THREE from 'three';
import type { CastleTheme } from '../data/characters';
import { between, mulberry32, pickOf } from '../util/rng';
import type { FloorLevel } from './floorgen';
import { buildProps } from './props';
import { surface } from './surfaces';

export interface Quality {
  low: boolean;
}

const M = new THREE.Matrix4(), L = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.95, ...extra });

let markTex: THREE.Texture | null = null;
let glowTex: THREE.Texture | null = null;

export class WorldView {
  readonly moonDir: THREE.Vector3;
  readonly moonLight: THREE.DirectionalLight;
  private root = new THREE.Group();
  private sky: THREE.Mesh;
  private moon: THREE.Mesh;
  private moonGlow: THREE.Mesh;
  private embers: THREE.Points;
  private voidMesh: THREE.InstancedMesh | null = null;
  private voidBase: { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }[] = [];
  private shifting: { t: number; items: { i: number; from: [THREE.Vector3, THREE.Quaternion]; to: [THREE.Vector3, THREE.Quaternion] }[] } | null = null;
  private portal: THREE.Group;
  private time = 0;

  constructor(private scene: THREE.Scene, readonly level: FloorLevel, theme: CastleTheme, q: Quality) {
    const rnd = mulberry32(7 + level.def.index);
    const outside = level.def.outside;
    scene.fog = new THREE.FogExp2(outside ? '#140e1a' : theme.fog, outside ? 0.0065 : theme.fogDensity * 1.15);
    scene.add(this.root);

    // ── 하늘
    const sky = outside ? ['#04030a', '#1a1230', '#0a0812'] : theme.sky;
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new THREE.Color(sky[0]) }, mid: { value: new THREE.Color(sky[1]) }, bot: { value: new THREE.Color(sky[2]) } },
        vertexShader: 'varying vec3 vW; void main(){ vW = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 top, mid, bot; varying vec3 vW;
          void main(){ float h = vW.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.5, h)) : mix(mid, bot, smoothstep(0.0, -0.4, h)); gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
    this.root.add(this.sky);

    const hemi = new THREE.HemisphereLight(outside ? '#8a90c8' : theme.hemi, outside ? '#1a1410' : '#2a0905', outside ? 0.55 : 0.6);
    this.moonLight = new THREE.DirectionalLight(outside ? '#c8c8ff' : theme.moon, outside ? 1.6 : 2.0);
    this.moonLight.castShadow = true;
    const sm = q.low ? 1024 : 2048;
    this.moonLight.shadow.mapSize.set(sm, sm);
    Object.assign(this.moonLight.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
    this.moonLight.shadow.bias = -0.0005;
    this.moonLight.shadow.normalBias = 0.05;
    this.root.add(hemi, this.moonLight, this.moonLight.target);

    // ── 맵 도형 (instanced)
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const roofGeo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.translate(0, 0.5, 0);
    const decoN = outside ? 0 : Math.round((q.low ? 30 : 60) * theme.decor);
    const walls = new THREE.InstancedMesh(unit, surface(flat('#ffffff'), 'build'), level.boxes.length + decoN + 1);
    const roofs = new THREE.InstancedMesh(roofGeo, surface(flat('#ffffff'), 'roof'), level.roofs.length + decoN + 1);
    walls.castShadow = walls.receiveShadow = roofs.castShadow = roofs.receiveShadow = true;
    let nw = 0, nr = 0;
    for (const b of level.boxes) { walls.setMatrixAt(nw, M.compose(P.set(...b.p), Q.identity(), S.set(...b.s))); walls.setColorAt(nw++, C.set(b.color)); }
    for (const r of level.roofs) { roofs.setMatrixAt(nr, M.compose(P.set(...r.p), Q.identity(), S.set(...r.s))); roofs.setColorAt(nr++, C.set(r.color)); }
    const glows = new THREE.InstancedMesh(unit, surface(new THREE.MeshStandardMaterial({ color: '#b98a58', emissive: theme.shoji, emissiveIntensity: 0.55, roughness: 0.9 }), 'shoji'), level.glows.length + decoN + 1);
    let ng = 0;
    for (const g of level.glows) glows.setMatrixAt(ng++, M.compose(P.set(...g.p), Q.identity(), S.set(...g.s)));
    const lanterns = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.75, 10), new THREE.MeshStandardMaterial({ color: '#ff6a30', emissive: theme.shoji, emissiveIntensity: 1.3 }), Math.max(1, level.lanterns.length));
    level.lanterns.forEach((l, i) => lanterns.setMatrixAt(i, M.compose(P.set(...l.p), Q.identity(), S.setScalar(l.scale))));
    lanterns.count = level.lanterns.length;
    this.root.add(walls, roofs, glows, lanterns);

    // 나무
    if (level.trees.length) {
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 3, 5), flat('#4a3029'), level.trees.length);
      const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.2, 0), flat('#ffffff'), level.trees.length);
      trunks.castShadow = crowns.castShadow = true;
      level.trees.forEach((t, i) => {
        trunks.setMatrixAt(i, M.compose(P.set(t.p[0], t.p[1] + 1.5, t.p[2]), Q.identity(), S.set(1, 1, 1)));
        crowns.setMatrixAt(i, M.compose(P.set(t.p[0], t.p[1] + 3.8, t.p[2]), Q.setFromEuler(new THREE.Euler(i, i * 1.7, 0)), S.setScalar(t.scale)));
        crowns.setColorAt(i, C.set(t.color));
      });
      this.root.add(trunks, crowns);
    }

    const xs = level.rooms.map((r) => r.x), zs = level.rooms.map((r) => r.z);
    const minX = Math.min(...xs) - 60, maxX = Math.max(...xs) + 60, minZ = Math.min(...zs) - 60, maxZ = Math.max(...zs) + 60;
    const [ex, ey, ez] = level.exit;

    if (outside) {
      // 땅 + 마을·성곽 바깥을 두른 숲 (안쪽에는 심지 않는다)
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), surface(flat('#2c2620'), 'ground'));
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      this.root.add(ground);
      const inX0 = minX + 40, inX1 = maxX - 40, inZ0 = minZ + 40, inZ1 = maxZ - 40; // 걸어 다니는 구역 (방들의 범위)
      const tree = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6), flat('#ffffff'), 220);
      tree.castShadow = true;
      let nt = 0;
      for (let k = 0; k < 600 && nt < 220; k++) {
        const x = between(rnd, inX0 - 70, inX1 + 70), z = between(rnd, inZ0 - 70, inZ1 + 70);
        if (x > inX0 - 14 && x < inX1 + 14 && z > inZ0 - 14 && z < inZ1 + 14) continue;
        const h = between(rnd, 7, 13), rad = between(rnd, 1.8, 3);
        tree.setMatrixAt(nt, M.compose(P.set(x, h / 2, z), Q.identity(), S.set(rad, h, rad)));
        tree.setColorAt(nt++, C.set(pickOf(rnd, ['#18281e', '#1e3024', '#14221a'])));
      }
      tree.count = nt;
      this.root.add(tree);
      // 성 밖에서는 성문 너머로 큰 성이 보인다 (성 입구에는 진짜 천수각이 있다)
      if (level.def.index === 0) {
        const castle = new THREE.Group();
        let y = 0, s = 70;
        for (let k = 0; k < 5; k++) {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(s, 14, s * 0.8), flat(k ? '#2a2228' : '#2a2a30'));
          wall.position.y = y + 7;
          const roof = new THREE.Mesh(roofGeo, flat('#14121a'));
          roof.scale.set(s * 1.25, 9, s);
          roof.position.y = y + 14;
          castle.add(wall, roof);
          y += 18; s *= 0.72;
        }
        castle.position.set(ex, 0, ez - 150);
        this.root.add(castle);
      }
    } else {
      // 허공에 떠 있는 방·판 (비파 소리 때 일부가 움직인다)
      const nearPath = (x: number, y: number, z: number) => level.rooms.some((R) => Math.hypot(x - R.x, (y - R.y) * 0.8, z - R.z) < 48);
      const V = Math.round((q.low ? 300 : 650) * theme.decor);
      this.voidMesh = new THREE.InstancedMesh(unit, flat('#ffffff'), Math.max(1, V));
      for (let i = 0; i < V; i++) {
        let x, y, z;
        do { x = between(rnd, minX - 200, maxX + 200); y = between(rnd, -220, 260); z = between(rnd, minZ - 200, maxZ + 200); } while (nearPath(x, y, z));
        const s = between(rnd, 4, 16);
        const e = {
          p: new THREE.Vector3(x, y, z),
          q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() < 0.2 ? (Math.PI / 2) * Math.floor(rnd() * 4) : 0, between(rnd, 0, Math.PI), rnd() < 0.2 ? Math.PI : 0)),
          s: new THREE.Vector3(s * between(rnd, 1, 2.2), s * between(rnd, 0.4, 0.9), s),
        };
        this.voidBase.push(e);
        this.voidMesh.setMatrixAt(i, M.compose(e.p, e.q, e.s));
        this.voidMesh.setColorAt(i, C.set(rnd() < 0.22 ? '#c8894a' : pickOf(rnd, theme.walls)));
      }
      this.root.add(this.voidMesh);
      // 기울어지고 뒤집힌 집
      for (let i = 0; i < decoN; i++) {
        let x, y, z;
        do { x = between(rnd, minX - 150, maxX + 150); y = between(rnd, -160, 200); z = between(rnd, minZ - 150, maxZ + 150); } while (nearPath(x, y, z));
        const base = new THREE.Matrix4().compose(P.set(x, y, z), Q.setFromEuler(new THREE.Euler(pickOf(rnd, [0, Math.PI, Math.PI / 2, between(rnd, -0.6, 0.6)]), between(rnd, 0, 6), pickOf(rnd, [0, 0, Math.PI / 2]))), S.set(1, 1, 1));
        const w = between(rnd, 8, 16), d = between(rnd, 8, 16), wh = between(rnd, 5, 9), rh = between(rnd, 2.5, 4);
        walls.setMatrixAt(nw, M.multiplyMatrices(base, L.compose(P.set(0, wh / 2, 0), Q.identity(), S.set(w, wh, d)))); walls.setColorAt(nw++, C.set(pickOf(rnd, theme.walls)));
        roofs.setMatrixAt(nr, M.multiplyMatrices(base, L.compose(P.set(0, wh, 0), Q.identity(), S.set(w * 1.2, rh, d * 1.2)))); roofs.setColorAt(nr++, C.set(pickOf(rnd, theme.roofs)));
        glows.setMatrixAt(ng++, M.multiplyMatrices(base, L.compose(P.set(0, wh / 2, d / 2 + 0.05), Q.identity(), S.set(w * 0.8, wh * 0.5, 0.1))));
      }
    }
    walls.count = nw;
    roofs.count = nr;
    glows.count = ng;

    // ── 소품 + 등불·촛불 빛 번짐
    const flames = buildProps(level, this.root);
    const halo = (pts: THREE.Vector3[], size: number, color: string, opacity: number) => {
      if (!pts.length) return;
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.PointsMaterial({ map: haloTex(), color, size, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
      // 바로 앞(2~6m 안)에서는 흐려진다: 등불 옆을 지날 때 화면이 하얗게 덮이지 않게
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvNear = smoothstep(2.0, 6.0, -mvPosition.z);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vNear;');
      };
      this.root.add(new THREE.Points(g, mat));
    };
    halo(level.lanterns.map((l) => new THREE.Vector3(...l.p)), 2.4, theme.shoji, 0.2);
    halo(flames, 0.9, '#ffb050', 0.6);

    // ── 출구: 빛나는 소용돌이 문
    this.portal = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), new THREE.MeshBasicMaterial({ color: theme.shoji, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    disc.position.y = 2.4;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.12, 8, 48), new THREE.MeshBasicMaterial({ color: '#ffd9a0' }));
    ring.position.y = 2.4;
    const floorRing = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.0, 48), new THREE.MeshBasicMaterial({ color: theme.shoji, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.06;
    const light = new THREE.PointLight(theme.shoji, 30, 16);
    light.position.y = 2.4;
    this.portal.add(disc, ring, floorRing, light);
    this.portal.position.set(ex, ey, ez);
    this.root.add(this.portal);

    // ── 불티
    const EMB = q.low ? 500 : 1200;
    const pos = new Float32Array(EMB * 3);
    for (let i = 0; i < EMB; i++) pos.set([between(rnd, minX, maxX), between(rnd, -60, 140), between(rnd, minZ, maxZ)], i * 3);
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.embers = new THREE.Points(eg, new THREE.PointsMaterial({ map: haloTex(), color: outside ? '#c8c0ff' : '#ff8a3a', size: 0.55, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.root.add(this.embers);

    // ── 붉은 달 = 꾸한성 마크 (출구 쪽 먼 하늘)
    markTex ??= Object.assign(new THREE.TextureLoader().load('assets/mark.webp'), { colorSpace: THREE.SRGBColorSpace });
    glowTex ??= makeGlowTexture();
    this.moon = new THREE.Mesh(new THREE.PlaneGeometry(280, 280), new THREE.MeshBasicMaterial({ map: markTex, transparent: true, fog: false, depthWrite: false }));
    const [sx, , sz] = level.start;
    const away = new THREE.Vector3(ex - sx, 0, ez - sz).normalize();
    if (!Number.isFinite(away.x)) away.set(0, 0, -1);
    this.moon.position.set(ex + away.x * 320, ey + 130, ez + away.z * 320);
    this.moonGlow = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.moonGlow.position.copy(this.moon.position).add(new THREE.Vector3(0, -5, 0));
    this.moon.renderOrder = this.moonGlow.renderOrder = -1;
    this.root.add(this.moonGlow, this.moon);
    this.moonDir = this.moon.position.clone().sub(new THREE.Vector3(ex, ey, ez)).normalize();
  }

  /** 비파 소리: 허공의 방 90개가 1.6초 동안 회전하며 자리를 옮긴다 (지하만) */
  shift() {
    if (!this.voidMesh) return;
    const picks = new Set<number>();
    while (picks.size < Math.min(90, this.voidBase.length)) picks.add(Math.floor(Math.random() * this.voidBase.length));
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    this.shifting = {
      t: 0,
      items: [...picks].map((i) => {
        const e = this.voidBase[i];
        return {
          i,
          from: [e.p.clone(), e.q.clone()],
          to: [
            e.p.clone().add(new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * Math.random() * 25, (Math.random() < 0.5 ? -1 : 1) * (15 + Math.random() * 25), 0)),
            e.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axes[Math.floor(Math.random() * 3)], Math.PI / 2)),
          ],
        };
      }),
    };
  }

  animate(dt: number, cam: THREE.Vector3, focus: THREE.Vector3) {
    this.time += dt;
    this.sky.position.copy(cam);
    this.moonLight.position.copy(focus).addScaledVector(this.moonDir, 150);
    this.moonLight.target.position.copy(focus);
    this.moon.lookAt(cam);
    this.moonGlow.lookAt(cam);
    this.portal.children[0].rotation.z += dt * 2;
    this.portal.children[1].rotation.z -= dt;
    (this.portal.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = 0.45 + Math.sin(this.time * 3) * 0.15;
    this.portal.lookAt(cam.x, this.portal.position.y, cam.z);

    const a = this.embers.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) + dt * (1.2 + (i % 7) * 0.25);
      if (y > 140) y = -60;
      a.setY(i, y);
      a.setX(i, a.getX(i) + Math.sin(this.time * 0.7 + i) * dt * 0.6); // 살랑살랑 옆으로
    }
    a.needsUpdate = true;

    const sh = this.shifting;
    if (sh && this.voidMesh) {
      sh.t = Math.min(1, sh.t + dt / 1.6);
      const e = sh.t < 0.5 ? 4 * sh.t ** 3 : 1 - (-2 * sh.t + 2) ** 3 / 2;
      for (const it of sh.items) {
        const b = this.voidBase[it.i];
        b.p.lerpVectors(it.from[0], it.to[0], e);
        b.q.slerpQuaternions(it.from[1], it.to[1], e);
        this.voidMesh.setMatrixAt(it.i, M.compose(b.p, b.q, b.s));
      }
      this.voidMesh.instanceMatrix.needsUpdate = true;
      if (sh.t >= 1) this.shifting = null;
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else if (mat) mat.dispose(); // 공유 텍스처(달·빛)는 재질만 버리고 남긴다
    });
    (this.moonLight.shadow.map as THREE.WebGLRenderTarget | null)?.dispose();
  }
}

/** 둥글고 부드러운 빛 점 (등불 번짐·불티) */
let haloTexture: THREE.Texture | null = null;
function haloTex() {
  if (haloTexture) return haloTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  haloTexture = new THREE.CanvasTexture(c);
  return haloTexture;
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,90,40,0.55)');
  gr.addColorStop(0.4, 'rgba(180,30,10,0.18)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
