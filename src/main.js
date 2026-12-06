import './styles/main.css';
import { createScene } from './scene/createScene.js';
import { createStarfield } from './scene/createStarfield.js';
import { createSolarSystem } from './scene/createSolarSystem.js';
import { createCameraController } from './controls/cameraController.js';
import { createInteractionManager } from './controls/interactionManager.js';
import { createInfoPanel } from './ui/infoPanel.js';
import { createHudControls } from './ui/hudControls.js';

const container = document.getElementById('canvas-container');
const { scene, camera, renderer, controls } = createScene(container);
const starfield = createStarfield(scene);
const solarSystem = createSolarSystem(scene);
const cameraController = createCameraController(camera, controls);

let isPaused = false;
let speedMultiplier = 1;
let orbitsVisible = true;
let labelsVisible = false;

const infoPanel = createInfoPanel({
  onClose: clearSelection,
});

const hud = createHudControls({
  bodies: solarSystem.getAllBodies(),
  onTogglePause: togglePause,
  onSpeedChange: setSpeed,
  onToggleOrbits: toggleOrbits,
  onToggleLabels: toggleLabels,
  onResetView: clearSelection,
  onSelectBodyId: (id) => {
    const body = solarSystem.getBodyById(id);
    if (body) selectBody(body);
  },
});

function selectBody(body) {
  if (!body) return;
  cameraController.focusOnBody(body);
  solarSystem.setSelectedBody(body.id);
  infoPanel.show(body.data);
  hud.setActiveBody(body.id);
}

function clearSelection() {
  infoPanel.hide();
  solarSystem.setSelectedBody(null);
  hud.setActiveBody(null);
  cameraController.resetToOverview();
}

function togglePause() {
  isPaused = !isPaused;
  hud.setPaused(isPaused);
}

function setSpeed(nextSpeed) {
  speedMultiplier = nextSpeed;
  hud.setSpeed(nextSpeed);
}

function toggleOrbits() {
  orbitsVisible = !orbitsVisible;
  solarSystem.setOrbitsVisible(orbitsVisible);
  hud.setOrbitsVisible(orbitsVisible);
}

function toggleLabels() {
  labelsVisible = !labelsVisible;
  hud.setLabelsVisible(labelsVisible);
}

createInteractionManager({
  domElement: renderer.domElement,
  camera,
  solarSystem,
  onSelectBody: selectBody,
  onClearSelection: clearSelection,
  onHoverChange: (body, screenPos) => {
    hud.updateTooltip(body, screenPos);
  },
  onTogglePause: togglePause,
});

hud.setPaused(isPaused);
hud.setSpeed(speedMultiplier);
hud.setOrbitsVisible(orbitsVisible);
hud.setLabelsVisible(labelsVisible);

let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const delta = Math.max(0, Math.min((now - lastTime) / 1000, 0.1));
  lastTime = now;

  starfield.update(delta);
  solarSystem.update(delta, speedMultiplier, isPaused);
  cameraController.update(delta);

  hud.updateFloatingLabels(
    solarSystem.getAllBodies(),
    camera,
    container.clientWidth || window.innerWidth,
    container.clientHeight || window.innerHeight,
    labelsVisible
  );

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
