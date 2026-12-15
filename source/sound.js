// Native IWAD samples and score, plus Neon Relay's original synth.
// SPDX-License-Identifier: GPL-2.0-or-later
function makeSound() {
  let audio, master, beat=0, next=0, timer, enabled=false, playing=false;
  let lumps, song, music;
  const cache=new Map(), samples=new Set();
  function sample(name){
    let buffer=cache.get(name);
    if(!buffer){
      const bytes=lumps.get('DS'+name.toUpperCase());
      if(!bytes || bytes.length<41)return;
      const src=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      const rate=src.getUint16(2,true), count=src.getUint32(4,true);
      if(src.getUint16(0,true)!==3 || rate<8000 || rate>48000 ||
         count<=32 || count>rate*15 || count+8>bytes.length)return;
      buffer=audio.createBuffer(1,count-32,rate);
      const output=buffer.getChannelData(0);
      for(let i=0;i<output.length;i++)output[i]=(bytes[i+24]-128)/128;
      if(cache.size>=64)cache.delete(cache.keys().next().value);
      cache.set(name,buffer);
    }
    if(samples.size>=16)return;
    const node=audio.createBufferSource();
    node.buffer=buffer;
    node.connect(master);
    samples.add(node);
    node.onended=()=>samples.delete(node);
    node.start();
  }
  function tone(time,from,to,length,gain,wave='sine') {
    const osc=audio.createOscillator(), env=audio.createGain();
    osc.type=wave;
    osc.frequency.setValueAtTime(from,time);
    osc.frequency.exponentialRampToValueAtTime(to,time+length);
    env.gain.setValueAtTime(.0001,time);
    env.gain.exponentialRampToValueAtTime(gain,time+.006);
    env.gain.exponentialRampToValueAtTime(.0001,time+length);
    osc.connect(env);env.connect(master);
    osc.start(time);osc.stop(time+length+.01);
  }
  function percussion(time,length,amount,cutoff) {
    const buffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*length),audio.sampleRate);
    const out=buffer.getChannelData(0);
    let r=17;
    for(let i=0;i<out.length;i++){
      r=(Math.imul(r,1664525)+1013904223)>>>0;
      out[i]=(r/2147483648-1)*(1-i/out.length)**4;
    }
    const noise=audio.createBufferSource(), env=audio.createGain(), filter=audio.createBiquadFilter();
    noise.buffer=buffer; env.gain.value=amount;
    filter.type='highpass';filter.frequency.value=cutoff;
    noise.connect(filter);filter.connect(env);env.connect(master);noise.start(time);
  }
  const pitch=n=>440*2**((n-69)/12);
  function sequence() {
    while(next<audio.currentTime+.12) {
      const t=next, i=beat%16, bar=(beat>>4)%8;
      const root=[38,38,34,34,41,41,36,36][bar];
      const third=bar<2?3:4;
      if(i%4===0) tone(t,151,38,.26,.56);
      if(i%8===4) {
        percussion(t,.19,.3,1450);
        tone(t,225,122,.14,.12,'triangle');
      }
      if(i%2===0) percussion(t,i%4===2?.093:.042,i%4===2?.15:.07,6900);
      if([0,2,3,6,8,10,11,14].includes(i)) {
        const f=pitch(root+(i===3||i===11?12:0));
        tone(t,f,f,.24,.25,'triangle');tone(t,f*2,f*2,.21,.046,'sawtooth');
      }
      if(i%2===0){
        const note=root+24+[0,7,third,12,7,third,14,7][i/2];
        const f=pitch(note);
        tone(t,f,f,.35,.095,'triangle');
        tone(t+.1875,f,f,.32,.034,'triangle');
      }
      if(i===0 || i===8)for(const offset of [0,7,12+third]){
        const f=pitch(root+12+offset);
        tone(t,f*.998,f,1.35,.055,'triangle');
        tone(t,f*1.003,f,1.35,.038,'triangle');
      }
      next+=.125;beat++;
    }
  }
  function update() {
    if(!audio)return;
    clearInterval(timer);
    const active=playing && enabled;
    master.gain.setTargetAtTime(active?.29:0,audio.currentTime,.025);
    if(active) {
      audio.resume().catch(()=>{});
      if(lumps) {
        if(!music && song){
          const score=readScore(lumps.get('D_'+song.toUpperCase()));
          if(score)music=makeMusic(audio,master,score,percussion,tone);
        }
        music?.resume();music?.step();
        if(music)timer=setInterval(()=>music.step(),50);
      }else{
        next=audio.currentTime+.02;sequence();timer=setInterval(sequence,60);
      }
    }else{
      music?.pause();
      for(const sample of samples)sample.stop();
      samples.clear();
    }
  }
  return {
    game(game){
      clearInterval(timer);music?.dispose();music=null;song=null;
      lumps=game.lumps;
      cache.clear();beat=0;
    },
    toggle(){
      if(!audio){
        audio=new AudioContext();
        master=audio.createGain();master.gain.value=0;master.connect(audio.destination);
      }
      enabled=!enabled;
      update();return enabled;
    },
    play(value){if(value!==playing){playing=value;update();}},
    frame({fields,song:track,samples}){
      if(lumps){
        if(track!==song){
          song=track;music?.dispose();music=null;
          update();
        }
        if(enabled && playing)for(const name of samples)sample(name);
        return;
      }
      const bits=fields[8];
      if(!enabled || !audio || !playing || !bits)return;
      const t=audio.currentTime+.005;
      if(bits&1) tone(t,910,115,.19,.26,'triangle');
      if(bits&2) tone(t,310,625,.15,.13,'square');
      if(bits&4) percussion(t,.28,.31,850);
      if(bits&8) tone(t,70,440,.7,.21,'sawtooth');
      if(bits&16) [587,880,1174].forEach((f,i)=>tone(t+.08*i,f,f,.36,.19));
      if(bits&32) tone(t,147,55,.34,.3,'sawtooth');
      if(bits&64) {tone(t,460,49,.43,.24,'square');percussion(t,.43,.4,390);}
    },
    dispose(){clearInterval(timer);music?.dispose();cache.clear();audio?.close().catch(()=>{});}
  };
}
