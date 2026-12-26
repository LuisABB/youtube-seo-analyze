import { dedupeKey, normalizeTag as normalizeSharedTag } from './normalize.js';
import {
  classifyNoise,
  cleanTags,
  collectCompetitorChannelNames,
  loadTagFilters,
} from './tagFilters.js';
import { buildWinningTagTemplate } from './tagTemplate.js';
import { resolveWatchContext } from './watchContext.js';

const YOUTUBE_TAGS_CHAR_LIMIT = 500;
const TOP_TAGS_COUNT = 15;
const TOP_TITLES_COUNT = 8;

const SCORE_WEIGHTS = {
  frequency: 0.3,
  views: 0.25,
  opportunity: 0.25,
  longTail: 0.2,
};

/**
 * Motor de scoring SEO.
 * Recibe videos de la competencia + sugerencias y genera el reporte accionable.
 *
 * @param {{
 *   query: string,
 *   videos: object[],
 *   suggestions?: string[],
 *   options?: {
 *     model?: string | number | null,
 *     gender?: string | null,
 *     chronograph?: boolean | string | null,
 *     color?: string | null,
 *   },
 * }} input
 */
export function analyzeSeo({ query, videos, suggestions = [], options = {} }) {
  const analyzedVideos = Array.isArray(videos) ? videos : [];
  const watchContext = resolveWatchContext(query, options);
  const filters = loadTagFilters();
  const competitorChannels = collectCompetitorChannelNames(analyzedVideos, filters);
  const filterContext = {
    targetModel: watchContext.model,
    competitorChannels,
    filters,
  };

  const videosWithTags = analyzedVideos.filter((video) => Array.isArray(video.tags) && video.tags.length > 0);
  const cleanedVideos = videosWithTags.map((video) => ({
    ...video,
    tags: cleanTags(video.tags, filterContext).tags,
  }));
  const videosWithCleanTags = cleanedVideos.filter((video) => video.tags.length > 0);
  const tagStats = buildTagStats(videosWithCleanTags);
  const scoredTags = scoreTags(tagStats, videosWithCleanTags.length);
  const topTags = scoredTags.slice(0, TOP_TAGS_COUNT);
  const cleanedSuggestions = cleanTags(suggestions, filterContext).tags;
  const templateTags = buildWinningTagTemplate(watchContext);
  const recommended = buildRecommendedTagsBlock({
    query,
    scoredTags,
    suggestions: cleanedSuggestions,
    templateTags,
    filterContext,
  });

  return {
    query,
    watchContext,
    templateTags,
    totals: {
      videosAnalyzed: analyzedVideos.length,
      videosWithTags: videosWithTags.length,
      videosWithoutTags: analyzedVideos.length - videosWithTags.length,
      uniqueTags: scoredTags.length,
    },
    topTags,
    allScoredTags: scoredTags,
    autocompleteSuggestions: suggestions,
    titleInsights: buildTitleInsights(analyzedVideos),
    recommendedTags: recommended.tags,
    recommendedTagsBlock: recommended.block,
    recommendedTagsLength: recommended.length,
    recommendedTagsCharCount: recommended.charCount,
    youtubeTagsCharLimit: YOUTUBE_TAGS_CHAR_LIMIT,
    youtubeTagsCountedLength: recommended.youtubeLength,
  };
}

function buildTagStats(videos) {
  const stats = new Map();

  for (const video of videos) {
    const tags = uniqueNormalizedTags(video.tags);
    const views = safeNumber(video.viewCount);
    const subscribers = safeNumber(video.subscriberCount);

    for (const tag of tags) {
      const key = dedupeKey(tag);
      if (!stats.has(key)) {
        stats.set(key, {
          tag,
          videoIds: new Set(),
          views: [],
          subscribers: [],
        });
      }

      const entry = stats.get(key);
      if (entry.videoIds.has(video.videoId)) continue;

      entry.videoIds.add(video.videoId);
      entry.views.push(views);
      entry.subscribers.push(subscribers);
    }
  }

  return [...stats.values()].map((entry) => {
    const frecuencia = entry.videoIds.size;
    const vistasPromedio = average(entry.views);
    const suscriptoresPromedio = average(entry.subscribers);
    const ratioOportunidad = vistasPromedio / Math.max(suscriptoresPromedio, 1);
    const wordCount = countWords(entry.tag);

    return {
      tag: entry.tag,
      frecuencia,
      vistasPromedio: round(vistasPromedio, 2),
      suscriptoresPromedio: round(suscriptoresPromedio, 2),
      ratioOportunidad: round(ratioOportunidad, 4),
      wordCount,
      bonusLongTail: longTailBonus(wordCount),
    };
  });
}

function scoreTags(tagStats, videosWithTags) {
  if (tagStats.length === 0) return [];

  const maxFrequency = Math.max(...tagStats.map((item) => item.frecuencia), 1);
  const maxLogViews = Math.max(...tagStats.map((item) => Math.log10(item.vistasPromedio + 1)), 1);
  const maxOpportunity = Math.max(...tagStats.map((item) => item.ratioOportunidad), 0.0001);
  const sampleSize = Math.max(videosWithTags, 1);

  return tagStats
    .map((item) => {
      const frequencyScore = item.frecuencia / maxFrequency;
      const coverageScore = item.frecuencia / sampleSize;
      const viewsScore = Math.log10(item.vistasPromedio + 1) / maxLogViews;
      const opportunityScore = item.ratioOportunidad / maxOpportunity;
      const longTailScore = item.bonusLongTail;

      const rawScore =
        SCORE_WEIGHTS.frequency * ((frequencyScore + coverageScore) / 2) +
        SCORE_WEIGHTS.views * viewsScore +
        SCORE_WEIGHTS.opportunity * opportunityScore +
        SCORE_WEIGHTS.longTail * longTailScore;

      return {
        ...item,
        seoScore: round(clamp(rawScore * 100, 0, 100), 2),
      };
    })
    .sort((a, b) => {
      if (b.seoScore !== a.seoScore) return b.seoScore - a.seoScore;
      if (b.frecuencia !== a.frecuencia) return b.frecuencia - a.frecuencia;
      return b.ratioOportunidad - a.ratioOportunidad;
    });
}

/**
 * Arma un bloque de etiquetas <= 500 caracteres.
 * Con modelo detectado: plantilla ganadora primero y luego tags scrapeados limpios.
 * Sin modelo: query original, sugerencias long-tail y tags con mejor seoScore.
 */
export function buildRecommendedTagsBlock({
  query,
  scoredTags,
  suggestions = [],
  templateTags = [],
  filterContext = {},
}) {
  const candidates = [];
  const seen = new Set();

  const pushCandidate = (value) => {
    const tag = normalizeTag(value);
    if (!tag || classifyNoise(tag, value, filterContext)) return;

    const key = dedupeKey(tag);
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(tag);
  };

  const hasTemplate = Array.isArray(templateTags) && templateTags.length > 0;

  if (hasTemplate) {
    for (const tag of templateTags) {
      pushCandidate(tag);
    }
    pushCandidate(query);
  } else {
    pushCandidate(query);

    for (const suggestion of suggestions) {
      if (countWords(suggestion) >= 2) pushCandidate(suggestion);
    }
  }

  for (const item of scoredTags) {
    pushCandidate(item.tag);
  }

  for (const suggestion of suggestions) {
    pushCandidate(suggestion);
  }

  const selected = [];

  for (const tag of candidates) {
    const next = [...selected, tag];
    const blockLength = next.join(', ').length;
    if (blockLength <= YOUTUBE_TAGS_CHAR_LIMIT && youtubeTagsLength(next) <= YOUTUBE_TAGS_CHAR_LIMIT) {
      selected.push(tag);
    }
  }

  const block = selected.join(', ');

  return {
    tags: selected,
    block,
    length: block.length,
    charCount: `${block.length} / ${YOUTUBE_TAGS_CHAR_LIMIT}`,
    youtubeLength: youtubeTagsLength(selected),
  };
}

/**
 * YouTube limita el campo de etiquetas a 500 caracteres.
 * Se cuenta el bloque copiable ("tag1, tag2") y, si un tag tiene espacios,
 * las comillas que YouTube añade internamente.
 */
export function youtubeTagsLength(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return 0;

  const blockLength = tags.join(', ').length;
  const quoteOverhead = tags.reduce((total, tag) => total + (tag.includes(' ') ? 2 : 0), 0);

  return blockLength + quoteOverhead;
}

function buildTitleInsights(videos) {
  const successfulTitles = [...videos]
    .sort((a, b) => safeNumber(b.viewCount) - safeNumber(a.viewCount))
    .slice(0, TOP_TITLES_COUNT)
    .map((video) => ({
      title: video.title,
      viewCount: safeNumber(video.viewCount),
      likeCount: safeNumber(video.likeCount),
      channelTitle: video.channelTitle,
      subscriberCount: safeNumber(video.subscriberCount),
      videoId: video.videoId,
      url: video.videoId ? `https://www.youtube.com/watch?v=${video.videoId}` : null,
    }));

  return {
    successfulTitles,
    repeatedTitlePhrases: extractRepeatedTitlePhrases(videos),
  };
}

function extractRepeatedTitlePhrases(videos) {
  const counts = new Map();

  for (const video of videos) {
    const phrases = new Set(titleNgrams(video.title));
    for (const phrase of phrases) {
      counts.set(phrase, (counts.get(phrase) || 0) + 1);
    }
  }

  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 12)
    .map(([phrase, count]) => ({ phrase, count }));
}

function titleNgrams(title) {
  const words = String(title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ\s]/gi, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOPWORDS.has(word));

  const grams = [];

  for (let size = 2; size <= 4; size += 1) {
    for (let i = 0; i <= words.length - size; i += 1) {
      grams.push(words.slice(i, i + size).join(' '));
    }
  }

  return grams;
}

function longTailBonus(wordCount) {
  if (wordCount >= 3 && wordCount <= 5) return 1;
  if (wordCount === 2) return 0.72;
  if (wordCount === 1) return 0.4;
  return 0.55;
}

function uniqueNormalizedTags(tags) {
  const seen = new Set();
  const unique = [];

  for (const tag of Array.isArray(tags) ? tags : []) {
    const normalized = normalizeTag(tag);
    const key = dedupeKey(normalized);
    if (!normalized || seen.has(key)) continue;
    seen.add(key);
    unique.push(normalized);
  }

  return unique;
}

function normalizeTag(value) {
  return normalizeSharedTag(value);
}

function countWords(value) {
  return String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function safeNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'this',
  'that',
  'your',
  'you',
  'del',
  'las',
  'los',
  'una',
  'uno',
  'por',
  'para',
  'con',
  'como',
  'que',
  'los',
  'sus',
  'más',
  'mas',
]);
