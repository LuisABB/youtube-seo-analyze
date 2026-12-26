import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { analyzeSeo } from '../src/utils/analyzer.js';
import {
  classifyNoise,
  cleanTags,
  collectCompetitorChannelNames,
  hasUnrelatedModel,
} from '../src/utils/tagFilters.js';

describe('noise filtering', () => {
  it('elimina modelos de 4 dígitos ajenos al modelo objetivo', () => {
    assert.equal(hasUnrelatedModel('curren 8355', '8401'), true);
    assert.equal(hasUnrelatedModel('8314', '8401'), true);
    assert.equal(hasUnrelatedModel('reloj curren 8442', '8401'), true);
    assert.equal(hasUnrelatedModel('curren m8401', '8401'), false);
    assert.equal(hasUnrelatedModel('reloj curren 8401 original', '8401'), false);
  });

  it('filtra nombres de canal, stop-words y artefactos de encoding', () => {
    const competitorChannels = ['MathiVentasOnline', 'Otro Canal Relojes'];
    const filtersContext = { targetModel: '8401', competitorChannels };

    assert.equal(classifyNoise('mathiventasonline', 'mathiventasonline', filtersContext), 'competitor-channel');
    assert.equal(classifyNoise('aliexpress', 'aliexpress', filtersContext), 'stop-word');
    assert.equal(classifyNoise('smartwatch', 'smartwatch', filtersContext), 'stop-word');
    assert.equal(classifyNoise('&', 'u0026', filtersContext), 'empty');
    assert.equal(classifyNoise('reloj u0026 curren', 'reloj u0026 curren', filtersContext), null);
  });

  it('limpia una lista mixta y conserva solo etiquetas útiles del modelo', () => {
    const { tags, removed } = cleanTags(
      [
        'curren 8401',
        'CURREN 8363',
        '8355',
        'mathiventasonline',
        'aliexpress',
        'smartwatch',
        'u0026',
        'reloj curren 8401 original',
        'comprar curren 8401',
      ],
      {
        targetModel: '8401',
        competitorChannels: ['mathiventasonline'],
      }
    );

    assert.deepEqual(tags, ['curren 8401', 'reloj curren 8401 original', 'comprar curren 8401']);
    assert.ok(removed.some((item) => item.reason === 'unrelated-model'));
    assert.ok(removed.some((item) => item.reason === 'competitor-channel'));
    assert.ok(removed.some((item) => item.reason === 'stop-word'));
  });

  it('no trata términos de marca protegidos como nombre de canal', () => {
    const channels = collectCompetitorChannelNames([
      { channelTitle: 'Relojes Curren México' },
      { channelTitle: 'MathiVentasOnline' },
    ]);

    assert.deepEqual(channels, ['MathiVentasOnline']);
  });

  it('el scoring y el bloque recomendado ya no incluyen ruido de competencia', () => {
    const analysis = analyzeSeo({
      query: 'reloj curren 8401',
      suggestions: ['reloj curren 8401 original', 'curren 8355', 'aliexpress curren'],
      videos: [
        {
          videoId: 'aaa',
          title: 'Curren 8401 review',
          tags: [
            'curren 8401',
            'CURREN 8363',
            '8355',
            'mathiventasonline',
            'aliexpress',
            'smartwatch',
            'u0026',
            'reloj de vestir hombre',
          ],
          viewCount: 12000,
          likeCount: 300,
          channelTitle: 'MathiVentasOnline',
          subscriberCount: 800,
        },
      ],
    });

    const recommended = analysis.recommendedTags.join(' | ');
    const top = analysis.topTags.map((item) => item.tag).join(' | ');

    assert.equal(recommended.includes('8355'), false);
    assert.equal(recommended.includes('8363'), false);
    assert.equal(recommended.includes('mathiventasonline'), false);
    assert.equal(recommended.includes('aliexpress'), false);
    assert.equal(recommended.includes('smartwatch'), false);
    assert.equal(recommended.includes('u0026'), false);
    assert.equal(top.includes('8355'), false);
    assert.ok(analysis.recommendedTags.includes('reloj de vestir hombre'));
  });
});
