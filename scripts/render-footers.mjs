import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Reuse the homepage markup, including its social icons and WhatsApp destination.
// Do this before serving the HTML, so it works offline and without a client fetch.
export function renderFooters(output) {
  const read = name => readFileSync(join(output, name), 'utf8');
  const home = read('index.html');
  const content = home.match(/<footer id="kontak" class="mb-footer">([\s\S]*?)<\/footer>/)?.[1];
  const chat = home.match(/<details class="whatsapp-float">[\s\S]*?<\/details>/)?.[0];
  const script = home.match(/<script src="\/assets\/i18n\/home-jft-copy\.js[^"]*"><\/script>/)?.[0];
  if (!content || !chat || !script) throw Error('Homepage footer or translation script missing');
  const inner = content + chat + '\n';
  const catalogs = ['en','ja','my','th'].map(lang => [lang, JSON.parse(read('assets/i18n/'+lang+'/site.json'))]);

  // Embed just the footer strings for pages with an independent language selector.
  function copy(source) {
    const labels = {id:source};
    for (const [lang,catalog] of catalogs) labels[lang] = catalog[source] || source;
    const json = JSON.stringify(labels).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
    return ' data-footer-copy="'+json+'"';
  }
  const standalone = inner.replace(/aria-label="([^"]+)"/g, (attr,text) => attr+copy(text))
    .replace(/(<p|<a [^>]+)>([^<]+)(<\/p>|<\/a>)/g, (_,tag,text,end) => tag+copy(text)+'>'+text+end);

  let count=0;
  for (const name of readdirSync(output)) {
    if (name === 'index.html' || !name.endsWith('.html')) continue;
    const html = read(name);
    const updated = html.replace(/(<footer class="mb-footer"(?: data-standalone)?>)([\s\S]*?)<\/footer>/,
      (_,opening,old) => {
        // Keep links specific to a program (e.g. the JLPT audio credits) above the shared footer.
        const links = [...old.matchAll(/<a href="\/[^"]+">[^<]+<\/a>/g)].map(m => m[0]);
        const extras = links.length ? '<div class="mb-program-links">'+links.join(' ')+'</div>\n' : '';
        return extras+opening+(opening.includes('data-standalone')?standalone:inner)+'</footer>\n'+script;
      });
    if (html===updated) continue;
    writeFileSync(join(output,name),updated.replace('/assets/branding/footer.css"', '/assets/branding/footer.css?v=2"'));
    count++;
  }
  console.log('Applied homepage footer to '+count+' other pages.');
}
