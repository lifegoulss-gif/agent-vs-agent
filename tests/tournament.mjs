import { writeFileSync } from "node:fs";
import { tournament } from "../src/tournament.js";
const t0 = Date.now();
const t = tournament({ seeds: 150 });
const out = { games: t.games, fouls: t.fouls, seconds: (Date.now() - t0) / 1000,
  leaderboard: t.score.map((s) => ({ strategy: s.name, keeps: +(s.value * 100).toFixed(1), creates: +(s.created * 100).toFixed(1), closes: +(s.deals * 100).toFixed(1) })) };
writeFileSync("docs/tournament.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
process.exit(t.fouls ? 1 : 0);
