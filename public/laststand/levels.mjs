// Original procedural map data; no external assets.
export const SIZE=13, SCORE_CAP=9999999, TICKS=20;
export const DEFENCES={
  "barricade": {
    "name": "Barricade",
    "cost": 18,
    "hp": 200,
    "range": 0,
    "damage": 0,
    "cooldown": 0,
    "color": "#ad7949",
    "desc": "Absorbs attacks and funnels the horde."
  },
  "gun": {
    "name": "Machine gun",
    "cost": 55,
    "hp": 110,
    "range": 3.7,
    "damage": 12,
    "cooldown": 5,
    "color": "#e7bd76",
    "desc": "Rapid single-target fire."
  },
  "flame": {
    "name": "Flamethrower",
    "cost": 75,
    "hp": 125,
    "range": 2.4,
    "damage": 9,
    "cooldown": 5,
    "color": "#ff8a50",
    "desc": "Burns clustered enemies."
  },
  "mortar": {
    "name": "Mortar",
    "cost": 95,
    "hp": 110,
    "range": 5.4,
    "damage": 44,
    "cooldown": 25,
    "color": "#aeb9bb",
    "desc": "Long-range explosive splash."
  },
  "tesla": {
    "name": "Tesla coil",
    "cost": 110,
    "hp": 115,
    "range": 3.3,
    "damage": 24,
    "cooldown": 13,
    "color": "#8de1ff",
    "desc": "Chains lightning through four enemies."
  },
  "spike": {
    "name": "Spike trap",
    "cost": 28,
    "hp": 90,
    "range": 0.65,
    "damage": 13,
    "cooldown": 7,
    "color": "#b6c0c4",
    "desc": "Damages enemies without blocking movement."
  }
};
export const ENEMIES={
  "walker": {
    "hp": 34,
    "speed": 0.057,
    "attack": 8,
    "reward": 1,
    "score": 20,
    "color": 9545579,
    "scale": 1
  },
  "runner": {
    "hp": 23,
    "speed": 0.105,
    "attack": 6,
    "reward": 1,
    "score": 25,
    "color": 13350009,
    "scale": 0.83
  },
  "brute": {
    "hp": 145,
    "speed": 0.034,
    "attack": 22,
    "reward": 4,
    "score": 80,
    "color": 10516581,
    "scale": 1.42
  },
  "bloater": {
    "hp": 67,
    "speed": 0.043,
    "attack": 12,
    "reward": 3,
    "score": 45,
    "color": 11838535,
    "scale": 1.24
  },
  "armored": {
    "hp": 95,
    "speed": 0.047,
    "attack": 13,
    "reward": 3,
    "score": 60,
    "color": 7967903,
    "scale": 1.12
  },
  "titan": {
    "hp": 570,
    "speed": 0.028,
    "attack": 45,
    "reward": 18,
    "score": 400,
    "color": 8809859,
    "scale": 2.1
  }
};
export const ABILITIES={
  "airstrike": "Airstrike",
  "freeze": "Freeze",
  "overdrive": "Overdrive",
  "repair": "Emergency repair"
};
export const SURVIVAL_RULES=2, SURVIVAL_TICKS=4*60*TICKS;
// # scenery, . open, E entrance, O goal, W weak wall, G gun, M mortar,
// F flame, X volatile barricade. All maps share one simulation and routing.
const survivalMaps=[
 ["Suburban neighbourhood","Fences open shortcuts",0,[
 "###E#########","#.....#.....#","#.###.#.###.#","E.G...W.....#","#.##..#.###.#","#.....#.....E","###W###.###.#","#...........#","#.###.###.#.#","E.....W..G.O#","#.###.###.#.#","#.....#.....#","#####E#######"]],
 ["Industrial yard","Container corridors and chain blasts",2,[
 "E...#########","###G.........","#...#W#######","#.#.........#","#.#########.#","#....XX.....#","#####W#####.#","E.G.........#","#.#########.#","#...........#","#######W#####","#....M.....O#","######E######"]],
 ["Town centre","Open plaza, attacks from every side",3,[
 "######E######","#####...#####","###...G...###","###.#...#.###","##.........##","#....#W#....#","E.G..W.O..G.E","#....#W#....#","##.........##","###.#...#.###","###.......###","#####...#####","######E######"]],
 ["Trailer park","Fragile barriers and winding lanes",1,[
 "#E#######E###","#..#...#...##","##.#.#.#.#.##","#G.W.#.W.#..E","#.##.#.#.##.#","#...W..#....#","###.#.###W###","#...#.....#.#","E.#.###.#.#.#","#.#.W...#...#","#.###.#.###.#","#...F.#.G.O.#","#############"]],
 ["Military checkpoint","Three successive defensive lines",4,[
 "##E###E###E##",".............","..G.......G..","##W########.#",".............",".............","#.########W##",".............",".....M.G.....","####W###.####",".............","......O......","#############"]],
 ["Hospital compound","Breaches connect separate courtyards",3,[
 "###E#####E###","#.....#.....#","#..G..#.....#","#.....W.....#","##.##.###.###","E.....#.....E","#.....W..G..#","#.....#.....#","###.#####.###","#.....W.....#","#.O...#.....#","#..G..#.....#","#########E###"]],
 ["Shopping mall","Shutters open interior routes",2,[
 "#####E#######","#...........#","#G###.#####.#","#.#...#...#.#","E.W...W...W.E","#.#..###..#.#","#.#..###..#.#","#.#..###..#.#","#.W...M...W.#","#.###.W.###.#","#.####.####.#","#...G.O.....#","#############"]],
 ["Junkyard","Spiral and explosive cross-links",1,[
 "E............",".G##########.","..W........#.",".#.#W#####.#.",".#.#.....#.#.",".#.#.###.#.#.",".#.#.#O.G#.#.",".#.#.#####.#.",".#.#...XX..#.",".#.####W####.",".#.....G.....",".####W#######","E............"]]
];
const baseColours=[{"edge":7427132,"wall":15193515},{"edge":7037520,"wall":15325359},{"edge":4937049,"wall":12626320},{"edge":7690820,"wall":14793099},{"edge":4874333,"wall":12241338}];
const survivalPalettes=[
 {ground:0x80965d,road:0xb3ada1,roof:0x9b5543,prop:"tree"},
 {ground:0x667378,road:0x8a8a80,roof:0x346374,prop:"crate"},
 {ground:0xa98c72,road:0xc5b8a2,roof:0x824c35,prop:"ruin"},
 {ground:0xb49d73,road:0x837763,roof:0x508a8a,prop:"car"},
 {ground:0x798477,road:0xa8ad9c,roof:0x4e6355,prop:"rock"},
 {ground:0x95a2a0,road:0xc0c8c4,roof:0x526b81,prop:"ruin"},
 {ground:0x6c657c,road:0xa9a6b6,roof:0x715d8a,prop:"crate"},
 {ground:0x755643,road:0xb19a7b,roof:0x7d503b,prop:"car"}
];
export const SURVIVAL_MAPS=survivalMaps.map(([name,description,base,rows],id)=>{
 const cells=rows.join(""), tiles=chars=>Array.from(cells,(c,i)=>chars.includes(c)?i:-1).filter(i=>i>=0);
 const starterKinds={G:"gun",M:"mortar",F:"flame",W:"barricade",X:"barricade"};
 if(rows.length!==SIZE||rows.some(r=>r.length!==SIZE||/[^#.EOWGMFX]/.test(r))||tiles("O").length!==1||tiles("E").length<2)throw Error("Invalid survival map "+name);
 return {id,name,description,objective:cells.indexOf("O"),gates:tiles("E"),scenery:tiles("#"),
 weak:tiles("WX"),starters:tiles("WGMFX").map(tile=>({tile,kind:starterKinds[cells[tile]],hazard:cells[tile]==="X"})),
 budget:130,theme:{...baseColours[base],...survivalPalettes[id],name}};
});
