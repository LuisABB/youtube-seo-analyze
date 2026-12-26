import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

import { getAutocompleteSuggestions } from './services/autocomplete.js';
import { getCompetitorLandscape } from './services/youtubeApi.js';
import { analyzeSeo } from './utils/analyzer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');
export const OUTPUT_DIR = path.join(ROOT_DIR, 'output');

const ENV_PATH = path.join(ROOT_DIR, '.env');

export function reloadEnv() {
  dotenv.config({ path: ENV_PATH, override: true });
}

reloadEnv();

export function getDefaultParams() {
  reloadEnv();
  return {
    maxResults: parseMaxResults(process.env.DEFAULT_MAX_RESULTS ?? 20),
    regionCode: (process.env.DEFAULT_REGION_CODE ?? 'MX').trim() || 'MX',
    relevanceLanguage: (process.env.DEFAULT_RELEVANCE_LANGUAGE ?? 'es').trim() || 'es',
  };
}

/**
 * Función principal: una sola entrada (`query`) dispara todo el análisis.
 *
 * @param {string} query
 * @param {{
 *   maxResults?: number,
 *   regionCode?: string,
 *   relevanceLanguage?: string,
 *   model?: string | number | null,
 *   gender?: string | null,
 *   chronograph?: boolean | string | null,
 *   color?: string | null,
 * }} [options]
 */
export async function analyzeQuery(query, options = {}) {
  reloadEnv();

  const normalizedQuery = String(query || '').trim();

  if (!normalizedQuery) {
    throw new Error('Debes proporcionar una frase de búsqueda.');
  }

  const defaults = getDefaultParams();
  const params = {
    maxResults: parseMaxResults(options.maxResults ?? defaults.maxResults),
    regionCode: String(options.regionCode ?? defaults.regionCode).trim() || defaults.regionCode,
    relevanceLanguage:
      String(options.relevanceLanguage ?? defaults.relevanceLanguage).trim() ||
      defaults.relevanceLanguage,
  };
  const tagOptions = {
    model: options.model,
    gender: options.gender,
    chronograph: options.chronograph,
    color: options.color,
  };

  const warnings = [];

  let suggestions = [];
  try {
    suggestions = await getAutocompleteSuggestions(normalizedQuery);
  } catch (error) {
    warnings.push(`Autocompletado no disponible: ${error.message}`);
  }

  const landscape = await getCompetitorLandscape(normalizedQuery, params);
  warnings.push(...landscape.warnings);

  const analysis = analyzeSeo({
    query: normalizedQuery,
    videos: landscape.videos,
    suggestions,
    options: tagOptions,
  });

  return {
    generatedAt: new Date().toISOString(),
    input: {
      query: normalizedQuery,
      ...params,
      model: analysis.watchContext.overrides.model,
      gender: analysis.watchContext.overrides.gender,
      chronograph: analysis.watchContext.overrides.chronograph,
      color: analysis.watchContext.overrides.color,
    },
    warnings,
    watchContext: analysis.watchContext,
    templateTags: analysis.templateTags,
    autocompleteSuggestions: analysis.autocompleteSuggestions,
    competition: landscape.videos.map(toPublicVideo),
    scoring: {
      totals: analysis.totals,
      topTags: analysis.topTags,
    },
    titleInsights: analysis.titleInsights,
    recommendedTags: analysis.recommendedTags,
    recommendedTagsBlock: analysis.recommendedTagsBlock,
    recommendedTagsLength: analysis.recommendedTagsLength,
    recommendedTagsCharCount: analysis.recommendedTagsCharCount,
    youtubeTagsCharLimit: analysis.youtubeTagsCharLimit,
    youtubeTagsCountedLength: analysis.youtubeTagsCountedLength,
  };
}

export async function saveReport(report) {
  await mkdir(OUTPUT_DIR, { recursive: true });

  const stamp = report.generatedAt.replace(/[:.]/g, '-');
  const slug = slugify(report.input.query) || 'query';
  const filename = `${stamp}-${slug}.json`;
  const outputPath = path.join(OUTPUT_DIR, filename);

  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return outputPath;
}

export function parseMaxResults(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 20;
  return Math.min(50, Math.max(1, parsed));
}

function toPublicVideo(video) {
  return {
    videoId: video.videoId,
    title: video.title,
    description: video.description,
    tags: video.tags,
    viewCount: video.viewCount,
    likeCount: video.likeCount,
    commentCount: video.commentCount,
    channelId: video.channelId,
    channelTitle: video.channelTitle,
    subscriberCount: video.subscriberCount,
    publishedAt: video.publishedAt,
    url: video.videoId ? `https://www.youtube.com/watch?v=${video.videoId}` : null,
  };
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
