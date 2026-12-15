// Neon Relay · palette, environment, actors and interface graphics.
// All artwork is drawn from primitives here. SPDX-License-Identifier: GPL-2.0-or-later
import {pixels, random, palette, mix, color as c, patch} from './pixels.mjs';
import {name8, shorts, int} from './maps.mjs';

export function lighting(lump) {
  const palettes=[];
  for(let i=0;i<14;i++){
    const tint=i<9?[236,42,128]:i<13?[49,255,243]:[102,234,143];
    const t=i<9?i/16:i<13?(i-8)/18:0.35;
    palettes.push(...palette.flatMap(rgb=>mix(rgb,tint,t)));
  }
  lump('PLAYPAL',Buffer.from(palettes));
  const table=[];
  for(let i=0;i<34;i++) for(let k=0;k<256;k++){
    const ramp=k>>4, step=k&15;
    // Keep the brightest cyan and magenta inks emissive at a distance.
    const light=step===15 && ramp>=3 ? 1 : Math.max(0.1,1-i/36);
    table.push(i===32 ? 15-step : c(ramp,step*light));
  }
  lump('COLORMAP',Buffer.from(table));
}

function skyline() {
  const img=pixels(256,128), {rect,put,line}=img, r=random(799);
  for(let y=0;y<128;y++) for(let x=0;x<256;x++){
    const haze=y+r()*2+Math.sin(x/22)*2;
    const base=haze<55?c(2,2+haze/6):haze<76?c(14,8+(haze-55)/3):c(6,11+(haze-76)/5);
    put(x,y,base);
    if(y<68 && r()<0.013) put(x,y,c(15,9+r()*6));
  }
  for(const [x,y] of [[48,42],[84,29],[149,58],[215,32],[245,49]]) {
    line(x-2,y,x+2,y,c(3,14)); line(x,y-2,x,y+2,c(3,14)); put(x,y,15);
  }
  for(let y=-15;y<=15;y++){
    if(y>=1 && (y%4===0 || y>9 && y%4===1)) continue;
    const width=Math.round(Math.sqrt(225-y*y));
    rect(17-width,36+y,width*2+1,1,y<0?c(9,12-y/5):c(8,15-y/4));
  }
  for(let k=0;k<3;k++){
    for(let x=-3;x<256;){
      const w=4+Math.floor(r()*12), y=68+12*k-Math.floor(r()*23);
      rect(x,y,w,128-y,c(2,9-3*k));
      rect(x,y,1,128-y,c(14,12-k*2));
      if(r()<0.42) {
        rect(x+2,y-9,1,9,c(2,9-k*3)); put(x+2,y-9,c(6,15));
        rect(x+1,y-2,w-3,2,c(2,10-3*k));
      }
      for(let j=y+2;j<105;j+=3) for(let i=2;i<w-1;i+=3)
        if(r()<0.48) rect(x+i,j,2,1,c(r()<0.25?4:3,11+r()*4));
      x+=w+Math.floor(r()*4);
    }
  }
  return img;
}

function panel(type) {
  const img=pixels(128,128,c(12,4)), {rect,line,put,bevel,text,oval}=img;
  const r=random(68), accent=type==='VIOLET'?6:type==='UPLINK'?5:type==='GATE'?11:4;
  for(let y=0;y<128;y++) for(let x=0;x<128;x++){
    const edge=Math.min(x,127-x,y,127-y);
    put(x,y,c(12,edge<2?2:edge<4?12:7+1.5*Math.sin(y/17)+r()*1.8));
  }
  for (const x of [6,106]) {
    rect(x,5,16,118,c(1,2)); rect(x+1,5,14,118,c(12,10));
    for(let y=6;y<124;y+=20) {
      bevel(x+1,y,14,18,3,c(12,5)); rect(x+4,y+3,8,2,c(1,10));
      for(let i=0;i<3;i++) rect(x+4,y+8+i*3,8,1,c(1,2));
    }
  }
  bevel(23,5,82,118,10,c(1,2)); bevel(25,7,78,114,10,c(1,11));
  bevel(26,9,76,112,9,c(12,7)); bevel(28,11,72,108,9,c(12,10));
  for (const x of [33,92]) for(const y of [16,108]) {
    rect(x,y,3,3,0); rect(x,y,2,2,c(1,10));
  }
  for(const y of [32,94]) {
    rect(26,y,76,2,c(1,3)); rect(26,y+2,76,1,c(1,11));
  }
  if (type==='PANEL' || type==='BAY') {
    for(let j=0;j<4;j++) {
      bevel(35,42+j*12,58,9,2,c(1,3));
      rect(38,42+j*12,52,2,c(12,14)); rect(40,45+j*12,48,1,c(3,7));
    }
    for(let i=0;i<5;i++) rect(48+7*i,20,5,3,c(i<3?4:11,15));
    if(type==='BAY'){
      rect(31,35,66,59,c(1,2)); text('NR',35,41,c(4,15),5); text('DOCK',41,77,14,2);
    }
  } else if (type==='ICE' || type==='VIOLET') {
    for(const x of [32,73]){
      bevel(x,14,23,100,6,c(1,2));
      bevel(x+2,16,19,96,6,c(accent,6));
      bevel(x+5,18,13,92,5,c(accent,11));
      bevel(x+8,20,7,88,3,c(accent,15));
      rect(x+10,23,2,82,15);
      for(const y of [34,91]) rect(x+1,y,21,3,c(1,4));
    }
    for(let y=20;y<111;y+=8) line(59,y,68,y-4,c(1,3));
  } else if(type==='GATE'){
    for(let x=4;x<128;x+=18) {
      rect(x,0,14,128,c(11,7)); rect(x+1,0,2,128,c(11,11));
    }
    for(let y=0;y<128;y+=24) rect(0,y,128,3,c(1,2));
    for(const x of [6,115]) rect(x,0,7,128,c(4,15));
    bevel(15,28,98,68,9,c(11,15)); bevel(18,31,92,62,7,c(1,2));
    text('BLUE',29,40,c(4,15),3);
    text('GATE',29,64,15,3);
  } else if(type==='UPLINK'){
    bevel(17,21,94,88,9,c(5,15)); bevel(20,24,88,82,7,c(1,2));
    text('EXIT',29,30,c(5,15),3);
    oval(64,78,20,20,c(5,11)); oval(64,78,16,16,c(5,15));
    oval(64,78,13,13,c(1,2)); text('F',59,71,15,2);
  } else if(type==='EDGE'){
    for(let y=0;y<128;y+=16){
      rect(0,y,128,16,1);rect(0,y+1,128,3,c(4,15));
      for(let x=0;x<128;x+=16) for(let i=0;i<6;i++) line(x+i,y+14,x+8+i,y+6,c(3,11));
    }
  }
  for(let i=0;i<8;i++) rect(37+i*7,115,5,2,c(accent,14));
  return img;
}

function flat(name) {
  const img=pixels(64,64,2), {put,line,rect}=img, r=random(352);
  for(let y=0;y<64;y++) for(let x=0;x<64;x++){
    const edge=Math.min(x,y,63-x,63-y);
    let value=edge<1?1:edge<2?11:edge<4?5:7+r()*2+Math.sin(y/19);
    if(name==='GRATE' && (x+y)%5<2 && edge>5) value-=4;
    put(x,y,c(name==='HALL'?2:12,value));
  }
  for(let x of [4,55]) for(let y of [4,55]) {
    rect(x,y,5,5,c(12,3)); rect(x+1,y+1,3,2,c(1,10));
  }
  if(name==='ROOF') {
    rect(12,8,40,48,c(12,3));
    for(let x of [16,42]) rect(x,12,6,40,c(4,15));
  } else {
    for(let x of [4,58]) rect(x,19,2,26,c(name==='HALL'?6:4,13));
    for(let y of [8,55]) line(18,y,45,y,c(12,5));
    if(name==='RUNNER') for (let k=0;k<3;k++) {
      line(9+15*k,12,21+15*k,32,c(4,15));
      line(9+15*k,52,21+15*k,32,c(4,15));
    }
  }
  return Buffer.from(img.data);
}

export function environment(lump) {
  const textures=['BLANK','SKY1','PANEL','ICE','VIOLET','UPLINK','GATE','BAY','EDGE'];
  let offset=4+4*textures.length;
  const offsets=[], entries=[], names=[];
  textures.forEach((type,i)=>{
    const img=type==='SKY1'?skyline():type==='BLANK'?pixels(8,8,0):panel(type);
    const name='NR'+i;
    names.push(name8(name)); lump(name,patch(img));
    const data=Buffer.concat([name8(type),int(0),shorts(img.w,img.h),int(0),shorts(1,0,0,i,1,0)]);
    entries.push(data); offsets.push(int(offset)); offset+=data.length;
  });
  lump('PNAMES',Buffer.concat([int(names.length),...names]));
  lump('TEXTURE1',Buffer.concat([int(entries.length),...offsets,...entries]));
  lump('F_START');
  for(const name of ['F_SKY1','ROOF','HALL','PLATES','GRATE','RUNNER']) lump(name,flat(name));
  lump('F_END');
}

function burst(diameter,ink,frame) {
  const img=pixels(diameter,diameter), {line,oval}=img;
  const r=random(236+frame), m=diameter>>1;
  for(let i=0;i<17;i++){
    const a=2*Math.PI*r(), radius=(0.45+r()*0.5)*m;
    const dx=Math.cos(a)*radius,dy=Math.sin(a)*radius;
    const f=Math.min(0.9,frame*0.25);
    line(m+f*dx,m+f*dy,m+dx,m+dy,c(ink,10+5*r()));
  }
  if(frame<3) {
    const radius=Math.max(1,Math.floor(m*(0.6-0.18*frame)));
    oval(m,m,radius,radius,c(ink,15));oval(m,m,radius>>1||1,radius>>1||1,15);
  }
  return img;
}

function sentinel(frame) {
  if(frame>=8) return burst(58,frame%2?8:6,Math.min(frame-8,4));
  const img=pixels(58,60), {oval,line,bevel,rect}=img;
  const y=25+Math.round(2*Math.sin(frame*1.6));
  const glow=frame===7?4:frame>=4?8:6;
  oval(29,57,14,2,c(2,2));
  for(let i=0;i<3;i++) {
    rect(26+i*3,y+10,1,13-i*3,c(glow,12));
    rect(26+i*3,y+13,1,4,15);
  }
  for(const s of [-1,1]){
    for(let i=0;i<7;i++){
      line(29+s*(14+i),y+9,29+s*(21+i),y-16,c(1,i===0?15:i<4?9:5));
      line(29+s*(13+i),y+5,29+s*(18+i),y+14,c(2,i<4?8:4));
    }
    line(29+s*18,y+4,29+s*24,y-15,c(glow,15));
    rect(28+s*24,y-17,3,3,15);
  }
  bevel(11,y-13,37,27,9,c(2,2));bevel(12,y-12,35,23,9,c(1,11));
  bevel(15,y-11,29,21,6,c(12,7));bevel(15,y-12,29,7,3,c(1,14));
  bevel(17,y-13,25,4,2,c(0,14));rect(26,y-11,7,2,c(glow,15));
  bevel(11,y-7,37,15,6,c(2,1));bevel(14,y-5,31,10,4,c(glow,7));
  bevel(16,y-3,27,6,2,c(glow,14));oval(29,y,6,6,c(glow,15));
  oval(29,y,4,4,c(6,5));oval(29,y,2,2,15);
  line(20,y+9,38,y+9,c(1,12));rect(25,y+11,9,1,c(glow,15));
  return img;
}

function pulse(frame) {
  // A pair of floating conductors surround a levitating energy core.
  const img=pixels(112,82), {oval,rect,line,bevel}=img;
  const y=frame===1?10:frame===2?17:14;
  for(const sign of [-1,1]){
    for(let n=0;n<16;n++){
      const ink=c(12,[4,13,14,10,9,8,7,6,3,15,9,8,7,5,4,3][n]);
      line(56+sign*(34+n),81,56+sign*(17+n),y+10,ink);
      line(56+sign*(17+n),y+10,56+sign*(18+n),y,ink);
    }
    for(let j=0;j<3;j++)
      line(56+sign*(23+j),y+18,56+sign*(38+j),74,c(4,15));
    line(56+sign*24,y+18,56+sign*39,74,15);
    line(56+sign*17,y+2,56+sign*31,y+2,c(4,15));
  }
  bevel(26,46,61,41,12,c(1,4));bevel(28,47,57,39,11,c(1,12));bevel(31,49,51,35,10,c(12,6));
  bevel(35,52,43,32,8,c(1,2)); rect(53,34,7,13,c(4,12));rect(55,34,3,13,15);
  for(let i=0;i<5;i++) rect(43,58+i*4,27,2,c(i<3?4:11,15));
  const m=y+13;
  for(let i=14;i>0;i--) oval(56,m,i,i,c(4,6+(14-i)));
  oval(56,m,6,6,15); line(38,m,74,m,c(4,15)); line(56,m-17,56,m+17,15);
  return img;
}

function supply(name,frame) {
  const img=pixels(40,40), {bevel,rect,line,text}=img;
  const blue=name==='BKEY', power=name==='CLIP';
  const ramp=blue?11:power?9:5, y=blue?6+frame*2:16;
  bevel(1,y,38,23,5,c(ramp,15)); bevel(3,y+2,34,19,4,c(1,2));
  if(blue) {
    rect(4,y+4,32,4,c(11,14));text('PASS',9,y+11,15);
    for(let i=0;i<3;i++) line(14+i*6,y+26,16+i*6,y+28,c(4,15));
  } else if(power){
    for(let i=0;i<4;i++) rect(8+i*7,y+6,4,11,c(9,15));
  } else {
    rect(17,y+4,6,15,c(5,15)); rect(12,y+9,16,5,c(5,15));
  }
  return img;
}

export function actors(lump) {
  lump('S_START');
  function frames(prefix,count,draw,overlay=false) {
    for(let i=0;i<count;i++){
      const img=draw(i);
      lump(prefix+String.fromCharCode(65+i)+'0',patch(img,(img.w>>1)-(overlay?160:0),
        overlay?img.h-168:img.h));
    }
  }
  frames('TROO',21,sentinel);
  frames('PLAY',23,()=>pixels(1,1));
  frames('PISG',3,pulse,true); frames('PUNG',4,pulse,true);
  frames('PISF',1,()=>patchFlash(),true);
  frames('BAL1',5,i=>burst(26,8,i<2?0:i-1));
  frames('BLUD',3,i=>burst(20,4,i));
  frames('PUFF',4,i=>burst(18,9,i));
  for(const name of ['BKEY','STIM','CLIP']) frames(name,name==='BKEY'?2:1,i=>supply(name,i));
  lump('S_END');
}
function patchFlash(){
  const img=pixels(92,100), glow=burst(86,4,0);
  glow.data.forEach((v,i)=>{ if(v>=0) img.put(i%86+3,Math.floor(i/86),v); });
  return img;
}

export function interfaceArt(lump) {
  for(let i=33;i<=95;i++){
    const glyph=pixels(6,9);
    glyph.text(String.fromCharCode(i),1,2,0);
    glyph.text(String.fromCharCode(i),0,1,c(4,15));
    lump('STCFN'+String(i).padStart(3,'0'),patch(glyph));
  }
  // The host draws the HUD around the complete 320×200 view.
  const blank=patch(pixels(1,1));
  const names=['STTPRCNT','STARMS','STFB0','STBAR','STTMINUS','STFGOD0','STFDEAD0','M_PAUSE'];
  for(let i=0;i<10;i++){
    names.push('AMMNUM'+i);
    names.push('STTNUM'+i,'STYSNUM'+i);
    if(i<6) names.push('STKEYS'+i,'STGNUM'+(i+2));
    if(i<5) {
      names.push('STFTR'+i+'0','STFTL'+i+'0','STFOUCH'+i,'STFEVL'+i,'STFKILL'+i);
      for(let j=0;j<3;j++) names.push('STFST'+i+j);
    }
  }
  for(const name of names) lump(name,blank);
}
