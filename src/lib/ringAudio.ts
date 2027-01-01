/** Keeps a worker's phone listening like a music app, so a ring can play while the screen is off. */
const RATE = 8000;

function wav(seconds: number, sample: (t: number) => number) {
  const n = RATE * seconds, v = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(sample(i / RATE) * 32767), true);
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
}

let player: HTMLAudioElement | null = null;
let quiet = '', loud = '';
let listener: (on: boolean) => void = () => {};

function play(src: string, title: string) {
  if (!player) return;
  if (player.src !== src) player.src = src;
  void player.play().catch(() => listener(false));
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Eventora OS' });
}

export const ringAudio = {
  get on() { return Boolean(player && !player.paused); },
  watch(fn: (on: boolean) => void) { listener = fn; return () => { listener = () => {}; }; },
  /** Must be called from a tap: phones do not let a page start sound by itself. */
  start() {
    if (!player) {
      quiet = wav(10, (t) => 0.001 * Math.sin(2 * Math.PI * 40 * t));
      loud = wav(2, (t) => (t < 1.4 ? 0.9 * Math.sign(Math.sin(2 * Math.PI * (Math.floor(t * 5) % 2 ? 660 : 880) * t)) : 0));
      player = new Audio();
      player.loop = true;
      player.onplay = () => listener(true);
      player.onpause = () => listener(false);
    }
    play(quiet, 'Waiting for manager’s ring');
  },
  ring() { play(loud, '📞 Your manager is calling'); },
  standby() { if (this.on) play(quiet, 'Waiting for manager’s ring'); },
  stop() { player?.pause(); },
};
