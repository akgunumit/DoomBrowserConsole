// Neon Relay · original three-deck IWAD. SPDX-License-Identifier: GPL-2.0-or-later
import {decks, makeMap, name8, int} from './maps.mjs';
import {lighting, environment, interfaceArt, actors} from './art.mjs';

export function makeRelay() {
  let offset=12;
  const chunks=[], directory=[];
  function lump(name,data=Buffer.alloc(0)) {
    directory.push(Buffer.concat([int(offset),int(data.length),name8(name)]));
    chunks.push(data);
    offset+=data.length;
  }
  lighting(lump);
  environment(lump);
  interfaceArt(lump);
  actors(lump);
  decks.forEach((deck,i)=>makeMap(deck,i,lump));
  return Buffer.concat([Buffer.from('IWAD'),int(directory.length),int(offset),...chunks,...directory]);
}
