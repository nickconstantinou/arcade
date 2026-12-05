// Tiny chiptune player (Web Audio). Original tunes, written as 16th-note step patterns.
// Tokens: note like "C5" / "F#4", "." = rest, "-" = hold previous note.
const KEY = "arcade-music";
const SEMI = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
const freq = tok => { const m = /^([A-G]#?)(\d)$/.exec(tok); return 440 * 2 ** ((SEMI[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };

function parse(str) {
  const toks = str.trim().split(/\s+/).filter(t => t !== "|");
  const ev = [];
  toks.forEach((t, i) => {
    if (t === "-") { if (ev.length && ev[ev.length - 1].end === i) ev[ev.length - 1].end = i + 1; }
    else if (t !== ".") ev.push({ step: i, f: freq(t), end: i + 1 });
  });
  return { len: toks.length, ev };
}

const TRACKS = {
  // LAST STAND: a restrained, original minor-key survival theme.
  laststand: { bpm: 92, loop: true, lead: "triangle", bass: "triangle", vol: 0.55,
    l: `D4 - . A4 . F4 - . E4 . D4 - . . A3 . | C4 - . G4 . E4 - . F4 . E4 - . . C4 . |
        A3 - . E4 . F4 - . D4 . C4 - . . E4 . | G3 - . D4 . E4 - . C#4 . D4 - - . . .`,
    b: `D2 - . . D3 . A2 . D2 - . . A2 . D3 . | C2 - . . C3 . G2 . C2 - . . G2 . C3 . |
        A2 - . . A3 . E3 . A2 - . . E2 . A2 . | G2 - . . D3 . A2 . D2 - . . D3 - . .`,
    d: "k...h...k...h..." },
  // GEAR TOWER: a clanking, determined climb in D minor.
  gear: { bpm: 140, loop: true, lead: "square", bass: "triangle", vol: 0.7,
    l: `D5 . F5 . A5 . F5 . G5 . E5 . C5 . E5 . | D5 . F5 A5 D6 . A5 . A#5 . A5 G5 F5 . E5 . |
        F5 . A5 . C6 . A5 . A#5 . G5 . E5 . G5 . | A5 . G5 F5 E5 . C5 . D5 - - . . . . .`,
    b: `D3 . A2 . D3 . A2 . C3 . G2 . C3 . G2 . | A#2 . F3 . A#2 . F3 . A2 . E3 . A2 . E3 . |
        F2 . C3 . F2 . C3 . G2 . D3 . G2 . D3 . | A2 . E3 . A2 . C#3 . D3 . A2 . D3 - - .`,
    d: "k.h.s.h.k.k.s.hh" },
  // PARK & RIDE: a bouncy, honking commuter shuffle.
  ride: { bpm: 132, loop: true, lead: "square", bass: "triangle", vol: 0.7,
    l: `C5 . E5 G5 . E5 C5 . D5 . F5 A5 . F5 D5 . | E5 . G5 C6 . G5 E5 . D5 . B4 . G4 - - . |
        C5 . E5 G5 . E5 C5 . F5 . A5 C6 . A5 F5 . | G5 . F5 E5 . D5 . . C5 . G4 . C5 - - .`,
    b: `C3 . G2 . C3 . G2 . D3 . A2 . D3 . A2 . | E3 . B2 . E3 . C3 . G2 . D3 . G2 . B2 . |
        C3 . G2 . C3 . E3 . F2 . C3 . F3 . A2 . | G2 . D3 . G2 . B2 . C3 . G2 . C3 - - .`,
    d: "k.h.s.h.k.k.s.h." },
  // STARSTEP TRAIL — bright syncopated melody with a rolling bass.
  starstep: { bpm: 143, loop: true, lead: "triangle", bass: "triangle", vol: 0.89,
    l: `A4 . C#5 E5 . F#5 E5 . C#5 . B4 . C#5 E5 . . | D5 . F#5 A5 - F#5 E5 . D5 . E5 . F#5 . E5 . |
        C#5 . E5 A5 . B5 A5 . E5 . C#5 . D5 E5 . . | F#5 . E5 . D5 . B4 . C#5 . E5 . A4 - - .`,
    b: `A2 . E3 . A3 . E3 . A2 . E3 . G#2 . A2 . | D3 . A2 . D3 . F#3 . D3 . F#3 . E3 . D3 . |
        F#2 . C#3 . F#3 . A3 . F#2 . C#3 . E3 . F#3 . | B2 . F#3 . E3 . B2 . E3 . G#2 . A2 - - .`,
    d: "k.h.s.hhk.h.s.h." },
  // PAC 'N' PAINT — main loop (C - Am - F - G)
  paint: { bpm: 150, loop: true, lead: "square", bass: "triangle",
    l: `E5 . G5 . A5 . G5 E5 . . D5 . C5 . D5 . | E5 . G5 . C6 . B5 A5 . . G5 . A5 - - . |
        F5 . A5 . C6 . A5 F5 . . E5 . D5 . E5 . | G5 . . E5 . . D5 . C5 - - - . . . .`,
    b: `C3 . C4 . C3 . C4 . C3 . C4 . C3 . C4 . | A2 . A3 . A2 . A3 . A2 . A3 . A2 . A3 . |
        F2 . F3 . F2 . F3 . F2 . F3 . F2 . F3 . | G2 . G3 . G2 . G3 . G2 . G3 . B2 . D3 .`,
    d: "k.h.s.h.k.k.s.h." },
  // blobs are blue — nervous minor ostinato
  fright: { bpm: 190, loop: true, lead: "square", bass: "triangle",
    l: `E5 D#5 E5 D#5 E5 . B4 . E5 D#5 E5 D#5 E5 . G5 . | F5 E5 F5 E5 F5 . C5 . F5 E5 F5 E5 D5 . B4 .`,
    b: `A2 . E3 . A2 . E3 . A2 . E3 . A2 . E3 . | D3 . A3 . D3 . A3 . E3 . B3 . E3 . G#3 .`,
    d: "k.h.k.h.k.h.k.hh" },
  // shared high-score / title screen tune
  attract: { bpm: 118, loop: true, lead: "square", bass: "triangle", vol: 0.8,
    l: `C5 . G4 . C5 E5 . G5 . . E5 . C5 . D5 . | E5 . . . D5 . C5 . A4 . . . G4 . . . |
        F4 . A4 . C5 . F5 . E5 . D5 . C5 . A4 . | G4 . B4 . D5 . G5 . F5 - E5 - D5 - . .`,
    b: `C3 . . . G2 . . . A2 . . . E2 . . . | F2 . . . C3 . . . F2 . . . G2 . . . |
        F2 . . . C3 . . . A2 . . . F2 . . . | G2 . . . D3 . . . G2 . . . G2 . B2 .`,
    d: "k...s...k.k.s..." },
  // SHUT THE BOX — relaxed table-side loop (Dmaj7 - Bm7 - Gmaj7 - A)
  chill: { bpm: 84, loop: true, lead: "triangle", bass: "sine", vol: 0.9,
    l: `F#5 . . . A5 . . . E5 . . . D5 . . . | D5 . . . F#5 . . . B4 - - - . . . . |
        G5 . . . F#5 . E5 . D5 . . . B4 . . . | A4 . . . C#5 . . . E5 - - - . . . .`,
    b: `D3 - - - . . A2 . D3 - - - . . A2 . | B2 - - - . . F#2 . B2 - - - . . F#2 . |
        G2 - - - . . D3 . G2 - - - . . D3 . | A2 - - - . . E3 . A2 - - - . . C#3 .`,
    d: "..h...h...h...h." },
  // HONEY HEIST — jaunty platform romp (G major)
  honey: { bpm: 132, loop: true, lead: "square", bass: "triangle", vol: 0.9,
    l: `G4 . B4 . D5 . B4 . C5 . E5 . D5 . B4 . | A4 . C5 . E5 . C5 . B4 . D5 . G5 - - . |
        G4 . B4 . D5 . G5 . F#5 . E5 . D5 . C5 . | B4 . A4 . G4 . D5 . G4 - - - . . . .`,
    b: `G2 . D3 . G2 . D3 . C3 . G2 . G2 . D3 . | A2 . E3 . A2 . E3 . D3 . A2 . G2 . D3 . |
        E2 . B2 . E2 . B2 . C3 . G2 . D3 . A2 . | G2 . D3 . D2 . F#2 . G2 - - - . . . .`,
    d: "k.h.s.hhk.h.s.h." },
  // hornet is loose — tense chase
  hornet: { bpm: 168, loop: true, lead: "sawtooth", bass: "triangle", vol: 0.7,
    l: `E5 F5 E5 D#5 E5 . . . B4 C5 B4 A#4 B4 . . . | E5 F5 E5 D#5 E5 . G5 . F5 . E5 . D5 . B4 .`,
    b: `E2 . E2 . E3 . E2 . E2 . E2 . E3 . E2 . | C3 . C3 . C3 . C3 . B2 . B2 . B2 . B2 .`,
    d: "k.hhs.hhk.hhs.hk" },
  // SOCK HUNT — tiptoeing midnight waltz (A minor, 3/4)
  manor: { bpm: 150, loop: true, lead: "square", bass: "triangle", vol: 0.85,
    l: `A4 . . . C5 . E5 . . . A5 . | G#5 . . . E5 . B4 . . . E5 . | F5 . . . E5 . D5 . . . C5 . | B4 . C5 . D5 . E5 - - . . .`,
    b: `A2 . . . E3 . A3 . . . E3 . | E2 . . . B2 . E3 . . . B2 . | D3 . . . A3 . D3 . . . A2 . | E2 . . . G#2 . B2 . . . E3 .`,
    d: "k...h...h..." },
  // PUFF CLIMB — bright bouncy tune (F major)
  puff: { bpm: 140, loop: true, lead: "square", bass: "triangle", vol: 0.85,
    l: `F5 . A5 . C6 . A5 . G5 . A5 . F5 . . . | D5 . F5 . A5 . F5 . E5 . G5 . C6 - - . |
        F5 . A5 . C6 . D6 . C6 . A5 . G5 . F5 . | E5 . G5 . C5 . E5 . F5 - - - . . . .`,
    b: `F2 . C3 . F2 . C3 . F2 . C3 . F2 . C3 . | D2 . A2 . D2 . A2 . C3 . G2 . C3 . G2 . |
        A#2 . F3 . A#2 . F3 . A2 . E3 . A2 . E3 . | C3 . G2 . C3 . G2 . F2 - - - . . . .`,
    d: "k.h.s.h.k.h.s.hh" },
  // HEDGEHOG HOP — jaunty country-lane tune (C major)
  hop: { bpm: 150, loop: true, lead: "square", bass: "triangle", vol: 0.85,
    l: `C5 . C5 . G4 . C5 . E5 . E5 . C5 . . . | D5 . D5 . A4 . D5 . F5 . E5 . D5 . . . |
        E5 . G5 . E5 . C5 . D5 . F5 . D5 . B4 . | C5 . E5 . G4 . B4 . C5 - - - . . . .`,
    b: `C3 . G2 . C3 . G2 . C3 . G2 . C3 . G2 . | D3 . A2 . D3 . A2 . G2 . D3 . G2 . D3 . |
        C3 . G2 . A2 . E2 . F2 . C3 . G2 . D3 . | C3 . G2 . G2 . D3 . C3 - - - . . . .`,
    d: "k.h.k.h.k.h.khs." },
  // BUBBLE REEF — dreamy underwater tune (D major)
  reef: { bpm: 112, loop: true, lead: "triangle", bass: "sine", vol: 1,
    l: `D5 . F#5 . A5 . F#5 . G5 . B5 . A5 . F#5 . | E5 . G5 . B5 . G5 . F#5 . A5 . D5 - - . |
        D5 . F#5 . A5 . D6 . C#6 . A5 . B5 . G5 . | A5 . F#5 . E5 . C#5 . D5 - - - . . . .`,
    b: `D3 . A2 . D3 . A2 . G2 . D3 . G2 . D3 . | E2 . B2 . E2 . B2 . A2 . E3 . A2 . E3 . |
        D3 . A2 . F#2 . C#3 . G2 . D3 . E2 . B2 . | A2 . E3 . A2 . C#3 . D3 - - - . . . .`,
    d: "k...h.h.s...h.h." },
  // POTION POUR — calm, thoughtful lab music (E minor)
  potion: { bpm: 96, loop: true, lead: "triangle", bass: "sine", vol: 0.9,
    l: `E5 . G5 . B5 . G5 . A5 . . . G5 . E5 . | D5 . F#5 . A5 . F#5 . G5 . . . E5 - - . |
        E5 . G5 . B5 . E6 . D6 . B5 . A5 . G5 . | F#5 . A5 . D5 . F#5 . E5 - - - . . . .`,
    b: `E2 - - - B2 - - - C3 - - - B2 - - - | D3 - - - A2 - - - E3 - - - B2 - - - |
        C3 - - - G2 - - - D3 - - - A2 - - - | B2 - - - D3 - - - E2 - - - . . . .`,
    d: "....h.......h..." },
  // STAR JET — driving 80s space-arcade synth loop (C minor)
  starjet: { bpm: 148, loop: true, lead: "square", bass: "sawtooth", vol: 0.8,
    l: `C5 . D#5 . G5 . D#5 . F5 . G5 . D#5 . C5 . | A#4 . D5 . F5 . D5 . G5 - F5 . D#5 . D5 . |
        C5 . D#5 . G5 . C6 . A#5 . G5 . F5 . D#5 . | D5 . F5 . G5 . B5 . C6 - - - . . . .`,
    b: `C2 . C3 . C2 . C3 . C2 . C3 . C2 . C3 . | A#1 . A#2 . A#1 . A#2 . G2 . D2 . G2 . B2 . |
        G#1 . G#2 . G#1 . G#2 . A#1 . A#2 . A#1 . A#2 . | G1 . G2 . B2 . D3 . C2 - - - . . . .`,
    d: "k.h.s.h.k.k.s.hh" },
  // YACHT ROLL — smooth jazzy dice-table groove (Fmaj7 - Dm7 - Gm7 - C7)
  yacht: { bpm: 104, loop: true, lead: "triangle", bass: "sine", vol: 0.9,
    l: `A5 . . G5 . . F5 . E5 . . . C5 . . . | F5 . . E5 . . D5 . A4 - - . . . . . |
        G5 . . A5 . . A#5 . A5 . . G5 . F5 . . | E5 . . G5 . . C5 . F5 - - - . . . .`,
    b: `F2 . . . C3 . . . A2 . . . C3 . . . | D2 . . . A2 . . . F2 . . . A2 . . . |
        G2 . . . D3 . . . A#2 . . . D3 . . . | C3 . . . G2 . . . F2 - - - . . . .`,
    d: "k...h..hs..hk..h" },
  // REGIMENTAL RUMMY — crisp jaunty officers'-mess march (G major)
  rummy: { bpm: 116, loop: true, lead: "triangle", bass: "sine", vol: 0.9,
    l: `D5 . G5 . B5 . G5 . A5 . F#5 . D5 . . . | E5 . G5 . C6 . B5 . A5 - - . . . . . |
        B5 . D6 . C6 . B5 . A5 . G5 . F#5 . E5 . | D5 . F#5 . A5 . F#5 . G5 - - - . . . .`,
    b: `G2 . . . D3 . . . D2 . . . A2 . . . | C3 . . . G2 . . . D3 . . . A2 . . . |
        G2 . . . B2 . . . C3 . . . A2 . . . | D3 . . . A2 . . . G2 - - - . . . .`,
    d: "k.h.s.h.k.h.s.hh" },
  // DINO PINBALL — high-energy prehistoric arcade groove (D minor / F major)
  pinball: { bpm: 156, loop: true, lead: "square", bass: "sawtooth", vol: 0.82,
    l: `D5 . F5 . A5 . G5 F5 . . E5 . D5 . C5 . | D5 . F5 . A5 . C6 . A#5 . A5 . G5 - . . |
        F5 . A5 . C6 . A5 . G5 . A#5 . D6 . C6 . | A5 . G5 . F5 . E5 . D5 - - - . . . .`,
    b: `D2 . D3 . D2 . D3 . C2 . C3 . C2 . C3 . | A#1 . A#2 . A#1 . A#2 . A1 . A2 . A1 . C#2 . |
        F2 . F3 . F2 . F3 . G2 . G3 . G2 . G3 . | A2 . G2 . F2 . E2 . D2 - - - . . . .`,
    d: "k.h.s.h.k.k.s.hh" },
  // CRITTER KART — bright, driving race anthem (A major)
  kart: { bpm: 164, loop: true, lead: "square", bass: "sawtooth", vol: 0.78,
    l: `A4 . C#5 . E5 . A5 . G#5 . E5 . F#5 . E5 . | D5 . F#5 . A5 . F#5 . E5 . C#5 . B4 - - . |
        A4 . C#5 . E5 . A5 . B5 . A5 . G#5 . F#5 . | E5 . G#5 . B5 . G#5 . A5 - - - . . . .`,
    b: `A2 . A3 . A2 . A3 . E2 . E3 . E2 . E3 . | D2 . D3 . D2 . D3 . E2 . E3 . E2 . E3 . |
        F#2 . F#3 . F#2 . F#3 . D2 . D3 . D2 . D3 . | E2 . E3 . E2 . E3 . A2 . E2 . A2 . . .`,
    d: "k.h.s.h.k.k.s.hh" },
  // SPLAT ATTACK — bouncy, cheeky action romp (E minor / G major)
  splat: { bpm: 150, loop: true, lead: "square", bass: "triangle", vol: 0.8,
    l: `E5 . G5 . B5 . G5 E5 . . F#5 . D5 . . . | E5 . G5 . B5 . D6 . C6 . B5 . A5 - . . |
        G5 . B5 . D6 . B5 G5 . . A5 . F#5 . . . | E5 . D#5 . E5 . B4 . E5 - - - . . . .`,
    b: `E2 . E3 . E2 . E3 . D2 . D3 . D2 . D3 . | C2 . C3 . C2 . C3 . D2 . D3 . B1 . B2 . |
        G2 . G3 . G2 . G3 . D2 . D3 . D2 . D3 . | E2 . B2 . E2 . B2 . E2 - - - . . . .`,
    d: "k.h.s.hhk.k.s.h." },
  atlas: { bpm: 94, loop: true, lead: "sine", bass: "triangle", vol: 0.56,
    l: "G5 . B5 . A5 G5 E5 . | D5 . G5 . A5 . B5 . | E6 . D6 B5 A5 . G5 . | F#5 . A5 . G5 - . .",
    b: "G2 . D3 . B3 . D3 . | E2 . B2 . G3 . B2 . | C3 . G3 . E4 . G3 . | D3 . A3 . G2 . D3 .",
    d: "................" },
  // one-shot jingles
  clear:   { bpm: 200, loop: false, lead: "square", bass: "triangle",
    l: "C5 E5 G5 C6 - . G5 C6 - - - - . . . .", b: "C3 . . . . . G2 . C3 - - - . . . .", d: "k...k...s.......", },
  over:    { bpm: 110, loop: false, lead: "square", bass: "triangle",
    l: "G4 - F#4 - F4 - E4 - - - - . . . . .", b: "C3 - B2 - A#2 - A2 - - - - . . . . .", d: "................", },
  fanfare: { bpm: 180, loop: false, lead: "square", bass: "triangle", vol: 0.8,
    l: "G4 C5 E5 G5 - E5 G5 - - - - . . . . .", b: "C3 . . . . . C3 - - - - . . . . .", d: "k.......s.......", },
};
for (const t of Object.values(TRACKS)) { t.L = parse(t.l); t.B = parse(t.b); }

class Music {
  constructor() {
    this.enabled = localStorage.getItem(KEY) !== "off";
    this.ctx = null; this.want = null; this.cur = null; this.timer = null; this.listeners = [];
    const unlock = () => this.unlock();
    addEventListener("pointerdown", unlock, true);
    addEventListener("keydown", unlock, true);
    const sync = () => {
      const enabled = localStorage.getItem(KEY) !== "off";
      if (enabled !== this.enabled) this.setEnabled(enabled);
    };
    addEventListener("storage", event => { if (event.key === KEY || event.key === null) sync(); });
    addEventListener("pageshow", sync);
  }
  unlock() {
    try {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.out = this.ctx.createGain(); this.out.gain.value = this.enabled ? 0.55 : 0; this.out.connect(this.ctx.destination);
        const n = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.3, this.ctx.sampleRate);
        const d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.noise = n;
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
      if (this.enabled && this.want && !this.cur) this._start(this.want);
    } catch {}
  }
  onChange(fn) { this.listeners.push(fn); }
  setEnabled(v) {
    this.enabled = v; localStorage.setItem(KEY, v ? "on" : "off");
    if (this.out) this.out.gain.value = v ? 0.55 : 0;
    if (!v) this._stop();
    else if (this.want) this.unlock();
    this.listeners.forEach(f => f(v));
  }
  toggle() { this.setEnabled(!this.enabled); return this.enabled; }
  // play a looping track (no-op if it is already playing); null = silence
  play(name) {
    if (name === this.want) return;
    this.want = name;
    if (!name) { this._stop(); return; }
    if (this.enabled && this.ctx) this._start(name);
  }
  // one-shot jingle over (or instead of) the current track
  jingle(name) {
    if (!this.enabled || !this.ctx) return;
    this._schedule(TRACKS[name], this.ctx.currentTime + 0.03, null);
  }
  _stop() {
    clearInterval(this.timer); this.timer = null;
    if (this.bus) { const g = this.bus; g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); setTimeout(() => g.disconnect(), 400); this.bus = null; }
    this.cur = null;
  }
  _start(name) {
    this._stop();
    const tr = TRACKS[name]; if (!tr || !this.ctx) return;
    this.cur = name;
    this.bus = this.ctx.createGain(); this.bus.gain.value = tr.vol ?? 1; this.bus.connect(this.out);
    const stepDur = 60 / tr.bpm / 4, len = Math.max(tr.L.len, tr.B.len);
    let next = this.ctx.currentTime + 0.06, step = 0;
    const bus = this.bus;
    const tick = () => {
      while (next < this.ctx.currentTime + 0.25) {
        this._step(tr, step % len, next, stepDur, bus);
        next += stepDur; step++;
        if (!tr.loop && step >= len) { clearInterval(this.timer); return; }
      }
    };
    tick(); this.timer = setInterval(tick, 40);
  }
  _schedule(tr, t0, _) {
    const bus = this.ctx.createGain(); bus.gain.value = tr.vol ?? 1; bus.connect(this.out);
    const stepDur = 60 / tr.bpm / 4, len = Math.max(tr.L.len, tr.B.len);
    for (let s = 0; s < len; s++) this._step(tr, s, t0 + s * stepDur, stepDur, bus);
    setTimeout(() => bus.disconnect(), (len * stepDur + 1) * 1000);
  }
  _step(tr, s, t, sd, bus) {
    for (const e of tr.L.ev) if (e.step === s) this._tone(tr.lead, e.f, t, (e.end - e.step) * sd * 0.92, 0.07, bus);
    for (const e of tr.B.ev) if (e.step === s) this._tone(tr.bass, e.f, t, (e.end - e.step) * sd * 0.95, 0.12, bus);
    const dc = tr.d[s % tr.d.length];
    if (dc === "k") this._kick(t, bus); else if (dc === "s") this._noise(t, 0.12, 1800, 0.12, bus); else if (dc === "h") this._noise(t, 0.04, 7000, 0.05, bus);
  }
  _tone(type, f, t, dur, vol, bus) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.setValueAtTime(vol, t + Math.max(0.01, dur - 0.03)); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }
  _kick(t, bus) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(bus); o.start(t); o.stop(t + 0.16);
  }
  _noise(t, dur, hp, vol, bus) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; f.type = "highpass"; f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(bus); src.start(t); src.stop(t + dur + 0.01);
  }
}

export const music = new Music();
export const TRACK_NAMES = Object.keys(TRACKS);
window.__music = music;
