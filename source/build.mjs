// Build a standalone classic script, including the demo and WebAssembly player.
// SPDX-License-Identifier: GPL-2.0-or-later
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {compile} from './engine.mjs';
import {alphabet} from './pixels.mjs';
import {makeRelay} from './relay.mjs';
import {decks} from './maps.mjs';

const read = file=>readFileSync(new URL(file,import.meta.url),'utf8');
const core=process.argv[2]?readFileSync(process.argv[2],'utf8'):compile();
const panel='<style>'+read('panel.css')+'</style>'+read('panel.html');
const demo=gzipSync(makeRelay(),{level:9}).toString('base64');
const output=[
  '/*! DoomBrowserConsole · Neon Relay · Ümit Akgün · GPL-2.0-or-later',
  ' * DoomGeneric (id Software, Simon Howard, Ozkl and contributors).',
  ' * Source, build instructions and license at https://github.com/akgunumit/DoomBrowserConsole',
  ' * No commercial game data included. */',
  '(function(){',"'use strict';",
  'if(window.doom?.active) return;',
  'const alphabet='+JSON.stringify(alphabet)+';',
  'const decks='+JSON.stringify(decks)+';',
  'const relayData='+JSON.stringify(demo)+';',
  'const panel='+JSON.stringify(panel)+';',
  'const engineSource='+JSON.stringify(core+'\n'+read('worker.js'))+';',
  ...['wad.js','ascii.js','display.js','instruments.js','music.js','sound.js','keyboard.js','player.js'].map(read),
  '})();',''
].join('\n');
writeFileSync(new URL('../doom.js',import.meta.url), output);
console.log('Built doom.js ('+Buffer.byteLength(output)+' bytes)');
