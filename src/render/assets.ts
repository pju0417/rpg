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
  return Object.fromEntries(NAMES.map((n, i) => [n, loaded[i]])) as Assets;
}
