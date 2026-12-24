import { renderFooters } from './render-footers.mjs';
import { renderSeo } from './render-seo.mjs';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const output = 'dist';
const oldAudio = 'assets/jlpt/audio';
const voice = 'manabigon-n5-bab5';
const destination = join(output, oldAudio, voice);
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const allowed = new Set(read('scripts/voice/original-recordings.json'));
const index = {voice, words: Object.create(null), sentences: Object.create(null)};
const written = new Set();

if (existsSync(output)) throw new Error('Build into an empty dist directory.');
mkdirSync(output);
for (const entry of readdirSync('.', {withFileTypes:true})) {
  if (entry.name.startsWith('.') || ['dist','scripts','AGENTS.md','vercel.json'].includes(entry.name)) continue;
  cpSync(entry.name, join(output,entry.name), {recursive:true, filter:path => path !== oldAudio});
}
renderFooters(output);
renderSeo(output);
mkdirSync(destination, {recursive:true});
cpSync(join(oldAudio,'credits.html'), join(output,oldAudio,'credits.html'));

function add(row, kind, bytes, hash) {
  const word = kind !== 'sentence';
  const reading = row[kind === 'word' ? 'reading' : 'vocabularyReading'];
  if (!row[kind] || (word && !reading)) throw new Error('Recording has no matching text or reading.');
  const key = word ? JSON.stringify([row[kind],reading]) : row.sentence;
  (word ? index.words : index.sentences)[key] = hash;
  if (!written.has(hash)) {
    writeFileSync(join(destination,hash+'.mp3'),bytes);
    written.add(hash);
  }
}
for (const file of readdirSync(join(oldAudio,'study')).filter(f => f.endsWith('.json')).sort()) {
  for (const row of Object.values(read(join(oldAudio,'study',file)).cards)) {
    for (const kind of ['word','vocabulary','sentence']) {
      if (!row[kind+'Audio']) continue;
      const bytes = Buffer.from(row[kind+'Audio'],'base64');
      const hash = createHash('sha256').update(bytes).digest('hex');
      if (allowed.has(hash)) add(row,kind,bytes,hash);
    }
  }
}
for (const file of readdirSync('scripts/voice').filter(f => f.startsWith('recordings-')).sort()) {
  for (const item of read(join('scripts/voice',file))) {
    const bytes = Buffer.from(item.audio,'base64');
    const hash = createHash('sha256').update(bytes).digest('hex');
    if (item.voice !== voice || hash !== item.sha256) throw new Error('Invalid recording: '+file);
    add(item,item.kind,bytes,hash);
  }
}
writeFileSync(join(destination,'index.json'),JSON.stringify(index));
console.log('Published '+written.size+' approved audio files.');
