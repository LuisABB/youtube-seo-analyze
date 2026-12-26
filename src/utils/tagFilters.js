import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  compactKey,
  decodeEncodingArtifacts,
  dedupeKey,
  hasAlphanumeric,
  hasEncodingArtifact,
  normalizeTag,
  stripAccents,
} from './normalize.js';
import { extractFourDigitCodes } from './watchContext.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_CONFIG_PATH = path.resolve(__dirname, '../../config/tag-filters.json');

const FALLBACK_FILTERS = {
  stopWords: ['aliexpress', 'smartwatch', 'smart watch'],
  irrelevantTerms: ['aliexpress', 'smartwatch', 'smart watch'],
  protectedBrandTerms: ['curren', 'relojes curren', 'relojes curren mexico', 'curren mexico'],
};

let cachedFilters = null;

export function loadTagFilters(configPath = DEFAULT_CONFIG_PATH) {
  if (cachedFilters && configPath === DEFAULT_CONFIG_PATH) {
    return cachedFilters;
  }

  let parsed = FALLBACK_FILTERS;

  try {
    const raw = readFileSync(configPath, 'utf8');
    parsed = { ...FALLBACK_FILTERS, ...JSON.parse(raw) };
  } catch {
    parsed = FALLBACK_FILTERS;
  }

  const filters = {
    stopWords: normalizeTermList(parsed.stopWords),
    irrelevantTerms: normalizeTermList(parsed.irrelevantTerms),
    protectedBrandTerms: normalizeTermList(parsed.protectedBrandTerms),
  };

  if (configPath === DEFAULT_CONFIG_PATH) {
    cachedFilters = filters;
  }

  return filters;
}

export function collectCompetitorChannelNames(videos, filters = loadTagFilters()) {
  const names = [];
  const seen = new Set();
  const protectedKeys = new Set(
    (filters.protectedBrandTerms || []).flatMap((term) => [dedupeKey(term), compactKey(term)])
  );

  for (const video of Array.isArray(videos) ? videos : []) {
    const title = String(video?.channelTitle ?? '').trim();
    if (!title) continue;

    const key = dedupeKey(title);
    const compact = compactKey(title);
    if (!key || key.length < 4) continue;
    if (protectedKeys.has(key) || protectedKeys.has(compact)) continue;
    if (seen.has(compact || key)) continue;

    seen.add(compact || key);
    names.push(title);
  }

  return names;
}

/**
 * Limpia una lista de etiquetas: encoding, ruido, modelos ajenos,
 * nombres de canal y duplicados sin distinguir mayúsculas ni acentos.
 *
 * @param {unknown[]} tags
 * @param {{
 *   targetModel?: string | null,
 *   competitorChannels?: string[],
 *   filters?: ReturnType<typeof loadTagFilters>,
 * }} [context]
 */
export function cleanTags(tags, context = {}) {
  const kept = [];
  const removed = [];
  const seen = new Set();
  const filters = context.filters || loadTagFilters();

  for (const raw of Array.isArray(tags) ? tags : []) {
    const original = String(raw ?? '');
    const tag = normalizeTag(original);
    const reason = classifyNoise(tag, original, { ...context, filters });

    if (reason) {
      removed.push({ tag: original, reason });
      continue;
    }

    const key = dedupeKey(tag);
    if (seen.has(key)) {
      removed.push({ tag: original, reason: 'duplicate' });
      continue;
    }

    seen.add(key);
    kept.push(tag);
  }

  return { tags: kept, removed };
}

export function classifyNoise(tag, original = tag, context = {}) {
  const filters = context.filters || loadTagFilters();
  const normalized = normalizeTag(tag);

  if (!normalized || !hasAlphanumeric(normalized)) return 'empty';
  if (normalized.length > 80) return 'too-long';

  const leftoverArtifact =
    hasEncodingArtifact(original) && hasEncodingArtifact(normalized);
  if (leftoverArtifact || /\bu[0-9a-f]{4}\b/i.test(normalized)) {
    return 'encoding-artifact';
  }

  if (matchesConfiguredTerm(normalized, filters.stopWords)) return 'stop-word';
  if (matchesConfiguredTerm(normalized, filters.irrelevantTerms)) return 'irrelevant';
  if (matchesCompetitorChannel(normalized, context.competitorChannels, filters)) {
    return 'competitor-channel';
  }
  if (hasUnrelatedModel(normalized, context.targetModel)) return 'unrelated-model';

  return null;
}

export function hasUnrelatedModel(tag, targetModel) {
  if (!targetModel) return false;

  const codes = extractFourDigitCodes(tag);
  return codes.some((code) => code !== String(targetModel));
}

export function matchesCompetitorChannel(tag, channelNames, filters = loadTagFilters()) {
  const tagKey = dedupeKey(tag);
  const tagCompact = compactKey(tag);
  if (!tagKey) return false;

  const protectedKeys = new Set(
    (filters.protectedBrandTerms || []).flatMap((term) => [dedupeKey(term), compactKey(term)])
  );
  if (protectedKeys.has(tagKey) || protectedKeys.has(tagCompact)) return false;

  for (const channel of Array.isArray(channelNames) ? channelNames : []) {
    const channelKey = dedupeKey(channel);
    const channelCompact = compactKey(channel);
    if (!channelKey) continue;

    if (tagKey === channelKey || tagCompact === channelCompact) return true;
  }

  return false;
}

function matchesConfiguredTerm(tag, terms) {
  const foldedTag = ` ${stripAccents(tag).toLowerCase()} `;

  for (const term of terms || []) {
    const foldedTerm = stripAccents(term).toLowerCase().trim();
    if (!foldedTerm) continue;
    if (foldedTag.includes(` ${foldedTerm} `)) return true;
    if (compactKey(tag) === compactKey(term)) return true;
  }

  return false;
}

function normalizeTermList(values) {
  return [
    ...new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => decodeEncodingArtifacts(value).replace(/\s+/g, ' ').trim().toLowerCase())
        .filter(Boolean)
    ),
  ];
}
