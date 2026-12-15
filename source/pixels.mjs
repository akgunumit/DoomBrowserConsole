// Neon Relay · original indexed pixel art primitives. GPL-2.0-or-later
export const alphabet = {
  A:'0e11111f111111', B:'1e11111e11111e', C:'0f10101010100f', D:'1e11111111111e',
  E:'1f10101e10101f', F:'1f10101f101010', G:'0f10101711110f', H:'1111111f111111',
  I:'1f04040404041f', J:'0702020212120c', K:'11121418141211', L:'1010101010101f',
  M:'111b1515111111', N:'11191513111111', O:'0e11111111110e', P:'1e11111e101010',
  Q:'0e11111115120d', R:'1e11111e141211', S:'0f10100e01011e', T:'1f040404040404',
  U:'1111111111110e', V:'11111111110a04', W:'1111111515150a', X:'11110a040a1111',
  Y:'11110a04040404', Z:'1f01020408101f',
  0:'0e11131519110e',1:'040c040404040e',2:'1e01010e10101f',3:'1e01010e01011e',
  4:'02060a121f0202',5:'1f10101e01011e',6:'0e10101e11110e',7:'1f010204080808',
  8:'0e11110e11110e',9:'0e11110f01010e',
  '.':'00000000000606', ',':'00000000000604', '!':'04040404040004', '?':'0e110102040004',
  '+':'0004041f040400', '-':'0000001f000000', '/':'01010204081010', ':':'00040400040400',
  '%':'19190204081313', '>':'00100804081000', '<':'00010204020100', '=':'00001f001f0000',
  '*':'00150e1f0e1500', '_':'0000000000001f', '[':'0e08080808080e', ']':'0e02020202020e',
  '(':'02040808080402', ')':'08040202020408', "'":'04040000000000', '#':'000a1f0a1f0a00'
};

export const mix = (a,b,t) => a.map((v,i) => Math.round(v+(b[i]-v)*t));
export const color = (ramp,step) => (ramp << 4) + Math.max(0,Math.min(15,Math.round(step)));
const stops = [
  'ebf6ff','8facda','7f76d9','af86fc','47efff','62ffd4','f559c6','ff5273',
  'ff9354','ffda6c','caff75','64a0ff','46669f','415675','a064ec','e0c3ff'
];
export const palette = stops.flatMap(hex => {
  const peak = hex.match(/../g).map(pair=>parseInt(pair,16));
  return Array.from({length:16},(_,i) => mix([4,4,16], peak, (i/15)**1.37));
});

export function random(seed=0) {
  return () => (seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296;
}

export function pixels(w,h,background=-1) {
  const data = new Int16Array(w*h).fill(background);
  function put(x,y,ink) {
    x=Math.round(x); y=Math.round(y);
    if (x>=0 && x<w && y>=0 && y<h) data[y*w+x]=ink;
  }
  function rect(x,y,width,height,ink) {
    for(let i=0;i<height;i++) for(let j=0;j<width;j++) put(x+j,y+i,ink);
  }
  function line(x1,y1,x2,y2,ink) {
    const n=Math.max(Math.abs(x2-x1),Math.abs(y2-y1),1);
    for(let i=0;i<=n;i++) put(x1+(x2-x1)*i/n,y1+(y2-y1)*i/n,ink);
  }
  function oval(cx,cy,rx,ry,ink) {
    for(let y=-ry;y<=ry;y++) {
      const dx=Math.round(rx*Math.sqrt(1-y*y/(ry*ry)));
      rect(cx-dx,cy+y,dx*2+1,1,ink);
    }
  }
  function bevel(x,y,width,height,edge,ink) {
    for(let j=0;j<height;j++) {
      const inset=Math.max(0,edge-j,edge+j-height+1);
      rect(x+inset,y+j,width-inset*2,1,ink);
    }
  }
  function text(str,x,y,ink,scale=1) {
    for (const ch of str) {
      const glyph=alphabet[ch];
      if(glyph) for(let j=0;j<7;j++) {
        const bits=parseInt(glyph.slice(j*2,j*2+2),16);
        for(let i=0;i<5;i++) if(bits & (16>>i)) rect(x+i*scale,y+j*scale,scale,scale,ink);
      }
      x+=6*scale;
    }
  }
  return {w,h,data,put,rect,line,oval,bevel,text};
}

// Columns are made up of opaque runs. A negative color is transparent.
export function patch(img,left=0,top=0) {
  const {w,h,data}=img;
  const header=Buffer.alloc(8+4*w);
  [w,h,left,top].forEach((v,i)=>header.writeInt16LE(v,i*2));
  const body=[];
  for(let x=0;x<w;x++){
    header.writeUInt32LE(header.length+body.length,8+x*4);
    for(let y=0;y<h;){
      if(data[y*w+x]<0) { y++; continue; }
      const start=y, run=[];
      while(y<h && data[y*w+x]>=0) run.push(data[y++*w+x]);
      body.push(start,run.length,0,...run,0);
    }
    body.push(255);
  }
  return Buffer.concat([header,Buffer.from(body)]);
}
