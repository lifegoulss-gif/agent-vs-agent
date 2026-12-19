// What the negotiators say. Built from how real negotiators talk:
//  - they react to the other side's move before making their own (flinch, repeat the number back, thank a real move)
//  - concessions are conditional ("if you include X, I can do Y") and they don't bid against themselves
//  - they justify with specifics (comps, fees, timing), and close with the next concrete step (Form F, RTA transfer)
// Every number in a line comes from the moves themselves, so the words can't invent a price.
import { STRATEGIES } from "./engine.js";

export const NAMES = { buyer: "Maya", seller: "Karim" };

export function money(n) {
  const r = Math.round(n);
  if (r >= 1_000_000 && r % 5000 === 0) return `AED ${(r / 1e6).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")} million`;
  return `AED ${r.toLocaleString("en-US")}`;
}
/** The short form people say once a price is established: "1.45", "268k". */
function short(n) {
  if (n >= 1_000_000 && n % 5000 === 0) return (n / 1e6).toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  if (n < 1_000_000 && n % 1000 === 0) return `${n / 1000}k`;
  return money(n);
}

const FLAVOR = {
  apartment: {
    sellerWhy: ["it's a high floor with the full marina view, which none of those comparables have",
      "the owners redid the kitchen last year, so there's nothing to spend on day one",
      "it's vacant, so you can move in the day of transfer",
      "two-beds in this tower barely come up; this is the only one listed"],
    buyerWhy: ["I'm a cash buyer, so there's no bank valuation and no waiting on a mortgage",
      "I still have the 4% DLD fee and the agency commission on top of whatever we agree",
      "the unit two floors down sold for less with the same layout",
      "I can sign Form F this week and hand over the 10% deposit cheque"],
    sellerOpen: (p, comps) => [`Thanks for coming to see it. We're asking ${p}. Recent sales in the tower were ${comps}, and this one's in better condition than any of them.`,
      `The owners are asking ${p}. I'll be straight with you: comparables went for ${comps}, but those were lower floors.`],
    buyerOpen: (p, terms) => [`It's a lovely unit. I'm a cash buyer and I can move quickly, so let's find a number. I can do ${p}${terms}.`,
      `I like it, but the asking price is ambitious for this market. My offer is ${p}${terms}.`],
    close: { seller: ["I'll ask the agent to draw up Form F tomorrow.", "Let's get it to the trustee office."], buyer: ["Send me the Form F and I'll have the deposit cheque ready.", "I'll bring the 10% cheque when we sign Form F."] },
  },
  car: {
    sellerWhy: ["it's GCC spec with full agency service history", "it's one owner, no accidents, and still under the factory warranty",
      "Land Cruisers hold their value here better than anything else on the road", "I've had three calls on it since this morning"],
    buyerWhy: ["I've seen two GXRs on dubizzle for less, both under 30,000 km", "I can pay cash and do the RTA transfer today",
      "the tyres are due, and that's a few thousand straight away", "it's due its 30,000 km service, which isn't cheap at the agency"],
    sellerOpen: (p, comps) => [`It's a clean car. I'm asking ${p}, and honestly that's fair: similar ones have gone for ${comps}.`,
      `I'm asking ${p}. You won't find a cleaner one; the others you've seen at ${comps} have more on the clock.`],
    buyerOpen: (p, terms) => [`Nice car. I'm ready to buy today, cash. ${p}${terms}.`, `It drives well. But I've done my homework, and I'm at ${p}${terms}.`],
    close: { seller: ["Let's do the RTA transfer this afternoon.", "Bring it to Tasjeel and we'll do the transfer."], buyer: ["I'll bring the cash and we can do the transfer at Tasjeel.", "Let's do the RTA transfer this afternoon."] },
  },
  supplier: {
    sellerWhy: ["our technicians reach site within hours in August, when it actually matters", "that price covers quarterly preventive maintenance on all 40 villas",
      "parts went up 12% this year and I can't absorb that", "we already maintain three communities next to yours, so we know these units"],
    buyerWhy: ["we have two other quotes below that", "our residents don't care about your costs, they care about cold air in August",
      "it's a 12-month commitment for 40 villas, so there's real volume here", "last year's contractor left us waiting two days in the summer, and I won't repeat that"],
    sellerOpen: (p, comps) => [`For 40 villas, full year, our price is ${p}. Contracts of this size in the area run ${comps}.`,
      `Our proposal is ${p}. That's in line with the market, ${comps}, with a better response time.`],
    buyerOpen: (p, terms) => [`Thanks for the proposal. Our budget is ${p}${terms}.`, `We'd like to work with you, but we're at ${p}${terms}.`],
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
  const extrasOf = (offer) => (offer.terms.length ? `, including ${listTerms(offer.terms, sc)}` : "");

  if (m.type === "accept") {
    return pick(mem, [
      `Okay. ${p}${extrasOf(o)}. We have a deal. ${pick(mem, F.close[m.side])}`,
      `You know what, ${short(o.price)} works. Deal. ${pick(mem, F.close[m.side])}`,
      `Fine. ${p}${extrasOf(o)}, done. ${pick(mem, F.close[m.side])}`,
    ]);
  }
  if (m.type === "walk") {
    return buyer ? pick(mem, ["I've gone as far as I can. Thanks for your time, but I'll keep looking.", "We're too far apart. If anything changes on your side, you have my number."])
      : pick(mem, ["Then we're too far apart. I'll keep it on the market; call me if anything changes.", "I can't go there. Thanks for your interest, genuinely."]);
  }
  if (m.human) return `${p}${extrasOf(o)}.`;

  // ---- opening lines
  if (!m.prev) {
    if (!buyer) return pick(mem, F.sellerOpen(p, sc.comps.map((c) => short(c)).join(", ")));
    const terms = o.terms.length ? `, if that includes ${listTerms(o.terms, sc)}` : "";
    return pick(mem, F.buyerOpen(p, terms));
  }

  const parts = [];
  const theirs = m.theirs; // the offer I'm answering
  const theirPrev = m.theirsPrev; // their offer before that
  const myMove = Math.abs(o.price - m.prev.price);
  const myLastMove = m.myLastMove || 0;
  const theyMoved = theirPrev && theirs ? Math.abs(theirs.price - theirPrev.price) : null;
  const gap = theirs ? Math.abs(theirs.price - o.price) : 0;
  const late = m.k >= sc.rounds - 3;
  const gained = o.terms.filter((t) => !m.prev.terms.includes(t));
  const dropped = m.prev.terms.filter((t) => !o.terms.includes(t));

  // 1. react to what they just did
  if (theyMoved === 0) {
    parts.push(pick(mem, myLastMove > 0 || myMove > 0 ? ["You haven't moved since your last number.", "I moved last time and you didn't.", "Same number again?"]
      : ["You haven't moved since your last number.", "That's the same number as before.", "Same number again?", "We're both standing still."]));
  } else if (theyMoved != null && theyMoved > sc.list * 0.02) {
    parts.push(pick(mem, ["Okay, that's a real move. Thank you.", "Now we're getting somewhere.", "I appreciate that.", "Good. That helps.", "That's more like it.", "Right, we're closer."]));
  } else if (theyMoved != null && theyMoved > 0 && theyMoved <= sc.list * 0.006) {
    parts.push(pick(mem, [`${short(theirs.price)}? That's a very small step.`, `Only ${money(theyMoved).replace("AED ", "")} more?`, `${short(theirs.price)}. Hm.`]));
  } else if (m.k <= 2 && theirs && gap > sc.list * 0.1) {
    parts.push(buyer
      ? pick(mem, [`${short(theirs.price)} is a lot for this market.`, `How am I supposed to get to ${short(theirs.price)}?`])
      : pick(mem, [`${short(theirs.price)}? That's well under what these sell for.`, sc.kind === "apartment" ? `How am I supposed to take ${short(theirs.price)} to the owners?` : `How am I supposed to accept ${short(theirs.price)}?`]));
  }

  // 2. bluffs and labels
  if (m.fakeRival) {
    parts.push(buyer ? `I'll be honest, I'm also looking at another one at ${money(m.fakeRival)}.` : `I'll be honest, I have another party at ${money(m.fakeRival)}.`);
  }
  const prized = sc.terms.slice().sort((a, b) => b.b - a.b)[0];
  if (!buyer && m.k === 3 && theirs?.terms.includes(prized.id) && !mem.labelled) {
    mem.labelled = true;
    parts.push(`It sounds like ${prized.say} matters to you more than the headline price.`);
  }

  // 3. a reason, now and then
  mem.reasons ||= { buyer: 0, seller: 0 };
  if (m.k <= sc.rounds - 3 && mem.reasons[m.side] < 3 && m.k % 2 === 1) {
    mem.reasons[m.side] += 1;
    const why = pick(mem, buyer ? F.buyerWhy : F.sellerWhy);
    parts.push(`${why[0].toUpperCase()}${why.slice(1)}.`);
  }

  // 4. the offer itself
  const nearMid = theirs && Math.abs(o.price - (m.prev.price + theirs.price) / 2) < sc.list * 0.004;
  const precise = o.price % sc.step !== 0;
  const crossedS = !buyer && theirs && theirs.terms.length > o.terms.length && o.price < theirs.price;
  const crossedB = buyer && theirs && o.terms.length > theirs.terms.length && o.price > theirs.price;
  if (crossedS) {
    parts.push(pick(mem, [`Without the extras, I can do ${p}. With all of them, ${short(theirs.price)} doesn't work for me.`,
      `Take the extras out and it's ${p}. They cost me real money.`]));
  } else if (crossedB) {
    parts.push(pick(mem, [`I'll pay ${p}, but at that price I want the extras in.`, `${p}, extras included. That's the deal I can sign.`]));
  } else if (myMove === 0 && !gained.length && !dropped.length) {
    parts.push(theyMoved === 0 || st.mirror
      ? pick(mem, [`I'm not going to bid against myself. I'm at ${short(o.price)}.`, `I'm staying at ${short(o.price)} until I see something from you.`])
      : pick(mem, [`I'm holding at ${short(o.price)}.`, `${short(o.price)} is still my number.`]));
  } else if (!buyer && gained.length) {
    parts.push(pick(mem, [`If it helps, I can include ${listTerms(gained, sc)}. But then I need ${p}.`,
      `I'll throw in ${listTerms(gained, sc)}, and we meet at ${p}.`, `What if I include ${listTerms(gained, sc)} at ${p}?`]));
  } else if (buyer && dropped.length) {
    parts.push(pick(mem, [`If you can do ${p}, I'll let go of ${listTerms(dropped, sc)}.`, `Forget ${listTerms(dropped, sc)}. ${p}.`]));
  } else if (st.mirror && theyMoved) {
    parts.push(`You came ${buyer ? "down" : "up"} ${money(theyMoved).replace("AED ", "")}, so I'll match it: ${p}.`);
  } else if (m.final) {
    parts.push(pick(mem, [`This is as far as I can go: ${p}.`, `${p}. That's my final offer.`]));
  } else if (precise) {
    parts.push(pick(mem, [`${p}. That number isn't random; it's exactly where my numbers stop working.`, `${p}. I've done the maths and there's nothing left after that.`]));
  } else if (nearMid && late) {
    parts.push(`Let's meet in the middle: ${p}.`);
  } else if (myLastMove && myMove < myLastMove * 0.7 && late) {
    parts.push(pick(mem, [`I can do ${p}, but I'm close to my limit now.`, `${p}. I don't have much room left.`, `A smaller step this time: ${p}.`]));
  } else if (buyer) {
    const opts = [`I can stretch to ${p}.`, `Let's say ${p}.`, `${p} is where I can be today.`, `I'll go to ${p}.`, `Come on, ${p} is a fair number.`];
    if (o.terms.length) opts.unshift(`If ${listTerms(o.terms, sc)} ${o.terms.length > 1 ? "are" : "is"} in, I can come up to ${p}.`);
    parts.push(pick(mem, opts));
  } else {
    parts.push(pick(mem, [`I can come down to ${p}.`, `For a quick deal, ${p}.`, sc.kind === "apartment" ? `I'll take ${p} to the owners.` : `I could live with ${p}.`, `${p}, and that's a good price.`, `Let me do ${p}.`]));
  }
  if (m.bluff) parts.push("I know I said final. This really is it.");
  // when the two offers carry different extras, the prices aren't comparable: say what this number includes
  const differs = !crossedS && !crossedB && theirs && (theirs.terms.length !== o.terms.length || theirs.terms.some((t) => !o.terms.includes(t)));
  const mentioned = gained.length || dropped.length;
  mem.stated ||= {};
  const saidAlready = o.terms.length && parts.join(" ").includes(listTerms(o.terms.slice(0, 1), sc));
  if (differs && !mentioned && !saidAlready && !(mem.stated[m.side] >= m.k - 2)) {
    mem.stated[m.side] = m.k;
    const last = parts.length - 1;
    const tail = o.terms.length ? (o.terms.length === sc.terms.length ? " That's with all the extras." : ` That's with ${listTerms(o.terms, sc)}.`) : " That's for the unit as it is, no extras.";
    parts[last] = parts[last] + (sc.kind === "apartment" ? tail : tail.replace("the unit", sc.kind === "car" ? "the car" : "the contract"));
  }
  return parts.join(" ");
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
    const digits = dec ? ` point ${dec.split("").map((d) => (d === "0" ? "oh" : UNITS[+d])).join(" ")}` : "";
    return `${words(+whole)}${digits} million`;
  }
  const k = Math.round(n / 1000);
  return `${words(k)} thousand`;
}

export function forSpeech(text) {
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
