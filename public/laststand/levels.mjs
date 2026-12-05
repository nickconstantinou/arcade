// Original procedural map data; no external assets.
export const SIZE=13, OBJECTIVE=84, SCORE_CAP=9999999, TICKS=20, RULES=1;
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
export const PERKS={
  "power": "Weapons +15% damage",
  "reach": "Weapons +12% range",
  "haste": "Weapons +12% fire rate",
  "steel": "Structures +20% durability",
  "salvage": "Kills +1 scrap",
  "medic": "Restore 25 settlement health each dawn",
  "bounty": "Kills +10% score",
  "budget": "Building costs −8%",
  "walls": "Barricades +30% durability",
  "traps": "Spikes +25% damage",
  "splash": "Blast radius +15%",
  "reserve": "Dawn +20 scrap"
};
export const THEMES=[
  {
    "name": "The Farm",
    "ground": 8491099,
    "edge": 7427132,
    "road": 11706746,
    "roof": 10046780,
    "wall": 15193515,
    "prop": "tree",
    "scenery": [
      [
        2,
        2
      ],
      [
        3,
        2
      ],
      [
        10,
        2
      ],
      [
        2,
        10
      ],
      [
        10,
        10
      ],
      [
        9,
        10
      ]
    ],
    "gates": [
      6,
      78,
      90,
      162
    ]
  },
  {
    "name": "Roadside Rescue",
    "ground": 9213558,
    "edge": 7037520,
    "road": 7765117,
    "roof": 3505016,
    "wall": 15325359,
    "prop": "car",
    "scenery": [
      [
        2,
        3
      ],
      [
        3,
        3
      ],
      [
        9,
        2
      ],
      [
        10,
        2
      ],
      [
        2,
        9
      ],
      [
        10,
        9
      ]
    ],
    "gates": [
      3,
      9,
      78,
      90,
      159,
      165
    ]
  },
  {
    "name": "Industrial Zone",
    "ground": 7831164,
    "edge": 4937049,
    "road": 10132625,
    "roof": 4414051,
    "wall": 12626320,
    "prop": "crate",
    "scenery": [
      [
        2,
        2
      ],
      [
        2,
        3
      ],
      [
        3,
        3
      ],
      [
        9,
        3
      ],
      [
        10,
        3
      ],
      [
        2,
        9
      ],
      [
        9,
        9
      ],
      [
        10,
        9
      ]
    ],
    "gates": [
      6,
      39,
      51,
      117,
      129,
      162
    ]
  },
  {
    "name": "Ghost Town",
    "ground": 11113586,
    "edge": 7690820,
    "road": 13021061,
    "roof": 7952457,
    "wall": 14793099,
    "prop": "ruin",
    "scenery": [
      [
        3,
        2
      ],
      [
        4,
        2
      ],
      [
        9,
        3
      ],
      [
        2,
        8
      ],
      [
        3,
        8
      ],
      [
        9,
        10
      ],
      [
        10,
        10
      ]
    ],
    "gates": [
      2,
      10,
      65,
      103,
      156,
      168
    ]
  },
  {
    "name": "The Last Outpost",
    "ground": 7835271,
    "edge": 4874333,
    "road": 10198417,
    "roof": 5270378,
    "wall": 12241338,
    "prop": "rock",
    "scenery": [
      [
        2,
        2
      ],
      [
        3,
        3
      ],
      [
        9,
        3
      ],
      [
        10,
        2
      ],
      [
        2,
        10
      ],
      [
        3,
        9
      ],
      [
        9,
        9
      ],
      [
        10,
        10
      ]
    ],
    "gates": [
      0,
      6,
      12,
      78,
      90,
      156,
      162,
      168
    ]
  }
];
export const LEVELS=[
  {
    "id": 0,
    "environment": 0,
    "stage": 0,
    "name": "First Watch",
    "waves": 5,
    "gates": [
      6,
      78
    ],
    "scenery": [
      28,
      29,
      36,
      132,
      140,
      139
    ],
    "budget": 235
  },
  {
    "id": 1,
    "environment": 0,
    "stage": 1,
    "name": "Broken Lines",
    "waves": 5,
    "gates": [
      6,
      78,
      90,
      162
    ],
    "scenery": [
      28,
      29,
      36,
      132,
      140,
      139
    ],
    "budget": 260
  },
  {
    "id": 2,
    "environment": 0,
    "stage": 2,
    "name": "Hold the Line",
    "waves": 6,
    "gates": [
      6,
      78,
      90,
      162
    ],
    "scenery": [
      28,
      29,
      36,
      132,
      140,
      139
    ],
    "budget": 285
  },
  {
    "id": 3,
    "environment": 1,
    "stage": 0,
    "name": "First Watch",
    "waves": 5,
    "gates": [
      3,
      9
    ],
    "scenery": [
      41,
      42,
      35,
      36,
      119,
      127
    ],
    "budget": 269
  },
  {
    "id": 4,
    "environment": 1,
    "stage": 1,
    "name": "Broken Lines",
    "waves": 5,
    "gates": [
      3,
      9,
      78,
      90
    ],
    "scenery": [
      41,
      42,
      35,
      36,
      119,
      127
    ],
    "budget": 294
  },
  {
    "id": 5,
    "environment": 1,
    "stage": 2,
    "name": "Hold the Line",
    "waves": 6,
    "gates": [
      3,
      9,
      78,
      90,
      159,
      165
    ],
    "scenery": [
      41,
      42,
      35,
      36,
      119,
      127
    ],
    "budget": 319
  },
  {
    "id": 6,
    "environment": 2,
    "stage": 0,
    "name": "First Watch",
    "waves": 5,
    "gates": [
      6,
      39
    ],
    "scenery": [
      28,
      41,
      42,
      48,
      49,
      119,
      126,
      127
    ],
    "budget": 303
  },
  {
    "id": 7,
    "environment": 2,
    "stage": 1,
    "name": "Broken Lines",
    "waves": 5,
    "gates": [
      6,
      39,
      51,
      117
    ],
    "scenery": [
      28,
      41,
      42,
      48,
      49,
      119,
      126,
      127
    ],
    "budget": 328
  },
  {
    "id": 8,
    "environment": 2,
    "stage": 2,
    "name": "Hold the Line",
    "waves": 6,
    "gates": [
      6,
      39,
      51,
      117,
      129,
      162
    ],
    "scenery": [
      28,
      41,
      42,
      48,
      49,
      119,
      126,
      127
    ],
    "budget": 353
  },
  {
    "id": 9,
    "environment": 3,
    "stage": 0,
    "name": "First Watch",
    "waves": 5,
    "gates": [
      2,
      10
    ],
    "scenery": [
      29,
      30,
      48,
      106,
      107,
      139,
      140
    ],
    "budget": 337
  },
  {
    "id": 10,
    "environment": 3,
    "stage": 1,
    "name": "Broken Lines",
    "waves": 5,
    "gates": [
      2,
      10,
      65,
      103
    ],
    "scenery": [
      29,
      30,
      48,
      106,
      107,
      139,
      140
    ],
    "budget": 362
  },
  {
    "id": 11,
    "environment": 3,
    "stage": 2,
    "name": "Hold the Line",
    "waves": 6,
    "gates": [
      2,
      10,
      65,
      103,
      156,
      168
    ],
    "scenery": [
      29,
      30,
      48,
      106,
      107,
      139,
      140
    ],
    "budget": 387
  },
  {
    "id": 12,
    "environment": 4,
    "stage": 0,
    "name": "First Watch",
    "waves": 5,
    "gates": [
      0,
      6
    ],
    "scenery": [
      28,
      42,
      48,
      36,
      132,
      120,
      126,
      140
    ],
    "budget": 371
  },
  {
    "id": 13,
    "environment": 4,
    "stage": 1,
    "name": "Broken Lines",
    "waves": 5,
    "gates": [
      0,
      6,
      12,
      78
    ],
    "scenery": [
      28,
      42,
      48,
      36,
      132,
      120,
      126,
      140
    ],
    "budget": 396
  },
  {
    "id": 14,
    "environment": 4,
    "stage": 2,
    "name": "Hold the Line",
    "waves": 6,
    "gates": [
      0,
      6,
      12,
      78,
      90,
      156,
      162,
      168
    ],
    "scenery": [
      28,
      42,
      48,
      36,
      132,
      120,
      126,
      140
    ],
    "budget": 421
  }
].map(l=>({...l,theme:THEMES[l.environment]}));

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
 budget:130,waves:1000,theme:{...THEMES[base],...survivalPalettes[id],name}};
});
