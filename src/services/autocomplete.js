import axios from 'axios';

const AUTOCOMPLETE_URL = 'https://suggestqueries.google.com/complete/search';
const REQUEST_TIMEOUT_MS = 12_000;

/**
 * Extrae frases reales de búsqueda desde el autocompletado público de YouTube.
 * Endpoint: https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=<query>
 *
 * @param {string} query
 * @returns {Promise<string[]>}
 */
export async function getAutocompleteSuggestions(query) {
  const normalizedQuery = String(query || '').trim();

  if (!normalizedQuery) {
    throw new Error('La query de autocompletado no puede estar vacía.');
  }

  try {
    const { data } = await axios.get(AUTOCOMPLETE_URL, {
      params: {
        client: 'firefox',
        ds: 'yt',
        q: normalizedQuery,
      },
      timeout: REQUEST_TIMEOUT_MS,
      headers: {
        Accept: 'application/json, text/javascript, */*',
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      responseType: 'text',
      transformResponse: [(body) => body],
    });

    return parseAutocompletePayload(data, normalizedQuery);
  } catch (error) {
    if (error.code === 'ECONNABORTED') {
      throw new Error('Tiempo de espera agotado al consultar el autocompletado de YouTube.');
    }

    const status = error.response?.status;
    if (status) {
      throw new Error(`El autocompletado de YouTube respondió con HTTP ${status}.`);
    }

    throw new Error(`No se pudieron obtener sugerencias de autocompletado: ${error.message}`);
  }
}

/**
 * El endpoint puede devolver JSON puro o un array envuelto.
 * Formato típico: ["query", ["sugerencia 1", "sugerencia 2", ...]]
 *
 * @param {unknown} payload
 * @param {string} originalQuery
 * @returns {string[]}
 */
export function parseAutocompletePayload(payload, originalQuery) {
  const parsed = coercePayload(payload);

  if (!Array.isArray(parsed) || parsed.length < 2 || !Array.isArray(parsed[1])) {
    return [];
  }

  const seen = new Set();
  const suggestions = [];

  for (const item of parsed[1]) {
    const phrase = normalizeSuggestion(item);
    if (!phrase) continue;

    const key = phrase.toLowerCase();
    if (key === originalQuery.toLowerCase() || seen.has(key)) continue;

    seen.add(key);
    suggestions.push(phrase);
  }

  return suggestions;
}

function coercePayload(payload) {
  if (Array.isArray(payload)) return payload;

  if (typeof payload !== 'string') return null;

  const trimmed = payload.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch {
    const jsonpMatch = trimmed.match(/^[^(]*\((.*)\)\s*;?\s*$/s);
    if (!jsonpMatch) return null;

    try {
      return JSON.parse(jsonpMatch[1]);
    } catch {
      return null;
    }
  }
}

function normalizeSuggestion(item) {
  if (typeof item === 'string') {
    return item.replace(/\s+/g, ' ').trim();
  }

  if (Array.isArray(item) && typeof item[0] === 'string') {
    return item[0].replace(/\s+/g, ' ').trim();
  }

  return '';
}
