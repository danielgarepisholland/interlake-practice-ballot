/*
 * Interlake Practice Ballot: the sidebar guide. It lists the steps, explains the
 * current one and marks the matching part of the page with the step number. Written by Interlake Speech &
 * Debate, November 2026, and released with the rest of this folder under the
 * Reciprocal Public License 1.5; see COPYING.
 *
 * Uses EVENTS, POSITIONS, SUBCATS, stateOf, current, chosen, num, weight,
 * isLowPoint, render and states from app.js.
 */
"use strict";

(() => {
  // Single screens shown inside the walkthrough have no guide.
  if (new URLSearchParams(location.search).has("shot")) return;
  const panel = document.getElementById("guide");
  let open = true;
  let shown = ""; // the step on screen, so the page only scrolls when it changes

  const filled = (v, keys, min, max) => keys.every(([key, lo = min, hi = max]) => num(v[key]) >= lo && num(v[key]) <= hi);

  // The screens before the ballot, by address.
  const arrival = {
    front: {
      id: "email",
      title: "Click your email address",
      text: ["Your email in the top right opens Current Ballots & Panels, where every ballot appears.", "Do not click the envelope. It only shows messages, and they can miss a pairing."],
      target: "#tabroom_email",
    },
    messages: {
      id: "messages",
      title: "This is Messages",
      text: ["It is useful for reading past messages, but it is not the final word on pairings.", "Sometimes Tabroom sends no message for a round, and judges who wait for one miss their ballot.", "Click your email instead."],
      target: "#tabroom_email",
    },
    home: {
      id: "home",
      title: "Press START ROUND",
      text: ["This is Current Ballots & Panels. Check it for every round, even if you got no message.", "This picks up your ballot and tells staff you are coming. Press it before you walk to the room, or you may be replaced and fined.", "Check the names first. If an Interlake student is listed, do not start. Tell your coach."],
      target: ".current_ballots a.buttonwhite",
    },
  };

  function ballotSteps(key) {
    const e = EVENTS[key];
    const s = stateOf(key);
    const v = s.values;
    const submitted = s.stage !== "edit";
    // An info step is finished once the judge presses Next.
    // Once the ballot has been submitted, the reading steps stay finished if the judge re-enters it.
    const info = (id, title, text, target) => {
      if (submitted) s.guide.ack[id] = true;
      return { id, title, text, target, info: true, done: Boolean(s.guide.ack[id]) };
    };
    const task = (id, title, text, target, done) => ({ id, title, text, target, done: submitted || done });

    const steps = [info("room", "Check your room", [`This is ${e.abbr} Round 1 in room ${e.room}. Make sure you are in the right room with the right students.`], ".ballotmain > .ltborderbottom")];

    if (e.type === "speech") {
      const all = e.entries.map((_, i) => i);
      steps.push(
        info("topics", "Find the topics", ["Topics are at the very bottom of the ballot. Scroll down to find them.", "Sometimes they are only on paper, so ask at the help desk. Extemp speakers arrive about 30 minutes into the round and already know their topic."], ".topics"),
        info("rules", "Read the points rules", ["Every tournament sets its own point range. It is printed here, so follow it."], ".points-rules"),
        task("ranks", "Rank the speakers", [`Give each speaker a rank from 1 to ${e.entries.length}. 1 is the best.`, "No two speakers can share a rank."], 'input[data-key^="rank"]',
          filled(v, all.map((i) => [`rank${i}`]), 1, e.entries.length) && new Set(all.map((i) => v[`rank${i}`])).size === all.length),
        task("points", "Give points", [`Points go from ${e.min} to ${e.max} here. Give your 1st place 20 or 19, then step down one point for each rank.`, "Stay between 15 and 20. No ties."], 'input[data-key^="points"]',
          filled(v, all.map((i) => [`points${i}`]), e.min, e.max)),
      );
    } else if (e.type === "debate") {
      if (e.pickSides) {
        steps.push(task("sides", "Set the sides", ["The teams flip a coin before the round. Choose which team is Aff and which is Neg."], 'select[data-key^="side"]',
          Boolean(v.side0 && v.side1 && v.side0 !== v.side1)));
      }
      const keys = e.teams.flatMap((t, i) => t.speakers.map((_, j) => [`p${i}_${j}`]));
      steps.push(
        info("rules", "Read the points rules", ["Every tournament sets its own point range and steps. They are printed here, so follow them."], ".points-rules"),
        task("points", "Give speaker points", ["Score each speaker. 28 is average, 29 is good and 30 is exceptional.", "Give 26 to 30. Go below 26 only if a team struggled to finish its speeches or was rude. No two speakers get the same score."], "input.totals",
          filled(v, keys, e.min, e.max)),
        task("winner", "Choose the winner", ["Pick the team that convinced you, then check that the side matches. There are no ties."], ".winner-row",
          Boolean(v.winner && v.winnerSide !== undefined && v[`side${v.winner}`] === v.winnerSide)),
      );
      if (isLowPoint(e, v)) {
        steps.push(task("lpw", "Check the low-point win", ["Your winner has fewer speaker points than the other team.", "If you meant that, tick the box. If not, fix the points."], "#lpwbox", Boolean(v.lpw)));
      }
    } else {
      const speeches = [0, 1].flatMap((t) => POSITIONS.map((p) => [t, p]));
      const keys = speeches.flatMap(([t, p]) => SUBCATS.map(([c, , min, max]) => [`${t}_${p}_${c}`, min * weight(p), max * weight(p)]));
      steps.push(
        task("speakers", "Choose each speaker", ["For every row, choose who gave that speech. The score boxes unlock once you do.", "Only a team's first or second speaker can give the reply."], 'select[data-key$="_speaker"]',
          speeches.every(([t, p]) => v[`${t}_${p}_speaker`])),
        task("scores", "Score each speech", ["Style and Content go from 24 to 32, Strategy from 12 to 16. Reply speeches use half those numbers.", "A main speech usually totals 65 to 75, with 70 average. The totals add up for you."], "table.worlds input",
          filled(v, keys)),
        task("winner", "Choose the winner", ["The winning team must have the higher total. Pick it, then mark its side."], ".winner-row",
          Boolean(v.winner && v.winnerSide === v.winner)),
      );
    }

    steps.push(
      info("feedback", "Add comments", ["Say what worked and what to improve. Comments under Reason go to everyone. A team or speaker tab goes only to them.", "You can write these after you submit, so do not hold up the next round."], ".feedback-area"),
      task("submit", "Submit your ballot", ["Press Submit Ballot. If something is wrong, Tabroom will tell you what to fix."], 'input[type="submit"]', false),
      { id: "confirm", title: "Check, then confirm", text: ["Read your decision carefully. Press NO to change it, or YES to send it.", "You cannot change scores after you confirm."], target: "[data-action]", done: s.stage === "done" },
      { id: "done", title: "You are done", text: ["Your ballot is in. For your next round, click your email and check Current Ballots & Panels.", "Close this tab to go back to the walkthrough."], target: null, done: false, again: true },
    );
    return steps;
  }

  function pick() {
    const key = current();
    if (!key) {
      const screen = { "#home": "home", "#messages": "messages" }[location.hash] ?? "front";
      return { key, steps: [arrival[screen]], index: 0 };
    }
    const s = stateOf(key);
    s.guide ??= { ack: {}, view: null };
    const steps = ballotSteps(key);
    const next = steps.findIndex((step) => !step.done);
    const index = s.guide.view === null ? next : Math.min(s.guide.view, next);
    if (s.stage === "edit" && s.errors.length) {
      return {
        key, steps, index: steps.findIndex((step) => step.id === "submit"),
        step: { id: "errors", title: "Fix the errors", text: ["The red box lists what Tabroom could not accept. Fix each item, then press Submit Ballot again."], target: '.borderred, input[type="submit"]' },
      };
    }
    return { key, steps, index, next };
  }

  // Every step of the practice, from signing in to the confirmed ballot.
  function checklist(key, steps) {
    const opening = [{ title: "Find your ballot" }, { title: "Start your round" }];
    const event = key ?? chosen;
    if (steps) return [...opening, ...steps];
    if (!event) return [...opening, { title: "Fill in and submit your ballot" }];
    stateOf(event).guide ??= { ack: {}, view: null };
    return [...opening, ...ballotSteps(event)];
  }

  function update() {
    document.querySelectorAll(".guide-target").forEach((el) => el.classList.remove("guide-target"));
    document.querySelectorAll(".guide-badge").forEach((el) => el.remove());
    document.querySelectorAll(".guide-host").forEach((el) => el.classList.remove("guide-host"));
    document.body.classList.toggle("guide-on", open);
    document.body.classList.toggle("guide-closed", !open);
    // The ballot's own sidebar makes way while the guide is open.
    document.body.classList.toggle("guide-side", open && Boolean(current()));
    if (!open) {
      panel.innerHTML = '<button type="button" class="guide-show" data-guide="show">Show guide</button>';
      return;
    }
    const { key, steps, index, step: override } = pick();
    const step = override ?? steps[index];
    const list = checklist(key, key ? steps : null);
    const now = key ? index + 2 : location.hash === "#home" ? 1 : 0;
    const buttons = `
      ${key && index > 0 && !override && step.id !== "done" && step.id !== "confirm" ? '<button type="button" data-guide="back">Back</button>' : ""}
      ${!override && key && (step.info || step.done) && step.id !== "done" ? '<button type="button" class="primary" data-guide="next">Next</button>' : ""}
      ${step.again ? '<button type="button" class="primary" data-guide="again">Practice again</button>' : ""}`;
    const scrolled = panel.scrollTop;
    panel.innerHTML = `
      <div class="guide-top"><h2>Practice guide</h2><button type="button" data-guide="hide">Hide guide</button></div>
      <p class="guide-note">This is only for practice. You will not see it at a tournament.</p>
      <ol class="guide-steps">${list.map((item, i) => {
        const state = i < now ? "done" : i === now ? "now" : "todo";
        return `<li class="${state}"${state === "now" ? ' aria-current="step"' : ""}>
          <span class="guide-num">${state === "done" ? "&#10003;" : i + 1}</span>
          <div><h3>${state === "now" ? step.title : item.title}</h3>
          ${state === "now" ? `<div aria-live="polite">${step.text.map((line) => `<p>${line}</p>`).join("")}</div><div class="guide-buttons">${buttons}</div>` : ""}</div></li>`;
      }).join("")}</ol>`;
    panel.scrollTop = scrolled;

    const targets = step.target ? document.querySelectorAll(step.target) : [];
    targets.forEach((el) => el.classList.add("guide-target"));
    // The number goes on the next box still to be filled, so it moves down the ballot with the judge.
    const anchor = [...targets].find((el) => el.value === "") ?? targets[0];
    if (anchor) badge(anchor, now + 1);

    const id = `${key}:${location.hash}:${step.id}`;
    if (id !== shown) {
      shown = id;
      const item = panel.querySelector("li.now");
      // Keep the current step in view inside the sidebar, without scrolling the page.
      if (item) panel.scrollTop = item.offsetTop + item.offsetHeight <= panel.clientHeight ? 0 : item.offsetTop - 120;
      if (anchor) {
        const box = anchor.getBoundingClientRect();
        // A tall block such as the topics list is brought to the top; anything smaller is centred.
        const tall = box.height > window.innerHeight * 0.5;
        if (box.top < 0 || box.bottom > window.innerHeight * 0.65) anchor.scrollIntoView({ block: tall ? "start" : "center" });
      }
    }
  }

  // A numbered marker on the page that matches the step in the sidebar.
  function badge(anchor, number) {
    const box = anchor.matches("input, select, textarea");
    const host = box ? anchor.parentElement : anchor;
    host.classList.add("guide-host");
    const mark = document.createElement("span");
    mark.className = "guide-badge";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = number;
    host.appendChild(mark);
    mark.style.left = `${(box ? anchor.offsetLeft : 0) - 16}px`;
    mark.style.top = `${(box ? anchor.offsetTop : 0) - 16}px`;
  }

  panel.addEventListener("click", (evt) => {
    const action = evt.target.closest("[data-guide]")?.dataset.guide;
    if (!action) return;
    evt.stopPropagation();
    const key = current();
    if (action === "hide" || action === "show") {
      open = action === "show";
      shown = "";
      return update();
    }
    if (action === "again") {
      delete states[key];
      shown = "";
      return render();
    }
    const { steps, index } = pick();
    const guide = stateOf(key).guide;
    if (action === "back") guide.view = index - 1;
    if (action === "next") {
      guide.ack[steps[index].id] = true;
      if (guide.view !== null) guide.view = index + 1 < pick().next ? index + 1 : null;
    }
    update();
  });

  // Typed scores count once the judge leaves the box, so the guide does not jump mid-number.
  document.addEventListener("change", (evt) => {
    if (panel.contains(evt.target)) return;
    const key = current();
    if (key && stateOf(key).guide) stateOf(key).guide.view = null;
    update();
  });
  // Any click on the ballot itself ends a look back at earlier steps.
  document.addEventListener("click", (evt) => {
    if (panel.contains(evt.target)) return;
    const key = current();
    if (key && stateOf(key).guide) stateOf(key).guide.view = null;
    update();
  });
  document.addEventListener("ballot:render", update);
  document.fonts.ready.then(update);
  update();
})();
