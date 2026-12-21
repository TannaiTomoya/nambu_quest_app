import { build } from 'esbuild';
import { mkdir, copyFile, cp } from 'node:fs/promises';

const outdir = 'prototype/dist';
await mkdir(outdir, {recursive:true});
await build({
  entryPoints:['prototype/js/dive.js','prototype/js/field.js','prototype/js/camp-nav.js'],
  bundle:true, format:'esm', platform:'browser', target:'es2020',
  minify:true, outdir, legalComments:'inline', logLevel:'info'
});
await copyFile('node_modules/leaflet/dist/leaflet.css', outdir+'/leaflet.css');
await cp('node_modules/leaflet/dist/images', outdir+'/images', {recursive:true});
for(const name of ['three','leaflet']) await copyFile('node_modules/'+name+'/LICENSE', outdir+'/'+name+'-LICENSE.txt');
