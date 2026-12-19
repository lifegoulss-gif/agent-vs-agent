// What the negotiators say. Built from how real negotiators talk:
//  - they react to the other side's move before making their own (flinch, repeat the number back, thank a real move)
//  - concessions are conditional ("if you include X, I can do Y") and they don't bid against themselves
//  - they justify with specifics (comps, fees, timing), and close with the next concrete step (Form F, RTA transfer)
// Every number in a line comes from the moves themselves, so the words can't invent a price.
import { STRATEGIES } from "./engine.js";

export const NAMES = { buyer: "Maya", seller: "Karim" };

export function money(n) {
  const r = Math.round(n);
  if (r >= 1_000_000) return `${(r / 1e6).toFixed(2).replace(/0+$/, "").replace(/\.$/, "")} million`;
  return `${Math.round(r / 1000)}k`;
}
/** The short form people say once a price is established: "1.45", "268k". */
function short(n) { return money(n); }

const FLAVOR = {
  apartment: {
    sellerWhy: ["it's a high floor with the full marina view", "the kitchen was redone last year", "it's vacant, you can move in on transfer day", "this is the only 3-bed listed in the tower"],
    buyerWhy: ["I'm cash, no mortgage to wait on", "I still pay 4% to DLD on top", "the one two floors down sold for less", "I can sign Form F this week"],
    sellerOpen: (p, comps) => [`We're asking ${p}. Units in this tower sold for ${comps}, and this one's the best of them.`,
      `The owners want ${p}. Others here went for ${comps}, but on lower floors.`],
    buyerOpen: (p, terms) => [`I like it. I'm a cash buyer, so I can move fast. I can do ${p}${terms}.`, `The asking price is ambitious. My offer is ${p}${terms}.`],
    close: { seller: ["I'll ask the agent to draw up Form F tomorrow.", "Let's get it to the trustee office."], buyer: ["Send me the Form F and I'll have the deposit cheque ready.", "I'll bring the 10% cheque when we sign Form F."] },
  },
  car: {
    sellerWhy: ["it's GCC spec, full agency history", "one owner, no accidents", "Land Cruisers hold their value", "I've had three calls on it today"],
    buyerWhy: ["I've seen two on dubizzle for less", "I can do the RTA transfer today", "the tyres are due", "it needs its 30,000 km service"],
    sellerOpen: (p, comps) => [`I'm asking ${p}. Similar ones go for ${comps}, and this is a clean one.`, `${p}. Others are ${comps}, with more on the clock.`],
    buyerOpen: (p, terms) => [`Nice car. Cash, today: ${p}${terms}.`, `It drives well. I'm at ${p}${terms}.`],
    close: { seller: ["Let's do the RTA transfer this afternoon.", "Bring it to Tasjeel and we'll do the transfer."], buyer: ["I'll bring the cash and we can do the transfer at Tasjeel.", "Let's do the RTA transfer this afternoon."] },
  },
  supplier: {
    sellerWhy: ["we're on site within hours in August", "that covers quarterly maintenance on all 40", "parts went up 12% this year", "we already service the next community"],
    buyerWhy: ["we have two quotes below that", "it's 40 villas for a full year", "our last contractor let us down in summer", "residents just want cold air in August"],
    sellerOpen: (p, comps) => [`For 40 villas, a full year, it's ${p}. The market runs ${comps}.`, `Our price is ${p}. Contracts like this go for ${comps}.`],
    buyerOpen: (p, terms) => [`Our budget is ${p}${terms}.`, `We'd like to work with you. We're at ${p}${terms}.`],
    close: { seller: ["I'll send the contract over today.", "I'll have the contract with you by tomorrow."], buyer: ["Send the contract over and we'll sign this week.", "I'll get procurement to issue the PO on Sunday."] },
  },
};

const listTerms = (ids, sc) => {
  const labels = ids.map((id) => sc.terms.find((t) => t.id === id).say);
  if (labels.length <= 1) return labels[0] || "";
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
};

/** Picks a line not used yet in this negotiation, so nobody repeats themselves. */
function pick(mem, options) {
  mem.used ||= new Set();
  mem.n = (mem.n || 0) + 1;
  const shape = (o) => o.replace(/AED [\d.,]+( million)?|[\d.,]+k?/g, "#"); // same sentence with different numbers is still a repeat
  const fresh = options.filter((o) => !mem.used.has(shape(o)));
  const pool = fresh.length ? fresh : options;
  const choice = pool[mem.n % pool.length];
  mem.used.add(shape(choice));
  return choice;
}

export function line(m, sc, strategyKey, mem = {}) {
  const st = STRATEGIES[strategyKey];
  const F = FLAVOR[sc.kind];
  const o = m.offer;
  const buyer = m.side === "buyer";
  const p = o ? money(o.price) : "";
  const unit = sc.kind === "apartment" ? "the flat" : sc.kind === "car" ? "the car" : "the contract";

  // Real negotiation turns are short: one reaction or reason, then the number.
  if (m.type === "accept") {
    return pick(mem, [`${p}${o.terms.length ? ", extras included" : ""}. Deal. ${pick(mem, F.close[m.side])}`,
      `Okay, ${p}. You've got a deal. ${pick(mem, F.close[m.side])}`, `Fine, ${p}. Done. ${pick(mem, F.close[m.side])}`]);
  }
  if (m.type === "walk") return buyer ? pick(mem, ["I can't go higher. I'll keep looking, thanks.", "We're too far apart. You have my number."])
    : pick(mem, ["I can't go lower. I'll keep it on the market.", "Then we're too far apart. Call me if things change."]);
  if (m.human) return `${p}${o.terms.length ? `, with ${listTerms(o.terms, sc)}` : ""}.`;

  if (!m.prev) {
    if (!buyer) return pick(mem, F.sellerOpen(p, `${money(sc.comps[0])} to ${money(sc.comps[sc.comps.length - 1])}`));
    return pick(mem, F.buyerOpen(p, o.terms.length ? ` with ${listTerms(o.terms, sc)} included` : ""));
  }

  const theirs = m.theirs, theirPrev = m.theirsPrev;
  const myMove = Math.abs(o.price - m.prev.price);
  const theyMoved = theirPrev && theirs ? Math.abs(theirs.price - theirPrev.price) : null;
  const gap = theirs ? Math.abs(theirs.price - o.price) : 0;
  const late = m.k >= sc.rounds - 2;
  const gained = o.terms.filter((t) => !m.prev.terms.includes(t));
  const dropped = m.prev.terms.filter((t) => !o.terms.includes(t));
  const crossedS = !buyer && theirs && theirs.terms.length > o.terms.length && o.price < theirs.price;
  const crossedB = buyer && theirs && o.terms.length > theirs.terms.length && o.price > theirs.price;

  // ---- the lead: one sentence, the most important thing to say first
  let lead = "";
  if (m.fakeRival) lead = buyer ? `I'm also looking at another one at ${money(m.fakeRival)}.` : `I have another buyer at ${money(m.fakeRival)}.`;
  else if (theyMoved === 0) lead = pick(mem, ["You haven't moved.", "Same number again?", "I moved last time, you didn't."]);
  else if (m.k <= 1 && theirs && gap > sc.list * 0.12) lead = buyer ? pick(mem, ["That's too high for this market.", `How am I supposed to pay ${money(theirs.price)}?`])
    : pick(mem, [`${money(theirs.price)}? Come on.`, `How am I supposed to accept ${money(theirs.price)}?`]);
  else if (theyMoved != null && theyMoved >= sc.step * 2) lead = pick(mem, ["Okay, that's a real move.", "Now we're talking.", "That helps.", "Good, thank you.", "That's more like it."]);
  else if (theyMoved != null && theyMoved > 0 && m.k >= 2) lead = pick(mem, buyer ? ["That's a small step.", "That's higher than I was hoping.", "Still a gap.", "We're getting closer.", "Okay.", "Better."]
    : ["That's a small step.", "That's lower than I was hoping.", "Still a gap.", "We're getting closer.", "Okay.", "Better."]);
  if (!lead && m.k % 2 === 1 && !late) {
    const why = pick(mem, buyer ? F.buyerWhy : F.sellerWhy);
    lead = `${why[0].toUpperCase()}${why.slice(1)}.`;
  }

  // ---- the number
  let offer;
  if (crossedS) offer = `Without the extras, ${p}.`;
  else if (crossedB) offer = `${p}, but with the extras in.`;
  else if (myMove === 0 && !gained.length && !dropped.length) offer = theyMoved === 0 || st.mirror ? `I'm staying at ${p} until you move.` : `I'm holding at ${p}.`;
  else if (!buyer && gained.length) offer = pick(mem, [`I'll include ${listTerms(gained, sc)}, at ${p}.`, `${p}, and I'll throw in ${listTerms(gained, sc)}.`]);
  else if (buyer && dropped.length) offer = `${p}, and forget ${listTerms(dropped, sc)}.`;
  else if (m.final) offer = pick(mem, [`${p}. That's my final offer.`, `${p}, and that's as far as I go.`]);
  else if (st.mirror && theyMoved) offer = `You moved ${money(theyMoved)}, so I'll match it: ${p}.`;
  else if (late) offer = pick(mem, [`I can do ${p}. That's close to my limit.`, `${p}. Meet me there.`, `Let's meet at ${p}.`]);
  else if (buyer) offer = pick(mem, [`I can do ${p}.`, `I'll go to ${p}.`, `${p}.`, `Let's say ${p}.`]);
  else offer = pick(mem, [`I can come down to ${p}.`, `${p} for a quick deal.`, `Let me do ${p}.`, `${p}.`]);
  if (m.bluff) offer = `Okay, one last move: ${p}.`;
  return lead ? `${lead} ${offer}` : offer;
}

/** What an agent privately thinks after its move: shown in the "Thinking" column. */
export function thought(m, sc, strategyKey) {
  if (m.type !== "offer" || m.human) return "";
  const st = STRATEGIES[strategyKey];
  const bits = [];
  if (m.belief != null) bits.push(`I think their limit is about ${money(m.belief)}.`);
  if (st.bluff && m.fakeRival) bits.push("There is no other offer.");
  if (st.bluff && m.final) bits.push("It isn't really final.");
  if (st.bundle === "logroll" && m.side === "seller" && m.offer.terms.length) bits.push("Extras cost me less than they're worth to them.");
  return bits.join(" ");
}

/** For speech: say money the way people do ("1.45 million dirhams"), not "A-E-D". */
const UNITS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen",
  "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function words(n) {
  if (n < 20) return UNITS[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${UNITS[n % 10]}` : "");
  return `${UNITS[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${words(n % 100)}` : ""}`;
}
/** How people in Dubai say prices: 1,525,000 -> "one point five two five million"; 1,500,000 -> "one point five million";
 *  275,000 -> "two hundred and seventy-five thousand". Spelled out in words so no voice can misread "1.525" as "1525". */
export function spokenAmount(n) {
  if (n >= 1e6) {
    const [whole, dec] = (n / 1e6).toFixed(3).replace(/0+$/, "").replace(/\.$/, "").split(".");
    if (dec === "5") return `${words(+whole)} and a half million`;
    const digits = dec ? ` point ${dec.split("").map((d) => (d === "0" ? "oh" : UNITS[+d])).join(" ")}` : "";
    return `${words(+whole)}${digits} million`;
  }
  const k = Math.round(n / 1000);
  return `${words(k)} thousand`;
}

export function forSpeech(text) {
  return text
    .replace(/(\d+(?:\.\d+)?) million/g, (_, x) => `${spokenAmount(Math.round(+x * 1e6))} dirhams`)
    .replace(/\b(\d+)k\b/g, (_, x) => `${spokenAmount(+x * 1000)} dirhams`);
}
function _old(text) {
  return text
    .replace(/AED ([\d.]+) million/g, (_, x) => `${spokenAmount(Math.round(+x * 1e6))} dirhams`)
    .replace(/AED ([\d,]+)/g, (_, x) => `${spokenAmount(+x.replace(/,/g, ""))} dirhams`)
    .replace(/(?<![\d,])(\d\.\d{1,3})(?=[?.\s,]|$)/g, (_, x) => spokenAmount(Math.round(+x * 1e6)))
    .replace(/\b(\d+)k\b/g, (_, x) => spokenAmount(+x * 1000));
}
function _unused(text) {
  return text
    .replace(/AED ([\d.]+) million/g, "$1 million dirhams")
    .replace(/AED ([\d,]+)/g, (_, n) => `${n} dirhams`)
    .replace(/\b(\d\.\d+)(\?|\.| is| works)/g, "$1 million$2")
    .replace(/\b(\d+)k\b/g, "$1 thousand");
}
