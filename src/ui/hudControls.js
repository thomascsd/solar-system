import * as THREE from 'three';

export function createHudControls({
  bodies,
  onTogglePause,
  onSpeedChange,
  onToggleOrbits,
  onToggleLabels,
  onResetView,
  onSelectBodyId,
}) {
  const pauseBtn = document.getElementById('pause-btn');
  const speedBtns = Array.from(document.querySelectorAll('.speed-btn'));
  const orbitsBtn = document.getElementById('toggle-orbits-btn');
  const labelsBtn = document.getElementById('toggle-labels-btn');
  const resetViewBtn = document.getElementById('reset-view-btn');
  const dockEl = document.getElementById('planet-dock');
  const tooltipEl = document.getElementById('planet-tooltip');
  const labelsLayer = document.getElementById('labels-layer');

  const dockButtons = new Map();
  const labelElements = new Map();
  const projectedVec = new THREE.Vector3();

  // Populate bottom planet dock and floating labels
  bodies.forEach((body) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-item';
    btn.dataset.bodyId = body.id;
    btn.style.setProperty('--item-accent', body.data.accentColor);
    btn.innerHTML = `<span class="dock-dot"></span><span class="dock-name">${body.data.name}</span>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelectBodyId(body.id);
    });
    dockEl.appendChild(btn);
    dockButtons.set(body.id, btn);

    const label = document.createElement('div');
    label.className = 'floating-label';
    label.textContent = `${body.data.name} ${body.data.nameEn}`;
    labelsLayer.appendChild(label);
    labelElements.set(body.id, label);
  });

  pauseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onTogglePause();
  });

  speedBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const speed = Number(btn.dataset.speed);
      onSpeedChange(speed);
    });
  });

  orbitsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onToggleOrbits();
  });

  labelsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onToggleLabels();
  });

  resetViewBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onResetView();
  });

  function setPaused(paused) {
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    pauseBtn.classList.toggle('is-paused', paused);
    pauseBtn.setAttribute('aria-pressed', String(paused));
  }

  function setSpeed(speed) {
    speedBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === speed);
    });
  }

  function setOrbitsVisible(visible) {
    orbitsBtn.classList.toggle('active', visible);
    orbitsBtn.setAttribute('aria-pressed', String(visible));
  }

  function setLabelsVisible(visible) {
    labelsBtn.classList.toggle('active', visible);
    labelsBtn.setAttribute('aria-pressed', String(visible));
    labelsLayer.classList.toggle('hidden', !visible);
  }

  function setActiveBody(bodyId) {
    dockButtons.forEach((btn, id) => {
      btn.classList.toggle('active', id === bodyId);
    });
    resetViewBtn.classList.toggle('is-focused', Boolean(bodyId));
  }

  function updateTooltip(body, screenPos) {
    if (!body) {
      tooltipEl.classList.add('hidden');
      return;
    }

    tooltipEl.innerHTML = `
      <span class="tooltip-dot" style="background:${body.data.accentColor}"></span>
      <span class="tooltip-zh">${body.data.name}</span>
      <span class="tooltip-en">${body.data.nameEn}</span>
    `;

    const offsetX = 16;
    const offsetY = -12;
    const maxX = window.innerWidth - 180;
    const maxY = window.innerHeight - 48;
    const left = Math.max(12, Math.min(screenPos.x + offsetX, maxX));
    const top = Math.max(12, Math.min(screenPos.y + offsetY, maxY));

    tooltipEl.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    tooltipEl.classList.remove('hidden');
  }

  function updateFloatingLabels(allBodies, camera, width, height, visible) {
    if (!visible) return;

    allBodies.forEach((body) => {
      const labelEl = labelElements.get(body.id);
      if (!labelEl) return;

      body.getWorldPosition(projectedVec);
      projectedVec.y += body.data.radius + 1.1;
      projectedVec.project(camera);

      const isBehind = projectedVec.z > 1 || projectedVec.z < -1;
      if (isBehind) {
        labelEl.style.opacity = '0';
        return;
      }

      const x = (projectedVec.x * 0.5 + 0.5) * width;
      const y = (-projectedVec.y * 0.5 + 0.5) * height;
      const offscreen = x < -40 || x > width + 40 || y < -20 || y > height + 20;

      if (offscreen) {
        labelEl.style.opacity = '0';
        return;
      }

      labelEl.style.opacity = '1';
      labelEl.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
    });
  }

  return {
    setPaused,
    setSpeed,
    setOrbitsVisible,
    setLabelsVisible,
    setActiveBody,
    updateTooltip,
    updateFloatingLabels,
  };
}
