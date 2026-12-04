import fs from 'fs';
import { convertToSvg } from './src/converter/convert.js';

const dwfPath = process.argv[2];
const dictPath = new URL('./src/converter/dictionary.bin', import.meta.url);

const data = new Uint8Array(fs.readFileSync(dwfPath));
const dictionary = new Uint8Array(fs.readFileSync(dictPath));

const svg = convertToSvg(data, dictionary);

if (process.argv[3]) {
  fs.writeFileSync(process.argv[3], svg, 'utf8');
  console.log('Wrote ' + process.argv[3] + ' (' + svg.length + ' chars)');
} else {
  console.log('SVG length: ' + svg.length);
}
