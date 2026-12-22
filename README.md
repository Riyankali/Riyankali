# Imtiyaz Qureshi — KSPL batting reel

Highlight-reel kit for **Imtiyaz Qureshi's batting** in
*Yogashree Raichur Kings vs CMM Lions Haveri — KSPL Season 03, Match 45*
([source stream](https://www.youtube.com/live/RcTgSilpN2Q), 2h44m, uploaded 16 Nov 2026).

The edit is built from two things that are ready here — **the graphics** and **the renderer** —
plus **one match file you supply**, because this workspace has no route to YouTube
(only package registries are reachable from here, so the stream can't be downloaded here).

---

## Step 1 — mark his shots (the only manual part, ~5 minutes)

Open **`tools/mark_reel.html`** — it plays the stream and writes your cut-list for you.
Either use the live preview, or serve it locally where YouTube is reachable:

```bash
python -m http.server 8000 --directory tools
# then open http://localhost:8000/mark_reel.html
```

* `I` marks the in-point, `O` marks the out-point, `Enter` jumps to the label box, `Space`
  plays/pauses, `←`/`→` nudge 5s, `Backspace` deletes the last shot.
* Each shot gets a ½× toggle (exports as `slow=0.5`) and a preview button.
* It shows a running total and warns when the reel passes 90 seconds.
* **Download cutlist.txt** when you're done — that file drops straight into the renderer, or paste
  it here and I'll take it from there.

Marks are saved in the browser as you go, so a refresh won't lose them.

## Step 2 — render

**A. Render it here.** Upload the match file into this repo (e.g. `footage/match.mp4`), fill in
timestamps in [`cutlist.txt`](cutlist.txt), and the reel renders in one command:

```bash
python scripts/reel.py --video footage/match.mp4 --cutlist cutlist.txt --out out/reel.mp4
```

**B. Render it on your machine.** Same command, wherever YouTube *is* reachable:
download the stream with your own tool, then run the line above.

Either way you get a **1920×1080, 30 fps, H.264 + AAC** reel at −14 LUFS (YouTube's loudness
target), with the title card, name lower-third, per-shot captions, crossfades and end card baked in.

```bash
# one-time setup
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt          # Pillow + imageio-ffmpeg (bundles ffmpeg)

# build everything: 16:9 master + 9:16 social cut, captions burned on
python scripts/reel.py --video footage/match.mp4 --cutlist cutlist.txt \
       --out out/reel.mp4 --format both --tags
```

`--format both` writes `out/reel.mp4` and `out/reel_vertical.mp4`.
Add `--dry-run` to print every ffmpeg command without encoding anything.

---

## What's in the repo

| Path | What it is |
| --- | --- |
| `scripts/reel.py` | The renderer: trims shots, slow-mo, crossfades, overlays, music, loudness. |
| `scripts/make_graphics.py` | Regenerates every card from text — change a name, re-run, re-render. |
| `graphics/title_16x9.jpg`, `title_9x16.jpg` | Opening title cards (name, kicker, matchup, ball motif). |
| `graphics/lower_third.png` | Transparent name strip, animated in for the first shot. |
| `graphics/end_16x9.jpg`, `end_9x16.jpg` | End cards. |
| `cutlist.txt` | The edit decision list — this is the only file you edit per reel. |
| `tools/mark_reel.html` | Timestamp marker: plays the stream, exports `cutlist.txt` in the right format. |
| `captions.md` | Ready-to-paste titles, descriptions and hashtags for each platform. |
| `assets/fonts/` | Anton, Bebas Neue, Inter (SIL Open Font License, see `OFL-LICENSE.txt`). |

## Cut-list format

One shot per line: `start-end | label | flags`

```
#  HH:MM:SS(.mmm)-HH:MM:SS | what happened | flags
01:12:34.000-01:12:39.500 | Pull through midwicket
01:12:41.000-01:12:45.800 | Lofted six over long-on | slow=0.5
01:12:52.000-01:12:55.400 | Late cut past point    | zoom=1.2
```

* `start-end` — in the **source** file's timecode (seconds optional: `01:12:34` works).
* `label` — burned on screen with `--tags`; leave empty for no caption.
* `slow=0.5` — half speed (audio follows); `zoom=1.15` — punch-in; `mute` — drop source audio.
* Lines count toward the reel: 8–12 shots ≈ 60–90 s, which is the sweet spot. The script warns
  you if the reel drifts past 90 s.

## Finding his batting in a 2h44m stream

The timestamp hunt is the only manual part, and it's quick if you go at it this way:

1. Scrub the **innings overlay** — the stream shows the batting side and score after most balls.
2. Land ~10 minutes before you think he's in, then step forward in 30 s jumps until the
   scoreboard/wicket graphic shows a new batter at the crease.
3. Grab his first three or four scoring shots plus the dismissal, if he was out.
4. Paste the ranges into `cutlist.txt` as you go; `--dry-run` validates every range against the
   file duration before a single frame is encoded.

If you'd rather not scrub, drop the rough window (e.g. *"his innings is around 1:12:00–1:40:00"*)
and the rest can be narrowed from there.

## Options that matter

```
--format 16:9|9:16|both   master, social cut, or both
--fps 30                  frame rate
--xfade 0.25              crossfade length between shots
--tags                    burn each shot's label on screen (top centre)
--smooth-slowmo           motion-interpolated slow-mo (slower render, smoother)
--music track.mp3         music bed, ducked under commentary at --music-gain 0.22
--vertical-fit pad|fill   9:16 framing: blurred pad (default) or centre crop
--crf 18 --preset slow    quality knobs for the final encode
--no-title --no-end --no-lower-third   drop any element
```

## Verified

The renderer was tested end-to-end on a synthetic 20 s 1920×1080 source with a 3-shot cut-list:
15.9 s output, `yuv420p(tv)`, 30 fps, stereo AAC, title + lower-third + tags + end card, and the
same list again as a 1080×1920 vertical cut.

## Notes

* Source audio is kept under the music and normalised to −14 LUFS; skip `--music` for a clean cut.
* Everything is re-encoded once at `--crf 18`, so the reel is upload-ready without a second pass.
* Want a voiceover intro or a stat graphic (runs, balls, boundaries)? Say the word — the card
  generator can add them and the renderer can mix a narration track.
