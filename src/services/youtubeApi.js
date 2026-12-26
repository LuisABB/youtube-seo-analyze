import axios from 'axios';

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_IDS_PER_REQUEST = 50;

/**
 * Obtiene el panorama competitivo de YouTube para una query:
 * videos mejor posicionados + métricas de video + suscriptores de cada canal.
 *
 * @param {string} query
 * @param {{ maxResults?: number, regionCode?: string, relevanceLanguage?: string }} [options]
 * @returns {Promise<{ videos: object[], warnings: string[] }>}
 */
export async function getCompetitorLandscape(query, options = {}) {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();

  if (!apiKey || apiKey === 'tu_api_key_aqui') {
    throw new Error(
      'Falta YOUTUBE_API_KEY. Copia .env.example a .env y coloca una clave válida de YouTube Data API v3.'
    );
  }

  const normalizedQuery = String(query || '').trim();
  if (!normalizedQuery) {
    throw new Error('La query de búsqueda no puede estar vacía.');
  }

  const maxResults = clampMaxResults(options.maxResults ?? 20);
  const regionCode = options.regionCode?.trim() || undefined;
  const relevanceLanguage = options.relevanceLanguage?.trim() || undefined;
  const warnings = [];

  const videoIds = await searchRelevantVideoIds({
    apiKey,
    query: normalizedQuery,
    maxResults,
    regionCode,
    relevanceLanguage,
  });

  if (videoIds.length === 0) {
    warnings.push('La búsqueda no devolvió videos para esta query.');
    return { videos: [], warnings };
  }

  const videos = await fetchVideoDetails(apiKey, videoIds);

  if (videos.length === 0) {
    warnings.push('No se pudieron recuperar detalles de los videos encontrados.');
    return { videos: [], warnings };
  }

  const videosWithoutTags = videos.filter((video) => video.tags.length === 0);
  if (videosWithoutTags.length > 0) {
    warnings.push(
      `${videosWithoutTags.length} de ${videos.length} videos no tienen etiquetas públicas. Se omiten en el ranking de tags, pero sí cuentan en el análisis de títulos.`
    );
  }

  const channelIds = [...new Set(videos.map((video) => video.channelId).filter(Boolean))];
  const subscribersByChannel = await fetchChannelSubscribers(apiKey, channelIds);

  const enriched = videos.map((video) => {
    const subscriberCount = subscribersByChannel.get(video.channelId);

    if (subscriberCount == null) {
      warnings.push(
        `No se pudieron obtener suscriptores del canal ${video.channelTitle || video.channelId}. Se usará 0 en el cálculo de oportunidad.`
      );
    }

    return {
      ...video,
      subscriberCount: Number.isFinite(subscriberCount) ? subscriberCount : 0,
    };
  });

  return {
    videos: enriched,
    warnings: uniqueStrings(warnings),
  };
}

async function searchRelevantVideoIds({
  apiKey,
  query,
  maxResults,
  regionCode,
  relevanceLanguage,
}) {
  const data = await youtubeGet('search', {
    key: apiKey,
    part: 'snippet',
    type: 'video',
    q: query,
    order: 'relevance',
    maxResults,
    regionCode,
    relevanceLanguage,
    safeSearch: 'none',
  });

  const items = Array.isArray(data.items) ? data.items : [];

  return items
    .map((item) => item?.id?.videoId)
    .filter((id) => typeof id === 'string' && id.length > 0);
}

async function fetchVideoDetails(apiKey, videoIds) {
  const videos = [];

  for (const batch of chunk(videoIds, MAX_IDS_PER_REQUEST)) {
    const data = await youtubeGet('videos', {
      key: apiKey,
      part: 'snippet,statistics',
      id: batch.join(','),
      maxResults: batch.length,
    });

    const items = Array.isArray(data.items) ? data.items : [];

    for (const item of items) {
      videos.push(mapVideo(item));
    }
  }

  return videos;
}

async function fetchChannelSubscribers(apiKey, channelIds) {
  const subscribersByChannel = new Map();

  if (channelIds.length === 0) {
    return subscribersByChannel;
  }

  for (const batch of chunk(channelIds, MAX_IDS_PER_REQUEST)) {
    const data = await youtubeGet('channels', {
      key: apiKey,
      part: 'statistics',
      id: batch.join(','),
      maxResults: batch.length,
    });

    const items = Array.isArray(data.items) ? data.items : [];

    for (const item of items) {
      const hidden = item?.statistics?.hiddenSubscriberCount === true;
      const raw = item?.statistics?.subscriberCount;
      const count = hidden ? 0 : Number.parseInt(raw ?? '0', 10);

      subscribersByChannel.set(item.id, Number.isFinite(count) ? count : 0);
    }
  }

  return subscribersByChannel;
}

async function youtubeGet(resource, params) {
  try {
    const { data } = await axios.get(`${YOUTUBE_API_BASE}/${resource}`, {
      params: pruneEmpty(params),
      timeout: REQUEST_TIMEOUT_MS,
    });

    return data ?? {};
  } catch (error) {
    throw wrapYoutubeError(resource, error);
  }
}

function mapVideo(item) {
  const snippet = item?.snippet ?? {};
  const statistics = item?.statistics ?? {};
  const rawTags = Array.isArray(snippet.tags) ? snippet.tags : [];

  return {
    videoId: item?.id ?? '',
    title: String(snippet.title ?? '').trim(),
    description: String(snippet.description ?? '').trim(),
    tags: uniqueNormalizedTags(rawTags),
    viewCount: parseStat(statistics.viewCount),
    likeCount: parseStat(statistics.likeCount),
    commentCount: parseStat(statistics.commentCount),
    channelId: snippet.channelId ?? '',
    channelTitle: String(snippet.channelTitle ?? '').trim(),
    publishedAt: snippet.publishedAt ?? null,
  };
}

export function uniqueNormalizedTags(tags) {
  const seen = new Set();
  const normalized = [];

  for (const tag of tags) {
    const value = String(tag ?? '')
      .replace(/^#/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    if (!value || seen.has(value)) continue;

    seen.add(value);
    normalized.push(value);
  }

  return normalized;
}

function wrapYoutubeError(resource, error) {
  if (error.code === 'ECONNABORTED') {
    return new Error(`Tiempo de espera agotado al consultar YouTube Data API (${resource}).`);
  }

  const status = error.response?.status;
  const apiError = error.response?.data?.error;
  const reason = apiError?.errors?.[0]?.reason || apiError?.status || '';
  const message = apiError?.message || error.message;

  if (status === 400) {
    return new Error(`Petición inválida a YouTube Data API (${resource}): ${message}`);
  }

  if (status === 403) {
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
      return new Error(
        'Cuota de YouTube Data API agotada. Espera al reinicio diario o usa otra clave con cuota disponible.'
      );
    }

    if (reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded') {
      return new Error('YouTube Data API aplicó un límite de tasa. Reintenta en unos segundos.');
    }

    return new Error(
      `Acceso denegado por YouTube Data API (${resource}): ${message}. Revisa que la clave sea válida y que la API esté habilitada.`
    );
  }

  if (status === 404) {
    return new Error(`Recurso no encontrado en YouTube Data API (${resource}).`);
  }

  if (status) {
    return new Error(`YouTube Data API (${resource}) respondió HTTP ${status}: ${message}`);
  }

  return new Error(`Error de red al consultar YouTube Data API (${resource}): ${error.message}`);
}

function clampMaxResults(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 20;
  return Math.min(50, Math.max(1, parsed));
}

function parseStat(value) {
  const parsed = Number.parseInt(value ?? '0', 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function chunk(items, size) {
  const batches = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}

function pruneEmpty(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );
}

function uniqueStrings(values) {
  return [...new Set(values)];
}
