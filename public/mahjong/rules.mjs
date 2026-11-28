export const TURTLE = [];
function put(x, y, z) {
  TURTLE.push({id:TURTLE.length,x,y,z});
}
[12,8,10,12,12,10,8,12].forEach((length,y) => {
  const start = (12-length)/2;
  for (let x = start; x < start+length; x++) put(x,y,0);
});
put(-1,3.5,0);
put(12,3.5,0);
put(13,3.5,0);
for (let z = 1; z <= 3; z++) {
  for (let y = z; y < 8-z; y++) {
    for (let x = 2+z; x < 10-z; x++) put(x,y,z);
  }
}
put(5.5,3.5,4);

const overlaps = (a,b) => Math.abs(a.x-b.x)<1 && Math.abs(a.y-b.y)<1;
const geometry = TURTLE.map(tile => {
  const top = [], left = [], right = [];
  for (const other of TURTLE) {
    if (other.z > tile.z && overlaps(tile,other)) top.push(other.id);
    if (other.z !== tile.z || Math.abs(other.y-tile.y)>=1) continue;
    if (other.x === tile.x-1) left.push(other.id);
    if (other.x === tile.x+1) right.push(other.id);
  }
  return {top,left,right};
});

export const FACES = [];
for (const suit of ["dots","bamboo","characters"]) {
  for (let rank=1;rank<=9;rank++) FACES.push({suit,rank,group:suit+rank,name:`${rank} ${suit}`});
}
for (const [i,name] of ["East","South","West","North"].entries()) {
  FACES.push({suit:"winds",rank:i+1,group:name,name:`${name} wind`});
}
for (const [i,name] of ["Red","Green","White"].entries()) {
  FACES.push({suit:"dragons",rank:i+1,group:name,name:`${name} dragon`});
}
for (const [suit,names] of Object.entries({
  flowers:["Plum","Orchid","Chrysanthemum","Bamboo"],
  seasons:["Spring","Summer","Autumn","Winter"],
})) {
  names.forEach((name,i) => FACES.push({suit,rank:i+1,group:suit,name:`${name} (${suit})`}));
}

const fullIds = TURTLE.map(({id}) => id);
const fullFaces = FACES.flatMap(({suit},face) => Array(suit==="flowers" || suit==="seasons" ? 1 : 4).fill(face));
export const matches = (a,b) => FACES[a].group === FACES[b].group;

export function available(occupied,id) {
  const {top,left,right} = geometry[id];
  return occupied.has(id) && !top.some(tile => occupied.has(tile))
    && !(left.some(tile => occupied.has(tile)) && right.some(tile => occupied.has(tile)));
}

export function legalPairs(board) {
  const groups = new Map(), pairs = [];
  for (const [id,face] of board) {
    if (!available(board,id)) continue;
    const group = FACES[face].group;
    const peers = groups.get(group) ?? [];
    for (const peer of peers) pairs.push([peer,id]);
    peers.push(id);
    groups.set(group,peers);
  }
  return pairs;
}

function mix(items,random) {
  for (let i=items.length-1;i>0;i--) {
    const j = Math.floor(random()*(i+1));
    [items[i],items[j]] = [items[j],items[i]];
  }
  return items;
}

function removalPath(ids,random,attempts) {
  for (let attempt=0;attempt<attempts;attempt++) {
    const occupied = new Set(ids), path = [];
    while (occupied.size) {
      const free = [...occupied].filter(id => available(occupied,id));
      if (free.length<2) break;
      const first = free.splice(Math.floor(random()*free.length),1)[0];
      const second = free[Math.floor(random()*free.length)];
      path.push([first,second]);
      occupied.delete(first);
      occupied.delete(second);
    }
    if (!occupied.size) return path;
  }
  return null;
}

// A reproducible escape hatch for an unlucky random geometry search.
let seed = 166;
const fallback = removalPath(fullIds,() => {
  seed = (Math.imul(seed,1664525)+1013904223)>>>0;
  return seed / 4294967296;
},64);
if (!fallback) throw Error("The Turtle layout has no verified removal path");

function dealAlong(path,faces,random) {
  const grouped = new Map();
  for (const face of faces) {
    const group = FACES[face].group;
    if (!grouped.has(group)) grouped.set(group,[]);
    grouped.get(group).push(face);
  }
  const pairs = [];
  for (const group of grouped.values()) {
    mix(group,random);
    while (group.length) pairs.push([group.pop(),group.pop()]);
  }
  mix(pairs,random);
  const board = new Map();
  path.forEach(([a,b],i) => {
    board.set(a,pairs[i][0]);
    board.set(b,pairs[i][1]);
  });
  return {board,path};
}

export function newDeal(random=Math.random) {
  return dealAlong(removalPath(fullIds,random,32) ?? fallback,fullFaces,random);
}

export function shuffledDeal(board,random=Math.random) {
  const path = removalPath([...board.keys()],random,24);
  // An odd vertical bottleneck can leave only one geometric exit. Re-stack the remaining
  // tiles using the tail of a valid Turtle removal order in that case.
  return {...dealAlong(path ?? fallback.slice(-board.size/2),[...board.values()],random),restacked:!path};
}

export const COST = {hint:80,shuffle:350,undo:150};
export function scoreFor(remaining,seconds,penalties) {
  const pairs = (144-remaining)/2;
  const bonus = remaining === 0 ? 4000+Math.max(0,3000-5*Math.floor(seconds)) : 0;
  return Math.max(0,pairs*100+bonus-penalties);
}
