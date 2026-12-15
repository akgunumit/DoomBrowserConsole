// Isolate each session (including the virtual filesystem) in its own worker.
// SPDX-License-Identifier: GPL-2.0-or-later
'use strict';
let game, running=false, last=0, reserve=0, tick=0, inFlight=false, due=0;
const interval=1000/35;
let demo=true;
// Preserve a tap even if both keyboard events arrive between simulation ticks.
const fresh=new Set(), pendingUp=new Set();
function frame() {
  const offset=game._host_frame();
  const pixels=game.HEAPU8.slice(offset,offset+320*200*4);
  const fields=Array.from({length:13},(_,i)=>game._host_stat(i));
  const ptr=game._host_radar();
  const count=new Int16Array(game.HEAPU8.buffer,ptr,1)[0];
  const radar=new Int16Array(game.HEAPU8.buffer,ptr+2,5*count).slice();
  inFlight=true;
  const samples=game.samples?.splice(0) || [];
  postMessage({type:'frame',fields,pixels,tick,samples,song:game.song,radar},[pixels.buffer,radar.buffer]);
}
function step() {
  if(!running) return;
  const now=performance.now();
  reserve+=Math.max(0,Math.min(150,now-last));
  last=now;
  let changed=false;
  while(reserve>=interval) {
    game._host_tick();
    for(const code of pendingUp)game._host_key(code,0);
    pendingUp.clear();fresh.clear();
    reserve-=interval;
    tick++;
    changed=true;
    if(demo && (game._host_stat(4) || game._host_stat(0)<=0)) {
      running=false;
      frame();
      return;
    }
  }
  // Wait for the browser to present each frame before sending more.
  if(changed && !inFlight && now>=due) {
    due=now+74;
    frame();
  }
}
function fail() {
  running=false;
  postMessage({type:'failure'});
  close();
}
self.onmessage=({data})=>{
  try {
    if(data.type==='load') {
      demo=data.demo;
      game=createDoomCore({ print(){}, printErr(){}, onAbort:fail });
      game.FS.writeFile(data.episodic?'/doom.wad':'/doom2.wad',data.bytes,{canOwn:true});
      game._host_init(demo?1:0,data.episodic?1:0,data.deck,data.episode);
      // Let the view settle before accepting input.
      for(let i=0;i<17;i++)game._host_tick();
      frame();
      setInterval(()=>{try{step();}catch{fail();}},12);
    } else if(data.type==='key') {
      if(data.down){
        pendingUp.delete(data.code);fresh.add(data.code);
        game._host_key(data.code,1);
      }else if(fresh.has(data.code)) pendingUp.add(data.code);
      else game._host_key(data.code,0);
    } else if(data.type==='running') {
      running=data.value;
      last=performance.now();
      if(!running) {
        for(const code of pendingUp)game._host_key(code,0);
        pendingUp.clear();fresh.clear();
        frame();
      }
    } else if(data.type==='shown') {
      inFlight=false;
    }
  } catch { fail(); }
};
