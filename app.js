/*
 * Interlake Practice Ballot
 *
 * Derived from Tabroom's legacy Perl/Mason code (github.com/aelfric/Tabroomv3,
 * commit ef427d0): web/autohandler, web/lib/menu/menubar_index.mas,
 * web/user/judge/{menu.mas,panels.mhtml,ballot.mhtml,ballot_save.mhtml,
 * ballot_confirm.mhtml,wsdc_ballot.mhtml,wsdc_save.mhtml} and
 * web/funclib/stopwatch.mas.
 *
 * Copyright (C) 2004-2023 National Forensics League, d.b.a. National Speech and
 * Debate Association. Licensed under the Reciprocal Public License 1.5; see
 * the COPYING file served beside this one.
 *
 * Modifications by Interlake Speech & Debate, November 2026:
 * - Rewritten as plain browser JavaScript. There is no server or database:
 *   nothing is saved, and tournaments, teams, speakers and judges are made up.
 * - Tournament settings are fixed per event (see EVENTS below).
 * - Interlake header in place of the Tabroom logo; unused menu items do nothing.
 * - World Schools omits ranks, the POI column and low point wins.
 * - Added checks for a speaker or score left empty in World Schools.
 */
"use strict";

const SOURCE_URL = "https://github.com/danielgarepisholland/interlake-practice-ballot";
const JUDGE = "Practice Judge";

const team = (code, speakers) => ({ code, speakers });
const pair = (a, b) => [team("Cedar Prep AB", a), team("Maple Academy CD", b)];

const debate = (settings) => ({
  type: "debate", min: 25, max: 30, step: 0.1, sides: ["Aff", "Neg"], ...settings,
});

const EVENTS = {
  speech: {
    type: "speech", name: "Speech", abbr: "Speech", room: "12", min: 75, max: 100, step: 1, minutes: 10,
    entries: [
      ["2661", "Avery Stone"], ["2940", "Blair Okafor"], ["2858", "Cameron Diaz-Reyes"],
      ["2720", "Dakota Lin"], ["2395", "Emerson Shah"], ["2603", "Finley Moreau"],
    ],
  },
  pf: debate({
    name: "Public Forum", abbr: "PF", room: "109", pickSides: true, minutes: 4, prep: 3,
    teams: pair(["Jordan Avery", "Sam Patel"], ["Riley Chen", "Casey Brooks"]),
  }),
  ld: debate({
    name: "Lincoln-Douglas", abbr: "LD", room: "204", minutes: 6, prep: 4,
    teams: pair(["Jordan Avery"], ["Riley Chen"]),
  }),
  ws: {
    type: "wsdc", name: "World Schools", abbr: "WS", room: "118", sides: ["Prop", "Opp"], step: 0.5, minutes: 8,
    motion: "This House would start the school day later.",
    teams: pair(["Jordan Avery", "Sam Patel", "Devon Ruiz"], ["Riley Chen", "Casey Brooks", "Morgan Ali"]),
  },
  policy: debate({
    name: "Policy", abbr: "CX", room: "310", minutes: 8, prep: 8,
    teams: pair(["Jordan Avery", "Sam Patel"], ["Riley Chen", "Casey Brooks"]),
  }),
};

// World Schools subcategories, with the code's default ranges.
const SUBCATS = [["style", "Style", 24, 32], ["content", "Content", 24, 32], ["strategy", "Strategy", 12, 16]];
const POSITIONS = [1, 2, 3, 4];
const weight = (position) => (position === 4 ? 0.5 : 1); // the reply counts half

const app = document.getElementById("content");
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const query = new URLSearchParams(location.search).get("event");
const chosen = EVENTS[query] ? query : null;

const states = {};
function stateOf(key) {
  if (!states[key]) {
    const e = EVENTS[key];
    states[key] = { stage: "edit", values: {}, comments: {}, errors: [], commentTab: "rfd", timers: {}, done: false };
    if (e.type === "debate" && !e.pickSides) {
      states[key].values.side0 = "0";
      states[key].values.side1 = "1";
    }
  }
  return states[key];
}

const lastName = (name) => name.split(" ").slice(-1)[0];
const num = (v) => (v === "" || v === undefined ? NaN : Number(v));
const round1 = (v) => Math.round(v * 100) / 100;
const ordinal = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");

/* ---------- shared pieces ---------- */

function layout(main, menu) {
  return `<div class="main">${main}</div><div class="menu">${menu}</div>`;
}

function judgeMenu() {
  return `
  <div class="sidenote">
    <h4>Judging</h4>
    <a class="yellow full" href="#home">Current Ballots &amp; Panels</a>
    <a class="blue half">Upcoming</a>
    <a class="blue half">History</a>
    <a class="blue half">Standing Conflicts</a>
    <a class="blue half">Your Paradigm</a>
    <a class="blue half">Judge Certifications</a>
    <a class="blue half">Offer Hired Judging</a>
  </div>`;
}

function field(key, attrs, value) {
  return `<input ${attrs} data-key="${key}" value="${esc(value)}">`;
}

function select(key, attrs, options, value) {
  return `<select ${attrs} data-key="${key}">${options
    .map(([v, label, disabled]) => `<option value="${esc(v)}"${String(v) === String(value ?? "") ? " selected" : ""}${disabled ? " disabled" : ""}>${esc(label)}</option>`)
    .join("")}</select>`;
}

function errorBox(errors) {
  if (!errors.length) return "";
  return `<div class="borderred centeralign martopmore marbottommore padbottom" role="alert">
    <h5 class="bluetext padtop">Oh, drat. Your ballot had errors.</h5>
    <div class="semibold redtext bigger">${errors.map((e) => `<p>${esc(e)}</p>`).join("")}</div>
    <p class="bigger semibold bluetext">Please correct these before continuing.</p>
  </div>`;
}

function ballotHeader(e) {
  return `<div class="ltborderbottom flexrow">
    <span class="third"><p class="bluetext biggish semibold">Room: ${e.room}</p></span>
    <span class="third centeralign"><h4 class="graytext">${e.abbr} Round 1</h4></span>
    <span class="third rightalign top"><h5>${JUDGE}</h5></span>
  </div>`;
}

function feedback(key) {
  const e = EVENTS[key];
  const s = stateOf(key);
  const entries = e.type === "speech" ? e.entries.map(([code, name]) => [code, `${code}  ${name}`]) : e.teams.map((t) => [t.code, t.code]);
  const reason = e.type === "speech" ? "Rankings" : "Decision";
  const current = s.commentTab;
  const chooser = entries.length > 3
    ? `<div class="flexrow"><span class="half rightalign bigger semibold bluetext">Comments for</span><span class="half">${select("commentTab", 'aria-label="Comments for"', [["rfd", `Everyone (Reason for ${reason})`], ...entries], current)}</span></div>`
    : `<ul id="tabnav">${[["rfd", `Reason for ${reason}`], ...entries]
        .map(([v, label]) => `<li class="commentzing${v === current ? " selected" : ""}"><a href="javascript:void(0)" data-tab="${esc(v)}">${esc(label)}</a></li>`)
        .join("")}</ul>`;
  const label = entries.find(([v]) => v === current)?.[1];
  return `<div class="full feedback-area">
  <div class="full padtopmore"><h5 class="nospace">Feedback</h5></div>
  <p class="full semibold graytext">You can write &amp; edit feedback until the end of the tournament. Please submit your ranks, scores and/or decision before writing or giving extensive feedback. After you fill out ranks, you can look under the Past tab of your judging home screen to see past results &amp; edit feedback.</p>
  ${chooser}
  <div class="commentary full">
    <p class="semibold ${current === "rfd" ? "greentext" : "bluetext"} full">${current === "rfd" ? "These comments go to all participants in the round." : `These comments go only to ${esc(label)} &amp; coaches`}</p>
    <textarea class="comment_box full" rows="8" aria-label="Comments" data-comment="${esc(current)}">${esc(s.comments[current])}</textarea>
  </div></div>`;
}

function stopwatch(id, title) {
  return `${title ? `<h6 class="bigger centeralign semibold">${esc(title)}</h6>` : ""}
  <div class="full centeralign even border">
    <span class="tenth marno">
      <button type="button" class="fa fa-caret-up greentext fa-2x marno plain-button" aria-label="Add a minute" data-timer="${id}" data-op="add"></button>
      <button type="button" class="fa fa-caret-down greentext fa-2x marno plain-button" aria-label="Subtract a minute" data-timer="${id}" data-op="sub"></button>
    </span>
    <span class="half marno"><span class="stopwatch" data-clock="${id}"></span></span>
    <span class="twofifths marno">
      <button type="button" class="buttonwhite bluetext fa fa-play fa-lg" aria-label="Start or pause" data-timer="${id}" data-op="toggle"></button>
      <button type="button" class="buttonwhite redtext fa fa-undo fa-lg" aria-label="Reset" data-timer="${id}" data-op="reset"></button>
    </span>
  </div>`;
}

function timers(key) {
  const e = EVENTS[key];
  const s = stateOf(key);
  const list = [["main", "", e.minutes]];
  if (e.prep) e.teams.forEach((t, i) => list.push([`prep${i}`, `${t.code} Prep`, e.prep]));
  list.forEach(([id, , minutes]) => {
    s.timers[id] ??= { start: minutes * 60000, left: minutes * 60000, ends: null };
  });
  return `<div class="sidenote sticky">
    <div class="full nospace"><span class="quarter nospace"><h4>Timers</h4></span>
    <span class="threequarters explain rightalign nospace">If you refresh or leave the page,<br>these timers will reset</span></div>
    ${list.map(([id, title]) => stopwatch(id, title)).join("")}
  </div>`;
}

function ballotMenu(key) {
  const e = EVENTS[key];
  return `<div class="sidenote">
    <div class="flexrow"><span class="half"><h4 class="semibold marbottom nowrap">This round</h4></span><span class="half rightalign biggish semibold orangetext">Start: 9:00</span></div>
    <div class="odd ltbordervert flexrow"><span class="quarter semibold padleft marno">Round</span><span class="threequarters semibold bluetext padleft">Round 1</span></div>
    <div class="odd ltborderbottom flexrow"><span class="quarter semibold padleft marno">Room</span><span class="threequarters semibold bluetext padleft">${e.room}</span></div>
  </div>
  ${timers(key)}
  <div class="sidenote"><h4>Other ballots</h4></div>`;
}

/* ---------- judge home ---------- */

function card(key) {
  const e = EVENTS[key];
  const row = (label, body) => `<div class="full ltbordertop flexrow"><span class="quarter semibold padleft padvert">${label}</span><span class="threequarters flexrow wrap">${body}</span></div>`;
  const entries = e.type === "speech"
    ? e.entries.map(([code]) => `<span class="third padvertless smallish">${code}</span>`).join("")
    : e.teams.map((t, i) => `<span class="full flexrow padvertless smallish"><span class="fifth semibold nospace">${e.pickSides ? "" : e.sides[i]}</span><span class="fourfifths nospace">${t.code}</span></span>`).join("");
  const done = stateOf(key).done;
  return `<div class="bluebordertop odd marbottom">
    <div class="full padvert flexrow"><span class="quarter semibold padleft">Round</span><span class="threequarters semibold">${e.abbr} Round 1</span></div>
    ${row("Room", e.room)}
    ${row("Start", "9:00")}
    ${row("Entries", entries)}
    <div class="full ltbordertop flexrow padvert"><span class="half"></span><span class="half rightalign padright">
      <a class="${done ? "bluetext" : "greentext"} invert buttonwhite padmore" href="#${key}">${done ? "VIEW BALLOT" : "START ROUND"}</a>
    </span></div>
  </div>`;
}

function home() {
  const keys = chosen ? [chosen] : Object.keys(EVENTS);
  return layout(
    `<h4>${JUDGE}'s Judging</h4>
    <p class="semibold">This is a practice ballot. Nothing you enter is saved, and refreshing the page resets everything. Your tournament may use different point ranges and settings.</p>
    <ul id="tabnav"><li class="selected"><a>Current Ballots</a></li></ul>
    <div class="screens darkscreen current_ballots padleft padright marno">
      <span class="half"><h5>Current Assignments</h5>${keys.map(card).join("")}</span>
    </div>`,
    judgeMenu(),
  );
}

/* ---------- the page a judge lands on, and their messages ---------- */

// Made-up tournaments, laid out like Tabroom's front page.
const UPCOMING = [
  ["Today", "Practice Invitational", "Bellevue", "WA", "person", ""],
  ["12/5", "Cedar Capstone Tournament", "Online", "PST", "online", "12/3 12:00 PM PST"],
  ["12/4 - 12/6", "Maple Winter Classic", "Maple Valley", "WA", "person", ""],
  ["12/4 - 12/5", "Sample Novice Championship", "Tacoma", "WA", "person", "12/2 5:00 PM PST"],
  ["12/11 - 12/12", "Evergreen Speech and Debate Swing", "Online", "PST", "online", "12/9 11:55 PM PST"],
  ["12/12", "Lakeside Practice Open", "Seattle", "WA", "person", ""],
  ["12/12 - 12/13", "Rainier Holiday Invitational", "Spokane", "WA", "person", ""],
  ["12/18 - 12/19", "Sound Online Qualifier", "Online", "PST", "online", ""],
];

function front() {
  const sortable = (label) => `<th>${label} <span class="fa fa-sort sort-mark"></span></th>`;
  return layout(
    `<div class="flexrow front-title"><h4>Upcoming Tournaments</h4>
      <span aria-hidden="true"><a class="buttonwhite redtext fa fa-print"></a> <a class="buttonwhite bluetext fa fa-file-excel-o"></a></span></div>
    <table class="front-table"><thead><tr class="yellowrow smallish">${["Dates", "Tournament", "City", "LO/TZ", "Mode", "Registration", "Judge Signup"].map(sortable).join("")}</tr></thead><tbody>
      ${UPCOMING.map(([dates, name, city, zone, mode, due], i) => `<tr class="${i % 2 ? "even" : "odd"}">
        <td class="centeralign nowrap">${dates}</td><td>${name}</td><td>${city}</td><td class="centeralign">${zone}</td>
        <td class="centeralign"><span class="fa ${mode === "online" ? "fa-laptop" : "fa-user bluetext"}" title="${mode === "online" ? "Online" : "In person"}"></span></td>
        <td class="centeralign">${due ? `<b>Due</b> ${due}` : '<span class="redtext semibold">Closed</span>'}</td><td></td></tr>`).join("")}
    </tbody></table>`,
    `<div class="sidenote">
      <a class="blue full centeralign semibold">NSDA Districts Calendar</a>
      ${["Circuit", "School Year Ending", "States/Provinces", "Countries"].map((label) => `<h4>${label}</h4><select class="front-filter" aria-label="${label}" disabled><option></option></select>`).join("")}
    </div>`,
  );
}

function messages() {
  return layout(
    `<h4>Messages</h4>
    <table><thead><tr class="yellowrow smallish centeralign"><th>Subject</th><th>From</th><th>Sent</th></tr></thead><tbody>
      <tr class="odd"><td class="padleft">Judge lounge is open</td><td class="centeralign">Practice Invitational</td><td class="centeralign">8:05</td></tr>
      <tr class="even"><td class="padleft">Welcome, judges</td><td class="centeralign">Practice Invitational</td><td class="centeralign">Yesterday</td></tr>
    </tbody></table>`,
    "",
  );
}

/* ---------- speech and debate ballots ---------- */

// Made-up Extemp questions, shown under the ballot as Tabroom shows round topics.
const TOPICS = [
  "Can city transit systems win back riders?",
  "How should schools respond to artificial intelligence?",
  "Will remote work reshape downtowns?",
  "Is the world ready for the next pandemic?",
  "How can rural areas attract more doctors?",
  "Should voting be required by law?",
];

function topics(e) {
  return `<div class="nospace padvertmuchless padleft padright martopmore padtopmore bluebordertop topics">
    <h6>Topics for ${e.abbr} Round 1:</h6>
    ${e.entries.map(([code, name], i) => `<p><b>${code} ${name}</b><br>${[0, 1, 2].map((n) => `${n + 1}. ${TOPICS[(i + n * 2) % TOPICS.length]}`).join("<br>")}</p>`).join("")}
  </div>`;
}

function pointsRules(e) {
  const rules = [e.step === 1 ? "Whole points only." : "", "No ties.", e.type === "speech" ? "Ranks and points must agree." : "", e.step !== 1 ? `Steps of ${e.step}.` : ""];
  return `<div class="padvert centeralign ltbordertop points-rules"><div class="full nospace italic semibold centeralign">
    <span class="semibold redtext inline biggish">Points Rules:</span> <span class="inline nospace bluetext semibold">Range:</span> ${e.min}-${e.max}. ${rules.filter(Boolean).join(" ")}
  </div></div>`;
}

function speechTable(key) {
  const e = EVENTS[key];
  const v = stateOf(key).values;
  return `<table id="sortable"><thead><tr class="yellowrow smallish centeralign">
    <th>Speaker Order</th><th>Entry Code</th><th>Name</th><th>Title/Question</th><th>Rank</th><th>Points</th></tr></thead><tbody>
    ${e.entries.map(([code, name], i) => `<tr class="${i % 2 ? "odd" : "even"} ballotrows">
      <td class="centeralign">${ordinal(i + 1)}</td>
      <td class="semibold">${code}</td>
      <td>${name}</td>
      <td class="centeralign">${field(`title${i}`, `type="text" size="24" placeholder="Enter title or extemp question" aria-label="Title for ${name}"`, v[`title${i}`])}</td>
      <td class="centeralign">${field(`rank${i}`, `type="number" step="1" min="1" max="${e.entries.length}" aria-label="Rank for ${name}"`, v[`rank${i}`])}</td>
      <td class="centeralign">${field(`points${i}`, `type="number" step="${e.step}" min="${e.min}" max="${e.max}" aria-label="Points for ${name}"`, v[`points${i}`])}</td>
    </tr>`).join("")}
    </tbody></table>`;
}

function debateTable(key) {
  const e = EVENTS[key];
  const v = stateOf(key).values;
  return `<table id="sortable"><thead><tr class="yellowrow smallish centeralign">
    <th>Select Side</th><th>Entry Code</th><th><span class="half marno padless leftalign">Speaker</span><span class="half marno centeralign">Points</span></th></tr></thead><tbody>
    ${e.teams.map((t, i) => `<tr class="${i % 2 ? "even" : "odd"} ballotrows">
      <td class="centeralign">${e.pickSides ? select(`side${i}`, `class="plain" aria-label="Side for ${t.code}"`, [["", ""], ["0", e.sides[0]], ["1", e.sides[1]]], v[`side${i}`]) : e.sides[i]}</td>
      <td class="leftalign padvertmore semibold">${t.code}</td>
      <td class="nospace">${t.speakers.map((name, j) => `<div class="padless marno ltbordertop centeralign flexrow">
        <span class="smallish half marno leftalign">${name}</span>
        <span class="half marno centeralign">${field(`p${i}_${j}`, `type="number" class="totals" step="${e.step}" min="${e.min}" max="${e.max}" aria-label="Points for ${name}"`, v[`p${i}_${j}`])}</span>
      </div>`).join("")}</td>
    </tr>`).join("")}
    </tbody></table>`;
}

function winnerRow(e, v) {
  return `<div class="odd flexrow padvert winner-row">
    <span class="fifth semibold bluetext rightalign">Winner</span>
    <span class="third leftalign">${select("winner", 'aria-label="Winning entry"', [["", "Choose Winning Entry"], ...e.teams.map((t, i) => [String(i), t.code])], v.winner)}</span>
    <div class="choices grow"><span class="semibold bluetext">On the</span>
      ${e.sides.map((side, i) => `<label class="hover"><input type="radio" name="winner_side" data-key="winnerSide" value="${i}"${v.winnerSide === String(i) ? " checked" : ""}> ${side}</label>`).join("")}
    </div>
  </div>`;
}

const teamPoints = (e, v, i) => round1(e.teams[i].speakers.reduce((sum, _, j) => sum + (num(v[`p${i}_${j}`]) || 0), 0));

// Index of the team on a side, or -1.
const teamOnSide = (e, v, side) => e.teams.findIndex((_, i) => v[`side${i}`] === side);

function isLowPoint(e, v) {
  if (v.winner === undefined || v.winner === "") return false;
  const w = Number(v.winner);
  return teamPoints(e, v, w) < teamPoints(e, v, 1 - w);
}

function lowPointBox(key) {
  const e = EVENTS[key];
  const v = stateOf(key).values;
  return `<div id="lpwbox" class="row even padvert padleft"${isLowPoint(e, v) || v.lpw ? "" : " hidden"}>
    <label class="semibold"><input type="checkbox" data-key="lpw"${v.lpw ? " checked" : ""}> Did you intend to give a Low-Point Win?</label>
    ${e.teams.map((t, i) => `<div class="smallish">${t.code}: <span data-total="${i}">${teamPoints(e, v, i)}</span> pts</div>`).join("")}
  </div>`;
}

function validateSpeech(e, v) {
  const errors = [];
  const ranks = new Map();
  const points = new Set();
  const rows = [];
  e.entries.forEach(([, name], i) => {
    const last = lastName(name);
    const rank = num(v[`rank${i}`]);
    const score = num(v[`points${i}`]);
    if (Number.isNaN(rank)) errors.push(`Rank missing for ${last}`);
    else {
      if (ranks.has(rank)) errors.push(`You have repeated the rank ${rank}.  All ranks must be unique`);
      if (!Number.isInteger(rank) || rank < 1 || rank > e.entries.length) errors.push(`Rank ${rank} is outside of range.`);
      ranks.set(rank, true);
    }
    if (Number.isNaN(score)) errors.push(`Points missing for ${last}`);
    else {
      if (!Number.isInteger(score)) errors.push(`Points ${score} must be a whole number`);
      if (points.has(score)) errors.push(`Tied points forbidden: you have two speakers with points ${score}`);
      if (score < e.min || score > e.max) errors.push(`Points ${score} are outside of range ${e.min} - ${e.max}`);
      points.add(score);
    }
    rows.push({ rank, score });
  });
  if (!errors.length) {
    rows.sort((a, b) => a.rank - b.rank);
    const bad = rows.filter((r, i) => i < rows.length - 1 && rows[i + 1].score > r.score).map((r) => r.rank);
    if (bad.length) errors.push(`Entry ranked ${bad.join(", ")} has worse points than a lower ranked entry`, "Rank order must match the order of points given.");
  }
  return errors;
}

function validateDebate(e, v) {
  const errors = [];
  const seen = new Set();
  if (e.pickSides) {
    if (!v.side0 || !v.side1) errors.push("You must specify a side for both entries");
    else if (v.side0 === v.side1) errors.push("You cannot make entries all on one side.  Try again");
  }
  e.teams.forEach((t, i) => t.speakers.forEach((name, j) => {
    const score = num(v[`p${i}_${j}`]);
    if (Number.isNaN(score)) return errors.push(`Points missing for ${lastName(name)}`);
    if (score < e.min) errors.push(`Points ${score} below minimum of ${e.min}`);
    if (score > e.max) errors.push(`Points ${score} above maximum of ${e.max}`);
    if (Math.abs(score / e.step - Math.round(score / e.step)) > 1e-6) errors.push(`Points ${score} must be in steps of ${e.step}`);
    if (seen.has(score)) errors.push(`Tied points forbidden: you have two speakers with points ${score}`);
    seen.add(score);
  }));
  if (!v.winner) {
    errors.push("You didn't choose a winner.  There are no ties in debate, though there are sometimes tears.  Be strong.");
  } else {
    if (v.winnerSide === undefined || v[`side${v.winner}`] !== v.winnerSide) errors.push("Your winner and your chosen side did not agree");
    if (!errors.length) {
      const w = Number(v.winner);
      const scores = `(Winner has ${teamPoints(e, v, w)}, loser has ${teamPoints(e, v, 1 - w)})`;
      if (isLowPoint(e, v) && !v.lpw) errors.push(`Please mark if the low-point win is intended.  ${scores}`);
      if (!isLowPoint(e, v) && v.lpw) errors.push(`You marked the low-point win box but this isn't a low point win.  ${scores}`);
    }
  }
  return errors;
}

/* ---------- World Schools ballot ---------- */

const speechTotal = (v, t, p) => round1(SUBCATS.reduce((sum, [c]) => sum + (num(v[`${t}_${p}_${c}`]) || 0), 0));
const worldsTotal = (v, t) => round1(POSITIONS.reduce((sum, p) => sum + speechTotal(v, t, p), 0));

function worldsTable(key, t) {
  const e = EVENTS[key];
  const v = stateOf(key).values;
  const side = e.teams[t];
  const range = (p, min, max) => `Range: ${min * weight(p)}-${max * weight(p)}`;
  const header = (p) => `<tr class="yellowrow smallish centeralign">
    <th>${p === 4 ? "Reply" : "Speech"}</th><th>Speaker</th>
    ${SUBCATS.map(([, label, min, max]) => `<th>${p === 4 ? "" : label}<span class="full point nospace centeralign">${range(p, min, max)}</span></th>`).join("")}
    <th>${p === 4 ? "" : "Speaker Total"}<span class="full point nospace centeralign">${range(p, 60, 80)}</span></th></tr>`;
  const row = (p) => {
    const name = v[`${t}_${p}_speaker`] || "";
    const options = [["", "Choose Speaker"], ...side.speakers.map((s) => {
      // A student gives one main speech; only the first or second speaker may reply.
      const disabled = p === 4
        ? s !== v[`${t}_1_speaker`] && s !== v[`${t}_2_speaker`]
        : [1, 2, 3].some((q) => q !== p && v[`${t}_${q}_speaker`] === s);
      return [s, s, disabled];
    })];
    return `<tr class="row">
      <td class="padleft centeralign semibold">${p === 4 ? "Reply" : p}</td>
      <td class="centeralign">${select(`${t}_${p}_speaker`, `class="plain" aria-label="${side.code} speech ${p} speaker"`, options, name)}</td>
      ${SUBCATS.map(([c, label, min, max]) => `<td class="centeralign">${field(`${t}_${p}_${c}`, `type="number" step="${e.step}" min="${min * weight(p)}" max="${max * weight(p)}" aria-label="${side.code} speech ${p} ${label}"${name ? "" : " disabled"}`, v[`${t}_${p}_${c}`])}</td>`).join("")}
      <td class="centeralign semibold bluetext" data-speech="${t}_${p}">${speechTotal(v, t, p) || ""}</td></tr>`;
  };
  return `<div class="padless martop bordertop flexrow"><span class="half"><h5>${side.code}</h5></span><span class="half rightalign"><h5>${e.sides[t]}</h5></span></div>
    <table class="worlds"><tbody>${header(1)}${row(1)}${row(2)}${row(3)}${header(4)}${row(4)}
    <tr class="row"><td colspan="6" class="rightalign"><span class="semibold redtext biggish">TEAM TOTAL</span> <span class="worlds-total semibold bluetext" data-total="${t}">${worldsTotal(v, t)}</span></td></tr></tbody></table>`;
}

function validateWorlds(e, v) {
  const errors = [];
  e.teams.forEach((side, t) => POSITIONS.forEach((p) => {
    const name = v[`${t}_${p}_speaker`];
    if (!name) return errors.push(`Choose a speaker for ${p === 4 ? "the reply speech" : `speech ${p}`} on ${side.code}`);
    SUBCATS.forEach(([c, label, min, max]) => {
      const score = num(v[`${t}_${p}_${c}`]);
      const what = `${label} points for ${name}${p === 4 ? " in the reply speech" : ""}`;
      if (Number.isNaN(score)) errors.push(`${what} missing`);
      else if (score < min * weight(p)) errors.push(`${what} (${score}) were below minimum ${min * weight(p)}`);
      else if (score > max * weight(p)) errors.push(`${what} (${score}) were above maximum ${max * weight(p)}`);
    });
  }));
  if (!errors.length && worldsTotal(v, 0) === worldsTotal(v, 1)) errors.push("Both teams have the same number of points.  Ties are not allowed");
  if (!v.winner) {
    errors.push("You didn't choose a winner.", "There are no ties in debate, though there are sometimes tears.  Be strong.");
  } else {
    if (v.winnerSide !== v.winner) errors.push("Your winner and your chosen side did not agree");
    else if (!errors.length && worldsTotal(v, Number(v.winner)) < worldsTotal(v, 1 - Number(v.winner))) errors.push("Low point wins are not allowed by this tournament.  Please fix points.");
  }
  return errors;
}

/* ---------- ballot screens ---------- */

function ballot(key) {
  const e = EVENTS[key];
  const s = stateOf(key);
  let body;
  if (e.type === "speech") {
    body = `${pointsRules(e)}${errorBox(s.errors)}<form novalidate data-ballot="${key}">${speechTable(key)}
      <div class="liblrow rightalign padvert"><span class="half centeralign nospace"><input type="submit" value="Submit Ballot"></span></div>${feedback(key)}</form>${topics(e)}`;
  } else if (e.type === "debate") {
    body = `${pointsRules(e)}${errorBox(s.errors)}<form novalidate data-ballot="${key}">${debateTable(key)}${winnerRow(e, s.values)}${lowPointBox(key)}
      <div class="liblrow rightalign padvert"><span class="half centeralign nospace"><input type="submit" value="Submit Ballot"></span></div>${feedback(key)}</form>`;
  } else {
    body = `<div class="centeralign bigger"><p>${e.motion}</p></div>${errorBox(s.errors)}<form novalidate data-ballot="${key}">
      ${worldsTable(key, 0)}${worldsTable(key, 1)}${winnerRow(e, s.values).replace("Winner</span>", "Win goes to:</span>")}
      <div class="liblrow rightalign padvert"><span class="half centeralign nospace"><input type="submit" value="Submit Ballot"></span></div>${feedback(key)}</form>`;
  }
  return `<div class="main ballotmain">${ballotHeader(e)}${body}</div><div class="menu ballotmenu">${ballotMenu(key)}</div>`;
}

function confirmScreen(key) {
  const e = EVENTS[key];
  const s = stateOf(key);
  const v = s.values;
  let summary;
  if (e.type === "speech") {
    const rows = e.entries.map(([code, name], i) => ({ code, name, title: v[`title${i}`], rank: Number(v[`rank${i}`]), points: v[`points${i}`] })).sort((a, b) => a.rank - b.rank);
    summary = `<h4 class="marbottommore">Please confirm your ranking of this round:</h4>
      <table><thead><tr class="yellowrow smallish centeralign"><th>Rank</th><th>Points</th><th>Code</th><th>Name</th><th>Title/Question</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr class="${i % 2 ? "odd" : "even"}"><td class="centeralign">${r.rank}</td><td class="centeralign">${esc(r.points)}</td><td class="centeralign">${r.code}</td><td>${r.name}</td><td>${esc(r.title)}</td></tr>`).join("")}</tbody></table>`;
  } else {
    const w = Number(v.winner);
    const side = e.sides[Number(v.winnerSide)];
    const lines = (t) => e.type === "wsdc"
      ? POSITIONS.map((p) => [`${p === 4 ? "Reply" : p}. ${v[`${t}_${p}_speaker`]}`, speechTotal(v, t, p)])
      : e.teams[t].speakers.map((name, j) => [name, v[`p${t}_${j}`]]);
    summary = `<h2>Your ballot is almost complete</h2>
      <div class="full flexrow centeralign"><h5>You voted for ${side}: ${e.teams[w].code}</h5></div>
      <div class="full flexrow">${e.teams.map((t, i) => `<span class="half marbottom top padleft padright">
        <div class="full flexrow"><span class="twothirds"><h6>${t.code}/${e.sides[Number(e.type === "wsdc" ? i : v[`side${i}`])]}</h6></span>
        <span class="third nowrap padtop semibold centeralign ${w === i ? "greentext" : "redtext"}">${w === i ? "WINNING SIDE" : "LOSING SIDE"}</span></div>
        ${lines(i).map(([name, score]) => `<div class="row flexrow"><span class="fourfifths padleft padvertless">${esc(name)}</span><span class="fifth rightalign padright">${esc(score)}</span></div>`).join("")}
        <div class="bluebordertop flexrow"><span class="fourfifths semibold padleft padvert">TEAM TOTAL</span><span class="fifth rightalign padright">${e.type === "wsdc" ? worldsTotal(v, i) : teamPoints(e, v, i)}</span></div>
      </span>`).join("")}</div>`;
  }
  return layout(
    `<div class="full">${summary}
      <p class="centeralign padtopmore martopmuchmore redtext semibold bluebordertop">Please check the accuracy of the information above &amp; confirm below.</p>
      <p class="centeralign graytext bigger semibold marbottommore">You cannot change scores once confirmed. You may write or edit feedback until the end of the tournament.</p>
      <div class="full flexrow">
        <span class="half centeralign padleft padright"><button type="button" class="redtext buttonwhite invert full confirm wrap" data-action="reenter" data-event="${key}">NO! RE-ENTER BALLOT</button></span>
        <span class="half centeralign padleft padright"><button type="button" class="greentext buttonwhite invert full confirm wrap" data-action="confirm" data-event="${key}">YES! CORRECT! CONFIRMED!</button></span>
      </div></div>`,
    `<div class="sidenote"><h4>${e.type === "speech" ? "RFR" : "RFD"}</h4><p class="pre">${esc(s.comments.rfd)}</p></div>`,
  );
}

function confirmedScreen(key) {
  const e = EVENTS[key];
  const s = stateOf(key);
  const v = s.values;
  let result = "";
  if (e.type !== "speech") {
    const w = Number(v.winner);
    const side = e.sides[Number(v.winnerSide)];
    result = `<div class="martopmuchmore flexrow"><span class="third nospace"><h5 class="nospace">Decision Complete</h5></span>
      <span class="twothirds rightalign bigger semibold bluetext nospace">${e.teams[w].code} wins on the ${side}</span></div>
      <div class="odd ltbordertop martopmore flexrow padvert"><span class="third biggish padleft">${JUDGE} votes for</span><span class="sixth biggish redtext">${side}</span><span class="half biggish">${e.teams[w].code}</span></div>`;
  }
  return layout(
    `<div class="full flexrow marbottom"><span class="fourfifths nospace"><h4 class="nospace">Results Confirmed</h4></span>
      <span class="fifth rightalign nospace"><a class="buttonwhite bluetext fa fa-lg fa-home" href="#home" title="Return home"></a></span></div>
    <p class="bigger bluetext centeralign padvertmore odd">You were the <span class="redtext inline">1st</span> judge out of <span class="redtext inline">1</span> to submit your ballot for ${e.abbr} Round 1</p>
    ${result}
    ${s.comments.rfd ? `<h5 class="martopmuchmore">Your ${e.type === "speech" ? "Reason for Rankings" : "RFD"}</h5><p class="pre padleft">${esc(s.comments.rfd)}</p>` : ""}`,
    judgeMenu(),
  );
}

/* ---------- routing and events ---------- */

const current = () => {
  const key = location.hash.slice(1);
  return EVENTS[key] ? key : null;
};

function render() {
  const key = current();
  const s = key && stateOf(key);
  app.innerHTML = !key ? ({ "#home": home, "#messages": messages }[location.hash] ?? front)() : s.stage === "confirm" ? confirmScreen(key) : s.stage === "done" ? confirmedScreen(key) : ballot(key);
  tick();
  document.dispatchEvent(new Event("ballot:render"));
}

// Redraw the ballot without losing the reader's place or focus.
function refresh(focusKey) {
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
  if (focusKey) app.querySelector(`[data-key="${focusKey}"]`)?.focus();
}

app.addEventListener("input", (evt) => {
  const key = current();
  if (!key) return;
  const t = evt.target;
  const s = stateOf(key);
  const e = EVENTS[key];
  if (t.dataset.comment) {
    s.comments[t.dataset.comment] = t.value;
    return;
  }
  const name = t.dataset.key;
  if (!name || t.tagName === "SELECT" || t.type === "radio" || t.type === "checkbox") return;
  s.values[name] = t.value;
  if (e.type === "wsdc") {
    const [team, position] = name.split("_");
    app.querySelector(`[data-speech="${team}_${position}"]`).textContent = speechTotal(s.values, team, Number(position)) || "";
    app.querySelector(`[data-total="${team}"]`).textContent = worldsTotal(s.values, Number(team));
  } else if (e.type === "debate") {
    e.teams.forEach((_, i) => { app.querySelector(`[data-total="${i}"]`).textContent = teamPoints(e, s.values, i); });
    app.querySelector("#lpwbox").hidden = !(isLowPoint(e, s.values) || s.values.lpw);
  }
});

app.addEventListener("change", (evt) => {
  const key = current();
  if (!key) return;
  const t = evt.target;
  const s = stateOf(key);
  const e = EVENTS[key];
  const name = t.dataset.key;
  if (!name) return;
  const v = s.values;
  if (name === "commentTab") {
    s.commentTab = t.value;
    return refresh(name);
  }
  if (t.type === "checkbox") {
    v[name] = t.checked;
    return;
  }
  if (e.type === "wsdc" && t.type === "number") {
    const score = num(t.value);
    const min = Number(t.min);
    const max = Number(t.max);
    if (score > max) alert(`${score} is beyond the maximum points allowed.  The maximum is ${max}`);
    else if (score < min) alert(`${score} is below the minimum points allowed.  The minimum is ${min}`);
    else return;
    v[name] = "";
    return refresh();
  }
  if (t.tagName !== "SELECT" && t.type !== "radio") return;
  v[name] = t.value;
  // Choosing a winner and a side keeps the two consistent, as Tabroom does.
  if (e.type === "debate" && name === "winner" && t.value !== "" && v[`side${t.value}`]) v.winnerSide = v[`side${t.value}`];
  if (e.type === "debate" && name === "winnerSide") {
    const i = teamOnSide(e, v, t.value);
    if (i >= 0) v.winner = String(i);
  }
  if (e.type === "wsdc" && name.endsWith("_speaker")) {
    const [team] = name.split("_");
    const reply = v[`${team}_4_speaker`];
    if (reply && reply !== v[`${team}_1_speaker`] && reply !== v[`${team}_2_speaker`]) v[`${team}_4_speaker`] = "";
  }
  refresh(t.type === "radio" ? null : name);
});

app.addEventListener("submit", (evt) => {
  evt.preventDefault();
  const key = evt.target.dataset.ballot;
  const e = EVENTS[key];
  const s = stateOf(key);
  const validate = { speech: validateSpeech, debate: validateDebate, wsdc: validateWorlds }[e.type];
  s.errors = validate(e, s.values);
  if (!s.errors.length) s.stage = "confirm";
  render();
  window.scrollTo(0, 0);
});

app.addEventListener("click", (evt) => {
  const t = evt.target.closest("[data-action],[data-tab],[data-timer]");
  const key = current();
  if (!t || !key) return;
  const s = stateOf(key);
  if (t.dataset.tab) {
    s.commentTab = t.dataset.tab;
    return refresh();
  }
  if (t.dataset.action) {
    s.stage = t.dataset.action === "confirm" ? "done" : "edit";
    s.done = s.stage === "done";
    render();
    return window.scrollTo(0, 0);
  }
  const timer = s.timers[t.dataset.timer];
  const now = Date.now();
  const left = timer.ends ? timer.ends - now : timer.left;
  const op = t.dataset.op;
  if (op === "toggle") {
    if (timer.ends) Object.assign(timer, { left, ends: null });
    else timer.ends = now + left;
  } else if (op === "reset") {
    Object.assign(timer, { left: timer.start, ends: null });
  } else {
    const change = op === "add" ? 60000 : -60000;
    if (timer.ends) timer.ends += change;
    else timer.left += change;
  }
  tick();
});

function tick() {
  const key = current();
  if (!key) return;
  const s = stateOf(key);
  app.querySelectorAll("[data-clock]").forEach((clock) => {
    const timer = s.timers[clock.dataset.clock];
    const ms = timer.ends ? timer.ends - Date.now() : timer.left;
    const total = Math.ceil(Math.abs(ms) / 1000);
    clock.textContent = `${ms < 0 && total ? "-" : ""}${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
    clock.classList.toggle("redtext", ms < 0);
    const button = app.querySelector(`[data-timer="${clock.dataset.clock}"][data-op="toggle"]`);
    button.classList.toggle("fa-play", !timer.ends);
    button.classList.toggle("fa-pause", Boolean(timer.ends));
  });
}

document.getElementById("source").href = SOURCE_URL;
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
setInterval(tick, 250);
render();
