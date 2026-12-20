import fs from 'node:fs';
import { build } from 'esbuild';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read('raw.glb');
await doc.transform(dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write('../assets/lulu/lulu.glb', doc);
const result = await build({
  entryPoints: ['stage.js'],
  bundle: true,
  write: false,
  minify: true,
  loader: { '.glb': 'dataurl', '.jpg': 'dataurl' },
  legalComments: 'inline',
  target: 'es2021',
});
const script = result.outputFiles[0].text;
fs.writeFileSync('../assets/lulu/stage.txt', script);
fs.writeFileSync(
  'preview.html',
  '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body><script>' +
    script.replaceAll('</script', '<\\/script') +
    '</script>',
);
const html = JSON.stringify(fs.readFileSync('preview.html', 'utf8')).replaceAll('<', '\\u003c');
fs.mkdirSync('../dist', { recursive: true });
fs.writeFileSync(
  '../dist/Lulu.html',
  fs.readFileSync('demo.html', 'utf8').replace('SOURCE', () => html),
);
