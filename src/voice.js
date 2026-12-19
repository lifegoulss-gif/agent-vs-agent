// Two voices from the visitor's own browser (Web Speech API): no keys, no server.
let voices = [];
const load = () => { voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en")); };
if ("speechSynthesis" in window) { load(); speechSynthesis.onvoiceschanged = load; }
const F = /female|samantha|victoria|karen|moira|tessa|zira|aria|jenny|serena|fiona|google uk english female/i;
const M = /\bmale|daniel|alex|fred|david|guy|ryan|arthur|oliver|rishi|google uk english male/i;
export const canSpeak = () => "speechSynthesis" in window;
export function speak(text, side) {
  return new Promise((resolve) => {
    if (!canSpeak()) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    const pool = voices.filter((v) => (side === "buyer" ? F.test(v.name) && !/\bmale/i.test(v.name) : M.test(v.name) && !F.test(v.name)));
    const v = pool[0] || voices[side === "buyer" ? 0 : Math.min(1, voices.length - 1)];
    if (v) u.voice = v;
    u.rate = 1.05; u.pitch = side === "buyer" ? 1.08 : 0.92;
    u.onend = u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}
export const hush = () => canSpeak() && speechSynthesis.cancel();
