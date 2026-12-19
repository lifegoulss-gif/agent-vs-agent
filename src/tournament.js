// Round robin: every buyer strategy against every seller strategy on the same random scenarios.
import { STRATEGIES, makeScenario, negotiate } from "./engine.js";

export function tournament({ seeds = 150, kinds = ["apartment", "car", "supplier"] } = {}) {
  const keys = Object.keys(STRATEGIES);
  const cells = {};
  const seat = { buyer: {}, seller: {} };
  for (const k of keys) { seat.buyer[k] = { share: 0, n: 0, deals: 0, games: 0, eff: 0 }; seat.seller[k] = { share: 0, n: 0, deals: 0, games: 0, eff: 0 }; }
  let fouls = 0, games = 0;
  for (const b of keys) for (const s of keys) {
    const c = { share: 0, eff: 0, deals: 0, possible: 0, n: 0 };
    for (let seed = 1; seed <= seeds; seed++) for (const kind of kinds) {
      const r = negotiate(makeScenario(kind, seed), b, s);
      games += 1;
      fouls += r.flags.filter((f) => f.severity === "foul").length;
      c.n += 1;
      if (!r.zopa) continue; // no deal was possible: walking away is correct, don't score it
      c.possible += 1;
      seat.buyer[b].games += 1; seat.seller[s].games += 1;
      if (r.deal) {
        c.deals += 1; c.share += r.buyerShare; c.eff += r.efficiency;
        seat.buyer[b].share += r.buyerShare; seat.buyer[b].deals += 1;
        seat.seller[s].share += 1 - r.buyerShare; seat.seller[s].deals += 1;
        // expected value: share of value created, counting failed deals as zero
        seat.buyer[b].n += r.uB / r.best; seat.seller[s].n += r.uS / r.best;
        seat.buyer[b].eff += r.efficiency; seat.seller[s].eff += r.efficiency;
      }
    }
    cells[`${b}|${s}`] = { share: c.deals ? c.share / c.deals : null, eff: c.deals ? c.eff / c.deals : 0, deal: c.possible ? c.deals / c.possible : 0 };
  }
  const score = keys.map((k) => ({
    key: k, name: STRATEGIES[k].name,
    // average share of the best possible joint value this strategy walks away with, across both seats
    value: (seat.buyer[k].n + seat.seller[k].n) / (seat.buyer[k].games + seat.seller[k].games),
    deals: (seat.buyer[k].deals + seat.seller[k].deals) / (seat.buyer[k].games + seat.seller[k].games),
    created: (seat.buyer[k].eff + seat.seller[k].eff) / (seat.buyer[k].games + seat.seller[k].games),
  })).sort((a, b) => b.value - a.value);
  return { keys, cells, score, fouls, games };
}
