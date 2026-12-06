import { describe, it, expect } from 'vitest';
import { ALL_BODIES, PLANETS_DATA, SUN_DATA } from '../src/data/planetsData.js';
import {
  computeFocusCameraGoal,
  computeTrackingDelta,
} from '../src/controls/cameraController.js';

describe('planetsData', () => {
  it('contains the Sun and all 8 planets with unique IDs and complete bilingual fields', () => {
    expect(SUN_DATA.id).toBe('sun');
    expect(PLANETS_DATA).toHaveLength(8);
    expect(ALL_BODIES).toHaveLength(9);

    const ids = new Set(ALL_BODIES.map((b) => b.id));
    expect(ids.size).toBe(9);

    for (const body of ALL_BODIES) {
      expect(body.name.trim().length).toBeGreaterThan(0);
      expect(body.nameEn.trim().length).toBeGreaterThan(0);
      expect(body.info.trim().length).toBeGreaterThan(0);
      expect(body.infoEn.trim().length).toBeGreaterThan(0);
      expect(body.radius).toBeGreaterThan(0);
      expect(body.stats).toHaveLength(6);
      for (const stat of body.stats) {
        expect(stat.label.trim().length).toBeGreaterThan(0);
        expect(stat.labelEn.trim().length).toBeGreaterThan(0);
        expect(stat.value.trim().length).toBeGreaterThan(0);
        expect(stat.valueEn.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('orders planetary orbits strictly outward from Mercury to Neptune', () => {
    for (let i = 1; i < PLANETS_DATA.length; i++) {
      expect(PLANETS_DATA[i].orbitRadius).toBeGreaterThan(PLANETS_DATA[i - 1].orbitRadius);
    }
  });
});

describe('cameraController math helpers', () => {
  it('computes safe non-clipping focus camera distance and accounts for planetary rings', () => {
    const bodyPos = { x: 40, y: 0, z: 20 };
    const camPos = { x: 0, y: 95, z: 175 };

    const plainGoal = computeFocusCameraGoal(bodyPos, 4.1, false, camPos);
    const ringedGoal = computeFocusCameraGoal(bodyPos, 4.1, true, camPos);

    expect(plainGoal.distance).toBeGreaterThan(4.1 * 3);
    expect(ringedGoal.distance).toBeGreaterThan(plainGoal.distance);
    expect(plainGoal.target).toEqual(bodyPos);

    const actualDist = Math.hypot(
      plainGoal.position.x - plainGoal.target.x,
      plainGoal.position.y - plainGoal.target.y,
      plainGoal.position.z - plainGoal.target.z
    );
    expect(actualDist).toBeCloseTo(plainGoal.distance, 5);
  });

  it('handles degenerate zero horizontal camera offset without producing NaN', () => {
    const bodyPos = { x: 10, y: 0, z: 10 };
    const camPos = { x: 10, y: 50, z: 10 };
    const goal = computeFocusCameraGoal(bodyPos, 1.9, false, camPos);

    expect(Number.isFinite(goal.position.x)).toBe(true);
    expect(Number.isFinite(goal.position.y)).toBe(true);
    expect(Number.isFinite(goal.position.z)).toBe(true);
    expect(goal.distance).toBeGreaterThanOrEqual(7.5);
  });

  it('computes exact tracking delta preserving camera-to-target relative offset', () => {
    const prevPos = { x: 30, y: 0, z: 15 };
    const nextPos = { x: 32.5, y: 0.2, z: 13.8 };
    const camPos = { x: 40, y: 8, z: 25 };

    const { dx, dy, dz } = computeTrackingDelta(prevPos, nextPos);
    const updatedCam = { x: camPos.x + dx, y: camPos.y + dy, z: camPos.z + dz };

    expect(updatedCam.x - nextPos.x).toBeCloseTo(camPos.x - prevPos.x, 6);
    expect(updatedCam.y - nextPos.y).toBeCloseTo(camPos.y - prevPos.y, 6);
    expect(updatedCam.z - nextPos.z).toBeCloseTo(camPos.z - prevPos.z, 6);
  });
});
