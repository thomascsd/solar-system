export function createInfoPanel({ onClose }) {
  const panel = document.getElementById('info-panel');
  const closeBtn = document.getElementById('close-btn');
  const overviewBtn = document.getElementById('panel-overview-btn');
  const categoryEl = document.getElementById('planet-category');
  const nameEl = document.getElementById('planet-name');
  const nameEnEl = document.getElementById('planet-name-en');
  const statsEl = document.getElementById('planet-stats');
  const infoEl = document.getElementById('planet-info');
  const infoEnEl = document.getElementById('planet-info-en');
  const highlightsEl = document.getElementById('planet-highlights');

  function show(bodyData) {
    panel.style.setProperty('--planet-accent', bodyData.accentColor || '#ffb347');
    categoryEl.textContent = `${bodyData.category} · ${bodyData.categoryEn}`;
    nameEl.textContent = bodyData.name;
    nameEnEl.textContent = bodyData.nameEn;
    infoEl.textContent = bodyData.info;
    infoEnEl.textContent = bodyData.infoEn;

    statsEl.innerHTML = bodyData.stats
      .map(
        (stat) => `
        <div class="stat-card">
          <div class="stat-label">${stat.label} <span class="stat-label-en">${stat.labelEn}</span></div>
          <div class="stat-value">${stat.value}</div>
          <div class="stat-value-en">${stat.valueEn}</div>
        </div>
      `
      )
      .join('');

    const highlights = (bodyData.highlights || []).map((item, idx) => {
      const en = bodyData.highlightsEn?.[idx] || '';
      return `
        <li>
          <span class="highlight-zh">${item}</span>
          ${en ? `<span class="highlight-en">${en}</span>` : ''}
        </li>
      `;
    });
    highlightsEl.innerHTML = highlights.join('');

    panel.classList.remove('hidden');
    panel.setAttribute('aria-hidden', 'false');

    const bodyContent = panel.querySelector('.panel-scroll');
    if (bodyContent) {
      bodyContent.scrollTop = 0;
    }
  }

  function hide() {
    panel.classList.add('hidden');
    panel.setAttribute('aria-hidden', 'true');
  }

  function isOpen() {
    return !panel.classList.contains('hidden');
  }

  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClose();
  });

  overviewBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClose();
  });

  return {
    show,
    hide,
    isOpen,
  };
}
