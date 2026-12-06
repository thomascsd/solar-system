import * as THREE from 'three';
import { PLANETS_DATA, SUN_DATA } from '../data/planetsData.js';
import {
  createEarthCloudsTexture,
  createGlowTexture,
  createPlanetTexture,
  createRingTexture,
} from './textureGenerator.js';

function createOrbitLine(radius, segments = 160) {
  const points = [];
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({
    color: 0x6b82a8,
    transparent: true,
    opacity: 0.22,
  });
  return new THREE.LineLoop(geometry, material);
}

function createRadialRingGeometry(innerRadius, outerRadius, thetaSegments = 96) {
  const geometry = new THREE.RingGeometry(innerRadius, outerRadius, thetaSegments, 1);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const v3 = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v3.fromBufferAttribute(pos, i);
    const dist = v3.length();
    const u = (dist - innerRadius) / (outerRadius - innerRadius);
    uv.setXY(i, Math.max(0, Math.min(1, u)), 0.5);
  }
  uv.needsUpdate = true;
  return geometry;
}

export function createSolarSystem(scene) {
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const bodies = [];
  const bodyById = new Map();
  const raycastTargets = [];
  const orbitLines = [];

  let hoveredId = null;
  let selectedId = null;
  let elapsedPulse = 0;

  // 1. Build Sun
  const sunPivot = new THREE.Group();
  rootGroup.add(sunPivot);

  const sunGeo = new THREE.SphereGeometry(SUN_DATA.radius, 64, 64);
  const sunMat = new THREE.MeshBasicMaterial({
    map: createPlanetTexture(SUN_DATA.textureType),
  });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.userData.bodyId = SUN_DATA.id;
  sunPivot.add(sunMesh);
  raycastTargets.push(sunMesh);

  const innerCoronaMat = new THREE.SpriteMaterial({
    map: createGlowTexture(
      'rgba(255, 232, 145, 0.92)',
      'rgba(255, 140, 32, 0.42)',
      'rgba(255, 80, 0, 0)'
    ),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerCorona = new THREE.Sprite(innerCoronaMat);
  innerCorona.scale.set(SUN_DATA.radius * 3.1, SUN_DATA.radius * 3.1, 1);
  sunPivot.add(innerCorona);

  const outerCoronaMat = new THREE.SpriteMaterial({
    map: createGlowTexture(
      'rgba(255, 180, 70, 0.4)',
      'rgba(255, 95, 20, 0.14)',
      'rgba(255, 60, 0, 0)'
    ),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerCorona = new THREE.Sprite(outerCoronaMat);
  outerCorona.scale.set(SUN_DATA.radius * 4.8, SUN_DATA.radius * 4.8, 1);
  sunPivot.add(outerCorona);

  const sunBody = {
    id: SUN_DATA.id,
    data: SUN_DATA,
    mesh: sunMesh,
    pivot: sunPivot,
    orbitLine: null,
    getWorldPosition(targetVec) {
      return sunMesh.getWorldPosition(targetVec);
    },
  };
  bodies.push(sunBody);
  bodyById.set(SUN_DATA.id, sunBody);

  // 2. Build Planets
  const planetControllers = PLANETS_DATA.map((data) => {
    const orbitTiltGroup = new THREE.Group();
    orbitTiltGroup.rotation.x = data.orbitInclination * 0.65;
    orbitTiltGroup.rotation.z = data.orbitInclination * 0.75;
    rootGroup.add(orbitTiltGroup);

    const orbitLine = createOrbitLine(data.orbitRadius);
    orbitTiltGroup.add(orbitLine);
    orbitLines.push(orbitLine);

    const planetPivot = new THREE.Group();
    let angle = data.initialAngle;
    planetPivot.position.set(
      Math.cos(angle) * data.orbitRadius,
      0,
      Math.sin(angle) * data.orbitRadius
    );
    orbitTiltGroup.add(planetPivot);

    const axialTiltGroup = new THREE.Group();
    axialTiltGroup.rotation.z = data.axialTilt;
    planetPivot.add(axialTiltGroup);

    const planetGeo = new THREE.SphereGeometry(data.radius, 48, 48);
    const planetMat = new THREE.MeshStandardMaterial({
      map: createPlanetTexture(data.textureType),
      roughness: 0.82,
      metalness: 0.04,
    });
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    planetMesh.userData.bodyId = data.id;
    axialTiltGroup.add(planetMesh);
    raycastTargets.push(planetMesh);

    // Transparent hit sphere for smaller planets so dynamic clicking is effortless
    if (data.radius < 2.5) {
      const hitRadius = Math.max(data.radius * 1.9, 2.8);
      const hitGeo = new THREE.SphereGeometry(hitRadius, 16, 16);
      const hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.visible = true;
      hitMesh.userData.bodyId = data.id;
      planetPivot.add(hitMesh);
      raycastTargets.push(hitMesh);
    }

    // Optional cloud layer (Earth)
    let cloudMesh = null;
    if (data.hasClouds) {
      const cloudGeo = new THREE.SphereGeometry(data.radius * 1.018, 48, 48);
      const cloudMat = new THREE.MeshStandardMaterial({
        map: createEarthCloudsTexture(),
        transparent: true,
        opacity: 0.88,
        roughness: 0.9,
        depthWrite: false,
      });
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
      axialTiltGroup.add(cloudMesh);
    }

    // Optional atmosphere halo (Earth, Venus)
    if (data.hasAtmosphere) {
      const atmoGeo = new THREE.SphereGeometry(data.radius * 1.07, 36, 36);
      const atmoMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(data.atmosphereColor || '#66b3ff'),
        transparent: true,
        opacity: 0.16,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
      axialTiltGroup.add(atmoMesh);
    }

    // Optional rings (Saturn, Uranus)
    if (data.hasRings && data.ringConfig) {
      const { innerRadius, outerRadius, opacity, type } = data.ringConfig;
      const ringGeo = createRadialRingGeometry(innerRadius, outerRadius, 96);
      const ringMat = new THREE.MeshStandardMaterial({
        map: createRingTexture(type),
        side: THREE.DoubleSide,
        transparent: true,
        opacity,
        roughness: 0.9,
        metalness: 0.02,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      axialTiltGroup.add(ringMesh);
    }

    // Optional moons (Earth's Moon)
    const moonControllers = (data.moons || []).map((moonData) => {
      const moonGeo = new THREE.SphereGeometry(moonData.radius, 24, 24);
      const moonMat = new THREE.MeshStandardMaterial({
        map: createPlanetTexture('moon'),
        roughness: 0.9,
      });
      const moonMesh = new THREE.Mesh(moonGeo, moonMat);
      let moonAngle = 0.8;
      moonMesh.position.set(
        Math.cos(moonAngle) * moonData.orbitRadius,
        0,
        Math.sin(moonAngle) * moonData.orbitRadius
      );
      planetPivot.add(moonMesh);

      return {
        update(dt) {
          moonAngle += moonData.orbitSpeed * dt;
          moonMesh.position.set(
            Math.cos(moonAngle) * moonData.orbitRadius,
            Math.sin(moonAngle * 0.5) * 0.18,
            Math.sin(moonAngle) * moonData.orbitRadius
          );
          moonMesh.rotation.y += 0.4 * dt;
        },
      };
    });

    const controller = {
      id: data.id,
      data,
      mesh: planetMesh,
      pivot: planetPivot,
      orbitLine,
      getWorldPosition(targetVec) {
        return planetMesh.getWorldPosition(targetVec);
      },
      update(dt) {
        angle += data.orbitSpeed * dt;
        planetPivot.position.set(
          Math.cos(angle) * data.orbitRadius,
          0,
          Math.sin(angle) * data.orbitRadius
        );
        planetMesh.rotation.y += data.rotationSpeed * dt;
        if (cloudMesh) {
          cloudMesh.rotation.y += data.rotationSpeed * 1.24 * dt;
        }
        moonControllers.forEach((m) => m.update(dt));
      },
    };

    bodies.push(controller);
    bodyById.set(data.id, controller);
    return controller;
  });

  function refreshOrbitStyles() {
    bodies.forEach((body) => {
      if (!body.orbitLine) return;
      const mat = body.orbitLine.material;
      if (body.id === selectedId) {
        mat.color.set(body.data.accentColor);
        mat.opacity = 0.85;
      } else if (body.id === hoveredId) {
        mat.color.set(body.data.accentColor);
        mat.opacity = 0.6;
      } else {
        mat.color.setHex(0x6b82a8);
        mat.opacity = 0.22;
      }
    });
  }

  function update(delta, speedMultiplier = 1, isPaused = false) {
    elapsedPulse += delta;
    const pulse = 1 + Math.sin(elapsedPulse * 2.1) * 0.035;
    innerCorona.scale.set(
      SUN_DATA.radius * 3.1 * pulse,
      SUN_DATA.radius * 3.1 * pulse,
      1
    );
    outerCorona.scale.set(
      SUN_DATA.radius * 4.8 * (2 - pulse * 0.98),
      SUN_DATA.radius * 4.8 * (2 - pulse * 0.98),
      1
    );

    if (isPaused) return;

    const dt = delta * speedMultiplier;
    sunMesh.rotation.y += SUN_DATA.rotationSpeed * dt;
    planetControllers.forEach((planet) => planet.update(dt));
  }

  function setOrbitsVisible(visible) {
    orbitLines.forEach((line) => {
      line.visible = visible;
    });
  }

  function setHoveredBody(id) {
    if (hoveredId === id) return;
    hoveredId = id;
    refreshOrbitStyles();
  }

  function setSelectedBody(id) {
    if (selectedId === id) return;
    selectedId = id;
    refreshOrbitStyles();
  }

  return {
    update,
    getAllBodies: () => bodies,
    getBodyById: (id) => bodyById.get(id) || null,
    getRaycastTargets: () => raycastTargets,
    setOrbitsVisible,
    setHoveredBody,
    setSelectedBody,
  };
}
