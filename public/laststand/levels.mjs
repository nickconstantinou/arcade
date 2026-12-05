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
