/*
 * Interlake Practice Ballot: single screens for the judge walkthrough to show
 * inside its steps (?shot=email|start|ballot|comments|topics). Written by
 * Interlake Speech & Debate, November 2026, and released with the rest of this
 * folder under the Reciprocal Public License 1.5; see COPYING.
 */
"use strict";

(() => {
  const name = new URLSearchParams(location.search).get("shot");
  if (!name) return;
  document.documentElement.classList.add("shot", `shot-${name}`);

  // The part of each screen the walkthrough is talking about.
  const targets = {
    email: "#tabroom_email",
    start: ".current_ballots a.invert",
    ballot: '#sortable input[type="number"], table.worlds input, .winner-row',
  };
  const mark = () => document.querySelectorAll(targets[name] || null).forEach((el) => el.classList.add("guide-target"));

  // Tell the surrounding page how big the screen is, so it can fit the frame to it.
  const page = document.getElementById("overlay");
  const report = () => parent.postMessage({ isdShot: name, width: page.scrollWidth, height: Math.ceil(page.getBoundingClientRect().height) }, location.origin);
  new ResizeObserver(report).observe(page);
  document.addEventListener("ballot:render", () => { mark(); report(); });
  document.fonts.ready.then(report);
  mark();
  report();
})();
