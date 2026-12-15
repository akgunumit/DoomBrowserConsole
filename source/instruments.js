// Native IWAD artwork, Neon Relay pixel lettering and live maps. GPL-2.0-or-later
function drawTitle(canvas,game) {
  const demo=game?.demo;
  const logo=readPatch(game,'M_DOOM');
  canvas.setAttribute('aria-label',demo?'Neon Relay':'Doom');
  canvas.width=logo?Math.max(230,logo.width+10):320;
  canvas.height=logo?logo.height+8:76;
  const ctx=canvas.getContext('2d');
  if(logo){
    ctx.putImageData(logo,Math.floor((canvas.width-logo.width)/2),4);
    return;
  }
  const title=demo?'NEON RELAY':'DOOM IWAD';
  let seed=31;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let n=0;n<115;n++){
    const x=Math.floor(rand()*320), y=Math.floor(rand()*76);
    ctx.fillStyle=(demo?['#7b66c8','#f6e8ff','#483a7e','#47468a']:['#bc6246','#ffce97','#793a33','#ad4531'])[n%4];
    if(n%7===1){
      ctx.fillRect(x-1,y,3,1);
      ctx.fillRect(x,y-1,1,3);
    }else ctx.fillRect(x,y,1,1);
  }
  for(let j=0;j<6;j++){
    ctx.fillStyle=demo?['#413073','#4a408c','#7457a0','#9c6eb5','#50417d','#38325e'][j]:'#763938';
    ctx.fillRect(23+j*9,58+j*2,274-j*18,1);
  }
  const glyph=(ch,x,y,shade)=>{
    const bits=alphabet[ch];
    if(!bits)return;
    for(let i=0;i<7;i++){
      const row=parseInt(bits.slice(i*2,i*2+2),16);
      ctx.fillStyle=shade[i]||shade[0];
      for(let j=0;j<5;j++)if(row&(16>>j))ctx.fillRect(x+5*j+(6-i),y+i*5,5,5);
    }
  };
  [...title].forEach((ch,i)=>{
    const x=(demo?14:29)+30*i-(i>=5?9:0), y=15;
    const cyan=i<title.indexOf(' ');
    for(let d=5;d>0;d--)glyph(ch,x+d,y+d,[!demo?'#762936':cyan?'#24648c':'#753e87']);
    glyph(ch,x,y,!demo?['#fff5cd','#ffefb0','#ffda80','#ffb96a','#ff965c','#ff7750','#ed5956']:
      cyan?['#ecffff','#c0ffff','#90fff5','#61f5f2','#45daeb','#41c6ee','#45a7ff']:
      ['#fdf2ff','#f4ddff','#e1baff','#d4a0ff','#cd8ff7','#ee8ada','#ff84bb']);
    glyph(ch,x,y-1,[cyan?'#daffff':'#fff3ff',...Array(6).fill('transparent')]);
  });
}

function drawMission(canvas,game,fields){
  const name=game.episodic?'WILV'+(fields[11]-1)+(fields[9]-1):'CWILV'+String(fields[9]-1).padStart(2,'0');
  const image=readPatch(game,name);
  canvas.hidden=!image;
  if(!image)return;
  canvas.width=image.width;
  canvas.height=image.height;
  canvas.getContext('2d').putImageData(image,0,0);
}

function drawRadar(canvas,{radar,fields}) {
  const ctx=canvas.getContext('2d');
  const {width:w,height:h}=canvas;
  const [,,,,,px,py,angle]=fields;
  const scale=.22;
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.translate(w/2,h/2);
  ctx.fillStyle='#653234';
  for(let x=-7;x<=7;x++)for(let y=-4;y<=4;y++){
    ctx.fillRect(Math.round((x*128-px%128)*scale),Math.round((y*128+py%128)*scale),1.5,1.5);
  }
  for(let i=0;i<radar.length;i+=5){
    const type=radar[i+4];
    ctx.strokeStyle=['#ff9367','#ffdb87','#895052'][type];
    ctx.lineWidth=[1.6,2.4,1][type];
    ctx.beginPath();
    ctx.moveTo((radar[i]-px)*scale,(py-radar[i+1])*scale);
    ctx.lineTo((radar[i+2]-px)*scale,(py-radar[i+3])*scale);
    ctx.stroke();
  }
  ctx.rotate(-angle*Math.PI/32768);
  const glow=ctx.createRadialGradient(0,0,0,0,0,84);
  glow.addColorStop(0,'#ffb35ca8');glow.addColorStop(1,'#ff643000');
  ctx.fillStyle=glow;
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,84,-Math.PI/4,Math.PI/4);ctx.closePath();ctx.fill();
  ctx.fillStyle='#ffebb9';ctx.strokeStyle='#5e231a';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-6,-7);ctx.lineTo(-3,0);ctx.lineTo(-6,7);ctx.closePath();
  ctx.stroke();ctx.fill();ctx.restore();
}

function drawMap(canvas,grid,state) {
  const ctx=canvas.getContext('2d');
  const w=canvas.width, h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const unit=Math.floor(Math.min((w-18)/grid[0].length,(h-12)/grid.length));
  const ox=Math.round((w-unit*grid[0].length)/2);
  const oy=Math.round((h-unit*grid.length)/2);
  const [, ,key, , , px,py,angle]=state;
  const walk=ch=>ch && !'#CPNX'.includes(ch);
  ctx.fillStyle='#353456';
  for(let x=4;x<w;x+=10)for(let y=4;y<h;y+=10)ctx.fillRect(x,y,1,1);
  grid.forEach((row,j)=>[...row].forEach((ch,i)=>{
    const x=ox+i*unit, y=oy+j*unit;
    if(walk(ch)){
      ctx.fillStyle=ch==='='?'#3e2e60':'#282647';
      ctx.fillRect(x,y,unit,unit);
      ctx.fillStyle='#8c81ce';
      if(!walk(grid[j-1]?.[i]))ctx.fillRect(x,y,unit,2);
      if(!walk(grid[j+1]?.[i]))ctx.fillRect(x,y+unit-2,unit,2);
      if(!walk(row[i-1]))ctx.fillRect(x,y,2,unit);
      if(!walk(row[i+1]))ctx.fillRect(x+unit-2,y,2,unit);
    }
    const cx=x+unit/2, cy=y+unit/2;
    if(ch==='D'){
      ctx.fillStyle='#ff86bf';
      ctx.fillRect(cx-4,y,2,unit);ctx.fillRect(cx+2,y,2,unit);
    }
    if(ch==='b' && !key){
      ctx.save();ctx.translate(cx,cy);ctx.rotate(Math.PI/4);
      ctx.fillStyle='#508dff';ctx.fillRect(-6,-6,12,12);
      ctx.fillStyle='#c2edff';ctx.fillRect(-3,-3,6,6);
      ctx.restore();
    }
    if(ch==='X'){
      ctx.strokeStyle='#ffce79';ctx.lineWidth=2;ctx.strokeRect(cx-5,cy-5,10,10);
      ctx.fillStyle='#ffce79';ctx.fillRect(cx-1,cy-1,2,2);
    }
  }));
  ctx.save();
  ctx.translate(ox+px/128*unit,oy+(grid.length-py/128)*unit);
  ctx.rotate(-angle*Math.PI/32768);
  const beam=ctx.createRadialGradient(0,0,0,0,0,52);
  beam.addColorStop(0,'#52e9e9a1');beam.addColorStop(1,'#52e9e900');
  ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,52,-.65,.65);ctx.closePath();ctx.fill();
  ctx.fillStyle='#63ffee';ctx.strokeStyle='#063635';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-6,-7);ctx.lineTo(-3,0);ctx.lineTo(-6,7);ctx.closePath();
  ctx.stroke();ctx.fill();ctx.restore();
}

function guidance(grid,fields) {
  const [, ,pass, , ,px,py]=fields;
  const gateRow=grid.findIndex(s=>s.includes('D'));
  const gateX=grid[gateRow].indexOf('D')*128;
  if(!pass) return ['Find the blue pass. Use Space to disable sentinels.','COLLECT THE BLUE PASS'];
  if(px<gateX && Math.abs((grid.length-gateRow-.5)*128-py)<70 && gateX-px<65)
    return ['Press F to raise the gate, then move through.','F / OPEN BLUE GATE'];
  // The final deck wraps around above the exit chamber. Use the full
  // doorway position instead of treating everything east of it as the exit.
  const beyond=px>=gateX && (!grid[gateRow].includes('X') || py<(grid.length-gateRow+2)*128);
  if(!beyond) return ['Pass acquired. Approach the blue gate and press F.','OPEN THE BLUE GATE'];
  return ['Approach the green exit panel and press F.','F / ACTIVATE THE EXIT'];
}
