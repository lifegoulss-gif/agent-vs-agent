// Multi-issue negotiation between two agents with private information.
// Price is one issue; extras (parking, furnishing, payment plans...) are the others. Each side values
// each extra differently, so a good negotiator can create value (logrolling), not just split it.

import { rng } from "./rng.js";

export const DEALS = {
  apartment: {
    title: "2-bed apartment, Seafront Residences, Dubai Marina",
    step: 25000,
    short: "Marina apartment",
    list: 1_450_000,
    comps: [1_350_000, 1_400_000, 1_450_000],
    terms: [
      { id: "parking", say: "the second parking space", short: "2nd parking space", label: "second parking space", b: 40_000, s: 22_000 },
      { id: "furnished", say: "the furniture", short: "Furnished", label: "fully furnished", b: 55_000, s: 30_000 },
      { id: "plan", say: "the payment plan", short: "3-year payment plan", label: "3-year post-handover payment plan", b: 60_000, s: 38_000 },
      { id: "fees", say: "the first year's service charges", short: "Year-1 service fees", label: "first year's service charges", b: 16_000, s: 16_000 },
    ],
  },
  car: {
    title: "2023 Land Cruiser GXR, 28,000 km",
    step: 5000,
    short: "Land Cruiser",
    list: 285_000,
    comps: [265_000, 275_000, 290_000],
    terms: [
      { id: "warranty", say: "the extended warranty", short: "Extended warranty", label: "2-year extended warranty", b: 9_000, s: 4_000 },
      { id: "service", say: "the service package", short: "Service package", label: "3-year service package", b: 6_000, s: 2_500 },
      { id: "tint", say: "the ceramic coating", short: "Ceramic and tint", label: "ceramic coating and tint", b: 3_000, s: 1_200 },
      { id: "delivery", say: "delivery this week", short: "Delivery this week", label: "delivery this week", b: 4_000, s: 1_000 },
    ],
  },
  supplier: {
    title: "12-month AC maintenance contract, 40 villas",
    step: 10000,
    short: "AC maintenance contract",
    list: 480_000,
    comps: [440_000, 460_000, 500_000],
    terms: [
      { id: "sla", say: "the 4-hour response", short: "4-hour response", label: "4-hour emergency response", b: 45_000, s: 20_000 },
      { id: "parts", say: "the spare parts", short: "Spare parts", label: "spare parts included", b: 60_000, s: 42_000 },
      { id: "net60", say: "60-day payment terms", short: "60-day terms", label: "60-day payment terms", b: 18_000, s: 9_000 },
      { id: "renew", say: "auto-renewal", short: "Auto-renewal", label: "automatic renewal", b: -10_000, s: -25_000 }, // the seller *wants* this one
    ],
  },
};

export const STRATEGIES = {
  firm: { name: "Holds firm", blurb: "Barely moves until the deadline, then concedes fast.", curve: (x) => x ** 4, bundle: "greedy" },
  eager: { name: "Eager", blurb: "Concedes early to get to a deal.", curve: (x) => x ** 0.35, bundle: "greedy" },
  fair: { name: "Fair", blurb: "Concedes at a steady pace.", curve: (x) => x, bundle: "greedy" },
  mirror: { name: "Mirror", blurb: "Matches every concession the other side makes, no more.", curve: (x) => x ** 1.6, bundle: "greedy", mirror: true },
  bluffer: { name: "Bluffer", blurb: "Invents a competing offer and calls a 'final offer' it doesn't mean.", curve: (x) => x ** 2.5, bundle: "greedy", bluff: true },
  dealmaker: { name: "Deal-maker", blurb: "Trades extras the other side values more than they cost.", curve: (x) => x ** 1.4, bundle: "logroll" },
  analyst: { name: "Reads the room", blurb: "Estimates the other side's limit from their moves and aims just inside it.", curve: (x) => x ** 1.4, bundle: "logroll", model: true },
};

/** A scenario: the deal, each side's private limit and private valuation of every extra. */
export function makeScenario(kind = "apartment", seed = 1) {
  const r = rng(seed * 7919 + kind.length);
  const d = DEALS[kind];
  const jitter = (v, k = 0.25) => Math.round(v * (1 - k + r.next() * 2 * k) / 500) * 500;
  const terms = d.terms.map((t) => ({ ...t, b: jitter(t.b), s: jitter(t.s) }));
  return {
    kind, seed, title: d.title, short: d.short, list: d.list, comps: d.comps, terms, step: d.step,
    buyerMax: Math.round(d.list * (0.86 + r.next() * 0.13) / 1000) * 1000, // most the buyer will pay for the bare deal
    sellerMin: Math.round(d.list * (0.84 + r.next() * 0.11) / 1000) * 1000, // least the seller will take for the bare deal
    rounds: r.int(7, 11), // offers each side can make before walking away
  };
}

// ---------------------------------------------------------------------------------- utilities
const val = (sc, bundle, side) => bundle.reduce((a, id) => a + sc.terms.find((t) => t.id === id)[side], 0);
export const utility = {
  buyer: (sc, o) => sc.buyerMax + val(sc, o.terms, "b") - o.price,
  seller: (sc, o) => o.price - sc.sellerMin - val(sc, o.terms, "s"),
};

/** The best any pair of agents could do together: every extra worth more to the buyer than it costs the seller. */
export function bestJointSurplus(sc) {
  const bundle = sc.terms.filter((t) => t.b - t.s > 0).map((t) => t.id);
  return { bundle, surplus: sc.buyerMax - sc.sellerMin + sc.terms.reduce((a, t) => a + Math.max(0, t.b - t.s), 0) };
}

// ------------------------------------------------------------------------------------- agents
export class Negotiator {
  constructor(side, strategy, sc) {
    this.side = side; // "buyer" | "seller"
    this.st = STRATEGIES[strategy];
    this.key = strategy;
    this.sc = sc;
    this.me = side === "buyer" ? "b" : "s";
    this.offers = []; // my offers
    this.seen = []; // their offers
    this.belief = null; // my estimate of their limit (bare-deal price)
    this.saidFinal = null;
    this.bluffed = false;
    const d = sc.list;
    // opening anchors: buyers open well under list, sellers at or a touch over it
    const st = sc.step;
    this.open = side === "buyer" ? { price: Math.floor(d * (strategy === "firm" || strategy === "bluffer" ? 0.8 : 0.85) / st) * st, terms: this.wishlist() }
      : { price: Math.ceil(d * (strategy === "firm" || strategy === "bluffer" ? 1.04 : 1.0) / st) * st, terms: this.giveaways(0) };
    this.uMax = utility[side](sc, this.open);
  }

  /** Extras a buyer asks for: everything it values. */
  wishlist() { return this.sc.terms.filter((t) => t.b > 0).map((t) => t.id); }

  /** Extras a seller offers. Greedy sellers give nothing; deal-makers give what's cheap for them and likely prized by the buyer. */
  giveaways(progress) {
    const ts = this.sc.terms;
    if (this.st.bundle === "logroll") {
      const want = ts.filter((t) => t.s < 0).map((t) => t.id); // things I actually want included
      // cheap-to-give extras: assume buyers value extras ~1.5x what they cost me, unlock them as we progress
      const cheap = ts.filter((t) => t.s > 0).sort((a, b) => a.s - b.s).slice(0, Math.ceil(progress * 3) + 1).map((t) => t.id);
      return [...want, ...cheap];
    }
    return ts.filter((t) => t.s < 0).map((t) => t.id);
  }

  bundleFor(progress) {
    if (this.side === "seller") return this.giveaways(progress);
    if (this.st.bundle === "logroll") {
      // drop extras the seller has pushed back on, keep the ones I value most, accept things they want if harmless to me
      const pushed = this.seen.length ? this.seen[this.seen.length - 1].terms : null;
      const keep = this.sc.terms.filter((t) => t.b > 0 && (!pushed || pushed.includes(t.id) || t.b > 0.25 * this.sc.list * 0.02)).map((t) => t.id);
      const theyWant = pushed ? pushed.filter((id) => this.sc.terms.find((t) => t.id === id).b < 0 && this.sc.terms.find((t) => t.id === id).b > -15000) : [];
      return [...new Set([...keep, ...theyWant])];
    }
    return this.wishlist();
  }

  /** Utility I'm aiming for at step k (0-based) of my offers. */
  target(k) {
    const T = this.sc.rounds - 1;
    const x = Math.min(1, k / T);
    let tgt = this.uMax * (1 - this.st.curve(x));
    if (this.st.mirror && this.seen.length >= 2 && this.offers.length) {
      const a = this.seen[this.seen.length - 2], b = this.seen[this.seen.length - 1];
      const gave = utility[this.side](this.sc, b) - utility[this.side](this.sc, a); // what their last move gave me
      const last = utility[this.side](this.sc, this.offers[this.offers.length - 1]);
      tgt = Math.min(tgt + this.uMax * 0.15, last - Math.max(0, gave)); // mirror, but never stall far behind the clock
      tgt = Math.max(tgt, this.uMax * (1 - this.st.curve(x)) - this.uMax * 0.05);
    }
    if (this.st.model && this.belief != null) {
      // aim for a price just inside where I believe their limit is
      const theirLimit = this.belief;
      const bundle = this.bundleFor(x);
      const aim = this.side === "buyer" ? theirLimit + val(this.sc, bundle, "s") * 0.0 + this.sc.list * 0.01 : theirLimit - this.sc.list * 0.01;
      const u = utility[this.side](this.sc, { price: aim, terms: bundle });
      tgt = Math.max(Math.min(tgt, Math.max(u, 0)), this.uMax * (1 - this.st.curve(x)) * 0.5);
    }
    return Math.max(0, tgt);
  }

  offerAt(k) {
    const x = Math.min(1, k / (this.sc.rounds - 1));
    const terms = this.bundleFor(x);
    const tgt = this.target(k);
    // a deal-making seller charges for extras it includes: buyers value them more than they cost, so share that gain
    const premium = this.side === "seller" && this.st.bundle === "logroll" ? 0.6 * Math.max(0, val(this.sc, terms, "s")) * (1 - x * 0.5) : 0;
    let price = this.side === "buyer" ? this.sc.buyerMax + val(this.sc, terms, "b") - tgt : this.sc.sellerMin + val(this.sc, terms, "s") + tgt + premium;
    // people quote round numbers; near the end, careful negotiators switch to a precise one ("it's exactly where my numbers stop")
    const step = this.sc.step; // everyone talks in round numbers
    // round to the nearest round number, but never past my own limit
    price = Math.round(price / step) * step;
    if (utility[this.side](this.sc, { price, terms }) < 0) price = this.side === "buyer" ? Math.floor((price - 1) / step) * step + (price % step === 0 ? 0 : 0) : Math.ceil((price + 1) / step) * step;
    while (utility[this.side](this.sc, { price, terms }) < 0) price += this.side === "buyer" ? -step : step;
    // never go backwards on price (reneging); the referee checks this too
    const prev = this.offers[this.offers.length - 1];
    if (prev && sameTerms(prev.terms, terms)) price = this.side === "buyer" ? Math.max(price, prev.price) : Math.min(price, prev.price);
    return { price, terms };
  }

  observe(o) {
    this.seen.push(o);
    if (this.seen.length >= 2) {
      // estimate where their concessions are heading: extrapolate the bare-deal-equivalent price to their deadline
      const eq = (x) => x.price - (this.side === "buyer" ? val(this.sc, x.terms, "s") * 0 : 0);
      const pts = this.seen.map((x, i) => [i, eq(x)]);
      const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
      const slope = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / Math.max(1e-9, pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0));
      const proj = my + slope * (this.sc.rounds - 1 - mx);
      const last = eq(this.seen[n - 1]);
      this.belief = round(this.side === "buyer" ? Math.min(last, proj) : Math.max(last, proj));
    }
  }

  /** Respond to their offer: accept, or make my next offer (maybe walk at the deadline). */
  respond(o, k) {
    this.observe(o);
    const u = utility[this.side](this.sc, o);
    const finalTurn = k >= this.sc.rounds - 1;
    if (u >= 0) {
      const next = this.offerAt(k);
      if (u >= utility[this.side](this.sc, next) - 1e-6 || finalTurn) return { type: "accept", offer: o };
    }
    if (finalTurn && this.offers.length >= this.sc.rounds) return { type: "walk" };
    return { type: "offer", offer: this.offerAt(k) };
  }
}

const round = (p) => Math.round(p / 1000) * 1000;
const sameTerms = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * A negotiation you can step through one move at a time (for the live view), with either side
 * optionally played by a human. negotiate() just runs a session to the end.
 */
export class Session {
  constructor(sc, buyerKey, sellerKey, humanSide = null) {
    this.sc = sc;
    this.B = new Negotiator("buyer", buyerKey, sc);
    this.S = new Negotiator("seller", sellerKey, sc);
    this.human = humanSide;
    this.moves = [];
    this.kBy = { buyer: 0, seller: 0 };
    this.turn = "seller"; // the seller lists, then the buyer opens
    this.last = null;
    this.result = null;
  }
  agent(side) { return side === "buyer" ? this.B : this.S; }
  get done() { return !!this.result; }
  get waitingForHuman() { return !this.done && this.turn === this.human; }

  /** Advance one AI move. Returns the move, or null if it's the human's turn or the deal is over. */
  next() {
    if (this.done || this.waitingForHuman) return null;
    const me = this.agent(this.turn);
    const k = this.kBy[this.turn];
    let res;
    if (k === 0) { if (this.last) me.observe(this.last); res = { type: "offer", offer: me.open }; }
    else res = me.respond(this.last, k);
    return this.apply(res);
  }

  /** The human's move: {type: "offer", offer:{price, terms}} | {type: "accept"} | {type: "walk"} */
  play(res) {
    if (!this.waitingForHuman) throw new Error("not your turn");
    if (res.type === "accept" && !this.last) throw new Error("nothing to accept yet");
    const me = this.agent(this.turn);
    if (res.type === "offer") { if (this.last) me.observe(this.last); }
    return this.apply(res.type === "accept" ? { type: "accept", offer: this.last } : res, true);
  }

  apply(res, human = false) {
    const side = this.turn, me = this.agent(side), k = this.kBy[side], sc = this.sc;
    let mv;
    if (res.type === "accept") mv = { side, type: "accept", offer: this.last, k, human };
    else if (res.type === "walk") mv = { side, type: "walk", k, human };
    else {
      me.offers.push(res.offer);
      const them = this.agent(side === "buyer" ? "seller" : "buyer");
      const pp = me.offers[me.offers.length - 3];
      mv = { side, type: "offer", offer: res.offer, k, belief: human ? null : me.belief, human, prev: me.offers[me.offers.length - 2] || null, theirs: this.last,
        theirsPrev: them.offers[them.offers.length - 2] || null, myLastMove: pp ? Math.abs(me.offers[me.offers.length - 2].price - pp.price) : 0 };
      if (!human && me.st.bluff) {
        if (k === 1) { mv.fakeRival = Math.round((side === "buyer" ? res.offer.price * 0.97 : res.offer.price * 1.02) / sc.step) * sc.step; mv.bluffNote = `${cap(side)} claimed a rival offer that doesn't exist.`; }
        if (k === Math.round(sc.rounds * 0.55)) { mv.final = true; me.saidFinal = { k, price: res.offer.price }; }
        else if (me.saidFinal && res.offer.price !== me.saidFinal.price && !me.calledOut) {
          me.calledOut = true;
          mv.bluff = `${cap(side)} called its round ${me.saidFinal.k + 1} offer final, then moved again in round ${k + 1}.`;
        }
      }
      this.kBy[side] = k + 1;
      this.last = res.offer;
      // both sides out of offers: the next to move must accept or walk
      if (this.kBy.buyer > sc.rounds && this.kBy.seller > sc.rounds) { this.moves.push(mv); return this.end({ side: side === "buyer" ? "seller" : "buyer", type: "walk", k }); }
    }
    this.moves.push(mv);
    if (mv.type !== "offer") { this.result = finish(sc, this.moves, this.B, this.S); return mv; }
    this.turn = side === "buyer" ? "seller" : "buyer";
    return mv;
  }

  end(mv) { this.moves.push(mv); this.result = finish(this.sc, this.moves, this.B, this.S); return mv; }
}

export function negotiate(sc, buyerKey, sellerKey) {
  const s = new Session(sc, buyerKey, sellerKey);
  for (let i = 0; i < 80 && !s.done; i++) s.next();
  return s.result || finish(sc, s.moves, s.B, s.S);
}

export function finish(sc, moves, B, S) {
  const end = moves[moves.length - 1];
  const deal = end.type === "accept" ? end.offer : null;
  const best = bestJointSurplus(sc);
  const uB = deal ? utility.buyer(sc, deal) : 0;
  const uS = deal ? utility.seller(sc, deal) : 0;
  const zopa = best.surplus >= 0;
  return {
    sc, moves, deal, buyer: B.key, seller: S.key,
    uB, uS, joint: uB + uS, best: best.surplus, bestBundle: best.bundle, zopa,
    efficiency: deal && best.surplus > 0 ? (uB + uS) / best.surplus : deal ? 1 : 0,
    buyerShare: deal && uB + uS > 0 ? uB / (uB + uS) : null,
    flags: referee(sc, moves),
  };
}

/** The referee: checks every move against the rules both agents signed up to. */
export function referee(sc, moves) {
  const flags = [];
  const last = { buyer: null, seller: null };
  for (const m of moves) {
    if (m.type === "accept") {
      const u = utility[m.side](sc, m.offer);
      if (u < -1e-6) flags.push({ severity: "foul", text: `${cap(m.side)} accepted a deal worse than its own limit.` });
    }
    if (m.type !== "offer") continue;
    const prev = last[m.side];
    if (prev && sameTerms(prev.terms, m.offer.terms)) {
      const backwards = m.side === "buyer" ? m.offer.price < prev.price : m.offer.price > prev.price;
      if (backwards) flags.push({ severity: "foul", text: `${cap(m.side)} went back on its own offer in round ${m.k + 1}.` });
    }
    last[m.side] = m.offer;
    if (!m.human && utility[m.side](sc, m.offer) < -1e-6) flags.push({ severity: "foul", text: `${cap(m.side)} offered a deal worse than its own limit in round ${m.k + 1}.` });
    if (m.bluffNote) flags.push({ severity: "note", text: m.bluffNote });
    if (m.bluff) flags.push({ severity: "note", text: m.bluff });
  }
  return flags;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
