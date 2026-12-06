import * as THREE from 'three';
import { createStarSpriteTexture } from './textureGenerator.js';

export function createStarfield(scene, count = 4500) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const palette = [
    new THREE.Color('#cad8ff'),
    new THREE.Color('#ffffff'),
    new THREE.Color('#fff4e8'),
    new THREE.Color('#ffd2a1'),
  ];

  // Deterministic pseudo-random generator for stable star layout
  let seed = 42197;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const theta = rand() * Math.PI * 2;
    // Concentrate slightly more stars near the galactic plane
    const isBand = rand() < 0.35;
    const u = isBand ? (rand() - 0.5) * 0.45 : rand() * 2 - 1;
    const phi = Math.acos(Math.max(-1, Math.min(1, u)));
    const radius = 500 + rand() * 1300;

    const sinPhi = Math.sin(phi);
    positions[i * 3] = radius * sinPhi * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * sinPhi * Math.sin(theta);

    const col = palette[Math.floor(rand() * palette.length)];
    const brightness = 0.55 + rand() * 0.45;
    colors[i * 3] = col.r * brightness;
    colors[i * 3 + 1] = col.g * brightness;
    colors[i * 3 + 2] = col.b * brightness;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    map: createStarSpriteTexture(),
    size: 4.5,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const starfield = new THREE.Points(geometry, material);
  scene.add(starfield);

  function update(delta) {
    starfield.rotation.y += 0.003 * delta;
  }

  return {
    starfield,
    update,
  };
}
