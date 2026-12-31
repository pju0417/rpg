import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

const NAMES = [
  'knight',
  'skeleton_minion',
  'floor_tile_large',
  'wall',
  'pillar',
  'barrel_large',
  'box_large',
  'torch_mounted',
] as const;

export type AssetName = (typeof NAMES)[number];
export type Assets = Record<AssetName, GLTF>;

export async function loadAssets(): Promise<Assets> {
  const loader = new GLTFLoader();
  const loaded = await Promise.all(NAMES.map((n) => loader.loadAsync(`models/${n}.glb`)));
  for (const gltf of loaded) simplifyMaterials(gltf.scene);
  return Object.fromEntries(NAMES.map((n, i) => [n, loaded[i]])) as Assets;
}

/**
 * The models ship with physically based materials, which are costly on weak graphics chips.
 * These flat-coloured low-poly models look the same with the much cheaper Lambert shading.
 */
function simplifyMaterials(root: THREE.Object3D) {
  const cache = new Map<THREE.Material, THREE.MeshLambertMaterial>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    let mat = cache.get(src);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({
        name: src.name,
        map: src.map,
        color: src.color,
        emissive: src.emissive,
        emissiveMap: src.emissiveMap,
        emissiveIntensity: src.emissiveIntensity,
        transparent: src.transparent,
        opacity: src.opacity,
        alphaTest: src.alphaTest,
        side: src.side,
      });
      cache.set(src, mat);
    }
    mesh.material = mat;
  });
}
