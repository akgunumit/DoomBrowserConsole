// Neon Relay · grid-based level editor and BSP compiler. GPL-2.0-or-later
// Walkable = . lit deck, ~ skyline, = tunnel, + raised, D gate.
// Entities = @ spawn, b blue pass, o sentinel, a cell, h repair.
// Walls = # panel, C/P luminous columns, X exit uplink, N bay number.
export const decks = [
  { title: 'SKY DOCK', grid: [
    '###C#P##C######',
    '##.~~~~~.##CC##',
    '#..~~~~~..#..a#',
    'C..C~~P~.h#...P',
    'N@...b.o..D==.X',
    'C..C~~P~..#...P',
    '#..~~~~~a.#.o.#',
    '##.~~~~~.##CC##',
    '###C#P##C######'
  ]},
  { title: 'SPLIT CIRCUIT', grid: [
    '###C#P##C###P###',
    '##....o..##...h#',
    '#..~P##~.##.C..#',
    'C.a~###~.##.#..C',
    'N@.~~~~..D==#o.X',
    'C..~###~.##.#..C',
    '#..~P##~.##.C..#',
    '##..b.o.h##...a#',
    '###C#P##C###P###'
  ]},
  { title: 'LAST LIGHT', grid: [
    '###C##P##C#######',
    '##.~~~.~~~.o.h###',
    'C..~P~~o~C##...P#',
    '#.a~#+..+#b....C#',
    'N@..#++++##P#####',
    '#..~#++++##...a.#',
    'C..~P~~~.C#.C#..P',
    '##.~~~h..D=..#.oX',
    '###C##P#######C##'
  ]}
];

export const name8 = value => {
  if(value.length>8) throw Error(value+' exceeds 8 bytes');
  const bytes=Buffer.alloc(8); bytes.write(value); return bytes;
};
export function shorts(...values) {
  const b=Buffer.alloc(2*values.length);
  values.forEach((v,i)=>b.writeUInt16LE(v & 65535,i*2));
  return b;
}
export function int(n) {
  const b=Buffer.alloc(4); b.writeUInt32LE(n); return b;
}
const size=128;
const tokens={'@':1, o:3001, b:5, a:2007, h:2011};
const walls={'#':'PANEL',C:'ICE',P:'VIOLET',X:'UPLINK',N:'BAY'};
const cat=Buffer.concat;

export function makeMap({grid}, index, lump) {
  const cols=grid[0].length, rows=grid.length;
  const cells=new Map(), things=[], vertices=[], vertexIds=new Map();
  const lines=[], edges=new Map(), sides=[], sectors=[], segs=[], leaves=[], nodes=[];
  if (grid.some(row=>row.length!==cols)) throw Error('Ragged level '+index);
  for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){
    const c=grid[j][i], x=i*size, y=(rows-j-1)*size;
    if(c in walls) continue;
    if(tokens[c]) things.push(shorts(x+64,y+64,c==='o'?180:0,tokens[c],7));
    const gate=c==='D', roof=gate || c==='=';
    const floor=c==='+'?16:0;
    const ceil=gate?0:c==='~'?80:roof?96:128;
    const tile=gate?'RUNNER':roof?'HALL':c==='+'?'GRATE':'PLATES';
    cells.set(i+','+j,{i,j,x,y,c,id:sectors.length});
    sectors.push(cat([shorts(floor,ceil),name8(tile),name8(roof?'ROOF':'F_SKY1'),
      shorts(gate?244:roof?200:c==='~'?232:220,0,0)]));
  }
  function vertex(x,y) {
    const key=x+','+y;
    if(!vertexIds.has(key)) {
      vertexIds.set(key,vertices.length);
      vertices.push({x,y});
    }
    return vertexIds.get(key);
  }
  function side(id,wall,door) {
    return sides.push(cat([shorts(0,0),name8(door?'GATE':'PANEL'),name8('EDGE'),
      name8(wall || '-'),shorts(id)]))-1;
  }
  // Gate edges must face the approaching player, with the moving sector behind.
  for(const cell of [...cells.values()].sort((a,b)=>(a.c==='D')-(b.c==='D'))) {
    const {x,y,i,j,id}=cell;
    const v=[vertex(x,y+size),vertex(x+size,y+size),vertex(x+size,y),vertex(x,y)];
    const first=segs.length;
    [[0,-1],[1,0],[0,1],[-1,0]].forEach(([dx,dy],k)=>{
      const start=v[k], end=v[(k+1)%4], opposite=edges.get(end+','+start);
      const n=cells.get((i+dx)+','+(j+dy));
      let lineId=opposite;
      if(opposite===undefined) {
        const wall=walls[grid[j+dy][i+dx]], gate=n?.c==='D';
        lineId=lines.length;
        edges.set(start+','+end,lineId);
        lines.push([start,end,n?4:1,gate?26:wall==='UPLINK'?11:0,0,
          side(id,wall,gate),n?side(n.id,null,gate):-1]);
      }
      segs.push(shorts(start,end,-k*16384,lineId,opposite===undefined?0:1,0));
    });
    cell.leaf=leaves.push(shorts(4,first))-1;
  }
  // Grid-aligned partitions need no split segs. Emit child trees first.
  function partition(group) {
    const xs=group.map(c=>c.x), ys=group.map(c=>c.y);
    const left=Math.min(...xs), right=Math.max(...xs)+size;
    const bottom=Math.min(...ys), top=Math.max(...ys)+size;
    const bounds=[top,bottom,left,right];
    if(group.length===1) return {id:0x8000|group[0].leaf,bounds};
    const vertical=right-left>=top-bottom;
    const mid=Math.floor((vertical?left+right:top+bottom)/(size*2))*size;
    const front=c=>vertical ? c.x>=mid : c.y<mid;
    const a=partition(group.filter(front)), b=partition(group.filter(c=>!front(c)));
    const split=vertical?[mid,0,0,size]:[0,mid,size,0];
    return {id:nodes.push(shorts(...split,...a.bounds,...b.bounds,a.id,b.id))-1,bounds};
  }
  partition([...cells.values()]);
  // Collision cells include both sides of each boundary.
  const offsets=[], blocks=[];
  let offset=4+rows*cols;
  for(let y=0;y<rows;y++) for(let x=0;x<cols;x++){
    offsets.push(offset);
    const block=[0];
    lines.forEach(([a,b],n)=>{
      const v=vertices[a], w=vertices[b];
      if(Math.max(v.x,w.x)>=x*size && Math.min(v.x,w.x)<=(x+1)*size &&
         Math.max(v.y,w.y)>=y*size && Math.min(v.y,w.y)<=(y+1)*size) block.push(n);
    });
    block.push(-1); offset+=block.length;
    blocks.push(shorts(...block));
  }
  lump('MAP0'+(index+1));
  lump('THINGS',cat(things));
  lump('LINEDEFS',cat(lines.map(line=>shorts(...line))));
  lump('SIDEDEFS',cat(sides));
  lump('VERTEXES',cat(vertices.map(v=>shorts(v.x,v.y))));
  lump('SEGS',cat(segs));
  lump('SSECTORS',cat(leaves));
  lump('NODES',cat(nodes));
  lump('SECTORS',cat(sectors));
  lump('REJECT',Buffer.alloc(Math.ceil(sectors.length**2/8)));
  lump('BLOCKMAP',cat([shorts(0,0,cols,rows,...offsets),...blocks]));
}
