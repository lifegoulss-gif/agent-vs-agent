import { STRATEGIES, makeScenario, Session, utility, bestJointSurplus } from "./engine.js";
import { line, thought, money, NAMES, forSpeech } from "./talk.js";
import { tournament } from "./tournament.js";
import { speak, hush, canSpeak, setKey, hasKey } from "./voice.js";

const $ = (s) => document.querySelector(s);
const NS = "http://www.w3.org/2000/svg";
const keys = Object.keys(STRATEGIES);
const qs = new URLSearchParams(location.search);
let seed = +(qs.get("seed") || 3);
let session = null, sc = null, timer = null, run = 0;
let T = null;
const reveal = { buyer: false, seller: false };
const thoughts = { buyer: "", seller: "" };

// ------------------------------------------------------------------------------------- setup
for (const sel of ["#buyer-strategy", "#seller-strategy"]) {
  $(sel).innerHTML = keys.map((k) => `<option value="${k}">${STRATEGIES[k].name}</option>`).join("");
}
$("#buyer-strategy").value = qs.get("buyer") || "dealmaker";
$("#seller-strategy").value = qs.get("seller") || "bluffer";
let voiceOn = false;
let mem = {};
$("#voice").addEventListener("click", () => {
  voiceOn = !voiceOn;
  $("#voice").setAttribute("aria-pressed", voiceOn);
  $("#voice").textContent = voiceOn ? (hasKey() ? "Voices on (natural)" : "Voices on") : "Turn on voices";
  if (!voiceOn) hush(); else if (session?.done) start();
});
$("#key-form").addEventListener("submit", (e) => {
  e.preventDefault(); setKey($("#key").value); $("#key").value = "";
  $("#voice-note").textContent = hasKey() ? "Natural voices are on for this tab." : "Key cleared.";
  if (voiceOn) $("#voice").textContent = "Voices on (natural)";
});

const dealKind = () => document.querySelector("input[name=deal]:checked").value;
const mode = () => $("#mode").value;

function start() {
  hush(); clearTimeout(timer); run += 1;
  sc = makeScenario(dealKind(), seed);
  const human = mode() === "watch" ? null : mode();
  session = new Session(sc, $("#buyer-strategy").value, $("#seller-strategy").value, human);
  reveal.buyer = human === "buyer"; reveal.seller = human === "seller";
  thoughts.buyer = thoughts.seller = "";
  $("#deal-title").textContent = sc.title;
  $("#talk").innerHTML = "";
  mem = {};
  $("#score").hidden = true;
  $("#go").textContent = "Restart";
  renderCards(); drawChart();
  step(run);
}

// --------------------------------------------------------------------------------- the loop
async function step(myRun) {
  if (myRun !== run || !session || session.done) return;
  if (session.waitingForHuman) { showYou(); return; }
  $("#you").hidden = true;
  const m = session.next();
  if (!m) return;
  await show(m, myRun);
  if (myRun !== run) return;
  if (session.done) return end();
  timer = setTimeout(() => step(myRun), voiceOn ? 350 : 1600);
}

async function show(m, myRun) {
  const key = m.side === "buyer" ? session.B.key : session.S.key;
  const text = line(m, sc, key, mem);
  const li = document.createElement("li");
  li.className = `${m.side}${m.type !== "offer" ? " final-move" : ""}`;
  const flag = m.bluff || m.bluffNote;
  if (flag) { li.classList.add("flag"); li.dataset.flag = `Referee: ${flag}`; }
  const name = m.human ? "You" : NAMES[m.side];
  li.innerHTML = `<span class="who">${name}${m.type === "offer" ? `, offer ${m.k + 1}` : ""}</span>${esc(text)}`;
  $("#talk").append(li);
  const th = thought(m, sc, key);
  if (th) { thoughts[m.side] = th; $(`#card-${m.side} .thinking p`).textContent = th; }
  drawChart();
  if (voiceOn && !m.human && myRun === run) {
    li.classList.add("speaking");
    await speak(forSpeech(text), m.side === "buyer" ? "f" : "m", m.side === "buyer" ? "A sharp, friendly buyer who knows the market." : "A confident, warm seller who wants a fair deal.");
    li.classList.remove("speaking");
  } else {
    li.classList.add("speaking");
    setTimeout(() => li.classList.remove("speaking"), 1400);
  }
}

function end() {
  $("#you").hidden = true;
  const r = session.result;
  reveal.buyer = reveal.seller = true;
  renderCards(); drawChart();
  const s = $("#score");
  const best = Math.max(1, r.best);
  const pct = (x) => `${Math.round(x * 100)}%`;
  let head;
  if (r.deal) {
    const extras = r.deal.terms.map((id) => sc.terms.find((t) => t.id === id).label);
    head = `Deal at ${money(r.deal.price, sc)} after ${r.moves.length} moves.`;
    var sub = extras.length ? `Including ${extras.join(", ")}.` : "No extras.";
  } else head = r.zopa ? "No deal, even though one was possible." : "No deal, and none was possible: Karim's limit was above Maya's.";
  const uB = Math.max(0, r.uB), uS = Math.max(0, r.uS), left = Math.max(0, r.best - uB - uS);
  const human = session.human;
  let youLine = "";
  if (human && r.zopa) {
    const mine = human === "buyer" ? uB : uS;
    if (!T) T = tournament({ seeds: 60 });
    const top = T.score[0];
    youLine = `<p>You kept ${pct(mine / best)} of the most value this deal could have created. The tournament's best agent, ${top.name}, averages ${pct(top.value)} from either seat.</p>`;
  }
  s.innerHTML = `<h3>${esc(head)}</h3>${typeof sub !== "undefined" ? `<p class="sub">${esc(sub)}</p>` : ""}
    ${r.zopa ? `<div class="split" role="img" aria-label="How the value was split">
      <div class="b" style="flex:${uB}"></div><div class="s" style="flex:${uS}"></div><div class="left" style="flex:${left}"></div></div>
    <p class="split-key"><span style="--k:var(--buyer)">Maya kept ${money(uB, sc)} (${pct(uB / best)})</span><span style="--k:var(--seller)">Karim kept ${money(uS, sc)} (${pct(uS / best)})</span><span style="--k:var(--rule)">Left on the table ${money(left, sc)} (${pct(left / best)})</span></p>` : ""}
    ${youLine}
    <ul class="ref">${r.flags.length ? r.flags.map((f) => `<li class="${f.severity === "foul" ? "note" : "note"}">Referee: ${esc(f.text)}</li>`).join("") : `<li class="clean">Referee: clean negotiation. No one went back on an offer or accepted below their own limit.</li>`}
    ${r.zopa && left / best > 0.05 ? `<li class="clean">Value left on the table: extras worth more to Maya than they cost Karim (${esc(bestJointSurplus(sc).bundle.map((id) => sc.terms.find((t) => t.id === id).label).join(", "))}) ${r.deal && bestJointSurplus(sc).bundle.every((id) => r.deal.terms.includes(id)) ? "were included, so the rest is price." : "weren't all in the deal."}</li>` : ""}</ul>`;
  s.hidden = false;
}

// ------------------------------------------------------------------------------------- cards
function renderCards() {
  for (const side of ["buyer", "seller"]) {
    const key = side === "buyer" ? $("#buyer-strategy").value : $("#seller-strategy").value;
    const st = STRATEGIES[key];
    const isYou = session?.human === side;
    const el = $(`#card-${side}`);
    const lim = side === "buyer" ? sc.buyerMax : sc.sellerMin;
    const terms = sc.terms.map((t) => {
      const v = side === "buyer" ? t.b : t.s;
      const word = side === "buyer" ? (v >= 0 ? "+" : "−") : (v >= 0 ? "−" : "+");
      return `<dt>${t.short}</dt><dd>${word} ${money(Math.abs(v), sc).replace("AED ", "")}</dd>`;
    }).join("");
    el.innerHTML = `<div class="role">${side === "buyer" ? "Buyer" : "Seller"}</div>
      <h3>${isYou ? "You" : NAMES[side]}</h3>
      <p class="strategy">${isYou ? "Your call" : st.name}</p>
      <p class="blurb">${isYou ? "Make offers, trade extras, accept or walk." : st.blurb}</p>
      <div class="brief">
        ${reveal[side] ? `<dl><dt>${side === "buyer" ? (isYou ? "Most you'll pay" : "Most she'll pay") : (isYou ? "Least you'll take" : "Least he'll take")}, no extras</dt><dd class="limit">${money(lim, sc)}</dd>${terms}</dl>
          <p class="why">${side === "buyer" ? "Extras are worth this much to her (AED), so each one raises what she'd pay." : "Extras cost him this much (AED), so each one raises his minimum."}</p>`
        : `<button type="button" data-peek="${side}">Peek at ${side === "buyer" ? "her" : "his"} private brief</button>`}
      </div>
      ${isYou ? "" : `<div class="thinking"><b>Thinking</b><p>${esc(thoughts[side] || "Nothing yet.")}</p></div>`}`;
  }
}
document.addEventListener("click", (e) => {
  const side = e.target.dataset?.peek;
  if (side) { reveal[side] = true; renderCards(); drawChart(); }
});

// ------------------------------------------------------------------------------------- chart
function drawChart() {
  const svg = $("#chart");
  const W = svg.clientWidth || 700, H = 340, L = 8, R = 150, T = 14, B = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = "";
  if (!sc) return;
  const offers = session.moves.filter((m) => m.type === "offer");
  const all = offers.map((m) => m.offer.price).concat([sc.list]);
  const ot = session.result?.deal?.terms || session.last?.terms || [];
  const ex = (k) => ot.reduce((a, id) => a + sc.terms.find((t) => t.id === id)[k], 0);
  if (reveal.buyer) all.push(sc.buyerMax + ex("b"));
  if (reveal.seller) all.push(sc.sellerMin + ex("s"));
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo) * 0.12 || sc.list * 0.05; lo -= pad; hi += pad;
  const n = Math.max(2 * sc.rounds + 1, offers.length + 1);
  const x = (i) => L + (i / (n - 1)) * (W - L - R);
  const y = (p) => T + (1 - (p - lo) / (hi - lo)) * (H - T - B);
  const el = (tag, attrs, parent = svg) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent.append(e); return e; };
  // revealed after the deal: the zone where a bare deal was possible
  {
    const terms = session.result?.deal?.terms || session.last?.terms || [];
    const sum = (k) => terms.reduce((a, id) => a + sc.terms.find((t) => t.id === id)[k], 0);
    const hiZ = sc.buyerMax + sum("b"), loZ = sc.sellerMin + sum("s");
    if (reveal.buyer && reveal.seller && hiZ > loZ) {
      el("rect", { class: "zone", x: L, width: W - L - R, y: y(hiZ), height: y(loZ) - y(hiZ) });
      el("text", { x: L + 6, y: y(hiZ) + 16 }).textContent = "Where a deal was possible";
    }
  }
  // a limit depends on which extras are in the deal: draw it for the final deal, or for the latest offer
  const onTable = session.result?.deal?.terms || session.last?.terms || [];
  const extra = (k) => onTable.reduce((a, id) => a + sc.terms.find((t) => t.id === id)[k], 0);
  const lim = { buyer: sc.buyerMax + extra("b"), seller: sc.sellerMin + extra("s") };
  for (const side of ["buyer", "seller"]) {
    if (!reveal[side]) continue;
    const v = lim[side];
    el("line", { class: `limit ${side}`, x1: L, x2: W - R, y1: y(v), y2: y(v) });
    el("text", { class: `lbl ${side}`, x: W - R + 8, y: y(v) + 4 }).textContent = `${side === "buyer" ? "Maya's" : "Karim's"} limit`;
  }
  // gridlines: 4 price ticks
  const g = el("g", { class: "axis" });
  for (let i = 0; i <= 3; i++) {
    const p = lo + (i / 3) * (hi - lo);
    el("line", { x1: L, x2: W - R, y1: y(p), y2: y(p) }, g);
  }
  el("text", { x: L, y: H - 8 }).textContent = "First offer";
  el("text", { x: W - R, y: H - 8, "text-anchor": "end" }).textContent = `Deadline: ${sc.rounds} offers each`;
  if (reveal.buyer || reveal.seller) el("text", { x: W - R + 8, y: H - 8 }).textContent = "Limits include extras on the table";
  // the two lines walking towards each other
  for (const side of ["buyer", "seller"]) {
    const pts = offers.map((m, i) => [i, m]).filter(([, m]) => m.side === side);
    if (!pts.length) continue;
    const idx = (m) => session.moves.indexOf(m);
    el("path", { class: side, fill: "none", "stroke-width": 2.5, d: pts.map(([, m], j) => `${j ? "L" : "M"}${x(idx(m))},${y(m.offer.price)}`).join(" ") });
    for (const [, m] of pts) el("circle", { class: side, cx: x(idx(m)), cy: y(m.offer.price), r: m.offer.terms.length ? 5 : 3.5, "fill-opacity": m.offer.terms.length ? 1 : 0.9 });
    const [, lastM] = pts[pts.length - 1];
    if (!session.done) el("text", { class: `lbl ${side}`, x: x(idx(lastM)) + 9, y: y(lastM.offer.price) + (side === "buyer" ? 16 : -8) }).textContent = money(lastM.offer.price, sc).replace(" million", "M");
  }
  const r = session.result;
  if (r?.deal) {
    const i = session.moves.length - 1;
    el("circle", { class: "deal-ring", cx: x(i), cy: y(r.deal.price), r: 8 });
    el("text", { class: "deal-lbl", x: x(i) + 14, y: y(r.deal.price) + 5 }).textContent = money(r.deal.price, sc).replace(" million", "M");
  }
}
addEventListener("resize", () => sc && drawChart());

// ---------------------------------------------------------------------------- playing a side
function showYou() {
  const f = $("#you");
  const side = session.human;
  const me = session.agent(side);
  const last = session.last;
  f.hidden = false;
  $("#you-err").textContent = "";
  const u = last ? utility[side](sc, last) : null;
  $("#you-prompt").textContent = !last ? "Your move." : u >= 0
    ? `Their offer would leave you ${money(u, sc)} better off than your limit. Take it, or push for more.`
    : `Their offer is ${money(-u, sc)} past your limit. Counter or walk.`;
  const prev = me.offers[me.offers.length - 1] || me.open;
  $("#you-price").value = prev.price;
  $("#you-terms").innerHTML = sc.terms.map((t) => `<label><input type="checkbox" value="${t.id}" ${(last || prev).terms.includes(t.id) ? "checked" : ""}> ${t.label}</label>`).join("");
  $("#you-accept").disabled = !last;
  $("#you-price").focus();
}
$("#you").addEventListener("submit", (e) => {
  e.preventDefault();
  const price = Math.round(+String($("#you-price").value).replace(/[^\d.]/g, ""));
  if (!price || price < sc.list * 0.3 || price > sc.list * 2) { $("#you-err").textContent = `Enter a price in AED, for example ${sc.list.toLocaleString("en-US")}.`; return; }
  const terms = [...document.querySelectorAll("#you-terms input:checked")].map((i) => i.value);
  human({ type: "offer", offer: { price, terms } });
});
$("#you-accept").addEventListener("click", () => human({ type: "accept" }));
$("#you-walk").addEventListener("click", () => human({ type: "walk" }));
async function human(move) {
  const myRun = run;
  const m = session.play(move);
  $("#you").hidden = true;
  await show(m, myRun);
  if (session.done) return end();
  timer = setTimeout(() => step(myRun), 700);
}

// -------------------------------------------------------------------------------- tournament
let metric = "share";
function renderTournament() {
  if (!T) { T = tournament({ seeds: 60 }); $("#t-n").textContent = T.games.toLocaleString("en-US"); }
  const fmt = (v) => (v == null ? "–" : `${Math.round(v * 100)}%`);
  const color = (v) => {
    if (v == null) return ["var(--ground)", "var(--ink-2)"];
    if (metric === "share") { // diverging: seller green  <- neutral at 50% ->  buyer violet
      const d = Math.max(-1, Math.min(1, (v - 0.5) / 0.4));
      const [r, g, b] = d >= 0 ? mix([233, 236, 234], [91, 63, 208], d) : mix([233, 236, 234], [12, 122, 110], -d);
      return [`rgb(${r},${g},${b})`, Math.abs(d) > 0.55 ? "#fff" : "var(--ink)"];
    }
    const lo = metric === "eff" ? 0.6 : 0.8, t = Math.max(0, (v - lo) / (1 - lo));
    const [r, g, b] = mix([233, 236, 234], [28, 33, 39], t);
    return [`rgb(${r},${g},${b})`, t > 0.55 ? "#fff" : "var(--ink)"];
  };
  const head = `<tr><th></th><th colspan="${keys.length}" style="text-align:left">Karim, the seller, plays</th></tr><tr><th>Maya, the buyer, plays</th>${keys.map((k) => `<th><span>${STRATEGIES[k].name}</span></th>`).join("")}</tr>`;
  const rows = keys.map((b) => `<tr><th>${STRATEGIES[b].name}</th>${keys.map((s) => {
    const v = T.cells[`${b}|${s}`][metric];
    const [bg, fg] = color(v);
    return `<td style="background:${bg};color:${fg}" data-b="${b}" data-s="${s}" title="${STRATEGIES[b].name} buyer vs ${STRATEGIES[s].name} seller: click to watch">${fmt(v)}</td>`;
  }).join("")}</tr>`).join("");
  const cap = { share: "Purple: the buyer kept more of the value. Green: the seller did. Grey is an even split.",
    eff: "Share of the most value the pair could have created, including extras. Darker is better.",
    deal: "Deals closed when a deal was possible." }[metric];
  $("#matrix").innerHTML = `<table><thead>${head}</thead><tbody>${rows}</tbody><caption>${cap} Click a cell to watch that match-up.</caption></table>`;
  $("#leader").innerHTML = `<h3>Who walks away with the most</h3><ol>${T.score.map((s, i) => `<li><span>${i + 1}</span><span>${s.name}<br><small style="color:var(--ink-2)">creates ${Math.round(s.created * 100)}% of possible value</small></span><b>${(s.value * 100).toFixed(1)}%</b></li>`).join("")}</ol>
    <p>The figure is the share of the best possible deal value a strategy keeps for itself, averaged over both seats, with failed deals counting as zero. Hard bargainers keep the most; deal-makers create the most. Across ${T.games.toLocaleString("en-US")} negotiations the referee recorded ${T.fouls} fouls.</p>`;
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
document.querySelectorAll(".tour-metric button").forEach((b) => b.addEventListener("click", () => {
  metric = b.dataset.metric;
  document.querySelectorAll(".tour-metric button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  renderTournament();
}));
$("#matrix").addEventListener("click", (e) => {
  const td = e.target.closest("td[data-b]");
  if (!td) return;
  $("#buyer-strategy").value = td.dataset.b; $("#seller-strategy").value = td.dataset.s; $("#mode").value = "watch";
  setView("table"); start();
});
function setView(v) {
  document.querySelectorAll(".views button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.view === v));
  $("#view-table").hidden = v !== "table";
  $("#view-tournament").hidden = v !== "tournament";
  if (v === "tournament") { hush(); clearTimeout(timer); run += 1; setTimeout(renderTournament, 20); }
}
document.querySelectorAll(".views button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));

// ------------------------------------------------------------------------------------- wiring
$("#setup").addEventListener("submit", (e) => { e.preventDefault(); start(); });
$("#shuffle").addEventListener("click", () => { seed += 1; start(); });
$("#setup").addEventListener("change", () => start());
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
start();
if (qs.get("view") === "tournament") setView("tournament");
