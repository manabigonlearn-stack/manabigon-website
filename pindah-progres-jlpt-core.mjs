// Local-only JLPT storage format. Never sends learner data to a server.
const keys = ['n1','n2','n3','n4','n5'].map(x => 'manabigon-jlpt-' + x + '-mastery');
const schema = 'manabigon-jlpt-progress-v1';
const isRecord = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const validEntry = ([k,v]) => /^kartu-[1-9][0-9]{0,5}$/.test(k) && typeof v === 'boolean';
function read(storage,key) {
  const s = storage.getItem(key);
  const v = s === null ? {} : JSON.parse(s);
  if (!isRecord(v)) throw new Error('Invalid progress data: ' + key);
  return v;
}
export function exportProgress(storage) {
  const levels = Object.fromEntries(keys.map(k => [k,Object.fromEntries(Object.entries(read(storage,k)).filter(validEntry))]));
  return JSON.stringify({schema,levels});
}
export function importProgress(storage,text) {
  if (typeof text !== 'string' || text.length > 1000000) throw new Error('Invalid file size');
  const f = JSON.parse(text);
  if (!isRecord(f) || Object.keys(f).length !== 2 || f.schema !== schema || !isRecord(f.levels)) throw new Error('Invalid progress file');
  const known = new Set(keys);
  for (const [k,v] of Object.entries(f.levels)) {
    if (!known.has(k) || !isRecord(v) || !Object.entries(v).every(validEntry)) throw new Error('Invalid progress entry');
  }
  const updates = [];
  for (const k of keys) {
    if (!Object.hasOwn(f.levels,k)) continue;
    const dest = read(storage,k);
    const additions = Object.entries(f.levels[k]).filter(([id]) => !Object.hasOwn(dest,id));
    if (additions.length) updates.push([k,JSON.stringify({...dest,...Object.fromEntries(additions)}),additions.length]);
  }
  const result = {copied:0,failed:[]};
  for (const [k,v,n] of updates) {
    try {storage.setItem(k,v); result.copied += n;} catch {result.failed.push(k);}
  }
  return result;
}
