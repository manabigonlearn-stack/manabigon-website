import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const origin = 'https://manabigon.com';
const publicPages = [
  [
    "index.html",
    "/"
  ],
  [
    "tentang.html",
    "/tentang.html"
  ],
  [
    "faq.html",
    "/faq.html"
  ],
  [
    "jlpt.html",
    "/jlpt.html"
  ],
  [
    "jft-basic/index.html",
    "/jft-basic/"
  ],
  [
    "tg1-pengolahan-makanan.html",
    "/tg1-pengolahan-makanan.html"
  ],
  [
    "tg1-driver-truk.html",
    "/tg1-driver-truk.html"
  ],
  [
    "tg1-driver-taksi.html",
    "/tg1-driver-taksi.html"
  ],
  [
    "tg2-pengolahan-makanan.html",
    "/tg2-pengolahan-makanan.html"
  ],
  [
    "tg2-restoran.html",
    "/tg2-restoran.html"
  ],
  [
    "tg2-pertanian.html",
    "/tg2-pertanian.html"
  ],
  [
    "tg2-peternakan.html",
    "/tg2-peternakan.html"
  ],
  [
    "tg2-manufaktur-produk-industri.html",
    "/tg2-manufaktur-produk-industri.html"
  ],
  [
    "tg2-konstruksi.html",
    "/tg2-konstruksi.html"
  ],
  [
    "tg2-perikanan.html",
    "/tg2-perikanan.html"
  ],
  [
    "tg2-kebersihan-gedung.html",
    "/tg2-kebersihan-gedung.html"
  ],
  [
    "tg2-pembuatan-kapal.html",
    "/tg2-pembuatan-kapal.html"
  ],
  [
    "tg2-perawatan-otomotif.html",
    "/tg2-perawatan-otomotif.html"
  ],
  [
    "tg2-perhotelan.html",
    "/tg2-perhotelan.html"
  ],
  [
    "tg2-penerbangan.html",
    "/tg2-penerbangan.html"
  ]
];

export function renderSeo(output) {
  for (const [path, route] of publicPages) {
    const file = join(output,path);
    const html = readFileSync(file,'utf8');
    if (!/<\/head\s*>/i.test(html)) throw new Error('Missing head: '+path);
    if (/<link\b[^>]*rel\s*=\s*["']canonical["']/i.test(html)) throw new Error('Existing canonical needs review: '+path);
    if (/<meta\b[^>]*name\s*=\s*["']robots["'][^>]*content\s*=\s*["'][^"']*noindex/i.test(html)) throw new Error('Noindex page excluded from sitemap: '+path);
    const canonical = '<link rel="canonical" href="'+origin+route+'">';
    const siteName = route === '/' ? '\n<script type="application/ld+json">'+JSON.stringify({"@context":"https://schema.org","@type":"WebSite","name":"MANABIGON","alternateName":"マナビゴン","url":origin+'/'})+'</script>' : '';
    writeFileSync(file,html.replace(/<\/head\s*>/i,tag=>canonical+siteName+'\n'+tag));
  }
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+publicPages.map(([,route])=>'  <url><loc>'+origin+route+'</loc></url>').join('\n')+'\n</urlset>\n';
  writeFileSync(join(output,'sitemap.xml'),sitemap);
  writeFileSync(join(output,'robots.txt'),'User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.xml\n');
}
