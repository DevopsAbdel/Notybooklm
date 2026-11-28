import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

/**
 * Génère les icônes PNG du manifeste à partir du SVG source.
 * Usage : npm run icons
 */
const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(racine, 'assets', 'notybooklm-logo.svg');
const dossierSortie = path.join(racine, 'public', 'icon');
const tailles = [16, 32, 48, 96, 128];

const svg = await readFile(source);

await mkdir(dossierSortie, { recursive: true });

for (const taille of tailles) {
  const destination = path.join(dossierSortie, `${taille}.png`);
  await sharp(svg).resize(taille, taille).png({ compressionLevel: 9 }).toFile(destination);
  console.log(`Icône générée : ${path.relative(racine, destination)}`);
}
