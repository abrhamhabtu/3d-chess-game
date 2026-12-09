import * as THREE from 'three';
import { BoardTheme } from '../store/useGameStore';

export interface ThemePalette {
  name: string;
  lightSquare: string;
  lightVein: string;
  darkSquare: string;
  darkVein: string;
  frameColor: number;
  accentMetal: number;
  underglow: number;
  bgHex: number;
  whitePiece: number;
  blackPiece: number;
  whiteAccent: number;
  blackAccent: number;
}

export const BOARD_THEMES: Record<BoardTheme, ThemePalette> = {
  'obsidian-gold': {
    name: 'Obsidian & Gold',
    lightSquare: '#e7e2d8',
    lightVein: '#c9bfa9',
    darkSquare: '#1a1f2c',
    darkVein: '#2b3347',
    frameColor: 0x0c0f17,
    accentMetal: 0xd4af37,
    underglow: 0xf59e0b,
    bgHex: 0x070a12,
    whitePiece: 0xf4efe6,
    blackPiece: 0x161b26,
    whiteAccent: 0xd9a84e,
    blackAccent: 0xc99738,
  },
  'emerald-marble': {
    name: 'Emerald Marble',
    lightSquare: '#eae8e1',
    lightVein: '#c8d0c7',
    darkSquare: '#102924',
    darkVein: '#1d453d',
    frameColor: 0x091412,
    accentMetal: 0xe2c275,
    underglow: 0x10b981,
    bgHex: 0x060d0c,
    whitePiece: 0xf5f2ea,
    blackPiece: 0x0f221e,
    whiteAccent: 0xd4b26a,
    blackAccent: 0x34d399,
  },
  'midnight-cyan': {
    name: 'Cyber Slate',
    lightSquare: '#dce4ef',
    lightVein: '#b5c4d8',
    darkSquare: '#111827',
    darkVein: '#1e2c44',
    frameColor: 0x090e1a,
    accentMetal: 0x38bdf8,
    underglow: 0x06b6d4,
    bgHex: 0x050914,
    whitePiece: 0xeef4ff,
    blackPiece: 0x121a2b,
    whiteAccent: 0x38bdf8,
    blackAccent: 0x22d3ee,
  },
};

export function createMarbleTexture(baseColor: string, veinColor: string, seed = 1): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random helper
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // Soft cloudy stone patches
  for (let i = 0; i < 18; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 30 + rand() * 80;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, veinColor + '28');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  // Fine marble veins
  ctx.strokeStyle = veinColor + '55';
  for (let v = 0; v < 5; v++) {
    ctx.beginPath();
    let vx = rand() * size;
    let vy = 0;
    ctx.moveTo(vx, vy);
    ctx.lineWidth = 0.6 + rand() * 1.4;
    for (let step = 1; step <= 12; step++) {
      vx += (rand() - 0.5) * 38;
      vy = (step / 12) * size;
      ctx.lineTo(vx, vy);
    }
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function createCoordinateLabelTexture(text: string, hexColor: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const colorStr = '#' + hexColor.toString(16).padStart(6, '0');
  ctx.fillStyle = colorStr;
  ctx.font = '600 64px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, size / 2, size / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
