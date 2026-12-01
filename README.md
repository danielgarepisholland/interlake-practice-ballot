# Interlake Practice Ballot

A practice copy of the Tabroom online ballot for training parent judges, with Speech,
Public Forum, Lincoln-Douglas, World Schools and Policy rounds. Plain HTML, CSS and JavaScript:
no server, no database, no build step. Nothing a judge enters is saved.

`?event=speech|pf|ld|ws|policy` shows one event.

## Origin and license

Derived from Tabroom's legacy code, copyright (C) 2004-2023 National Forensics League, d.b.a.
National Speech and Debate Association. Tabroom was written by Chris Palmer, Jon Bruschke and
contributors including Aaron Hardy, Michael Stroud, Gary Larson, Sam Rouse, Peter Dong and
Cal Ellowitz. Source used: <https://github.com/aelfric/Tabroomv3> (a mirror of Tabroom Classic),
commit `ef427d063a1757693137d20df60a2acf3834ed30`.

Licensed under the [Reciprocal Public License 1.5](COPYING), the license of the original.
This is an independent training tool. It is not Tabroom.com and is not run or endorsed by the
National Speech & Debate Association.

## Modifications

Made by Interlake Speech & Debate, November 2026.

| File | Based on | What changed |
|---|---|---|
| `app.js` | `web/user/judge/{menu.mas, panels.mhtml, ballot.mhtml, ballot_save.mhtml, ballot_confirm.mhtml, wsdc_ballot.mhtml, wsdc_save.mhtml}`, `web/funclib/stopwatch.mas` | Rewritten from Perl/Mason and jQuery into browser JavaScript. Made-up tournament data. Fixed settings per event. No saving. World Schools omits ranks, POI points and low point wins, and checks for empty speakers and scores. |
| `index.html` | `web/autohandler`, `web/lib/menu/menubar_index.mas` | Static page. Interlake header in place of the Tabroom logo. Unused menu items do nothing. |
| `tabroom.css`, `reset.css` | `web/lib/css/` | Image paths made relative; references to images not included here removed. |
| `fonts/` | `web/lib/css/fonts/` | Unchanged. Open Sans (Apache 2.0), PT Sans Narrow, Signika, Raleway and Inconsolata (SIL OFL), under their own licenses. |
| `interlake.css` | new | Header, footer and layout additions. Windows narrower than 1000px show a note asking for a laptop. On screens wider than 700px the ballot is drawn at 85% size. |
| `guide.js` | new | Sidebar guide that lists the steps, explains the current one and numbers the matching part of the page. While it is open, the ballot sidebar is hidden. |
| `front()` and `messages()` in `app.js` | new, loosely modeled on `web/index/index.mhtml` and `web/inbox/` | Made-up front page (laid out like Tabroom's upcoming tournaments list) and message list, so judges can practice finding Current Ballots & Panels. The envelope follows `web/funclib/inbox.mas`. |
| `topics()` in `app.js` | `web/user/judge/ballot.mhtml` (ballot topics block) | Made-up Extemp questions under the speech ballot. |
| `images/bg-repeat.png`, `images/lens-flair.png` | `web/lib/images/` | Unchanged. |
| `images/icon-white.png`, `images/favicon.png` | not from Tabroom | Interlake Speech & Debate marks. The license above does not grant rights to use them as a trademark. |

## Running it

Serve this folder with any static file server, for example:

```bash
python3 -m http.server 4179
```
