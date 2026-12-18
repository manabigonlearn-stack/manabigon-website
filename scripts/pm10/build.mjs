// Run npm install, then npm run build from scripts/pm10.
// Vercel serves the committed JS, CSS and HTML. No access to exam data is needed at build time.
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const path = value => fileURLToPath(new URL(value, import.meta.url));
await build({entryPoints:[path('pm10.tsx')],outfile:path('../../assets/cbt/pm10.js'),jsx:'automatic',bundle:true,minify:true});
