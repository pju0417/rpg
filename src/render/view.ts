import * as THREE from 'three';
import { ARENA, PLAYER, SKELETON, SKILLS, type ObstacleKind } from '../sim/config';
import type { SimEvent, World } from '../sim/world';
import { hud } from '../ui/hud';
import { Actor } from './actor';
import type { AssetName, Assets } from './assets';

const TILE = 4;
const CAMERA_OFFSET = new THREE.Vector3(0, 19, 15.5);
const PROP_MODEL: Record<ObstacleKind, AssetName> = { pillar: 'pillar', barrel: 'barrel_large', crate: 'box_large' };
const KNIGHT_HIDDEN = ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield', '2H_Sword'];

export type Quality = 'high' | 'medium' | 'low';

/** Sim uses (x, y) on a flat plane; the 3D world maps that to (x, 0, z). Models face +Z. */
const yawOf = (facing: number) => Math.PI / 2 - facing;

interface MonsterView {
  actor: Actor;
  telegraph: THREE.Mesh;
  windupLeft: number;
  /** Spinning ring over the head while stunned by a skill. */
  stunMark: THREE.Mesh;
  stunLeft: number;
  /** Seconds until removal once dead, otherwise -1. */
  removeIn: number;
}

interface Fx {
  obj: THREE.Object3D;
  mat: THREE.Material;
  age: number;
  life: number;
  grow: number;
  opacity: number;
  /** Scale at the start of the effect. */
  base: number;
}

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 1, 200);
  private camTarget = new THREE.Vector3(ARENA.w / 2, 0, ARENA.h / 2);
  private sun = new THREE.DirectionalLight(0xffe2c0, 1.5);
  private sky = new THREE.HemisphereLight(0x8fa4e0, 0x2a2230, 0.55);
  private torches: THREE.PointLight[] = [];
  /** Name of the graphics chip the browser is drawing with, when the browser reveals it. */
  readonly gpuName: string;
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private props = new THREE.Group();
  private player!: Actor;
  private monsters = new Map<number, MonsterView>();
  private fx: Fx[] = [];
  private shake = 0;
  private blobShadows = false;
  private tmp = new THREE.Vector3();
  private stunGeo = new THREE.TorusGeometry(0.45, 0.07, 6, 5).rotateX(Math.PI / 2);
  private stunMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  private discGeo = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
  private guardAura = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.05, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x6fc3ff, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  private markerGeo = new THREE.RingGeometry(0.35, 0.55, 24).rotateX(-Math.PI / 2);
  private telegraphGeo = new THREE.CircleGeometry(SKELETON.strikeRange, 32).rotateX(-Math.PI / 2);
  private slashGeo = new THREE.RingGeometry(
    PLAYER.attackRange * 0.7,
    PLAYER.attackRange,
    24,
    1,
    -PLAYER.attackHalfArc,
    PLAYER.attackHalfArc * 2,
  ).rotateX(-Math.PI / 2);

  constructor(
    container: HTMLElement,
    private assets: Assets,
    quality: Quality,
  ) {
    // Laptops with two graphics chips should use the fast one.
    this.renderer = new THREE.WebGLRenderer({ antialias: GameView.antialias(quality), powerPreference: 'high-performance' });
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpuName = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x14121c);
    this.scene.fog = new THREE.Fog(0x14121c, 38, 70);
    this.scene.add(this.sky);

    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -26;
    sc.right = sc.top = 26;
    sc.near = 1;
    sc.far = 90;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun, this.sun.target);

    this.buildArena();
    this.scene.add(this.props, this.guardAura);
    this.guardAura.visible = false;
    window.addEventListener('resize', () => this.resize());
    this.setQuality(quality);
  }

  /** Edge smoothing is the single most expensive setting, and it can only be chosen when the renderer is created. */
  static antialias(q: Quality) {
    return q === 'high';
  }

  /** True when the browser is drawing on the CPU instead of a graphics chip, which is always slow. */
  get softwareRendering() {
    return /swiftshader|llvmpipe|basic render|software/i.test(this.gpuName);
  }

  setQuality(q: Quality) {
    const ratio = { high: Math.min(window.devicePixelRatio, 1.5), medium: 1, low: 0.75 }[q];
    this.renderer.setPixelRatio(ratio);
    this.resize();

    this.sun.castShadow = q !== 'low';
    const size = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    // Without the torch lights the scene needs more fill light to stay readable.
    for (const t of this.torches) t.visible = q === 'high';
    this.sky.intensity = { high: 0.55, medium: 0.75, low: 0.9 }[q];
    this.blobShadows = q === 'low';
    if (this.player) this.player.blob.visible = this.blobShadows;
    for (const mv of this.monsters.values()) mv.actor.blob.visible = this.blobShadows;
  }

  /** Rebuilds everything that belongs to one run of the game. */
  reset(world: World) {
    this.player?.dispose();
    for (const mv of this.monsters.values()) this.removeMonster(mv);
    this.monsters.clear();
    for (const f of this.fx) f.obj.removeFromParent();
    this.fx = [];
    this.props.clear();

    for (const o of world.obstacles) {
      const prop = this.staticModel(PROP_MODEL[o.kind]);
      prop.position.set(o.x, 0, o.y);
      prop.rotation.y = (o.x * 7 + o.y * 13) % (Math.PI * 2);
      this.props.add(prop);
    }

    this.player = new Actor(this.assets.knight, KNIGHT_HIDDEN);
    this.player.blob.visible = this.blobShadows;
    this.player.setPose(world.player.x, world.player.y, yawOf(world.player.facing), true);
    this.scene.add(this.player.root);
    this.camTarget.set(world.player.x, 0, world.player.y);
  }

  /** Converts a mouse position into the point on the floor it is over. */
  aimPoint(clientX: number, clientY: number) {
    const ndc = new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.ground, this.tmp);
    return hit ? { x: hit.x, y: hit.z } : null;
  }

  /** Brief ring on the floor where the player was told to walk. */
  showMoveMarker(x: number, y: number) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x7dffa0, transparent: true, opacity: 0.9, depthWrite: false });
    const ring = new THREE.Mesh(this.markerGeo, mat);
    ring.position.set(x, 0.09, y);
    this.scene.add(ring);
    this.fx.push({ obj: ring, mat, age: 0, life: 0.45, grow: -0.6, opacity: 0.9, base: 1 });
  }

  /** Flat ring on the floor that grows from `from` to `to` world units in radius while fading. */
  private ringFx(x: number, y: number, from: number, to: number, color: number, life: number, delay = 0) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false });
    const ring = new THREE.Mesh(this.discGeo, mat);
    ring.position.set(x, 0.1, y);
    ring.visible = false;
    this.scene.add(ring);
    this.fx.push({ obj: ring, mat, age: -delay, life, grow: to / from - 1, opacity: 0.8, base: from });
  }

  private arcFx(x: number, y: number, facing: number, color: number, delay: number) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const arc = new THREE.Mesh(this.slashGeo, mat);
    arc.position.set(x, 1.1, y);
    arc.rotation.y = -facing;
    arc.visible = false;
    this.scene.add(arc);
    this.fx.push({ obj: arc, mat, age: -delay, life: 0.2, grow: 0.15, opacity: 0.5, base: 1 });
  }

  handleEvent(e: SimEvent, world: World) {
    const p = world.player;
    switch (e.type) {
      case 'attack':
        this.player.setPose(p.x, p.y, yawOf(p.facing), true);
        this.player.once('1H_Melee_Attack_Slice_Horizontal', { duration: PLAYER.attackCooldown });
        this.arcFx(p.x, p.y, p.facing, 0xfff6d8, PLAYER.attackHitDelay * 0.5);
        break;
      case 'skill':
        this.player.setPose(p.x, p.y, yawOf(p.facing), true);
        if (e.id === 'bash') {
          this.player.once('Block_Attack', { duration: SKILLS.bash.lock + 0.1 });
          this.arcFx(p.x, p.y, p.facing, 0xffb040, SKILLS.bash.hitDelay * 0.5);
        } else if (e.id === 'spin') {
          this.player.once('2H_Melee_Attack_Spin', { duration: SKILLS.spin.lock + 0.15 });
          this.ringFx(p.x, p.y, 1, SKILLS.spin.radius, 0xfff6d8, 0.25, SKILLS.spin.hitDelay * 0.5);
        } else if (e.id === 'charge') {
          this.player.once('1H_Melee_Attack_Stab', { duration: SKILLS.charge.duration + 0.15 });
          this.ringFx(p.x, p.y, 0.6, 2, 0xffffff, 0.3);
        } else {
          this.player.once('Cheer', { duration: 0.9 });
          this.ringFx(p.x, p.y, 1, SKILLS.shout.radius, 0xffe066, 0.45, SKILLS.shout.hitDelay * 0.5);
        }
        break;
      case 'dodge':
        this.player.once('Dodge_Forward', { duration: PLAYER.dodgeDuration + 0.15 });
        break;
      case 'playerHit':
        this.player.flash();
        this.player.once('Hit_A', { duration: 0.3 });
        this.shake = 0.12;
        this.floatAt(p.x, 2.6, p.y, String(e.damage), '#ff6b6b');
        break;
      case 'playerDead':
        this.player.once('Death_A', { hold: true });
        break;
      case 'monsterSpawn': {
        const m = world.monsters.find((x) => x.id === e.id)!;
        const actor = new Actor(this.assets.skeleton_minion);
        actor.blob.visible = this.blobShadows;
        actor.setPose(m.x, m.y, yawOf(m.facing), true);
        actor.once('Spawn_Ground', { duration: SKELETON.spawnTime });
        const telegraph = new THREE.Mesh(
          this.telegraphGeo,
          new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.55, depthWrite: false }),
        );
        telegraph.visible = false;
        this.scene.add(actor.root, telegraph);
        const stunMark = new THREE.Mesh(this.stunGeo, this.stunMat);
        stunMark.position.y = 2.9;
        stunMark.visible = false;
        actor.root.add(stunMark);
        this.monsters.set(m.id, { actor, telegraph, windupLeft: 0, stunMark, stunLeft: 0, removeIn: -1 });
        break;
      }
      case 'monsterWindup': {
        const mv = this.monsters.get(e.id);
        if (!mv) break;
        mv.windupLeft = SKELETON.windup;
        mv.actor.once('Unarmed_Melee_Attack_Punch_A', { duration: SKELETON.windup + 0.3 });
        break;
      }
      case 'monsterStrike': {
        const mv = this.monsters.get(e.id);
        if (mv) mv.windupLeft = 0;
        break;
      }
      case 'monsterHit': {
        const mv = this.monsters.get(e.id);
        if (!mv) break;
        mv.windupLeft = 0;
        mv.actor.flash();
        mv.actor.once('Hit_A', { duration: 0.3 });
        const pos = mv.actor.root.position;
        this.floatAt(pos.x, 2.6, pos.z, String(e.damage), '#ffffff');
        break;
      }
      case 'monsterStun': {
        const mv = this.monsters.get(e.id);
        if (mv) mv.stunLeft = e.duration;
        break;
      }
      case 'monsterDead': {
        const mv = this.monsters.get(e.id);
        if (!mv) break;
        mv.stunLeft = 0;
        mv.actor.once('Death_A', { hold: true });
        mv.removeIn = 2.2;
        break;
      }
      case 'wave':
        break;
    }
  }

  /** `alpha` is how far (0..1) the current frame is between the previous sim step and the latest one. */
  update(dt: number, world: World, alpha: number) {
    const p = world.player;
    const t = world.time;
    const px = p.px + (p.x - p.px) * alpha;
    const py = p.py + (p.y - p.py) * alpha;

    if (!p.dead) {
      this.player.loop(Math.hypot(p.vx, p.vy) > 0.5 ? 'Running_A' : 'Idle');
      const blinking = t < p.invulnUntil && t >= p.dodgeUntil;
      this.player.root.visible = !blinking || Math.floor(t * 16) % 2 === 0;
    } else {
      this.player.root.visible = true;
    }
    this.player.setPose(px, py, yawOf(p.facing));
    this.player.update(dt);
    this.guardAura.visible = !p.dead && t < p.guardUntil;
    this.guardAura.position.set(px, 0.1, py);
    this.guardAura.scale.setScalar(1.1 + Math.sin(t * 8) * 0.06);

    for (const m of world.monsters) {
      const mv = this.monsters.get(m.id);
      if (!mv) continue;
      const speed = Math.hypot(m.vx, m.vy);
      mv.actor.loop(m.mode === 'chase' ? 'Running_A' : speed > 0.3 ? 'Walking_A' : 'Idle');
      mv.actor.setPose(m.px + (m.x - m.px) * alpha, m.py + (m.y - m.py) * alpha, yawOf(m.facing));
    }
    for (const [id, mv] of this.monsters) {
      mv.actor.update(dt);
      mv.stunLeft = Math.max(0, mv.stunLeft - dt);
      mv.stunMark.visible = mv.stunLeft > 0;
      mv.stunMark.rotation.y += dt * 6;
      mv.telegraph.visible = mv.windupLeft > 0;
      if (mv.windupLeft > 0) {
        mv.windupLeft -= dt;
        const k = 1 - Math.max(0, mv.windupLeft) / SKELETON.windup;
        mv.telegraph.scale.setScalar(0.3 + 0.7 * k);
        mv.telegraph.position.set(mv.actor.root.position.x, 0.08, mv.actor.root.position.z);
      }
      if (mv.removeIn >= 0) {
        mv.removeIn -= dt;
        if (mv.removeIn < 0.6) mv.actor.root.position.y -= dt * 2.5;
        if (mv.removeIn < 0) {
          this.removeMonster(mv);
          this.monsters.delete(id);
        }
      }
    }

    this.fx = this.fx.filter((f) => {
      f.age += dt;
      const k = Math.max(0, f.age) / f.life;
      f.obj.visible = f.age >= 0;
      f.obj.scale.setScalar(f.base * (1 + f.grow * k));
      f.mat.opacity = f.opacity * (1 - k);
      if (k < 1) return true;
      f.obj.removeFromParent();
      f.mat.dispose();
      return false;
    });

    // Frame-rate independent follow: tight enough not to swim, soft enough to absorb the dodge burst.
    this.camTarget.lerp(this.tmp.set(px, 0, py), 1 - Math.exp(-dt * 10));
    this.camera.position.copy(this.camTarget).add(CAMERA_OFFSET);
    this.camera.lookAt(this.camTarget);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 0.8);
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
    }
    this.sun.target.position.copy(this.camTarget);
    this.sun.position.copy(this.camTarget).add(this.tmp.set(-14, 30, 10));

    this.renderer.render(this.scene, this.camera);
  }

  private removeMonster(mv: MonsterView) {
    mv.actor.dispose();
    mv.telegraph.removeFromParent();
    (mv.telegraph.material as THREE.Material).dispose();
  }

  private floatAt(x: number, y: number, z: number, text: string, color: string) {
    const v = this.tmp.set(x, y, z).project(this.camera);
    hud.floatText(((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight, text, color);
  }

  private staticModel(name: AssetName) {
    const obj = this.assets[name].scene.clone(true);
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = mesh.receiveShadow = true;
    });
    return obj;
  }

  private buildArena() {
    const cols = ARENA.w / TILE;
    const rows = ARENA.h / TILE;
    const at = (x: number, y: number, z: number, yaw = 0, scaleY = 1) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw),
        new THREE.Vector3(1, scaleY, 1),
      );

    const floor: THREE.Matrix4[] = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) floor.push(at(i * TILE + 2, 0, j * TILE + 2));
    this.instanced('floor_tile_large', floor);

    const walls: THREE.Matrix4[] = [];
    for (let i = 0; i < cols; i++) {
      walls.push(at(i * TILE + 2, 0, -0.5));
      // The wall nearest the camera is kept low so that it never hides the action.
      walls.push(at(i * TILE + 2, 0, ARENA.h + 0.5, 0, 0.2));
      if (i % 3 === 1) {
        const torch = this.staticModel('torch_mounted');
        torch.position.set(i * TILE + 2, 2.4, 0);
        const light = new THREE.PointLight(0xff9a3c, 30, 24, 1.6);
        light.position.set(i * TILE + 2, 3.2, 1.4);
        this.torches.push(light);
        this.scene.add(torch, light);
      }
    }
    for (let j = 0; j < rows; j++) {
      walls.push(at(-0.5, 0, j * TILE + 2, Math.PI / 2));
      walls.push(at(ARENA.w + 0.5, 0, j * TILE + 2, Math.PI / 2));
    }
    this.instanced('wall', walls);
    this.instanced('pillar', [at(-0.5, 0, -0.5), at(ARENA.w + 0.5, 0, -0.5)]);
  }

  /** Draws many copies of one model in a single draw call. Used for the floor and walls. */
  private instanced(name: AssetName, transforms: THREE.Matrix4[]) {
    const src = this.assets[name].scene;
    src.updateMatrixWorld(true);
    const m = new THREE.Matrix4();
    src.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, transforms.length);
      transforms.forEach((t, i) => im.setMatrixAt(i, m.multiplyMatrices(t, mesh.matrixWorld)));
      im.receiveShadow = true;
      this.scene.add(im);
    });
  }

  private resize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }
}
