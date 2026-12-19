# Agent vs Agent

**Two AI negotiators, a buyer and a seller, each with a private limit, try to close one deal while you watch.** They bargain over price *and* extras (parking, furnishing, payment plans, warranties), so a good negotiator can create value instead of just splitting it. A referee flags every bluff. You can take one side yourself.

**[Open it](https://lifegoulss-gif.github.io/agent-vs-agent/)**. It runs in your browser, with no sign-up and no API key. Press **Turn on voices** to hear them argue (free browser voices, or paste an OpenAI key for natural ones).

![A negotiation over a Dubai Marina apartment](docs/assets/negotiation.png)

## How a negotiation works

- **Private information.** Maya (buyer) has a most-she'll-pay; Karim (seller) has a least-he'll-take. Neither sees the other's. You can peek, and when the deal closes the chart reveals the zone where a deal was actually possible.
- **More than price.** Each extra is worth something to the buyer and costs something to the seller, and those numbers differ. If a payment plan is worth AED 60,000 to Maya but only costs Karim AED 38,000, including it creates AED 22,000 of value out of nothing. Hard-liners leave that value on the table.
- **A deadline.** Each side gets 4 to 6 offers, then must accept or walk. In real recorded negotiations, a deal is usually done in a handful of exchanges.
- **A referee.** It flags anyone who offers or accepts worse than their own limit, goes back on an offer, invents a rival bid, or calls an offer "final" and then moves.

Three deals: a AED 2.5 million Dubai Marina apartment, a Land Cruiser, and a 12-month AC maintenance contract. Prices move in round steps (100k on the apartment), because that's how people actually quote. In the contract, the seller *wants* one of the extras (auto-renewal), which flips the usual trade.

## How they talk

The dialogue follows how real negotiators behave, not a script:
- **React first, then offer.** They flinch at a lowball ("How am I supposed to take 1.23 to the owners?"), repeat a tiny concession back ("1.5? That's a very small step."), and thank a real move.
- **Nothing for free.** Concessions are conditional ("If the parking and the furniture are in, I can come up to 1.41").
- **Don't bid against yourself.** If the other side didn't move: "I'm not going to bid against myself."
- **Shrinking moves, then a precise number.** Smaller steps signal a limit, and the deal-makers' last offers are precise figures like AED 1,437,500.
- **Real Dubai detail.** Cash buyer, Form F, the 10% deposit cheque, the 4% DLD fee, GCC-spec cars, RTA transfer at Tasjeel.
- **No repeats.** No sentence is used twice in one negotiation, and a test enforces it.

## How they talk

The dialogue follows what negotiation research and Dubai practice say real negotiators do. Each turn is short, like in recorded negotiations: one reaction or reason, then a number ("That's a small step. Let's meet at 2.4 million."). Each side reacts to the other's move before making its own: it flinches at an anchor and thanks a real concession. Concessions are conditional ("If the payment plan is in, I can come up to…") and get smaller as a side nears its limit. Nobody bids against themselves ("I moved last time and you didn't"). Every justification is concrete: cash buyer, the 4% DLD fee, Form F and the 10% deposit cheque, GCC spec, RTA transfer. No sentence is repeated within a negotiation, and a test enforces that.

## Seven strategies

| Strategy | How it plays |
|---|---|
| Holds firm | Barely moves until the deadline, then concedes fast |
| Eager | Concedes early to get to a deal |
| Fair | Concedes at a steady pace |
| Mirror | Matches every concession the other side makes, no more |
| Bluffer | Invents a competing offer and calls a "final offer" it doesn't mean |
| Deal-maker | Trades extras the other side values more than they cost, and prices them in |
| Reads the room | Estimates the other side's limit from how they move and aims just inside it |

## The tournament

Every strategy plays every other from both seats, on 450 deals each with random private limits: **22,050 negotiations, run in 0.6 seconds, with 0 referee fouls.**

| Strategy | Keeps for itself | Creates (of the best possible) | Closes |
|---|---|---|---|
| Deal-maker | 44.9% | 91.5% | 94.4% |
| Reads the room | 42.4% | 92% | 94.4% |
| Bluffer | 42.2% | 74.3% | 93.8% |
| Mirror | 42.1% | 74.5% | 92.3% |
| Holds firm | 40.7% | 72.1% | 93.8% |
| Fair | 39.8% | 80.8% | 93.8% |
| Eager | 31.1% | 81.1% | 93.8% |

"Keeps" is the share of the best possible deal value a strategy walks away with (failed deals count as zero). "Creates" is how much of that value the pair actually realised.

**What it shows:** with a realistic deadline (4 to 6 offers each), trading extras wins: Deal-makers keep the most *and* create the most value. Hard-liners leave over a quarter of the value unrealised and run out of time. Eager negotiators lose about a third of what they could have kept. Mirror walks away from more possible deals than anyone. That trade-off between claiming value and creating it is the same one I tune in production sales and collections agents.

![The tournament heatmap](docs/assets/tournament.png)

## Guarantees, tested

`npm test` checks, across every match-up and deal type:
- No agent ever offers or accepts worse than its own limit, or goes back on an offer.
- When no deal is possible, no strategy is talked into a bad one.
- **Every price an agent says out loud is actually on the table** (its offer, a comparable sale, or a flagged bluff). The dialogue layer can't make numbers up.
- Bluffs are caught by the referee, and a human who reneges is flagged too.

Building it surfaced a real bug. Rounding offers to the nearest AED 1,000 could push a buyer AED 500 *past its own limit*, and the referee only checked acceptances, so it slipped through. Rounding now always goes in the agent's favour, and the referee checks every offer.

## How it's built

```
src/
  engine.js      scenarios, utilities, the seven strategies, Session (step-by-step, human-playable), referee
  talk.js        turns moves into speech; numbers come only from the move itself
  tournament.js  round robin, both seats
  ui.js          chart (SVG), briefs, transcript, play mode, heatmap
  voice.js       two voices via the browser's Web Speech API
tests/           referee invariants, grounding, human play, tournament
```

Plain ES modules with zero dependencies and no build step. The same engine runs in the browser and in Node for CI.

```bash
npm test
npm run tournament   # writes docs/tournament.json
python3 -m http.server
```

---
Built by **Fathima Inara**. See also [Call Center City](https://github.com/lifegoulss-gif/call-center-city) · [Relay](https://github.com/lifegoulss-gif/relay) · [Workplace Agent](https://github.com/lifegoulss-gif/workplace-agent)
