import { copyFile, mkdir, lstat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, resolve, join } from 'node:path';
import { mkdtemp, rename, writeFile } from 'node:fs/promises';

// Copy only marked static-site inputs; never upload the repository root.
const root = new Set(['index.html','app.js','styles.css','sw.js','manifest.webmanifest']);
const special = new Set([
  'apps/endo-ppt-generator/templates/jieshun.pptx',
  'apps/endo-ppt-generator/templates/koushi.pptx',
  'apps/dental-trauma-guide/CONTENT-SOURCES.md',
  'apps/dentfigure/upstream/figurelab/CITATION.cff',
  'apps/dentfigure/upstream/figurelab/UPSTREAM_COMMIT.txt',
]);
const scope = /^(apps|assets|s)\//;
const exclude = /(^|\/)(\.|tests?\/|docs\/|fixtures\/|node_modules\/)/i;
const web = /\.(html?|css|m?js|webmanifest|json|svg|png|jpe?g|webp|gif|ico|avif|woff2?|ttf|otf|wasm|mp[34]|ogg|wav|webm|license)$/i;
const legal = /(^|\/)(LICENSE(?:\.[a-z]+)?|NOTICE\.md|THIRD_PARTY_LICENSES\.md)$/i;
const isPublic = (file) => root.has(file) || (scope.test(file) && !exclude.test(file) && (special.has(file) || web.test(file) || legal.test(file)));
const paths = execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(isPublic);
for (const file of [...root, ...special]) {
  if (!paths.includes(file)) throw new Error(`Missing required asset: ${file}`);
}
// A clean build directory avoids stale files becoming public.
const destination = resolve('tkyworks-dist');
const stage = await mkdtemp(resolve('.tkyworks-stage-'));
for (const file of paths) {
  const src = resolve(file);
  const meta = await lstat(src);
  if (!meta.isFile() || meta.isSymbolicLink()) throw new Error(`Unexpected file type: ${file}`);
  if (meta.size > 25 * 1024 * 1024) throw new Error(`Asset too large: ${file}`);
  const output = join(stage, 'APP-tools', file);
  await mkdir(dirname(output), { recursive: true });
  await copyFile(src, output);
}
await writeFile(join(stage, '_worker.js'), "const SITES = Object.freeze({\n  '/TSO-games': 'https://tkyworks-tso-games.pages.dev',\n  '/GPT-learn': 'https://tkyworks-gpt-learn.pages.dev',\n});\nconst matches = (prefix, path) => path === prefix || path.startsWith(prefix + '/');\nconst forwarded = [\n  'Accept', 'Accept-Language', 'Range', 'If-Range',\n  'If-None-Match', 'If-Modified-Since',\n];\nexport default {\n  async fetch(request, env) {\n    const url = new URL(request.url);\n    const method = request.method;\n    if (method !== 'GET' && method !== 'HEAD') {\n      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });\n    }\n    const prefix = ['/APP-tools', ...Object.keys(SITES)].find((p) => matches(p, url.pathname));\n    if (!prefix) return new Response(method === 'HEAD' ? null : 'Not Found', { status: 404 });\n    if (url.pathname === prefix) {\n      url.pathname += '/';\n      return Response.redirect(url, 308);\n    }\n    if (prefix === '/APP-tools') return env.ASSETS.fetch(request);\n    const origin = new URL(SITES[prefix]);\n    origin.pathname = url.pathname;\n    origin.search = url.search;\n    const headers = new Headers();\n    for (const name of forwarded) {\n      const value = request.headers.get(name);\n      if (value !== null) headers.set(name, value);\n    }\n    let upstream;\n    try {\n      upstream = await fetch(origin, { method, headers, redirect: 'manual' });\n    } catch {\n      return new Response(null, { status: 502 });\n    }\n    const output = new Headers(upstream.headers);\n    output.delete('Set-Cookie');\n    const location = output.get('Location');\n    if (location && upstream.status >= 300 && upstream.status < 400) {\n      const target = new URL(location, origin);\n      if (target.origin !== origin.origin || !matches(prefix, target.pathname)) {\n        return new Response(null, { status: 502 });\n      }\n      url.pathname = target.pathname;\n      url.search = target.search;\n      url.hash = target.hash;\n      output.set('Location', url.toString());\n    }\n    return new Response(upstream.body, { status: upstream.status, headers: output });\n  }\n};\n", 'utf8');
await rename(stage, destination).catch((error) => {
  throw new Error('Build requires a clean checkout without tkyworks-dist already present.', { cause: error });
});
console.log(`Prepared ${paths.length} public files under /APP-tools/`);
