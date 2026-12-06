import * as THREE from 'three';

function hash3(ix, iy, iz, seed) {
  let n = ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1597334677;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return ((n >>> 0) % 100000) / 100000;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function valueNoise3D(x, y, z, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);

  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);
  const fz = smoothstep(z - iz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);

  const nxy0 = lerp(nx00, nx10, fy);
  const nxy1 = lerp(nx01, nx11, fy);

  return lerp(nxy0, nxy1, fz);
}

function fbm3D(x, y, z, seed, octaves = 4) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise3D(x * frequency, y * frequency, z * frequency, seed + i * 31);
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.05;
  }

  return value / norm;
}

function createSeededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createSphericalCraters(count, seed) {
  const rand = createSeededRandom(seed);
  const craters = [];
  for (let i = 0; i < count; i++) {
    const theta = rand() * Math.PI * 2;
    const u = rand() * 2 - 1;
    const s = Math.sqrt(1 - u * u);
    craters.push({
      x: s * Math.cos(theta),
      y: u,
      z: s * Math.sin(theta),
      radius: 0.05 + rand() * 0.16,
      depth: 0.25 + rand() * 0.45,
    });
  }
  return craters;
}

function mixRgb(c1, c2, t) {
  const k = clamp(t);
  return [
    Math.round(lerp(c1[0], c2[0], k)),
    Math.round(lerp(c1[1], c2[1], k)),
    Math.round(lerp(c1[2], c2[2], k)),
  ];
}

function renderEquirectangular(width, height, pixelFn) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;

  for (let py = 0; py < height; py++) {
    const v = py / (height - 1);
    const lat = (0.5 - v) * Math.PI; // +pi/2 at north pole, -pi/2 at south
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

    for (let px = 0; px < width; px++) {
      const u = px / width;
      const lon = u * Math.PI * 2;
      const sx = cosLat * Math.cos(lon);
      const sy = sinLat;
      const sz = cosLat * Math.sin(lon);

      const [r, g, b, a = 255] = pixelFn(sx, sy, sz, u, v, sinLat);
      const idx = (py * width + px) * 4;
      data[idx] = clamp(r, 0, 255);
      data[idx + 1] = clamp(g, 0, 255);
      data[idx + 2] = clamp(b, 0, 255);
      data[idx + 3] = clamp(a, 0, 255);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createPlanetTexture(textureType) {
  const W = 512;
  const H = 256;

  if (textureType === 'sun') {
    return renderEquirectangular(W, H, (sx, sy, sz) => {
      const n1 = fbm3D(sx * 4.5, sy * 4.5, sz * 4.5, 11, 4);
      const n2 = fbm3D(sx * 10 + n1 * 1.4, sy * 10, sz * 10 + n1 * 1.4, 29, 3);
      const heat = clamp(n1 * 0.6 + n2 * 0.4);
      let rgb;
      if (heat < 0.42) {
        rgb = mixRgb([195, 55, 8], [245, 130, 18], heat / 0.42);
      } else if (heat < 0.75) {
        rgb = mixRgb([245, 130, 18], [255, 206, 72], (heat - 0.42) / 0.33);
      } else {
        rgb = mixRgb([255, 206, 72], [255, 248, 196], (heat - 0.75) / 0.25);
      }
      return rgb;
    });
  }

  if (textureType === 'mercury' || textureType === 'moon') {
    const seed = textureType === 'mercury' ? 101 : 202;
    const craters = createSphericalCraters(textureType === 'mercury' ? 42 : 52, seed + 5);
    const baseDark = textureType === 'mercury' ? [88, 82, 78] : [115, 118, 124];
    const baseLight = textureType === 'mercury' ? [175, 165, 152] : [212, 214, 218];

    return renderEquirectangular(W, H, (sx, sy, sz) => {
      let tone = fbm3D(sx * 3.8, sy * 3.8, sz * 3.8, seed, 4);
      const detail = fbm3D(sx * 12, sy * 12, sz * 12, seed + 17, 3);
      tone = tone * 0.72 + detail * 0.28;

      for (let i = 0; i < craters.length; i++) {
        const c = craters[i];
        const dx = sx - c.x;
        const dy = sy - c.y;
        const dz = sz - c.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < c.radius * 1.3) {
          const rNorm = d / c.radius;
          if (rNorm < 0.8) {
            tone -= (1 - rNorm / 0.8) * c.depth * 0.55;
          } else {
            const rim = 1 - Math.abs(rNorm - 1.0) / 0.3;
            tone += clamp(rim) * c.depth * 0.35;
          }
        }
      }

      return mixRgb(baseDark, baseLight, clamp(tone));
    });
  }

  if (textureType === 'venus') {
    return renderEquirectangular(W, H, (sx, sy, sz, _u, _v, sinLat) => {
      const swirl = fbm3D(sx * 2.5, sy * 5.0, sz * 2.5, 303, 4);
      const band = Math.sin(sinLat * 9.0 + swirl * 4.2) * 0.5 + 0.5;
      const fine = fbm3D(sx * 6 + swirl, sy * 9, sz * 6, 317, 3);
      const t = clamp(band * 0.55 + fine * 0.45);
      return mixRgb([184, 124, 54], [244, 210, 142], t);
    });
  }

  if (textureType === 'earth') {
    return renderEquirectangular(W, H, (sx, sy, sz, _u, _v, sinLat) => {
      const absLat = Math.abs(sinLat);
      const continent = fbm3D(sx * 2.2, sy * 2.2, sz * 2.2, 404, 5);
      const detail = fbm3D(sx * 8.0, sy * 8.0, sz * 8.0, 419, 3);
      const elevation = continent * 0.78 + detail * 0.22;

      if (absLat > 0.84 - detail * 0.08) {
        return mixRgb([216, 232, 244], [248, 252, 255], detail);
      }

      if (elevation < 0.51) {
        const depth = clamp(elevation / 0.51);
        return mixRgb([14, 48, 112], [38, 118, 192], Math.pow(depth, 1.5));
      }

      const land = clamp((elevation - 0.51) / 0.49);
      const aridity = fbm3D(sx * 3.5 + 5, sy * 3.5, sz * 3.5 + 5, 433, 3);
      if (land < 0.1) {
        return mixRgb([178, 168, 124], [62, 126, 66], land / 0.1);
      }
      if (land > 0.72) {
        return mixRgb([130, 120, 108], [218, 218, 222], (land - 0.72) / 0.28);
      }
      if (absLat < 0.45 && aridity > 0.56) {
        return mixRgb([165, 146, 92], [208, 182, 126], (aridity - 0.56) / 0.44);
      }
      return mixRgb([46, 108, 54], [94, 142, 74], land);
    });
  }

  if (textureType === 'mars') {
    const craters = createSphericalCraters(24, 505);
    return renderEquirectangular(W, H, (sx, sy, sz, _u, _v, sinLat) => {
      const absLat = Math.abs(sinLat);
      const base = fbm3D(sx * 2.8, sy * 2.8, sz * 2.8, 509, 4);
      const detail = fbm3D(sx * 9.0, sy * 9.0, sz * 9.0, 523, 3);
      let t = clamp(base * 0.7 + detail * 0.3);

      if (absLat > 0.89 - detail * 0.05) {
        return mixRgb([224, 215, 210], [248, 245, 242], detail);
      }

      for (let i = 0; i < craters.length; i++) {
        const c = craters[i];
        const d = Math.hypot(sx - c.x, sy - c.y, sz - c.z);
        if (d < c.radius) {
          t -= (1 - d / c.radius) * 0.18;
        }
      }

      return mixRgb([126, 52, 34], [224, 126, 82], clamp(t));
    });
  }

  if (textureType === 'jupiter') {
    return renderEquirectangular(W, H, (sx, sy, sz, u, _v, sinLat) => {
      const turb = fbm3D(sx * 3.5, sy * 9.0, sz * 3.5, 601, 4);
      const bandWave =
        Math.sin(sinLat * 22.0 + turb * 2.4) * 0.5 +
        Math.cos(sinLat * 11.0 - turb * 1.6) * 0.25 +
        0.5;
      const t = clamp(bandWave * 0.72 + turb * 0.28);

      let rgb;
      if (t < 0.35) {
        rgb = mixRgb([148, 92, 62], [198, 146, 102], t / 0.35);
      } else if (t < 0.7) {
        rgb = mixRgb([198, 146, 102], [234, 214, 184], (t - 0.35) / 0.35);
      } else {
        rgb = mixRgb([234, 214, 184], [212, 184, 148], (t - 0.7) / 0.3);
      }

      // Great Red Spot around southern mid-latitudes
      const du = Math.min(Math.abs(u - 0.35), 1 - Math.abs(u - 0.35));
      const dLat = sinLat + 0.36;
      const spotDist = Math.sqrt((du / 0.065) ** 2 + (dLat / 0.11) ** 2);
      if (spotDist < 1.15) {
        const k = clamp(1 - spotDist / 1.15);
        const swirlSpot = Math.sin(spotDist * 9.0 + turb * 3.0) * 0.5 + 0.5;
        const spotColor = mixRgb([188, 72, 48], [226, 118, 76], swirlSpot);
        rgb = mixRgb(rgb, spotColor, Math.pow(k, 0.75));
      }

      return rgb;
    });
  }

  if (textureType === 'saturn') {
    return renderEquirectangular(W, H, (sx, sy, sz, _u, _v, sinLat) => {
      const turb = fbm3D(sx * 2.5, sy * 8.0, sz * 2.5, 701, 3);
      const band = Math.sin(sinLat * 20.0 + turb * 1.4) * 0.5 + 0.5;
      const polarDark = clamp(1 - Math.abs(sinLat) * 0.35);
      const t = clamp((band * 0.65 + turb * 0.35) * polarDark);
      return mixRgb([172, 146, 102], [242, 222, 174], t);
    });
  }

  if (textureType === 'uranus') {
    return renderEquirectangular(W, H, (sx, sy, sz, _u, _v, sinLat) => {
      const n = fbm3D(sx * 2.0, sy * 6.0, sz * 2.0, 809, 3);
      const band = Math.cos(sinLat * 8.0 + n * 0.8) * 0.5 + 0.5;
      return mixRgb([118, 206, 214], [186, 238, 240], clamp(band * 0.65 + n * 0.35));
    });
  }

  // neptune
  return renderEquirectangular(W, H, (sx, sy, sz, u, _v, sinLat) => {
    const turb = fbm3D(sx * 3.2, sy * 7.5, sz * 3.2, 907, 4);
    const band = Math.sin(sinLat * 14.0 + turb * 1.8) * 0.5 + 0.5;
    let rgb = mixRgb([34, 68, 178], [78, 134, 245], clamp(band * 0.6 + turb * 0.4));

    const du = Math.min(Math.abs(u - 0.62), 1 - Math.abs(u - 0.62));
    const dLat = sinLat + 0.32;
    const spotDist = Math.sqrt((du / 0.055) ** 2 + (dLat / 0.095) ** 2);
    if (spotDist < 1.0) {
      rgb = mixRgb(rgb, [20, 40, 120], Math.pow(1 - spotDist, 0.8));
    }

    return rgb;
  });
}

export function createEarthCloudsTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(512, 256);
  const data = imageData.data;

  for (let py = 0; py < 256; py++) {
    const v = py / 255;
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

    for (let px = 0; px < 512; px++) {
      const u = px / 512;
      const lon = u * Math.PI * 2;
      const sx = cosLat * Math.cos(lon);
      const sy = sinLat;
      const sz = cosLat * Math.sin(lon);

      const n = fbm3D(sx * 3.4 + 2.1, sy * 4.5, sz * 3.4 - 1.3, 457, 4);
      const alpha = clamp((n - 0.49) / 0.32);
      const idx = (py * 512 + px) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha * 215);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createRingTexture(type = 'saturn') {
  const width = 512;
  const height = 32;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;

  for (let x = 0; x < width; x++) {
    const u = x / (width - 1);
    let r = 215;
    let g = 195;
    let b = 155;
    let a = 0;

    if (type === 'saturn') {
      const edgeFade = smoothstep(clamp(u / 0.06)) * smoothstep(clamp((1 - u) / 0.05));
      const fine =
        0.72 +
        0.16 * Math.sin(u * 95) +
        0.12 * Math.cos(u * 210);
      // Cassini Division gap around 0.57..0.63
      const cassiniGap =
        u > 0.56 && u < 0.635
          ? 0.08 + 0.92 * Math.pow(Math.abs((u - 0.5975) / 0.0375), 3)
          : 1.0;
      // Encke Gap around 0.87..0.89
      const enckeGap = u > 0.87 && u < 0.888 ? 0.2 : 1.0;
      // Inner C ring is dimmer
      const cRingDim = u < 0.22 ? 0.4 + 0.6 * (u / 0.22) : 1.0;

      const rgb = mixRgb([184, 162, 130], [238, 222, 186], clamp(fine));
      r = rgb[0];
      g = rgb[1];
      b = rgb[2];
      a = Math.round(clamp(edgeFade * fine * cassiniGap * enckeGap * cRingDim) * 240);
    } else {
      // Uranus subtle rings
      const band1 = Math.exp(-Math.pow((u - 0.3) / 0.06, 2));
      const band2 = Math.exp(-Math.pow((u - 0.65) / 0.08, 2));
      const band3 = Math.exp(-Math.pow((u - 0.88) / 0.04, 2));
      r = 165;
      g = 220;
      b = 228;
      a = Math.round(clamp(band1 * 0.55 + band2 * 0.75 + band3 * 0.65) * 180);
    }

    for (let y = 0; y < height; y++) {
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createGlowTexture(
  innerColor = 'rgba(255, 225, 130, 0.95)',
  midColor = 'rgba(255, 145, 35, 0.38)',
  outerColor = 'rgba(255, 90, 0, 0)'
) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.35, midColor);
  grad.addColorStop(1, outerColor);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createStarSpriteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.8)');
  grad.addColorStop(0.65, 'rgba(200, 220, 255, 0.18)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
