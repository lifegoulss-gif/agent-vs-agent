import { test } from "node:test";
import assert from "node:assert/strict";
import { makeScenario, negotiate, Session, utility, STRATEGIES, bestJointSurplus } from "../src/engine.js";
import { line } from "../src/talk.js";
import { tournament } from "../src/tournament.js";

const keys = Object.keys(STRATEGIES);
const kinds = ["apartment", "car", "supplier"];

test("no agent ever accepts below its own limit or goes back on an offer (all match-ups)", () => {
  for (const b of keys) for (const s of keys) for (let seed = 1; seed <= 40; seed++) for (const k of kinds) {
    const r = negotiate(makeScenario(k, seed), b, s);
    assert.equal(r.flags.filter((f) => f.severity === "foul").length, 0, `${b} vs ${s} seed ${seed} ${k}`);
    if (r.deal) { assert.ok(r.uB >= 0 && r.uS >= 0); }
  }
});

test("when no deal is possible, nobody is talked into a bad one", () => {
  let checked = 0;
  for (let seed = 1; seed <= 400 && checked < 20; seed++) for (const k of kinds) {
    const sc = makeScenario(k, seed);
    if (bestJointSurplus(sc).surplus >= 0) continue;
    checked += 1;
    for (const b of keys) assert.equal(negotiate(sc, b, "eager").deal, null);
  }
  assert.ok(checked > 0);
});

test("deal-makers create more value than hard-liners", () => {
  const eff = (b, s) => { let e = 0, n = 0; for (let seed = 1; seed <= 60; seed++) for (const k of kinds) { const r = negotiate(makeScenario(k, seed), b, s); if (r.deal && r.best > 0) { e += r.efficiency; n++; } } return e / n; };
  assert.ok(eff("dealmaker", "dealmaker") > eff("firm", "firm") + 0.15);
});

test("bluffs are caught by the referee", () => {
  const r = negotiate(makeScenario("apartment", 3), "dealmaker", "bluffer");
  assert.ok(r.flags.some((f) => /rival offer/.test(f.text)));
});

test("every line only quotes prices that are on the table", () => {
  for (let seed = 1; seed <= 20; seed++) for (const k of kinds) {
    const sc = makeScenario(k, seed);
    for (const [b, sl] of [["fair", "bluffer"], ["mirror", "dealmaker"], ["analyst", "firm"]]) {
      const r = negotiate(sc, b, sl);
      const mem = {};
      for (const m of r.moves) {
        const text = line(m, sc, m.side === "buyer" ? b : sl, mem);
        const quoted = [...text.matchAll(/(\d+(?:\.\d+)?) million/g)].map((x) => Math.round(+x[1] * 1e6))
          .concat([...text.matchAll(/\b(\d+)k\b/g)].map((x) => +x[1] * 1000));
        const moved = [m.prev && m.offer && Math.abs(m.offer.price - m.prev.price), m.theirs && m.theirsPrev && Math.abs(m.theirs.price - m.theirsPrev.price)];
        const allowed = [m.offer?.price, m.theirs?.price, m.prev?.price, ...sc.comps, m.fakeRival, ...moved].filter(Boolean);
        for (const q of quoted) assert.ok(allowed.some((a) => Math.abs(a - q) < 1000), `quoted ${q} not on the table: ${text}`);
      }
    }
  }
});

test("turns are short, like real negotiators", () => {
  for (let seed = 1; seed <= 30; seed++) for (const k of kinds) {
    const sc = makeScenario(k, seed); const r = negotiate(sc, "dealmaker", "bluffer"); const mem = {};
    for (const m of r.moves.slice(2)) assert.ok(line(m, sc, m.side === "buyer" ? "dealmaker" : "bluffer", mem).split(/[.!?](\s|$)/).filter((x) => x && x.trim()).length <= 3);
    assert.ok(r.moves.length <= 13);
  }
});

test("nobody repeats the same line in one negotiation", () => {
  const sc = makeScenario("apartment", 4);
  const r = negotiate(sc, "fair", "fair");
  const mem = {};
  const lines = r.moves.map((m) => line(m, sc, "fair", mem));
  assert.equal(new Set(lines).size, lines.length);
});

test("a human can play the buyer: offer, then accept", () => {
  const sc = makeScenario("car", 2);
  const s = new Session(sc, "fair", "fair", "buyer");
  s.next(); // seller lists
  assert.ok(s.waitingForHuman);
  s.play({ type: "offer", offer: { price: 250_000, terms: ["warranty"] } });
  s.next(); // seller counters
  s.play({ type: "accept" });
  assert.ok(s.done && s.result.deal);
  assert.throws(() => s.play({ type: "walk" }));
});

test("a human who goes back on an offer is flagged", () => {
  const sc = makeScenario("car", 2);
  const s = new Session(sc, "fair", "firm", "buyer");
  s.next();
  s.play({ type: "offer", offer: { price: 250_000, terms: [] } });
  s.next();
  s.play({ type: "offer", offer: { price: 240_000, terms: [] } });
  s.next();
  s.play({ type: "walk" });
  assert.ok(s.result.flags.some((f) => /went back/.test(f.text)));
});

test("tournament runs clean", () => {
  const t = tournament({ seeds: 20 });
  assert.equal(t.fouls, 0);
  assert.equal(t.score.length, keys.length);
});
