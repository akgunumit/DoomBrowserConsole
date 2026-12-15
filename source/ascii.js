// Real text in the DevTools Console. No raster image is sent in ASCII mode.
// SPDX-License-Identifier: GPL-2.0-or-later
const density='  ..:;-~=+*oxXO0#&@';
const inks=['e3d8d1','ffc178','ff5946','ffde74','80db8a','74f4ff','8b9bff','cb97ff','ff7cbd','c6b7ff'];
const shades=5;
const accent=shades*inks.length, bright=accent+1, muted=accent+2;
const palettes=[false,true].map(neon=>{
  const base=neon?[12,10,27]:[19,13,16];
  const colors=[];
  for(const hex of inks){
    const rgb=hex.match(/../g).map(s=>parseInt(s,16));
    const mix=t=>'#'+rgb.map((v,i)=>Math.round(base[i]+(v-base[i])*t).toString(16).padStart(2,'0')).join('');
    for(let i=0;i<shades;i++)colors.push('color:'+mix(.32+.17*i)+';background:'+mix(i*i*.017));
  }
  for(const ink of [neon?'#62f8ed':'#ffad78',neon?'#f6f1ff':'#fff0d6','#b0a7c7'])
    colors.push('color:'+ink+';background:rgb('+base+')');
  return colors;
});

function asciiSize(width,height,neon) {
  // Leave room for the toolbars, prompt and scrollbar. Console rows have
  // a minimum line height, even with a smaller font on a narrow dock.
  const room=Math.max(150,Math.min(1100,width-82));
  const aspect=neon ? .73 : .61;
  const rows=Math.max(6,Math.min(54,Math.floor((height-100)/14)-4,Math.round(room*aspect/14)));
  const span=Math.min(room,Math.max(324,rows*14/aspect));
  const font=Math.min(12,Math.floor(span/24),Math.max(9,Math.round(span/59)));
  const cols=Math.max(34,Math.floor(span/(font*.61))-2);
  return {cols,rows,font};
}

function asciiInk(r,g,b,neon) {
  const high=Math.max(r,g,b), low=Math.min(r,g,b);
  if(high-low<Math.max(9,high*.21))return neon?9:0;
  if(high===r){
    if(b>g*1.27)return 8;
    if(g<r*.42)return 2;
    return g>r*.8?3:1;
  }
  if(high===g)return b>g*.75?5:4;
  if(r>g*1.08)return 7;
  if(g>b*.78)return 5;
  return 6;
}

function asciiCells(pixels,cols,rows,neon,automap,inLevel) {
  // The native Doom status bar takes the last 32 lines. Reprint its
  // counters in text so the numbers stay readable after downsampling.
  const h=(!neon && inLevel?168:200)-(automap?10:0);
  const values=new Float32Array(cols*rows), colors=new Uint8Array(values.length);
  let total=0;
  for(let y=0;y<rows;y++){
    const top=Math.floor(y*h/rows), bottom=Math.floor((y+1)*h/rows);
    for(let x=0;x<cols;x++){
      const left=Math.floor(x*320/cols),right=Math.floor((x+1)*320/cols);
      const n=(bottom-top)*(right-left);
      let r=0,g=0,b=0,peak=0,brightest=0;
      for(let j=top;j<bottom;j++){
        for(let i=4*(320*j+left);i<4*(320*j+right);i+=4) {
          const red=pixels[i],green=pixels[i+1],blue=pixels[i+2];
          r+=red;g+=green;b+=blue;
          const light=red*.22+green*.47+blue*.14+Math.max(red,green,blue)*.17;
          if(light>peak){peak=light;brightest=i;}
        }
      }
      const at=y*cols+x;
      r/=n;g/=n;b/=n;
      const mean=r*.22+g*.47+b*.14+Math.max(r,g,b)*.17;
      values[at]=automap?peak:mean*.83+peak*.17;
      colors[at]=automap?asciiInk(pixels[brightest],pixels[brightest+1],pixels[brightest+2],neon):asciiInk(r,g,b,neon);
      total+=values[at];
    }
  }
  const glyphs=[];
  // Keep the original samples intact for all four neighboring cells.
  const levels=new Float32Array(values.length);
  const ceiling=Math.max(50,Math.min(140,total/values.length*1.14+20));
  for(let i=0;i<values.length;i++) {
    const light=values[i];
    if(automap){
      const vertical=values[i-cols]>6 || values[i+cols]>6;
      const horizontal=(i%cols && values[i-1]>6) || (i%cols!==cols-1 && values[i+1]>6);
      const line=vertical?(horizontal?'+':'|'):(horizontal?'-':'*');
      glyphs.push(light<=6?' ':line);
      colors[i]=light<=6?0:colors[i]*shades+shades-1;
      continue;
    }
    const neighbors=((i%cols?values[i-1]:light)+(i%cols===cols-1?light:values[i+1])+
       (values[i-cols]??light)+(values[i+cols]??light))/4;
    const sharpened=light+(light-neighbors)*.85;
    const level=Math.min(.999,Math.max(0,(sharpened-6)/ceiling));
    glyphs.push(density[Math.floor(level*density.length)]);
    levels[i]=level;
  }
  // Every color change adds a separate argument and span in DevTools.
  // Share one color across short runs, retaining detail in every glyph.
  if(!automap) {
    const step=Math.max(2,Math.ceil(values.length/820));
    for(let y=0;y<rows;y++){
      const end=(y+1)*cols;
      for(let i=y*cols;i<end;i+=step){
        const stop=Math.min(end,i+step);
        let sum=0,peak=i;
        for(let j=i;j<stop;j++){
          sum+=levels[j];
          if(levels[j]>levels[peak])peak=j;
        }
        const level=sum/(stop-i)*.78+levels[peak]*.22;
        const shade=Math.min(shades-1,Math.floor(level*shades));
        colors.fill(shade?colors[peak]*shades+shade:0,i,stop);
      }
    }
  }
  return {glyphs,colors};
}

function asciiFrame({fields,pixels},game,phase,deck,hint,keyboard,size) {
  const {cols,rows,font}=size;
  const [health,charge,pass,kills,,,,,,,automap,,inLevel]=fields;
  const {demo,episodic}=game;
  const {glyphs,colors}=asciiCells(pixels,cols,rows,demo,automap,inLevel);
  const mid=Math.floor(rows/2);
  const title=demo?'NEON RELAY':episodic?'DOOM':'DOOM II';
  const level=demo?'DECK 0'+deck:mapCode(game,fields);
  const caption={paused:'PAUSED   /   P TO RESUME',lost:'SIGNAL LOST   /   R TO RETRY',
    won:'DECK CLEARED',finished:'RELAY ONLINE'}[phase];
  if(caption){
    const len=Math.min(cols,caption.length+8);
    const start=mid*cols+Math.floor((cols-len)/2);
    const edge='+'+'-'.repeat(len-2)+'+';
    const label='|'+caption.padStart(Math.floor((len-2+caption.length)/2)).padEnd(len-2)+'|';
    for(const [offset,line] of [[-cols,edge],[0,label],[cols,edge]]){
      for(let j=0;j<len;j++){
        glyphs[start+offset+j]=line[j];
        colors[start+offset+j]=offset?accent:bright;
      }
    }
  }else if(demo && !automap){
    const i=mid*cols+Math.floor(cols/2);
    glyphs[i]='+';colors[i]=bright;
  }
  const styles=palettes[demo?1:0].map(color=>`font:700 ${font}px/14px monospace;white-space:pre;${color}`);
  const args=[];
  let text='', ink=-1;
  function add(str,tint) {
    if(tint!==ink){
      args.push(styles[tint]);
      text+='%c';ink=tint;
    }
    text+=str;
  }
  const bar=(a,b)=>a.length+b.length<cols?a.padEnd(cols-b.length)+b:a.padEnd(cols).slice(0,cols);
  const center=s=>s.padStart(Math.floor((cols+s.length)/2)).padEnd(cols);
  add(' '+bar(title+'  /  '+level,(cols>44?keyboard.layout+'  /  ':'')+'ASCII')+' \n',accent);
  for(let y=0;y<rows;y++){
    add('|',accent);
    for(let i=y*cols;i<(y+1)*cols;i++) {
      add(glyphs[i],colors[i]);
    }
    add('|\n',accent);
  }
  const ammo=(demo?'PULSE ':'BULLETS ')+charge;
  const full=Math.min(10,Math.max(0,Math.ceil(health/10)));
  const meter=cols>=54?' ['+'#'.repeat(full)+'-'.repeat(10-full)+']':'';
  const stat='HP '+Math.max(0,health)+meter+'   '+ammo;
  const summary=demo?'BOTS '+kills+'   '+(pass?'PASS +':'NO PASS'):'KILLS '+kills;
  add(' '+bar(stat,summary)+' \n',bright);
  const {forward,turn,strafe}=keyboard.labels;
  const move=`${forward}S MOVE  ${turn}D TURN  ${strafe}E STRAFE`;
  if(cols>=54)add(' '+center(move+'  SPACE ACTION  F USE')+' \n',muted);
  add(' '+center(hint.length<=cols?hint:phase==='ready'?forward+' TO BEGIN':move)+' ',accent);
  return [text,...args];
}
