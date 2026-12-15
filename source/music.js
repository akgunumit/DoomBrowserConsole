// Read notes and their timing directly from a Doom MUS lump. Instruments
// use the player's Web Audio synth, so the mix differs from a MIDI driver.
// SPDX-License-Identifier: GPL-2.0-or-later
function readScore(bytes) {
  if(!bytes || bytes.length<16 || bytes[0]!==77 || bytes[1]!==85 || bytes[2]!==83 || bytes[3]!==26)return;
  const src=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let i=src.getUint16(6,true), time=0;
  const end=i+src.getUint16(4,true);
  if(i<16 || end>bytes.length)return;
  const notes=[], channels=Array.from({length:16},()=>({
    patch:0,volume:100,velocity:100,active:new Map()
  }));
  function release(ch,key) {
    const note=ch.active.get(key);
    if(note)note.duration=Math.max(.035,time-note.time);
    ch.active.delete(key);
  }
  while(i<end) {
    const code=bytes[i++], channel=code&15, ch=channels[channel];
    switch((code>>4)&7) {
      case 0: release(ch,bytes[i++]&127);break;
      case 1: {
        const key=bytes[i++], n=key&127;
        if(key&128)ch.velocity=bytes[i++]&127;
        release(ch,n);
        const note={time,key:n,gain:ch.volume*ch.velocity/16129,drum:channel===15,
          patch:ch.patch,duration:.16};
        notes.push(note);ch.active.set(n,note);
        break;
      }
      case 2: i++;break;
      case 3: {
        const cmd=bytes[i++];
        if(cmd===10 || cmd===11)for(const k of ch.active.keys())release(ch,k);
        break;
      }
      case 4: {
        const cmd=bytes[i++], value=bytes[i++]&127;
        if(cmd===0)ch.patch=value;
        if(cmd===3)ch.volume=value;
        break;
      }
      case 6: return notes.length && time>.1?{notes,length:time}:null;
      default: return;
    }
    if(code&128) {
      let delay=0, b;
      do {
        if(i>=end || delay>0x1fffff)return;
        b=bytes[i++];
        delay=delay*128+(b&127);
      }while(b&128);
      time+=delay/140;
    }
  }
}

function makeMusic(audio,master,score,percussion,tone) {
  let index=0, origin=audio.currentTime+.03, paused=0;
  const filter=audio.createBiquadFilter();
  filter.type='lowpass';filter.frequency.value=2700;filter.Q.value=.5;
  filter.connect(master);
  function note(t,{key,patch,drum,gain,duration}) {
    if(gain===0)return;
    if(drum) {
      if(key===35 || key===36)tone(t,161,39,.235,.65*gain);
      else if(key===38 || key===40) {
        percussion(t,.22,.46*gain,920);
        tone(t,210,136,.16,.28*gain,'triangle');
      }else if(key===42 || key===44)percussion(t,.095,.15*gain,6000);
      else if([46,49,51,52,55,57,59].includes(key))percussion(t,.53,.2*gain,4700);
      else tone(t,224,78,.21,.23*gain,'triangle');
      return;
    }
    const frequency=440*2**((key-69)/12);
    const bass=patch>=32 && patch<40, guitar=patch>=24 && patch<32;
    const length=Math.max(.045,Math.min(5,duration));
    function layer(wave,mult,vol){
      const voice=audio.createOscillator(), envelope=audio.createGain();
      voice.type=wave;voice.frequency.value=frequency*mult;
      const peak=vol*gain;
      envelope.gain.setValueAtTime(.0001,t);
      envelope.gain.linearRampToValueAtTime(peak,t+.006);
      envelope.gain.exponentialRampToValueAtTime(Math.max(.0001,peak*.5),t+length);
      envelope.gain.exponentialRampToValueAtTime(.0001,t+length+(guitar?.075:.16));
      voice.connect(envelope);envelope.connect(filter);
      voice.start(t);voice.stop(t+length+.17);
    }
    if(bass){layer('triangle',1,.29);layer('sawtooth',2,.052);}
    else if(guitar){layer('sawtooth',.998,.118);layer('square',1.004,.044);layer('triangle',.5,.1);}
    else {layer('triangle',1,.15);layer('sine',2,.024);}
  }
  return {
    pause(){paused=audio.currentTime;},
    resume(){if(paused)origin+=audio.currentTime-paused;paused=0;},
    dispose(){filter.disconnect();},
    step(){
      // Bound the work per timer callback, even for an invalid score.
      if(audio.currentTime>origin+score.length+1){index=0;origin=audio.currentTime;}
      for(let limit=0;limit<64;limit++){
        const event=score.notes[index], time=origin+event.time;
        if(time>audio.currentTime+.12)break;
        if(time>audio.currentTime-.055)note(Math.max(time,audio.currentTime),event);
        if(++index===score.notes.length){index=0;origin+=score.length;}
      }
    }
  };
}
