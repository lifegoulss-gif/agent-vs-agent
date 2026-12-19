// Turns moves into what each negotiator says. Every number in a line comes from the move itself,
// so the words can never claim a price or an extra that isn't on the table.
import { STRATEGIES } from "./engine.js";

export const NAMES = { buyer: "Maya", seller: "Karim" };

export function money(n, sc) {
  if ((sc && sc.list < 1_000_000) || Math.abs(n) < 1_000_000) return `AED ${Math.round(n).toLocaleString("en-US")}`;
  const m = n / 1e6;
  return `AED ${m.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")} million`;
}

const listTerms = (ids, sc) => {
  const labels = ids.map((id) => sc.terms.find((t) => t.id === id).label);
  if (labels.length <= 1) return labels[0] || "";
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
};

const pick = (arr, k) => arr[k % arr.length];

export function line(m, sc, strategyKey) {
  const st = STRATEGIES[strategyKey];
  const o = m.offer;
  const buyer = m.side === "buyer";
  if (m.type === "accept") {
    const extras = o.terms.length ? `, including ${listTerms(o.terms, sc)}` : "";
    return `Deal. ${money(o.price, sc)}${extras}. Let's sign.`;
  }
  if (m.type === "walk") return buyer ? "We're too far apart. I'm going to walk away." : "I can't go any lower than that. I'll keep it on the market.";
  if (m.human) return humanLine(m, sc);

  const p = money(o.price, sc);
  const terms = o.terms.length ? listTerms(o.terms, sc) : "";
  const parts = [];

  if (!m.prev) {
    if (!buyer) {
      const comps = sc.comps.map((c) => money(c, sc)).join(", ");
      parts.push(`The asking price is ${p}.`);
      parts.push(`For context, comparable sales came in at ${comps}.`);
      if (terms) parts.push(`I can include ${terms}.`);
    } else {
      parts.push(pick(["Thanks for the details.", "I've done my homework on this one.", "Let's get straight to it."], sc.seed));
      parts.push(`I can offer ${p}${terms ? `, if the deal includes ${terms}` : ""}.`);
    }
    return parts.join(" ");
  }

  const moved = Math.abs(o.price - m.prev.price);
  const gainedTerms = o.terms.filter((t) => !m.prev.terms.includes(t));
  const droppedTerms = m.prev.terms.filter((t) => !o.terms.includes(t));
  const big = moved > sc.list * 0.02;

  if (m.fakeRival) parts.push(buyer ? `To be transparent, I'm also looking at another option at ${money(m.fakeRival, sc)}.` : `To be transparent, I already have another offer at ${money(m.fakeRival, sc)}.`);
  if (st.mirror && m.theirs && moved > 0) parts.push(`You moved, so I'll move by about the same.`);
  else if (moved === 0 && !gainedTerms.length && !droppedTerms.length) parts.push(pick(["I'm holding at my number.", "My position hasn't changed.", "I'll stay where I am."], m.k));
  else if (big) parts.push(pick(["Let's be practical.", "I want to get this done.", "I'll make a real move."], m.k));
  else if (moved > 0) parts.push(pick(["I can move a little.", "A small step from me.", "I can stretch slightly."], m.k));

  if (!buyer && gainedTerms.length) parts.push(`I'll include ${listTerms(gainedTerms, sc)}, but that's reflected in the price: ${p}.`);
  else if (buyer && droppedTerms.length) parts.push(`I can drop the ${listTerms(droppedTerms, sc)}. ${p}${terms ? `, still including ${terms}` : ""}.`);
  else if (buyer && gainedTerms.length) parts.push(`Fine, add the ${listTerms(gainedTerms, sc)} as well. ${p}.`);
  else parts.push(m.final ? `This is my final offer: ${p}${terms ? `, including ${terms}` : ""}.` : `${p}${terms && buyer && m.k % 3 === 0 ? `, same extras` : ""}.`);
  if (m.bluff) parts.push("Okay, one last stretch.");
  return parts.join(" ");
}

function humanLine(m, sc) {
  const o = m.offer;
  return `${money(o.price, sc)}${o.terms.length ? `, including ${listTerms(o.terms, sc)}` : ", no extras"}.`;
}

/** What an agent privately thinks after its move: shown in the "Thinking" column for the curious. */
export function thought(m, sc, strategyKey) {
  if (m.type !== "offer" || m.human) return "";
  const st = STRATEGIES[strategyKey];
  const bits = [];
  if (m.belief != null) bits.push(`I think their limit is about ${money(m.belief, sc)}.`);
  if (st.bluff && m.fakeRival) bits.push("There is no other offer.");
  if (st.bluff && m.final) bits.push("It isn't really final.");
  if (st.bundle === "logroll" && m.side === "seller" && m.offer.terms.length) bits.push("Extras cost me less than they're worth to them.");
  return bits.join(" ");
}
