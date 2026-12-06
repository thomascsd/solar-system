import * as THREE from 'three';

export function createInteractionManager({
  domElement,
  camera,
  solarSystem,
  onSelectBody,
  onClearSelection,
  onHoverChange,
  onTogglePause,
}) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = null;

  function updatePointer(clientX, clientY) {
    const rect = domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  function pickBody(clientX, clientY) {
    updatePointer(clientX, clientY);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(solarSystem.getRaycastTargets(), false);
    if (hits.length === 0) return null;
    const hitId = hits[0].object.userData.bodyId;
    return solarSystem.getBodyById(hitId);
  }

  function handlePointerDown(e) {
    if (e.button !== 0) return;
    pointerDownPos = { x: e.clientX, y: e.clientY };
  }

  function handlePointerUp(e) {
    if (e.button !== 0 || !pointerDownPos) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    pointerDownPos = null;

    // Ignore camera drag gestures
    if (dist > 5) return;

    const body = pickBody(e.clientX, e.clientY);
    if (body) {
      onSelectBody(body);
    } else {
      onClearSelection();
    }
  }

  function handlePointerMove(e) {
    const body = pickBody(e.clientX, e.clientY);
    domElement.style.cursor = body ? 'pointer' : 'grab';
    solarSystem.setHoveredBody(body ? body.id : null);
    if (onHoverChange) {
      onHoverChange(body, { x: e.clientX, y: e.clientY });
    }
  }

  function handlePointerLeave() {
    solarSystem.setHoveredBody(null);
    if (onHoverChange) {
      onHoverChange(null, { x: 0, y: 0 });
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      onClearSelection();
      return;
    }

    if (e.code === 'Space') {
      const tag = document.activeElement?.tagName;
      if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      onTogglePause();
    }
  }

  domElement.addEventListener('pointerdown', handlePointerDown);
  domElement.addEventListener('pointerup', handlePointerUp);
  domElement.addEventListener('pointermove', handlePointerMove);
  domElement.addEventListener('pointerleave', handlePointerLeave);
  window.addEventListener('keydown', handleKeyDown);

  function dispose() {
    domElement.removeEventListener('pointerdown', handlePointerDown);
    domElement.removeEventListener('pointerup', handlePointerUp);
    domElement.removeEventListener('pointermove', handlePointerMove);
    domElement.removeEventListener('pointerleave', handlePointerLeave);
    window.removeEventListener('keydown', handleKeyDown);
  }

  return { dispose };
}
