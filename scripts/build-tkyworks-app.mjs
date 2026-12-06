import { copyFile, mkdir, lstat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, resolve, join } from 'node:path';
import { mkdtemp, rename } from 'node:fs/promises';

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
await rename(stage, destination).catch((error) => {
  throw new Error('Build requires a clean checkout without tkyworks-dist already present.', { cause: error });
});
console.log(`Prepared ${paths.length} public files under /APP-tools/`);
