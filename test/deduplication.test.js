import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { analyzeSeo, buildRecommendedTagsBlock } from '../src/utils/analyzer.js';
import { cleanTags } from '../src/utils/tagFilters.js';
import { dedupeKey } from '../src/utils/normalize.js';

describe('deduplication', () => {
  it('colapsa duplicados que solo cambian mayúsculas o acentos', () => {
    assert.equal(dedupeKey('CURREN 8363'), dedupeKey('curren 8363'));
    assert.equal(dedupeKey('análisis curren 8401'), dedupeKey('analisis curren 8401'));

    const { tags } = cleanTags([
      'curren 8363',
      'CURREN 8363',
      'Curren 8363',
      'análisis curren 8401',
      'analisis curren 8401',
    ]);

    assert.deepEqual(tags, ['curren 8363', 'análisis curren 8401']);
  });

  it('no repite la misma etiqueta en el bloque recomendado', () => {
    const recommended = buildRecommendedTagsBlock({
      query: 'reloj curren 8401',
      templateTags: ['curren 8401', 'CURREN 8401', 'reloj curren 8401'],
      scoredTags: [{ tag: 'Curren 8401' }, { tag: 'relojes curren' }],
      suggestions: ['RELOJ CURREN 8401', 'relojes curren mexico'],
    });

    const keys = recommended.tags.map((tag) => dedupeKey(tag));
    assert.equal(keys.length, new Set(keys).size);
    assert.equal(recommended.tags.filter((tag) => dedupeKey(tag) === 'curren 8401').length, 1);
  });

  it('el análisis completo deduplica tags de competencia', () => {
    const analysis = analyzeSeo({
      query: 'como hacer pan casero',
      videos: [
        {
          videoId: 'v1',
          title: 'Pan casero',
          tags: ['Pan Casero', 'pan casero', 'PAN CASERO'],
          viewCount: 1000,
          channelTitle: 'Cocina Facil',
          subscriberCount: 100,
        },
        {
          videoId: 'v2',
          title: 'Pan casero fácil',
          tags: ['pan casero', 'receta pan'],
          viewCount: 800,
          channelTitle: 'Horno Diario',
          subscriberCount: 90,
        },
      ],
    });

    assert.equal(analysis.totals.uniqueTags, 2);
    assert.equal(analysis.topTags.filter((item) => item.tag === 'pan casero').length, 1);
  });
});
