// SPDX-License-Identifier: GPL-2.0-or-later
const layoutKey='doom-browser-console:keyboard';
const layouts={
  QWERTY:{forward:'W',turn:'A',strafe:'Q'},
  AZERTY:{forward:'Z',turn:'Q',strafe:'A'}
};
const commonKeys={
  ArrowUp:173,KeyS:175,ArrowDown:175,ArrowLeft:172,KeyD:174,ArrowRight:174,
  KeyE:161,KeyF:162,Space:163,ShiftLeft:182,ShiftRight:182,KeyM:9,
  Enter:13,Digit1:49,Digit2:50,Digit3:51,Digit4:52,Digit5:53,Digit6:54,Digit7:55
};

// Read letters as printed, including M on French and Belgian keyboards.
// Keep the physical number row usable without Shift for &, é, ", etc.
function keyName({key,code}) {
  if(/^[a-z]$/i.test(key))return 'Key'+key.toUpperCase();
  return code || key;
}
function gameKey(name,labels) {
  if(name==='Key'+labels.forward)return 173;
  if(name==='Key'+labels.turn)return 172;
  if(name==='Key'+labels.strafe)return 160;
  return commonKeys[name];
}

function makeKeyboard() {
  let selected;
  try {selected=localStorage.getItem(layoutKey);} catch {}
  let explicit=Object.hasOwn(layouts,selected);
  if(!explicit)selected='QWERTY';
  return {
    get layout(){return selected;},
    get labels(){return layouts[selected];},
    select(layout){
      if(!Object.hasOwn(layouts,layout))return false;
      explicit=true;
      try {localStorage.setItem(layoutKey,layout);} catch {}
      const changed=selected!==layout;
      selected=layout;
      return changed;
    },
    // Recognize a physical AZERTY keyboard on the first distinctive key.
    // A manual selection always wins, even on a different physical keyboard.
    detect(code,name){
      if(explicit || !['KeyW','KeyA','KeyQ','KeyZ'].includes(code))return false;
      const swapped={KeyW:'KeyZ',KeyA:'KeyQ',KeyQ:'KeyA',KeyZ:'KeyW'};
      const layout=name===swapped[code]?'AZERTY':name===code?'QWERTY':null;
      if(!layout || layout===selected)return false;
      selected=layout;
      return true;
    }
  };
}
