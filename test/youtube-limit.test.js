import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  analyzeSeo,
  buildRecommendedTagsBlock,
  youtubeTagsLength,
} from '../src/utils/analyzer.js';

describe('YouTube 500 character limit', () => {
  it('arma un bloque comma-separated de máximo 500 caracteres y reporta X / 500', () => {
    const scoredTags = Array.from({ length: 80 }, (_, index) => ({
      tag: `etiqueta larga de prueba numero ${index} para llenar el bloque`,
    }));

    const recommended = buildRecommendedTagsBlock({
      query: 'como hacer pan casero',
      scoredTags,
      suggestions: ['como hacer pan casero facil', 'pan casero esponjoso'],
    });

    assert.ok(recommended.block.length <= 500);
    assert.ok(youtubeTagsLength(recommended.tags) <= 500);
    assert.equal(recommended.length, recommended.block.length);
    assert.equal(recommended.charCount, `${recommended.block.length} / 500`);
    assert.equal(recommended.block, recommended.tags.join(', '));
  });

  it('mantiene el límite al mezclar la plantilla Curren con tags scrapeados', () => {
    const analysis = analyzeSeo({
      query: 'reloj curren 8401',
      suggestions: Array.from({ length: 20 }, (_, index) => `sugerencia extra curren 8401 ${index}`),
      videos: [
        {
          videoId: 'limit1',
          title: 'Curren 8401',
          tags: Array.from({ length: 40 }, (_, index) => `detalle tecnico reloj 8401 variante ${index}`),
          viewCount: 18000,
          channelTitle: 'Canal Competidor',
          subscriberCount: 700,
        },
      ],
    });

    assert.ok(analysis.recommendedTagsBlock.length <= 500);
    assert.ok(analysis.youtubeTagsCountedLength <= 500);
    assert.equal(analysis.recommendedTagsLength, analysis.recommendedTagsBlock.length);
    assert.equal(analysis.recommendedTagsCharCount, `${analysis.recommendedTagsLength} / 500`);
    assert.equal(analysis.youtubeTagsCharLimit, 500);
    assert.ok(analysis.recommendedTags.includes('curren 8401'));
    assert.ok(analysis.recommendedTags.includes('curren m8401'));
  });
});
