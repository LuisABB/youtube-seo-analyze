const form = document.querySelector('#analyze-form');
const statusEl = document.querySelector('#status');
const resultsEl = document.querySelector('#results');
const submitBtn = document.querySelector('#submit-btn');

const fields = {
  query: document.querySelector('#query'),
  maxResults: document.querySelector('#maxResults'),
  regionCode: document.querySelector('#regionCode'),
  relevanceLanguage: document.querySelector('#relevanceLanguage'),
};

init();

async function init() {
  try {
    const defaults = await fetchJson('/api/defaults');
    if (defaults.maxResults) fields.maxResults.value = defaults.maxResults;
    if (defaults.regionCode) fields.regionCode.value = defaults.regionCode;
    if (defaults.relevanceLanguage) fields.relevanceLanguage.value = defaults.relevanceLanguage;
  } catch {
    // Los valores del HTML ya cubren el caso por defecto.
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const payload = {
    query: fields.query.value.trim(),
    maxResults: Number(fields.maxResults.value),
    regionCode: fields.regionCode.value,
    relevanceLanguage: fields.relevanceLanguage.value,
  };

  if (!payload.query) {
    setStatus('Escribe la frase de búsqueda para comenzar el análisis.', true);
    fields.query.focus();
    return;
  }

  setLoading(true);
  setStatus('Analizando autocompletado y competencia en YouTube...');
  resultsEl.classList.add('hidden');
  resultsEl.innerHTML = '';

  try {
    const report = await fetchJson('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    renderReport(report);
    setStatus('Análisis completado.');
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setLoading(false);
  }
});

function renderReport(report) {
  const warnings = report.warnings?.length
    ? `<ul class="list warnings">${report.warnings.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
    : '';

  resultsEl.innerHTML = `
    <article class="panel">
      <h2>Resumen</h2>
      <div class="meta">
        <span class="chip">Query: ${escapeHtml(report.input.query)}</span>
        <span class="chip">${escapeHtml(report.input.regionCode)} / ${escapeHtml(report.input.relevanceLanguage)}</span>
        <span class="chip">${report.input.maxResults} videos</span>
        <span class="chip">${report.scoring.totals.videosAnalyzed} analizados</span>
        <span class="chip">${report.scoring.totals.uniqueTags} etiquetas únicas</span>
        ${
          report.watchContext?.model
            ? `<span class="chip">Modelo: ${escapeHtml(report.watchContext.model)}</span>`
            : ''
        }
      </div>
      ${warnings}
    </article>

    <article class="panel">
      <div class="copy-row">
        <div>
          <h2>Etiquetas listas para copiar</h2>
          <p>${escapeHtml(report.recommendedTagsCharCount || `${report.recommendedTagsLength} / ${report.youtubeTagsCharLimit}`)} caracteres</p>
        </div>
        <button type="button" class="secondary" id="copy-tags">Copiar etiquetas</button>
      </div>
      <textarea class="tags-box" id="tags-block" readonly>${escapeHtml(report.recommendedTagsBlock || '')}</textarea>
    </article>

    <article class="panel">
      <h2>Top 15 etiquetas</h2>
      ${renderTagsTable(report.scoring.topTags)}
    </article>

    <article class="panel">
      <h2>Sugerencias de autocompletado</h2>
      ${renderList(report.autocompleteSuggestions)}
    </article>

    <article class="panel">
      <h2>Títulos más exitosos de la competencia</h2>
      ${renderTitles(report.titleInsights?.successfulTitles || [])}
    </article>

    <article class="panel">
      <h2>Frases repetidas en títulos</h2>
      ${renderPhrases(report.titleInsights?.repeatedTitlePhrases || [])}
    </article>
  `;

  resultsEl.classList.remove('hidden');

  document.querySelector('#copy-tags')?.addEventListener('click', async () => {
    const block = report.recommendedTagsBlock || '';
    try {
      await navigator.clipboard.writeText(block);
      setStatus('Etiquetas copiadas al portapapeles.');
    } catch {
      document.querySelector('#tags-block')?.select();
      setStatus('Selecciona el bloque y cópialo manualmente.');
    }
  });
}

function renderTagsTable(tags) {
  if (!tags?.length) {
    return '<p>No hay etiquetas públicas en la competencia.</p>';
  }

  const rows = tags
    .map(
      (tag) => `
        <tr>
          <td>${tag.seoScore.toFixed(1)}</td>
          <td>${tag.frecuencia}</td>
          <td>${formatNumber(tag.vistasPromedio)}</td>
          <td>${Number(tag.ratioOportunidad).toFixed(2)}</td>
          <td>${escapeHtml(tag.tag)}</td>
        </tr>
      `
    )
    .join('');

  return `
    <table>
      <thead>
        <tr>
          <th>Score</th>
          <th>Frecuencia</th>
          <th>Vistas promedio</th>
          <th>Ratio</th>
          <th>Etiqueta</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function renderList(items) {
  if (!items?.length) return '<p>Sin sugerencias.</p>';
  return `<ul class="list">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
}

function renderTitles(items) {
  if (!items.length) return '<p>Sin títulos.</p>';

  return `<ol class="list">${items
    .map((item) => {
      const title = escapeHtml(item.title);
      const link = item.url
        ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer">${title}</a>`
        : title;
      return `<li>${link} · ${formatNumber(item.viewCount)} vistas</li>`;
    })
    .join('')}</ol>`;
}

function renderPhrases(items) {
  if (!items.length) return '<p>No se detectaron frases repetidas.</p>';
  return `<ul class="list">${items
    .map((item) => `<li>${escapeHtml(item.phrase)} (${item.count} videos)</li>`)
    .join('')}</ul>`;
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'No se pudo completar la petición.');
  }

  return data;
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  submitBtn.textContent = isLoading ? 'Analizando...' : 'Analizar búsqueda';
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle('error', isError);
}

function formatNumber(value) {
  return new Intl.NumberFormat('es-MX').format(Math.round(Number(value) || 0));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
