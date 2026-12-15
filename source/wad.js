// SPDX-License-Identifier: GPL-2.0-or-later
const maxSize=64*1024*1024;
// This opt-in URL is set only by hosts that supply their own game data.
// In the standalone player the default is always a local file chooser.
const defaultIWAD=document.currentScript?.dataset.iwad;
async function readGame(input,signal) {
  if(input===null) {
    const compressed=Uint8Array.from(atob(relayData),ch=>ch.charCodeAt(0));
    const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
    return {demo:true,episodic:false,bytes:new Uint8Array(await new Response(stream).arrayBuffer())};
  }
  if(input===undefined && defaultIWAD){
    const response=await fetch(defaultIWAD,{mode:'same-origin',signal});
    if(!response.ok)throw Error('Doom couldn’t load. Try again, choose a local IWAD or play Neon Relay.');
    if(Number(response.headers.get('content-length'))>maxSize)throw Error('This game exceeds 64 MiB.');
    input=await response.blob();
  }
  if(!(input instanceof Blob || input instanceof Uint8Array || input instanceof ArrayBuffer))
    throw Error('Choose a local .wad file, an ArrayBuffer or a Uint8Array.');
  const size=input instanceof Blob?input.size:input.byteLength;
  if(size>maxSize || size<12)throw Error('Choose a complete IWAD up to 64 MiB.');
  const bytes=input instanceof Blob?new Uint8Array(await input.arrayBuffer()):
    input instanceof ArrayBuffer?new Uint8Array(input.slice(0)):input.slice();
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const number=offset=>view.getUint32(offset,true);
  const count=number(4), directory=number(8);
  if(number(0)!==0x44415749)throw Error('Choose a base IWAD. Add-on PWAD files need a separate game.');
  if(!count || count>65535 || directory<12 || directory+16*count>size)
    throw Error('This IWAD has an incomplete directory.');
  const lumps=new Map();
  for(let i=0;i<count;i++){
    const offset=directory+i*16;
    if(number(offset)+number(offset+4)>size)throw Error('This IWAD contains incomplete data.');
    const name=String.fromCharCode(...bytes.subarray(offset+8,offset+16)).split('\0')[0].toUpperCase();
    lumps.set(name,bytes.subarray(number(offset),number(offset)+number(offset+4)));
  }
  if(!['PLAYPAL','COLORMAP','TEXTURE1','PNAMES','S_START','S_END','F_START','F_END',
       'THINGS','LINEDEFS','VERTEXES','NODES','BLOCKMAP'].every(n=>lumps.has(n)) ||
       !(lumps.has('MAP01')||lumps.has('E1M1')) || lumps.get('PLAYPAL').length<768)
    throw Error('Choose a Doom-compatible base IWAD with a first level and complete graphics.');
  return {demo:false,episodic:!lumps.has('MAP01'),bytes,lumps};
}

// Decode the optional menu logo and level names in their native column format.
// Reject broken or oversized images before allocating their pixel buffers.
function readPatch(game,name) {
  const bytes=game?.lumps?.get(name);
  if(!bytes || bytes.length<8)return null;
  const src=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const w=src.getUint16(0,true), h=src.getUint16(2,true);
  if(!w || w>640 || !h || h>256 || 8+4*w>bytes.length)return null;
  const palette=game.lumps.get('PLAYPAL');
  const image=new ImageData(w,h);
  for(let x=0;x<w;x++){
    let p=src.getUint32(8+4*x,true), posts=0;
    while(p<bytes.length && bytes[p]!==255) {
      if(++posts>h || p+4>bytes.length)return null;
      const y=bytes[p], len=bytes[p+1];
      if(y+len>h || p+4+len>bytes.length)return null;
      p+=3;
      for(let j=0;j<len;j++){
        const c=bytes[p++]*3,d=((y+j)*w+x)*4;
        image.data[d]=palette[c];
        image.data[d+1]=palette[c+1];
        image.data[d+2]=palette[c+2];
        image.data[d+3]=255;
      }
      p++;
    }
    if(p>=bytes.length)return null;
  }
  return image;
}

function mapCode(game,fields) {
  return game.episodic?'E'+fields[11]+'M'+fields[9]:'MAP'+String(fields[9]).padStart(2,'0');
}
