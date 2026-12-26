#!/usr/bin/env node

import path from 'node:path';

import { analyzeQuery, saveReport } from './analyze.js';

async function main() {
  try {
    const { query, options } = parseArgv(process.argv.slice(2));
    const report = await analyzeQuery(query, options);
    const outputPath = await saveReport(report);
    printConsoleReport(report, outputPath);
  } catch (error) {
    console.error(`\nError: ${error.message}\n`);
    process.exitCode = 1;
  }
}

function parseArgv(argv) {
  const options = {};
  const positionals = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '--maxResults' || arg === '--max') {
      options.maxResults = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--regionCode' || arg === '--region') {
      options.regionCode = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--relevanceLanguage' || arg === '--lang') {
      options.relevanceLanguage = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--model') {
      options.model = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--gender') {
      options.gender = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--color') {
      options.color = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--chronograph') {
      options.chronograph = true;
      continue;
    }

    if (arg === '--no-chronograph') {
      options.chronograph = false;
      continue;
    }

    if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    }

    if (arg.startsWith('--')) {
      throw new Error(`Flag desconocida: ${arg}. Usa --help para ver las opciones.`);
    }

    positionals.push(arg);
  }

  return {
    query: positionals.join(' ').trim(),
    options,
  };
}

function printConsoleReport(report, outputPath) {
  const line = '─'.repeat(64);

  console.log(`\n${line}`);
  console.log('YT SEO ANALYZER');
  console.log(line);
  console.log(`Query:              ${report.input.query}`);
  console.log(`Región / idioma:    ${report.input.regionCode} / ${report.input.relevanceLanguage}`);
  if (report.watchContext?.model) {
    console.log(`Modelo detectado:   ${report.watchContext.model}`);
    console.log(
      `Género / cronógrafo: ${report.watchContext.gender || 'n/d'} / ${report.watchContext.chronograph ? 'sí' : 'no'}`
    );
  }
  console.log(`Videos analizados:  ${report.scoring.totals.videosAnalyzed}`);
  console.log(`Videos con tags:    ${report.scoring.totals.videosWithTags}`);
  console.log(`Etiquetas únicas:   ${report.scoring.totals.uniqueTags}`);

  if (report.warnings.length > 0) {
    console.log('\nAvisos:');
    for (const warning of report.warnings) {
      console.log(`  - ${warning}`);
    }
  }

  console.log('\nSugerencias de autocompletado:');
  if (report.autocompleteSuggestions.length === 0) {
    console.log('  (sin sugerencias)');
  } else {
    report.autocompleteSuggestions.slice(0, 12).forEach((suggestion, index) => {
      console.log(`  ${index + 1}. ${suggestion}`);
    });
  }

  console.log('\nTop 15 etiquetas:');
  if (report.scoring.topTags.length === 0) {
    console.log('  (no hay etiquetas públicas en la competencia)');
  } else {
    for (const tag of report.scoring.topTags) {
      console.log(`  ${tag.seoScore.toFixed(1)}  ${tag.tag}`);
    }
  }

  const charCount =
    report.recommendedTagsCharCount ||
    `${report.recommendedTagsLength || 0} / ${report.youtubeTagsCharLimit || 500}`;

  console.log(`\nEtiquetas listas para copiar y pegar (${charCount}):`);
  console.log(`  ${report.recommendedTagsBlock || '(sin etiquetas recomendadas)'}`);
  console.log(`\nReporte JSON: ${outputPath}`);
  console.log(`${line}\n`);
}

function printHelp() {
  console.log(`
Uso web:
  npm start

Uso CLI:
  npm run cli -- "<query>" [--maxResults 20] [--regionCode MX] [--relevanceLanguage es]
    [--model 8401] [--gender hombre|mujer|dama] [--chronograph|--no-chronograph] [--color azul]
`);
}

main();
