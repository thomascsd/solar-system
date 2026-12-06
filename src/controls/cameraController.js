import * as THREE from 'three';

export const OVERVIEW_POSITION = { x: 0, y: 95, z: 175 };
export const OVERVIEW_TARGET = { x: 0, y: 0, z: 0 };

export function computeFocusCameraGoal(
  bodyWorldPos,
  bodyRadius,
  hasRings = false,
  currentCameraPos = { x: 0, y: 95, z: 175 }
) {
  const effectiveRadius = hasRings ? bodyRadius * 2.0 : bodyRadius;
  const distance = Math.max(effectiveRadius * 3.8 + 2.8, 7.5);

  let dx = currentCameraPos.x - bodyWorldPos.x;
  let dz = currentCameraPos.z - bodyWorldPos.z;
  const horizLen = Math.hypot(dx, dz);

  if (horizLen < 1e-4) {
    dx = 0.6;
    dz = 0.8;
  } else {
    dx /= horizLen;
    dz /= horizLen;
  }

  const elevationAngle = 0.35; // ~20 degrees above orbital plane
  const cosElev = Math.cos(elevationAngle);
  const sinElev = Math.sin(elevationAngle);

  return {
    position: {
      x: bodyWorldPos.x + dx * cosElev * distance,
      y: bodyWorldPos.y + sinElev * distance,
      z: bodyWorldPos.z + dz * cosElev * distance,
    },
    target: {
      x: bodyWorldPos.x,
      y: bodyWorldPos.y,
      z: bodyWorldPos.z,
    },
    distance,
  };
}

export function computeTrackingDelta(prevWorldPos, currentWorldPos) {
  return {
    dx: currentWorldPos.x - prevWorldPos.x,
    dy: currentWorldPos.y - prevWorldPos.y,
    dz: currentWorldPos.z - prevWorldPos.z,
  };
}

function easeOutCubic(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export function createCameraController(camera, controls) {
  let state = 'overview'; // 'overview' | 'transitioning-to-body' | 'tracking' | 'transitioning-to-overview'
  let focusedBody = null;

  const startCamPos = new THREE.Vector3();
  const startTarget = new THREE.Vector3();
  const approachOffset = new THREE.Vector3();
  const prevBodyWorldPos = new THREE.Vector3();
  const liveBodyPos = new THREE.Vector3();
  const overviewPosVec = new THREE.Vector3(
    OVERVIEW_POSITION.x,
    OVERVIEW_POSITION.y,
    OVERVIEW_POSITION.z
  );
  const overviewTargetVec = new THREE.Vector3(
    OVERVIEW_TARGET.x,
    OVERVIEW_TARGET.y,
    OVERVIEW_TARGET.z
  );

  let transitionElapsed = 0;
  const transitionDuration = 1.05;

  controls.addEventListener('start', () => {
    if (state === 'transitioning-to-overview') {
      state = 'overview';
    }
  });

  function focusOnBody(body) {
    if (!body) return;
    focusedBody = body;
    body.getWorldPosition(liveBodyPos);
    prevBodyWorldPos.copy(liveBodyPos);

    const goal = computeFocusCameraGoal(
      liveBodyPos,
      body.data.radius,
      Boolean(body.data.hasRings),
      camera.position
    );

    approachOffset.set(
      goal.position.x - goal.target.x,
      goal.position.y - goal.target.y,
      goal.position.z - goal.target.z
    );

    startCamPos.copy(camera.position);
    startTarget.copy(controls.target);
    transitionElapsed = 0;
    state = 'transitioning-to-body';

    const effectiveRadius = body.data.hasRings ? body.data.radius * 2.0 : body.data.radius;
    controls.minDistance = Math.max(effectiveRadius * 1.6, 2.8);
    controls.maxDistance = Math.max(effectiveRadius * 14, 60);
  }

  function resetToOverview() {
    if (state === 'overview' && !focusedBody) return;
    focusedBody = null;
    startCamPos.copy(camera.position);
    startTarget.copy(controls.target);
    transitionElapsed = 0;
    state = 'transitioning-to-overview';

    controls.minDistance = 20;
    controls.maxDistance = 420;
  }

  function update(delta) {
    if (state === 'transitioning-to-body' && focusedBody) {
      transitionElapsed += delta;
      const t = easeOutCubic(transitionElapsed / transitionDuration);

      focusedBody.getWorldPosition(liveBodyPos);
      const goalCamX = liveBodyPos.x + approachOffset.x;
      const goalCamY = liveBodyPos.y + approachOffset.y;
      const goalCamZ = liveBodyPos.z + approachOffset.z;

      controls.target.set(
        THREE.MathUtils.lerp(startTarget.x, liveBodyPos.x, t),
        THREE.MathUtils.lerp(startTarget.y, liveBodyPos.y, t),
        THREE.MathUtils.lerp(startTarget.z, liveBodyPos.z, t)
      );

      camera.position.set(
        THREE.MathUtils.lerp(startCamPos.x, goalCamX, t),
        THREE.MathUtils.lerp(startCamPos.y, goalCamY, t),
        THREE.MathUtils.lerp(startCamPos.z, goalCamZ, t)
      );

      prevBodyWorldPos.copy(liveBodyPos);

      if (transitionElapsed >= transitionDuration) {
        state = 'tracking';
      }
    } else if (state === 'tracking' && focusedBody) {
      focusedBody.getWorldPosition(liveBodyPos);
      const { dx, dy, dz } = computeTrackingDelta(prevBodyWorldPos, liveBodyPos);
      camera.position.x += dx;
      camera.position.y += dy;
      camera.position.z += dz;
      controls.target.x += dx;
      controls.target.y += dy;
      controls.target.z += dz;
      prevBodyWorldPos.copy(liveBodyPos);
    } else if (state === 'transitioning-to-overview') {
      transitionElapsed += delta;
      const t = easeOutCubic(transitionElapsed / transitionDuration);

      controls.target.lerpVectors(startTarget, overviewTargetVec, t);
      camera.position.lerpVectors(startCamPos, overviewPosVec, t);

      if (transitionElapsed >= transitionDuration) {
        state = 'overview';
      }
    }

    controls.update();
  }

  return {
    focusOnBody,
    resetToOverview,
    update,
    getState: () => state,
    getFocusedBody: () => focusedBody,
  };
}
