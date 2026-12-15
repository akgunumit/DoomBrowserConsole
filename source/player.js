// Public browser entry point. SPDX-License-Identifier: GPL-2.0-or-later
const keyboard=makeKeyboard();
let displayMode='ascii';

function createPlayer() {
  const prior=document.activeElement;
  const host=document.createElement('div');
  host.setAttribute('data-doom-console','');
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=panel;
  document.body.appendChild(host);
  const dialog=root.querySelector('dialog');
  const get=id=>root.getElementById(id);
  const controller=new AbortController();
  const listen=(target,type,fn,capture=false)=>target.addEventListener(type,fn,{signal:controller.signal,capture});
  const sound=makeSound(), display=makeDisplay(), keys=new Map();
  let worker, url, watchdog, current, localGame, request, frame, phase='loading', deck=1, closed=false;
  const controls=[...root.querySelectorAll('kbd[data-key]')];
  const layoutButtons=[...root.querySelectorAll('[data-layout]')];
  const displayButtons=[...root.querySelectorAll('[data-display]')];
  function showDisplay() {
    for(const button of displayButtons)
      button.setAttribute('aria-pressed',String(button.dataset.display===displayMode));
    paint();
  }
  function showLayout() {
    for(const button of layoutButtons)
      button.setAttribute('aria-pressed',String(button.dataset.layout===keyboard.layout));
    for(const key of controls)if(key.dataset.label)key.textContent=keyboard.labels[key.dataset.label];
    paint();
  }
  function changeLayout(layout) {
    if(!keyboard.select(layout))return;
    release();
    showLayout();
  }
  function send(message) { worker?.postMessage(message); }
  function release() {
    for(const code of new Set(keys.values()))send({type:'key',code,down:false});
    keys.clear();
    controls.forEach(k=>k.classList.remove('down'));
  }
  function disconnect() {
    clearTimeout(watchdog);
    worker?.terminate();worker=null;
    if(url)URL.revokeObjectURL(url);
    url=null;
  }
  function focus() {
    root.activeElement?.blur();
    dialog.focus({preventScroll:true});
  }
  function stop() {
    if(closed)return;
    closed=true;request?.abort();
    controller.abort();disconnect();
    localGame=null;current=null;frame=null;
    sound.dispose();
    if(dialog.open)dialog.close();
    host.remove();
    active=null;
    if(prior?.isConnected)prior.focus?.({preventScroll:true});
    window.dispatchEvent(new Event('doomstop'));
  }
  function paint() {
    if(!frame || closed || phase==='failed')return;
    const demo=current.demo;
    const grid=decks[deck-1]?.grid;
    const inLevel=frame.fields[12], live=frame.fields[0]>0;
    const doomHint=!inLevel?['Press Space to continue.','SPACE / CONTINUE']:
       !live?['Press F to return to the start of this level.','F / TRY AGAIN']:
       ['Keep this page focused. Watch the Console to play.','M MAP   P PAUSE   ESC QUIT'];
    const {forward}=keyboard.labels;
    const [objective,hint]={
      ready:[`Click the page or press ${forward} to start. Watch the Console.`,`FOCUS THE PAGE  /  ${forward} TO BEGIN`],
      paused:['Return to this page and press P or click Resume.','PAUSED  /  P TO RESUME'],
      lost:['Signal lost. Restart this deck to try again.','R / RETRY'],
      won:['Deck complete. Press Enter to reach the next deck.','ENTER / NEXT DECK'],
      finished:['Relay online. You cleared all three decks.','ENTER / PLAY AGAIN']
    }[phase] || (demo?guidance(grid,frame.fields):doomHint);
    get('objective').textContent=objective;
    if(demo)drawMap(get('map'),grid,frame.fields);
    else {
      const code=mapCode(current,frame.fields);
      if(get('level').textContent!==code){
        get('level').textContent=code;
        drawMission(get('mission'),current,frame.fields);
        get('stage').hidden=!get('mission').hidden;
      }
      drawRadar(get('map'),frame);
    }
    display(frame,current,phase,deck,hint,keyboard,displayMode);
  }
  function setPhase(next) {
    if(closed)return;
    phase=next;dialog.dataset.phase=phase;
    const playing=phase==='playing';
    if(!playing)release();
    sound.play(playing);
    const [caption,button]={
      loading:['Loading','Loading…'],ready:['Ready','Start game'],playing:['Live','Pause  ·  P'],
      paused:['Paused','Resume  ·  P'],lost:['Offline','Try again'],won:['Linked','Next deck  →'],
      finished:['Complete','Play again'],choose:['Local file','Choose IWAD'],
      failed:['Stopped',defaultIWAD?'Retry Doom':'Choose IWAD']
    }[phase];
    get('play').disabled=phase==='loading';
    get('play').textContent=button;
    get('status').textContent=caption;
    get('restart').disabled=!current || phase==='loading' || phase==='failed';
    paint();
  }
  function error(message) {
    get('error').hidden=false;
    get('error').textContent=message;
  }
  function pause() {
    if(phase!=='playing')return;
    setPhase('paused');send({type:'running',value:false});
  }
  function run() {
    focus();
    if(current)cancelLoad();
    if(phase==='choose' || (phase==='failed' && !defaultIWAD))return pick();
    if(phase==='failed')return load(undefined,true);
    if(phase==='lost')return boot(true);
    if(phase==='won' || phase==='finished'){
      deck=phase==='won'?deck+1:1;
      return boot(true);
    }
    if(phase==='playing')return pause();
    if(phase==='ready'||phase==='paused'){
      setPhase('playing');send({type:'running',value:true});
    }
  }
  function boot(autoplay=false,restart=false) {
    cancelLoad();
    const map=restart && !current.demo?frame?.fields[9]||1:deck;
    const episode=restart && !current.demo?frame?.fields[11]||1:1;
    disconnect();
    frame=null;get('error').hidden=true;
    setPhase('loading');focus();
    const {demo,episodic}=current;
    sound.game(current);
    dialog.dataset.game=demo?'relay':'doom';
    get('doom').setAttribute('aria-pressed',String(!demo));
    get('relay').setAttribute('aria-pressed',String(demo));
    get('load').hidden=false;
    get('load').textContent=localGame?'Change IWAD':'Load IWAD';
    drawTitle(get('title'),current);
    get('level').textContent=demo?'Deck 0'+deck:'';
    get('mission').hidden=true;
    get('stage').hidden=false;
    get('stage').textContent=demo?decks[deck-1].title.toLowerCase().replace(/\b\w/g,x=>x.toUpperCase()):episodic?'Doom':'Doom II';
    get('radar').hidden=false;
    get('pass-legend').hidden=!demo;
    get('map-legend').hidden=demo;
    get('action').textContent=demo?'Pulse':'Action';
    get('objective').textContent='Starting the engine…';
    function failed() {
      disconnect();
      frame=null;
      setPhase('failed');
      get('objective').textContent='Unable to start.';
      error(demo?'Allow WebAssembly and blob workers, then try again in desktop Chrome.':
        'This IWAD could not run. Try a complete, compatible base game.');
    }
    try{
      url=URL.createObjectURL(new Blob([engineSource],{type:'text/javascript'}));
      const session=new Worker(url,{name:'DoomBrowserConsole'});
      worker=session;
      watchdog=setTimeout(failed,12000);
      session.onerror=event=>{
        event.preventDefault();
        if(session===worker)failed();
      };
      session.onmessage=({data})=>{
        if(closed || session!==worker)return;
        if(data.type==='failure')return failed();
        if(data.type!=='frame')return;
        clearTimeout(watchdog);
        if(url){URL.revokeObjectURL(url);url=null;}
        frame=data;
        const [health,,,,cleared]=frame.fields;
        sound.frame(frame);
        if(phase==='loading'){
          setPhase('ready');
          if(autoplay===true && document.hasFocus())run();
        }
        else if(demo && cleared)setPhase(deck===decks.length?'finished':'won');
        else if(demo && health<=0)setPhase('lost');
        else paint();
        send({type:'shown'});
      };
      const bytes=current.bytes.slice();
      worker.postMessage({type:'load',demo,episodic,bytes,deck:map,episode},[bytes.buffer]);
    } catch { failed(); }
  }
  function choose() {
    if(current)return;
    dialog.dataset.game='doom';
    get('level').textContent='Doom';
    get('stage').textContent='Choose your IWAD';
    get('load').hidden=true;
    get('action').textContent='Action';
    get('objective').textContent='Open DOOM.WAD or DOOM2.WAD from your computer. Your file stays in this tab. You can also play Neon Relay without a file.';
    setPhase('choose');
  }
  function cancelLoad() {
    request?.abort();
    request=null;
    get('doom').removeAttribute('aria-busy');
  }
  function stay() {
    const switching=Boolean(request);
    cancelLoad();
    get('error').hidden=true;
    if(switching && phase==='paused')return run();
    focus();
  }
  async function load(input,autoplay=false) {
    cancelLoad();
    pause();
    if(input===undefined && !defaultIWAD)return choose();
    const op=new AbortController();
    request=op;
    if(input===undefined)get('doom').setAttribute('aria-busy','true');
    if(!current){
      get('error').hidden=true;
      get('level').textContent=input===null?'Neon Relay':'Doom';
      get('stage').textContent='Loading game…';
      get('objective').textContent='Open the Console and keep this page focused.';
      setPhase('loading');
    }
    try {
      const game=await readGame(input,op.signal);
      if(closed || op.signal.aborted)return;
      request=null;
      if(!game.demo)localGame=game;
      current=game;deck=1;boot(autoplay);
    } catch(e) {
      if(closed || op.signal.aborted)return;
      cancelLoad();
      if(!current){
        choose();
        get('load').hidden=!defaultIWAD;
        if(defaultIWAD)setPhase('failed');
      }
      error(e.message);
    }
  }
  function pick() {
    cancelLoad();
    choose();
    pause();
    get('file').value='';
    get('file').click();
  }
  function input(event) {
    if(closed || (event.type==='keydown' && (event.metaKey || event.ctrlKey || event.altKey)))return;
    const down=event.type==='keydown', name=keyName(event), id=event.code || name;
    if(down && !event.repeat && keyboard.detect(event.code,name))showLayout();
    // Keyup may report a different character after Shift or an OS layout change.
    const code=keys.get(id) ?? gameKey(name,keyboard.labels);
    if(!code && !['Escape','KeyP','KeyR'].includes(name))return;
    if(down && !keys.has(id) && ['Enter','Space'].includes(name) && root.activeElement?.matches('button'))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!down){
      if(!keys.delete(id) || [...keys.values()].includes(code))return;
      send({type:'key',code,down:false});
      for(const k of controls)if(+k.dataset.key===code)k.classList.remove('down');
      return;
    }
    if(event.repeat || keys.has(id))return;
    if(name==='Escape')return stop();
    if(name==='KeyR' && !get('restart').disabled)return boot(true,true);
    if(name==='KeyP' || name==='Enter' && phase!=='playing')return run();
    if(!code || (current?.demo && code>=49 && code<=55))return;
    if(phase==='ready')run();
    if(phase!=='playing')return;
    if(![...keys.values()].includes(code))send({type:'key',code,down:true});
    keys.set(id,code);
    for(const k of controls)if(+k.dataset.key===code)k.classList.add('down');
  }
  for(const button of layoutButtons)listen(button,'click',()=>{
    changeLayout(button.dataset.layout);
    focus();
  });
  for(const button of displayButtons)listen(button,'click',()=>{
    doom.display=button.dataset.display;
    focus();
  });
  listen(get('play'),'click',run);
  listen(get('restart'),'click',()=>boot(true,true));
  listen(get('load'),'click',pick);
  listen(get('doom'),'click',()=>{
    if(get('doom').hasAttribute('aria-busy'))return;
    if(!localGame)return defaultIWAD?load(undefined,true):pick();
    if(current===localGame && phase!=='failed')return stay();
    current=localGame;deck=1;boot(true);
  });
  listen(get('relay'),'click',()=>{
    if(current?.demo && phase!=='failed')return stay();
    load(null,true);
  });
  listen(get('file'),'change',e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(file)load(file,true);
  });
  listen(get('file'),'cancel',focus);
  listen(get('sound'),'click',()=>{
    try {
      const enabled=sound.toggle();
      get('sound').textContent=enabled?'Sound on':'Sound off';
      get('sound').setAttribute('aria-pressed',String(enabled));
    } catch {error('Audio is unavailable in this browser. You can still play silently.');}
    focus();
  });
  listen(get('close'),'click',stop);
  listen(dialog,'cancel',stop);
  listen(dialog,'close',stop);
  listen(dialog,'click',event=>{
    if(event.target.closest('button,input'))return;
    focus();
    if(phase==='ready'||phase==='paused')run();
  });
  listen(window,'blur',pause);
  listen(window,'resize',paint);
  listen(window,'pagehide',stop);
  listen(document,'visibilitychange',()=>{if(document.hidden)pause();});
  listen(window,'keydown',input,true);
  listen(window,'keyup',input,true);
  dialog.showModal();
  get('guide').textContent='Console  '+(/Mac/.test(navigator.platform)?'⌘ Option J':'Ctrl Shift J')+'  ·  Click this page for controls.';
  dialog.dataset.game='doom';
  showDisplay();
  showLayout();
  drawTitle(get('title'));
  setPhase('loading');focus();
  return {load,stop,pick,focus,pause,changeLayout,showDisplay};
}
let active=null;
function openPlayer() {
  if(!active){
    active=createPlayer();
    window.dispatchEvent(new Event('doomstart'));
  }
  return active;
}
function doom(wad,autoplay=false) {
  if(active && wad===undefined)return active.focus();
  openPlayer().load(wad,autoplay);
}
doom.play=wad=>doom(wad,true);
doom.relay=()=>doom(null,true);
doom.stop=()=>active?.stop();
doom.pause=()=>active?.pause();
doom.pick=()=>openPlayer().pick();
Object.defineProperty(doom,'active',{get:()=>!!active});
Object.defineProperty(doom,'display',{
  get:()=>displayMode,
  set:mode=>{
    if((mode!=='ascii' && mode!=='image') || mode===displayMode)return;
    displayMode=mode;
    active?.showDisplay();
  }
});
Object.defineProperty(doom,'layout',{
  get:()=>keyboard.layout,
  set:layout=>active?active.changeLayout(layout):keyboard.select(layout)
});
window.doom=doom;
