import * as THREE from 'three';
import { PieceSymbol, Color } from 'chess.js';
import { BoardTheme } from '../store/useGameStore';
import { BOARD_THEMES } from './boardTextures';

const SEGMENTS = 28;

function makeLathe(points: [number, number][], material: THREE.Material): THREE.Mesh {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, SEGMENTS);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addAccentRing(group: THREE.Group, radius: number, y: number, material: THREE.Material) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.016, 12, 32), material);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  ring.castShadow = true;
  group.add(ring);
}

function createMaterials(color: Color, theme: BoardTheme) {
  const palette = BOARD_THEMES[theme];
  const isWhite = color === 'w';

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: isWhite ? palette.whitePiece : palette.blackPiece,
    roughness: isWhite ? 0.22 : 0.26,
    metalness: isWhite ? 0.08 : 0.32,
  });

  const accentMaterial = new THREE.MeshStandardMaterial({
    color: isWhite ? palette.whiteAccent : palette.blackAccent,
    roughness: 0.24,
    metalness: 0.88,
  });

  return { bodyMaterial, accentMaterial };
}

function createPawn(body: THREE.Material, accent: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const profile: [number, number][] = [
    [0.0, 0.0],
    [0.29, 0.0],
    [0.29, 0.05],
    [0.25, 0.08],
    [0.23, 0.13],
    [0.16, 0.2],
    [0.12, 0.36],
    [0.1, 0.48],
    [0.15, 0.51],
    [0.12, 0.54],
    [0.07, 0.57],
    [0.0, 0.57],
  ];
  group.add(makeLathe(profile, body));
  addAccentRing(group, 0.255, 0.08, accent);
  addAccentRing(group, 0.145, 0.515, accent);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 20), body);
  head.position.y = 0.68;
  head.castShadow = true;
  head.receiveShadow = true;
  group.add(head);

  return group;
}

function createRook(body: THREE.Material, accent: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const profile: [number, number][] = [
    [0.0, 0.0],
    [0.33, 0.0],
    [0.33, 0.06],
    [0.28, 0.1],
    [0.25, 0.16],
    [0.2, 0.24],
    [0.17, 0.58],
    [0.23, 0.65],
    [0.25, 0.72],
    [0.18, 0.72],
    [0.18, 0.66],
    [0.0, 0.66],
  ];
  group.add(makeLathe(profile, body));
  addAccentRing(group, 0.285, 0.1, accent);
  addAccentRing(group, 0.235, 0.65, accent);

  // 6 sculpted battlements around the crown
  const merlonGeo = new THREE.BoxGeometry(0.11, 0.12, 0.08);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const merlon = new THREE.Mesh(merlonGeo, body);
    merlon.position.set(Math.cos(angle) * 0.21, 0.78, Math.sin(angle) * 0.21);
    merlon.rotation.y = -angle + Math.PI / 2;
    merlon.castShadow = true;
    merlon.receiveShadow = true;
    group.add(merlon);
  }

  return group;
}

function createKnight(body: THREE.Material, accent: THREE.Material, color: Color): THREE.Group {
  const group = new THREE.Group();
  const baseProfile: [number, number][] = [
    [0.0, 0.0],
    [0.33, 0.0],
    [0.33, 0.06],
    [0.28, 0.1],
    [0.26, 0.16],
    [0.22, 0.22],
    [0.0, 0.22],
  ];
  group.add(makeLathe(baseProfile, body));
  addAccentRing(group, 0.285, 0.1, accent);

  // Sculpted Staunton horse silhouette via ExtrudeGeometry
  const shape = new THREE.Shape();
  shape.moveTo(-0.14, 0.0);
  shape.lineTo(0.17, 0.0);
  shape.quadraticCurveTo(0.22, 0.18, 0.14, 0.34);
  shape.quadraticCurveTo(0.26, 0.38, 0.28, 0.44);
  shape.quadraticCurveTo(0.29, 0.5, 0.2, 0.54);
  shape.lineTo(0.06, 0.66);
  shape.lineTo(0.09, 0.78);
  shape.lineTo(-0.01, 0.71);
  shape.lineTo(-0.08, 0.77);
  shape.lineTo(-0.08, 0.65);
  shape.quadraticCurveTo(-0.22, 0.52, -0.2, 0.28);
  shape.quadraticCurveTo(-0.18, 0.12, -0.14, 0.0);

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.035,
    bevelThickness: 0.035,
  };
  const headGeo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  headGeo.center();
  const headMesh = new THREE.Mesh(headGeo, body);
  headMesh.position.y = 0.56;
  headMesh.rotation.y = color === 'w' ? Math.PI / 2 : -Math.PI / 2;
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  group.add(headMesh);

  // Subtle gold collar
  addAccentRing(group, 0.225, 0.21, accent);

  return group;
}

function createBishop(body: THREE.Material, accent: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const profile: [number, number][] = [
    [0.0, 0.0],
    [0.33, 0.0],
    [0.33, 0.06],
    [0.28, 0.1],
    [0.25, 0.16],
    [0.18, 0.24],
    [0.14, 0.52],
    [0.18, 0.56],
    [0.13, 0.6],
    [0.19, 0.72],
    [0.17, 0.84],
    [0.08, 0.94],
    [0.0, 0.96],
  ];
  group.add(makeLathe(profile, body));
  addAccentRing(group, 0.285, 0.1, accent);
  addAccentRing(group, 0.18, 0.56, accent);

  // Top finial orb
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 16), accent);
  orb.position.y = 1.0;
  orb.castShadow = true;
  group.add(orb);

  return group;
}

function createQueen(body: THREE.Material, accent: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const profile: [number, number][] = [
    [0.0, 0.0],
    [0.36, 0.0],
    [0.36, 0.07],
    [0.31, 0.11],
    [0.27, 0.18],
    [0.2, 0.28],
    [0.15, 0.64],
    [0.21, 0.7],
    [0.16, 0.75],
    [0.25, 0.9],
    [0.21, 0.96],
    [0.14, 0.93],
    [0.0, 0.94],
  ];
  group.add(makeLathe(profile, body));
  addAccentRing(group, 0.315, 0.11, accent);
  addAccentRing(group, 0.21, 0.7, accent);
  addAccentRing(group, 0.235, 0.92, accent);

  // 8 coronet pearls
  const pearlGeo = new THREE.SphereGeometry(0.036, 12, 12);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const pearl = new THREE.Mesh(pearlGeo, accent);
    pearl.position.set(Math.cos(angle) * 0.22, 0.99, Math.sin(angle) * 0.22);
    pearl.castShadow = true;
    group.add(pearl);
  }

  // Central crown dome + jewel
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), body);
  dome.position.y = 0.98;
  dome.castShadow = true;
  group.add(dome);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 16), accent);
  finial.position.y = 1.12;
  finial.castShadow = true;
  group.add(finial);

  return group;
}

function createKing(body: THREE.Material, accent: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const profile: [number, number][] = [
    [0.0, 0.0],
    [0.37, 0.0],
    [0.37, 0.07],
    [0.32, 0.12],
    [0.28, 0.2],
    [0.21, 0.3],
    [0.16, 0.72],
    [0.23, 0.78],
    [0.18, 0.84],
    [0.26, 1.0],
    [0.22, 1.07],
    [0.0, 1.08],
  ];
  group.add(makeLathe(profile, body));
  addAccentRing(group, 0.325, 0.12, accent);
  addAccentRing(group, 0.23, 0.78, accent);
  addAccentRing(group, 0.245, 1.03, accent);

  // Sculpted Royal Cross in metallic accent
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.06), accent);
  vBar.position.y = 1.2;
  vBar.castShadow = true;
  group.add(vBar);

  const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.06, 0.06), accent);
  hBar.position.y = 1.23;
  hBar.castShadow = true;
  group.add(hBar);

  return group;
}

export function createChessPiece(
  piece: PieceSymbol,
  color: Color,
  theme: BoardTheme = 'obsidian-gold'
): THREE.Group {
  const { bodyMaterial, accentMaterial } = createMaterials(color, theme);
  switch (piece) {
    case 'p':
      return createPawn(bodyMaterial, accentMaterial);
    case 'r':
      return createRook(bodyMaterial, accentMaterial);
    case 'n':
      return createKnight(bodyMaterial, accentMaterial, color);
    case 'b':
      return createBishop(bodyMaterial, accentMaterial);
    case 'q':
      return createQueen(bodyMaterial, accentMaterial);
    case 'k':
      return createKing(bodyMaterial, accentMaterial);
    default:
      return new THREE.Group();
  }
}
