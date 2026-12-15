// The only display surface for the first-person view is DevTools Console.
// SPDX-License-Identifier: GPL-2.0-or-later
const logFrame=document.currentScript?.writeFrame || console.log.bind(console);
const spacer='\n'.repeat(112);
function makeDisplay() {
  let image,previous;
  return (frame,game,phase,deck,hint,keyboard,mode)=>{
    if(mode==='image'){
      previous=null;
      image??=makeImageDisplay();
      return image(frame,game,phase,deck,hint,keyboard);
    }
    image=null;
    const side=outerWidth-innerWidth, below=outerHeight-innerHeight;
    const bottom=below>220 && side<200;
    const width=bottom?innerWidth:side>200?side:550;
    const height=bottom?below-90:innerHeight;
    const size=asciiSize(width,height,game.demo);
    const args=asciiFrame(frame,game,phase,deck,hint,keyboard,size);
    if(previous && args.length===previous.length && args.every((value,i)=>value===previous[i]))return;
    previous=args;
    logFrame(spacer+args[0],...args.slice(1));
  };
}
function makeImageDisplay() {
  const canvas=document.createElement('canvas');
  canvas.width=336;
  canvas.height=276;
  const ctx=canvas.getContext('2d',{alpha:false});
  const aqua='#69f8ed', lilac='#bba4ff', white='#f3f5ff', dim='#9899c4', pink='#ff84be', dark='#0a091a';
  function rect(x,y,w,h,ink) {
    ctx.fillStyle=ink;
    ctx.fillRect(x,y,w,h);
  }
  function text(str,x,y,ink=white,scale=1) {
    ctx.fillStyle=ink;
    for(const ch of str) {
      const glyph=alphabet[ch];
      if(glyph) for(let j=0;j<7;j++){
        const row=parseInt(glyph.slice(2*j,2*j+2),16);
        for(let i=0;i<5;i++) if(row & (16>>i)) ctx.fillRect(x+i*scale,y+j*scale,scale,scale);
      }
      x+=6*scale;
    }
  }
  function centre(str,y,ink=white,scale=1) {
    text(str,168-Math.floor((str.length*6-1)*scale/2),y,ink,scale);
  }
  let previous='', lastHeight=0, lastWidth=0;
  return ({fields,pixels},game,phase,deck,hint,keyboard)=>{
    const [health,charge,pass,kills,,,,,,,automap]=fields;
    const {demo,episodic}=game;
    const accent=demo?aqua:'#ffb877', secondary=demo?lilac:'#efab8e';
    rect(0,0,336,276,demo?dark:'#140f12');
    rect(0,0,336,2,demo?lilac:'#ae4333');
    rect(0,0,75,2,accent);
    rect(0,0,6,2,demo?pink:'#fff3ae');
    text(demo?'NEON RELAY':episodic?'DOOM':'DOOM II',9,9,demo?white:accent,2);
    const level=demo?'0'+deck+' / '+decks[deck-1].title:mapCode(game,fields);
    const label=keyboard.layout+'  /  '+level;
    text(label,327-label.length*6,13,secondary);
    rect(7,29,322,202,demo?'#544978':'#764335');
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),320,200),8,30);
    if(demo && !automap) {
      for(const d of [-1,1]) {
        rect(168+(d===1?4:-6),130,3,1,white);
        rect(168,130+(d===1?4:-6),1,3,white);
      }
    }
    const overlay={
      paused:['PAUSED','CLICK THE PAGE TO CONTINUE'],
      lost:['SIGNAL LOST','PRESS R TO RETRY'],
      won:['DECK CLEAR','PRESS ENTER TO CONTINUE'],
      finished:['RELAY ONLINE','ALL 3 DECKS COMPLETE'],
    }[phase];
    if(overlay) {
      rect(8,30,320,200,demo?'rgba(6,5,21,.68)':'rgba(19,9,10,.66)');
      centre(overlay[0],110,phase==='lost'?pink:accent,2);
      centre(overlay[1],138);
    }
    if(demo) {
      text('HP',9,240,pink); text(String(Math.max(0,health)).padStart(3,'0'),28,240);
      for(let i=0;i<10;i++) rect(54+i*5,240,4,7,health>i*10?pink:'#392342');
      text('PULSE',123,240,aqua); text(String(charge).padStart(2,'0'),159,240);
      text('BOTS',188,240,lilac); text(String(kills),218,240);
      text(pass?'PASS +':'NO PASS',282,240,pass?aqua:dim);
    } else {
      const {forward,turn,strafe}=keyboard.labels;
      centre(`${forward} S MOVE  ${turn} D TURN  ${strafe} E STRAFE  SPACE ACTION  F USE`,240,secondary);
    }
    rect(8,255,320,1,demo?'#302947':'#4a2d2b');
    centre(hint,262,phase==='playing'?accent:demo?dim:secondary);
    const src=canvas.toDataURL('image/webp',0.93);
    if(src===previous && innerHeight===lastHeight && innerWidth===lastWidth)return;
    previous=src;
    lastHeight=innerHeight;lastWidth=innerWidth;
    // In a bottom dock, CSS vh includes the inspected page. Subtract it
    // plus room for the toolbars and prompt. Leave no trailing spacer.
    const bottom=outerHeight-innerHeight>220 && outerWidth-innerWidth<200;
    const cap=bottom?'max(52px,calc(50vh - '+(innerHeight/2+57)+'px))':'32vh';
    const half='min(38.1%,246px,'+cap+')';
    // Scroll a complete message into place. Clearing the Console every
    // frame causes flicker and discards unrelated developer logs.
    logFrame(spacer+'%c ',
      'background:url("'+src+'") center / 100% 100% no-repeat;font-size:0;line-height:0;'+
        'padding:'+half+' calc('+half+' * 1.2173913);');
  };
}
