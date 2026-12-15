// Run the actual engine extracted from the portable bundle. No browser or WAD downloads.
// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {gunzipSync} from 'node:zlib';
import {runInNewContext} from 'node:vm';
import {makeRelay} from './relay.mjs';
import {decks} from './maps.mjs';

const script=readFileSync(new URL('../doom.js',import.meta.url),'utf8');
const read=name=>JSON.parse(script.match(new RegExp('^const '+name+'=(.*);$','m'))[1]);
const data=gunzipSync(Buffer.from(read('relayData'),'base64'));
assert.deepEqual(data,makeRelay(),'Rebuild after editing the game data');
assert.deepEqual(read('decks'),decks);
const worker=readFileSync(new URL('./worker.js',import.meta.url),'utf8');
const helper=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');
for(const name of ['ascii.js','display.js','instruments.js','wad.js','music.js','sound.js','keyboard.js','player.js'])
  assert.ok(script.includes(helper(name)),'Rebuild after editing '+name);
assert.equal(read('panel'),'<style>'+helper('panel.css')+'</style>'+helper('panel.html'));

const storage=new Map();
const {makeKeyboard,keyName,gameKey}=runInNewContext(helper('keyboard.js')+'\n({makeKeyboard,keyName,gameKey})',{
  localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}
});
const keyboard=makeKeyboard();
const press=(code,key)=>{
  const name=keyName({code,key});
  keyboard.detect(code,name);
  return gameKey(name,keyboard.labels);
};
assert.equal(keyboard.layout,'QWERTY');
assert.equal(press('KeyW','w'),173);
assert.equal(press('KeyA','a'),172);
assert.equal(press('KeyQ','q'),160);
assert.equal(press('KeyW','Z'),173);
assert.equal(keyboard.layout,'AZERTY');
assert.equal(press('KeyA','q'),172);
assert.equal(press('KeyQ','a'),160);
assert.equal(press('Semicolon','M'),9);
assert.equal(press('Digit1','&'),49);
assert.equal(press('Digit2','é'),50);
assert.equal(press('ArrowUp','ArrowUp'),173);
assert.equal(storage.size,0,'Only explicit choices are saved');
keyboard.select('AZERTY');
assert.equal(press('KeyZ','z'),173);
assert.equal(press('KeyQ','Q'),172);
assert.equal(press('KeyA','a'),160);
assert.equal(press('KeyW','w'),undefined);
assert.equal(makeKeyboard().layout,'AZERTY');
keyboard.select('QWERTY');
assert.equal(press('KeyW','z'),undefined);
assert.equal(press('KeyA','q'),160);
assert.equal(press('KeyQ','a'),172);
assert.equal(makeKeyboard().layout,'QWERTY');
assert.equal(keyboard.select('invalid'),false);
assert.equal(keyboard.layout,'QWERTY');
const memoryOnly=runInNewContext(helper('keyboard.js')+'\nmakeKeyboard()');
assert.equal(memoryOnly.select('AZERTY'),true);
assert.equal(memoryOnly.labels.forward,'Z');
console.log('Checked AZERTY and QWERTY controls, automatic recognition and saved preferences.');

const messages=[];
const {readGame,readScore,asciiFrame,asciiSize,makeDisplay}=runInNewContext(
  ['wad.js','music.js','ascii.js','display.js'].map(helper).join('\n')+
    '\n({readGame,readScore,asciiFrame,asciiSize,makeDisplay})',{
    Uint8Array,Blob,ArrayBuffer,DataView,innerWidth:800,outerWidth:1440,innerHeight:720,outerHeight:810,
    document:{currentScript:{dataset:{},writeFrame:(...args)=>messages.push(args)}}
  });
function frameOf(engine){
  const start=engine._host_frame();
  return {pixels:engine.HEAPU8.slice(start,start+320*200*4),fields:Array.from({length:13},(_,i)=>engine._host_stat(i))};
}
function checkText(frame,game,phase='playing'){
  const hint='M MAP   P PAUSE   ESC QUIT';
  let text;
  for(const [w,h] of [[230,260],[400,800],[1280,300],[560,900],[1320,1500]]){
    const size=asciiSize(w,h,game.demo);
    const [format,...styles]=asciiFrame(frame,game,phase,1,hint,keyboard,size);
    text=format.replaceAll('%c','');
    assert.equal(styles.length,format.split('%c').length-1);
    assert.ok(styles.every(css=>css.includes('monospace') && !/url\(|data:image/i.test(css)));
    assert.doesNotMatch(text,/[^\x20-\x7E\n]/);
    const rows=text.split('\n');
    assert.equal(rows.length,size.rows+(size.cols>=54?4:3));
    for(const row of rows)assert.equal(row.length,size.cols+2,'Misaligned text at '+w+' x '+h);
    assert.match(rows[0],/ASCII/);
    assert.match(text,game.demo?/NEON RELAY/:/DOOM/);
    assert.match(text,/HP \d+/);
    if(phase==='paused')assert.match(text,/PAUSED/);
  }
  return text;
}
// A uniform surface must be equally bright across rows and columns.
const flat={pixels:new Uint8Array(320*200*4).fill(42),fields:[100,50,0,0,0,0,0,0,0,1,0,1,1]};
const surface=checkText(flat,{demo:false,episodic:true}).split('\n').slice(1,-3);
assert.equal(new Set(surface.join('').replaceAll('|','')).size,1);
console.log('Checked ASCII text, styles and row widths for side and bottom docks.');
await assert.rejects(readGame(new Uint8Array(8)),/complete IWAD/);
await assert.rejects(readGame(new Uint8Array(50)),/base IWAD/);
await assert.rejects(readGame(data.subarray(0,200)),/incomplete directory/);
assert.equal((await readGame(data)).lumps.has('MAP03'),true);
assert.equal(readScore(new Uint8Array([0,1,2])),undefined);
// A single note lasting 70 MUS ticks (half a second).
const testSong=Uint8Array.of(77,85,83,26,7,0,16,0,1,0,0,0,0,0,0,0,0x90,60,70,0x80,60,1,96);
const tune=readScore(testSong);
assert.equal(tune.notes.length,1);
assert.equal(tune.notes[0].duration,.5);
const source=read('engineSource');
assert.ok(source.endsWith(worker),'Rebuild after editing worker.js');
const dir=mkdtempSync(join(tmpdir(),'relay-test-'));
let createCore;
try {
  const path=join(dir,'core.cjs');
  writeFileSync(path,source.slice(0,-worker.length));
  createCore=createRequire(import.meta.url)(path);
} finally {rmSync(dir,{recursive:true,force:true});}

const keys={w:173,s:175,q:160,e:161,l:163,f:162};
const paths=[
  '18 wl:89 w:52 14 f:3 39 w:82 12 f:2 8',
  '18 w:16 22 e:48 24 wl:95 18 q:48 18 w:25 12 f:2 38 w:60 18 q:48 24 wl:50 26 e:48 22 w:32 15 f:2 6',
  '18 w:16 22 q:48 26 wl:298 26 e:34 20 s:52 20 w:48 22 q:32 24 s:114 22 e:96 22 w:49 16 f:3 36 w:39 21 q:32 24 wl:75 22 e:32 24 w:15 18 f:4 8'
];
assert.equal(paths.length,decks.length);
for(const [index,path] of paths.entries()){
  const game=createCore({print(){}});
  game.FS.writeFile('/doom2.wad',data);
  game._host_init(1,0,index+1);
  assert.equal(game._host_stat(9),index+1);
  assert.equal(game._host_stat(2),0);
  assert.equal(game.HEAPU8[game._host_radar()],0);
  let cues=0;
  for(const step of path.split(' ')){
    const parts=step.split(':');
    const buttons=parts.length===2?[...parts[0]]:[];
    for(const c of buttons)game._host_key(keys[c],1);
    for(let i=0;i<Number(parts.at(-1));i++)game._host_tick();
    for(const c of buttons)game._host_key(keys[c],0);
    cues|=game._host_stat(8);
    assert.ok(game._host_stat(0)>0,'Player must survive');
    if(index===0 && step==='18' && !messages.length){
      const current=frameOf(game), demo={demo:true};
      const view=checkText(current,demo);
      assert.notEqual(view,checkText(current,demo,'paused'));
      const display=makeDisplay();
      const draw=()=>display(current,demo,'playing',1,'COLLECT THE BLUE PASS',keyboard,'ascii');
      draw();draw();
      assert.equal(messages.length,1,'Duplicate frames should be skipped');
      assert.match(messages[0][0],/QWERTY/);
      keyboard.select('AZERTY');draw();
      assert.match(messages[1][0],/AZERTY/);
      assert.match(messages[1][0],/ZS MOVE/);
      keyboard.select('QWERTY');
    }
  }
  assert.ok(cues&8,'Gate opens');
  assert.equal(game._host_stat(2),1,'Pass acquired');
  assert.equal(game._host_stat(4),1,'Exit reached');
  assert.ok(game._host_frame()>0);
  console.log('Cleared '+decks[index].title);
}

// Optional local integration check. Never copy a user's IWAD into the build.
if(process.argv[2]){
  const wad=await readGame(new Uint8Array(readFileSync(process.argv[2])));
  const {episodic}=wad;
  const engine=createCore({print(){}});
  engine.FS.writeFile(episodic?'/doom.wad':'/doom2.wad',wad.bytes);
  engine._host_init(0,+episodic,1,1);
  const tick=n=>{for(let i=0;i<n;++i)engine._host_tick();};
  tick(17);
  assert.equal(engine._host_stat(9),1);
  assert.equal(engine._host_stat(12),1);
  const map=engine._host_radar();
  assert.ok(new Int16Array(engine.HEAPU8.buffer,map,1)[0]>0);
  const src=wad.lumps.get('D_'+engine.song.toUpperCase());
  if(src?.[0]===77 && src[1]===85)assert.ok(readScore(src)?.notes.length>0);
  const position=()=>[engine._host_stat(5),engine._host_stat(6)];
  const before=position();
  const initial=checkText(frameOf(engine),wad);
  engine._host_key(keys.w,1);tick(10);engine._host_key(keys.w,0);
  assert.notDeepEqual(position(),before);
  assert.notEqual(checkText(frameOf(engine),wad),initial);
  engine._host_key(9,1);tick(3);engine._host_key(9,0);
  assert.equal(engine._host_stat(10),1);
  const automap=checkText(frameOf(engine),wad);
  assert.notEqual(automap,initial);
  assert.match(automap,/[-+]{3,}/);
  console.log('Local IWAD started. Checked movement, map and radar.');
}
