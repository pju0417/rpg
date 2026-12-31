import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const BLOB_GEO = new THREE.CircleGeometry(0.75, 20).rotateX(-Math.PI / 2);
const BLOB_MAT = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });

/** An animated character model: one looping base animation plus one-shot actions on top. */
export class Actor {
  readonly root: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private oneShot: THREE.AnimationAction | null = null;
  private hold = false;
  private baseName = 'Idle';
  private materials: THREE.MeshLambertMaterial[] = [];
  private baseEmissive: THREE.Color[] = [];
  private flashUntil = 0;
  private targetYaw = 0;
  /** Cheap stand-in for a real shadow, shown when real shadows are switched off. */
  readonly blob = new THREE.Mesh(BLOB_GEO, BLOB_MAT);

  constructor(gltf: GLTF, hideNodes: string[] = []) {
    this.root = SkeletonUtils.clone(gltf.scene);
    this.root.traverse((o) => {
      if (hideNodes.includes(o.name)) o.visible = false;
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      // Own material per actor so that the hit flash does not affect other actors.
      const mat = (mesh.material as THREE.MeshLambertMaterial).clone();
      mesh.material = mat;
      this.materials.push(mat);
      this.baseEmissive.push(mat.emissive.clone());
    });
    this.blob.position.y = 0.07;
    this.root.add(this.blob);
    this.mixer = new THREE.AnimationMixer(this.root);
    for (const clip of gltf.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));
    this.mixer.addEventListener('finished', (e) => {
      if (e.action !== this.oneShot || this.hold) return;
      this.oneShot = null;
      this.switchTo(this.actions.get(this.baseName)!, 0.12);
    });
    this.switchTo(this.actions.get(this.baseName)!, 0);
  }

  /** Sets the looping animation shown whenever no one-shot is playing. */
  loop(name: string) {
    this.baseName = name;
    const a = this.actions.get(name)!;
    if (!this.oneShot && this.current !== a) this.switchTo(a, 0.15);
  }

  /** Plays an animation once. `duration` stretches it to that many seconds; `hold` freezes on the last frame. */
  once(name: string, opts: { duration?: number; hold?: boolean } = {}) {
    if (this.hold) return;
    const a = this.actions.get(name)!;
    this.switchTo(a, 0.08);
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.timeScale = opts.duration ? a.getClip().duration / opts.duration : 1;
    this.oneShot = a;
    this.hold = !!opts.hold;
  }

  private switchTo(a: THREE.AnimationAction, fade: number) {
    if (this.current && this.current !== a) this.current.fadeOut(fade);
    a.reset().fadeIn(fade).play();
    this.current = a;
  }

  flash(seconds = 0.09) {
    this.flashUntil = seconds;
    for (const m of this.materials) m.emissive.setRGB(1, 1, 1);
  }

  setPose(x: number, z: number, yaw: number, snap = false) {
    this.root.position.x = x;
    this.root.position.z = z;
    this.targetYaw = yaw;
    if (snap) this.root.rotation.y = yaw;
  }

  update(dt: number) {
    this.mixer.update(dt);
    let d = this.targetYaw - this.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * Math.min(1, dt * 18);
    if (this.flashUntil > 0) {
      this.flashUntil -= dt;
      if (this.flashUntil <= 0) this.materials.forEach((m, i) => m.emissive.copy(this.baseEmissive[i]));
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.mixer.stopAllAction();
    for (const m of this.materials) m.dispose();
  }
}
