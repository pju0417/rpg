import Phaser from 'phaser';
import { TILE } from '../config';

type Palette = Record<string, string>;

const PLAYER_ROWS = [
  '......kkkk......',
  '.....khhhhk.....',
  '....khhhhhhk....',
  '....khsssshk....',
  '....kskssksk....',
  '....kssssssk....',
  '.....kssssk.....',
  '....kkbbbbkk....',
  '...kbbbbbbbbk...',
  '...kbkbbbbkbk...',
  '...kskbbbbksk...',
  '....kkbbbbkk....',
  '.....kllllk.....',
  '.....klkklk.....',
  '.....klkklk.....',
  '.....kkkkkk.....',
];
const PLAYER_PALETTE: Palette = { k: '#1b1626', h: '#b9c2d0', s: '#f0c8a0', b: '#3d6fd1', l: '#4a3b2e' };

const SLIME_ROWS = [
  '................',
  '................',
  '................',
  '................',
  '.....kkkkkk.....',
  '...kkggggggkk...',
  '..kgggwggggggk..',
  '.kggwwggggggggk.',
  '.kggggggggggggk.',
  'kggkkggggkkggggk',
  'kggkkggggkkggggk',
  'kggggggggggggggk',
  'kgggggggggggggdk',
  '.kgggggggggggdk.',
  '..kkddddddddkk..',
  '....kkkkkkkk....',
];
const SLIME_PALETTE: Palette = { k: '#12301c', g: '#58c46a', d: '#3a9a55', w: '#d8ffe0' };

function pixelTexture(scene: Phaser.Scene, key: string, rows: string[], palette: Palette) {
  const tex = scene.textures.createCanvas(key, rows[0].length, rows.length)!;
  const ctx = tex.getContext();
  rows.forEach((row, y) => {
    if (row.length !== rows[0].length) throw new Error(`${key}: row ${y} has wrong width`);
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(x, y, 1, 1);
    });
  });
  tex.refresh();
}

function tileset(scene: Phaser.Scene) {
  const rng = new Phaser.Math.RandomDataGenerator(['tiles']);
  const tex = scene.textures.createCanvas('tiles', TILE * 4, TILE)!;
  const ctx = tex.getContext();
  // 0~2: grass variants
  for (let t = 0; t < 3; t++) {
    ctx.fillStyle = '#3f7a45';
    ctx.fillRect(t * TILE, 0, TILE, TILE);
    for (let i = 0; i < 10 + t * 8; i++) {
      ctx.fillStyle = rng.pick(['#376d3e', '#4a8a4f', '#4a8a4f', '#5a9a58']);
      ctx.fillRect(t * TILE + rng.between(0, TILE - 1), rng.between(0, TILE - 1), 1, rng.between(1, 2));
    }
  }
  // 3: stone wall
  const x0 = 3 * TILE;
  ctx.fillStyle = '#6b6878';
  ctx.fillRect(x0, 0, TILE, TILE);
  ctx.fillStyle = '#8a8798';
  ctx.fillRect(x0, 0, TILE, 2);
  ctx.fillStyle = '#3b3947';
  ctx.fillRect(x0, 7, TILE, 1);
  ctx.fillRect(x0, 15, TILE, 1);
  ctx.fillRect(x0 + 5, 0, 1, 7);
  ctx.fillRect(x0 + 12, 8, 1, 7);
  tex.refresh();
}

function shapes(scene: Phaser.Scene) {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  g.lineStyle(4, 0xffffff, 1);
  g.beginPath();
  g.arc(24, 24, 20, -Math.PI * 0.3, Math.PI * 0.3);
  g.strokePath();
  g.generateTexture('slash', 48, 48);

  g.clear();
  g.fillStyle(0xff4040, 0.35);
  g.fillCircle(24, 24, 22);
  g.lineStyle(1, 0xff6060, 0.9);
  g.strokeCircle(24, 24, 22);
  g.generateTexture('telegraph', 48, 48);

  g.clear();
  g.fillStyle(0x000000, 0.3);
  g.fillEllipse(8, 3, 12, 5);
  g.generateTexture('shadow', 16, 6);

  g.clear();
  g.fillStyle(0xffffff, 1);
  g.fillRect(0, 0, 2, 2);
  g.generateTexture('px', 2, 2);

  g.destroy();
}

export function createTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('player')) return;
  pixelTexture(scene, 'player', PLAYER_ROWS, PLAYER_PALETTE);
  pixelTexture(scene, 'slime', SLIME_ROWS, SLIME_PALETTE);
  tileset(scene);
  shapes(scene);
}
