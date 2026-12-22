#!/usr/bin/env python3
"""Build Imtiyaz Qureshi's batting highlight reel from a match file + cut-list.

Typical use:

    python scripts/reel.py --video match.mp4 --cutlist cutlist.txt --out reel.mp4

It reads the cut-list, trims each moment, optionally slows it down, joins the
shots with short crossfades, then bakes on the title card, name lower-third,
per-shot tags, the end card, a music bed (if given) and loudness for YouTube.

Run with --dry-run to see the plan and every ffmpeg command without encoding.
"""
from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GRAPHICS = ROOT / "graphics"
FONT_DIR = ROOT / "assets" / "fonts"
BODY_FONT = FONT_DIR / "inter-latin-600-normal.ttf"

FORMATS = {
    "16:9": {"size": (1920, 1080), "title": "title_16x9.jpg", "end": "end_16x9.jpg"},
    "9:16": {"size": (1080, 1920), "title": "title_9x16.jpg", "end": "end_9x16.jpg"},
}


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def ffmpeg_bin() -> str:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg
    except ImportError:
        sys.exit("ffmpeg not found. Install it (brew/apt) or `pip install imageio-ffmpeg`.")
    return imageio_ffmpeg.get_ffmpeg_exe()


def run(cmd: list[str], quiet=True) -> subprocess.CompletedProcess:
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        tail = "\n".join((proc.stderr or "").strip().splitlines()[-18:])
        sys.exit(f"ffmpeg failed ({proc.returncode}):\n  {' '.join(cmd[:8])} ...\n{tail}")
    return proc


def probe_duration(path: Path) -> float:
    """Duration in seconds, parsed from ffmpeg's banner (no ffprobe needed)."""
    out = subprocess.run([ffmpeg_bin(), "-hide_banner", "-i", str(path)],
                         capture_output=True, text=True).stderr
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", out)
    if not m:
        sys.exit(f"could not read duration of {path}")
    hh, mm, ss = m.groups()
    return int(hh) * 3600 + int(mm) * 60 + float(ss)


def ts_to_seconds(value: str) -> float:
    value = value.strip().replace(",", ".")
    parts = [float(p) for p in value.split(":")]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    return parts[0]


def seconds_to_ts(sec: float) -> str:
    sec = max(0.0, sec)
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}"


def sanitize_drawtext(text: str) -> str:
    """Keep drawtext from choking: ASCII only, escape its specials."""
    text = re.sub(r"[^\x20-\x7E]", "", text)
    for ch in ("\\", "'", ":", "%"):
        text = text.replace(ch, "\\" + ch)
    return text.strip()


# --------------------------------------------------------------------------- #
# cut-list
# --------------------------------------------------------------------------- #
@dataclass
class Cut:
    start: float
    end: float
    label: str = ""
    speed: float = 1.0
    zoom: float = 0.0
    mute: bool = False
    raw: str = ""

    @property
    def seconds(self) -> float:
        """Length on the timeline after trim + slow-mo."""
        return (self.end - self.start) / self.speed


RANGE_RE = re.compile(r"^\s*([\d:.]+)\s*(?:-|–|>|to)\s*([\d:.]+)\s*$")


def parse_cutlist(path: Path, video_duration: float | None = None) -> list[Cut]:
    cuts: list[Cut] = []
    problems: list[str] = []
    for n, line in enumerate(path.read_text().splitlines(), 1):
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        parts = [p.strip() for p in stripped.split("|")]
        m = RANGE_RE.match(parts[0])
        if not m:
            problems.append(f"line {n}: expected 'HH:MM:SS-HH:MM:SS' before the first |, got {parts[0]!r}")
            continue
        start, end = ts_to_seconds(m.group(1)), ts_to_seconds(m.group(2))
        cut = Cut(start=start, end=end, label=parts[1] if len(parts) > 1 else "", raw=stripped)
        if end <= start:
            problems.append(f"line {n}: end ({seconds_to_ts(end)}) is not after start ({seconds_to_ts(start)})")
            continue
        if video_duration is not None and end > video_duration + 0.5:
            problems.append(f"line {n}: {seconds_to_ts(end)} is past the end of the video "
                            f"({seconds_to_ts(video_duration)})")
            continue
        for flag in parts[2:]:
            if not flag:
                continue
            key, _, val = flag.partition("=")
            key = key.strip().lower()
            if key == "slow":
                cut.speed = max(0.25, min(1.0, float(val or 0.5)))
            elif key == "zoom":
                cut.zoom = min(1.8, max(1.0, float(val or 1.15)))
            elif key == "mute":
                cut.mute = True
            else:
                problems.append(f"line {n}: unknown flag {flag!r} (known: slow=, zoom=, mute)")
        cuts.append(cut)
    if problems:
        print("cut-list problems:")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    if not cuts:
        sys.exit("cut-list has no usable shots")
    return cuts


# --------------------------------------------------------------------------- #
# build
# --------------------------------------------------------------------------- #
@dataclass
class Config:
    video: Path
    cuts: list[Cut]
    fmt: str = "16:9"
    fps: int = 30
    xfade: float = 0.25
    crf: int = 18
    preset: str = "slow"
    title: bool = True
    end: bool = True
    lower_third: bool = True
    tags: bool = False
    smooth_slowmo: bool = False
    music: Path | None = None
    music_gain: float = 0.22
    vertical_fit: str = "pad"
    dry_run: bool = False
    workdir: Path = field(default_factory=lambda: Path(tempfile.mkdtemp(prefix="reel-")))
    out: Path = Path("reel.mp4")
    fmt_out: bool = False

    def out_for(self, fmt: str) -> Path:
        if not self.fmt_out:
            return self.out
        stem = self.out.stem + ("_vertical" if fmt == "9:16" else "")
        return self.out.with_name(stem + self.out.suffix)

    @property
    def size(self) -> tuple[int, int]:
        return FORMATS[self.fmt]["size"]

    @property
    def vertical(self) -> bool:
        return self.fmt == "9:16"


def segment_filter(cfg: Config, cut: Cut) -> str:
    """Video filter for one shot: crop style, slow-mo, punch-in."""
    w, h = cfg.size
    chains = []
    if cfg.vertical and cfg.vertical_fit == "fill":
        # punch into the middle of the frame (loses the sides, fills 9:16)
        chains.append(f"crop=ih*9/16:ih,scale={w}:{h},setsar=1")
    elif cfg.vertical:
        # 16:9 source into 9:16: blurred fill behind a centred picture
        chains.append(
            f"split=2[bg][fg];"
            f"[bg]scale={w}:{h}:force_original_aspect_ratio=increase,"
            f"crop={w}:{h},gblur=sigma=26,eq=brightness=-0.08:saturation=0.9[bgb];"
            f"[fg]scale={w}:-2[fgs];"
            f"[bgb][fgs]overlay=(W-w)/2:(H-h)/2:shortest=1"
        )
    else:
        chains.append(f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}")

    if cut.zoom > 1.0:
        zw, zh = int(w / cut.zoom), int(h / cut.zoom)
        chains.append(f"crop={zw}:{zh},scale={w}:{h},setsar=1")

    vf = ",".join(chains) + f",fps={cfg.fps},format=yuv420p,setsar=1"
    if cut.speed != 1.0:
        vf += f",setpts={1 / cut.speed:.6f}*PTS"
        if cut.speed < 1.0 and cfg.smooth_slowmo:
            # interpolate in-between frames so the slow-mo reads smoothly
            vf += f",minterpolate=fps={cfg.fps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1"
        vf += f",fps={cfg.fps}"
    return vf


def audio_filter(cut: Cut) -> str:
    if cut.mute:
        return "anull"
    if cut.speed != 1.0:
        return f"atempo={cut.speed:.4f},aresample=48000"
    return "aresample=48000"


def build_segment(cfg: Config, cut: Cut, index: int, ff: str) -> Path:
    out = cfg.workdir / f"seg{index:02d}.mp4"
    cmd = [
        ff, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{cut.start:.3f}", "-to", f"{cut.end:.3f}", "-i", str(cfg.video),
        "-vf", segment_filter(cfg, cut),
        "-af", audio_filter(cut),
        "-ac", "2", "-ar", "48000",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "16",
        "-c:a", "aac", "-b:a", "256k",
        "-video_track_timescale", "90000", str(out),
    ]
    if cfg.dry_run:
        print("  " + " ".join(cmd))
        return out
    run(cmd)
    return out


def build_card(cfg: Config, image: Path, out: Path, seconds: float, ff: str) -> Path:
    w, h = cfg.size
    # cards come from full-range JPEGs, so pin them to broadcast range
    vf = (f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},"
          f"fps={cfg.fps},scale=in_range=full:out_range=tv,format=yuv420p,setsar=1,"
          f"fade=in:st=0:d=0.25,fade=out:st={seconds - 0.3:.2f}:d=0.3")
    cmd = [
        ff, "-y", "-hide_banner", "-loglevel", "error",
        "-loop", "1", "-t", f"{seconds:.3f}", "-i", str(image),
        "-f", "lavfi", "-t", f"{seconds:.3f}", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
        "-vf", vf, "-ac", "2",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "16",
        "-c:a", "aac", "-b:a", "256k",
        "-video_track_timescale", "90000", "-shortest", str(out),
    ]
    if cfg.dry_run:
        print("  " + " ".join(cmd))
        return out
    run(cmd)
    return out


def crossfade_join(cfg: Config, parts: list[Path], out: Path, ff: str) -> tuple[Path, list[float]]:
    """Join clips with uniform crossfades. Returns (file, start time per clip)."""
    durations = [probe_duration(p) for p in parts] if not cfg.dry_run else [1.0] * len(parts)
    d = min([cfg.xfade] + [min(durations) / 3]) if durations else cfg.xfade
    starts: list[float] = []
    acc = 0.0
    for i, dur in enumerate(durations):
        starts.append(acc)
        acc += dur - d

    if len(parts) == 1:
        shutil.copy(parts[0], out)
        return out, starts

    inputs: list[str] = []
    for p in parts:
        inputs += ["-i", str(p)]

    fc: list[str] = []
    for i in range(len(parts)):
        fc.append(f"[{i}:v]fps={cfg.fps},settb=AVTB,format=yuv420p,setsar=1[v{i}]")
        fc.append(f"[{i}:a]aformat=sample_fmts=fltp:channel_layouts=stereo[a{i}]")

    offset = durations[0] - d
    v_prev, a_prev = "[v0]", "[a0]"
    for i in range(1, len(parts)):
        v_out, a_out = f"[vx{i}]", f"[ax{i}]"
        fc.append(f"{v_prev}[v{i}]xfade=transition=fade:duration={d:.3f}:offset={offset:.3f}{v_out}")
        fc.append(f"{a_prev}[a{i}]acrossfade=d={d:.3f}:c1=tri:c2=tri{a_out}")
        v_prev, a_prev = v_out, a_out
        offset += durations[i] - d

    fc.append(f"{v_prev}format=yuv420p[vout]")
    fc.append(f"{a_prev}anull[aout]")

    cmd = [ff, "-y", "-hide_banner", "-loglevel", "error", *inputs,
           "-filter_complex", ";".join(fc),
           "-map", "[vout]", "-map", "[aout]",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "16",
           "-c:a", "aac", "-b:a", "256k", "-video_track_timescale", "90000",
           str(out)]
    if cfg.dry_run:
        print("  join: " + " ".join(cmd[:6]) + f" ... ({len(parts)} clips, fade {d:.2f}s)")
        return out, starts
    run(cmd)
    return out, starts


def finish(cfg: Config, body: Path, out: Path, ff: str, shot_spans: list[tuple[float, float]]) -> Path:
    """Bake lower-third, shot tags, music bed and loudness onto the joined body."""
    chains: list[str] = []
    inputs: list[str] = ["-i", str(body)]
    next_idx = 1
    vlabel, alabel = "0:v", "0:a"

    if cfg.lower_third:
        l3 = GRAPHICS / "lower_third.png"
        if not l3.exists():
            sys.exit(f"missing {l3} — run scripts/make_graphics.py first")
        inputs += ["-loop", "1", "-t", "6", "-i", str(l3)]
        idx = next_idx
        next_idx += 1
        w, h = cfg.size
        if cfg.vertical:
            # the card is authored for 16:9; fit it inside the narrow frame
            y = int(h - h * 0.17)
            x = int(w * 0.05)
            fit = f"scale={int(w * 0.90)}:-1,"
        else:
            y, x, fit = h - 300, int(w * 0.06), ""
        chains.append(f"[{idx}:v]{fit}format=rgba,fade=t=in:st=0:d=0.35:alpha=1,"
                      f"fade=t=out:st=3.4:d=0.4:alpha=1[l3]")
        t0 = shot_spans[0][0] if shot_spans else 0.0
        chains.append(f"[{vlabel}][l3]overlay={x}:{y}:enable='between(t,{t0 + 0.15:.2f},{t0 + 4.0:.2f})'[v1]")
        vlabel = "v1"

    if cfg.tags:
        # top-centre, clear of the lower-third at the bottom
        y = int(cfg.size[1] * (0.16 if cfg.vertical else 0.115))
        size = int(cfg.size[1] * (0.030 if cfg.vertical else 0.026))
        for i, (cut, (t0, _t1)) in enumerate(zip(cfg.cuts, shot_spans)):
            safe = sanitize_drawtext(cut.label.upper())
            if not safe:
                continue
            end = min(t0 + 2.1, _t1)
            chains.append(
                f"[{vlabel}]drawtext=fontfile={BODY_FONT}:text='{safe}':"
                f"fontcolor=white@0.94:fontsize={size}:"
                f"box=1:boxcolor=black@0.5:boxborderw={max(10, size // 2)}:"
                f"x=(w-text_w)/2:y={y}:"
                f"enable='between(t,{t0 + 0.25:.2f},{end:.2f})'[t{i}]"
            )
            vlabel = f"t{i}"

    if cfg.music:
        inputs += ["-stream_loop", "-1", "-i", str(cfg.music)]
        idx = next_idx
        next_idx += 1
        chains.append(f"[{idx}:a]volume={cfg.music_gain},aresample=48000,"
                      f"afade=t=in:st=0:d=1.2[m]")
        chains.append(f"[{alabel}][m]amix=inputs=2:duration=first:dropout_transition=0:"
                      f"normalize=0[a1]")
        alabel = "a1"

    chains.append(f"[{alabel}]loudnorm=I=-14:TP=-1.5:LRA=11[aout]")
    chains.append(f"[{vlabel}]format=yuv420p[vout]")

    cmd = [ff, "-y", "-hide_banner", "-loglevel", "error", *inputs,
           "-filter_complex", ";".join(chains),
           "-map", "[vout]", "-map", "[aout]",
           "-c:v", "libx264", "-preset", cfg.preset, "-crf", str(cfg.crf),
           "-profile:v", "high", "-level", "4.2", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
           "-movflags", "+faststart", "-shortest", str(out)]
    if cfg.dry_run:
        print("  finish: " + " ".join(cmd[:5]) + " ... (overlays + loudnorm)")
        return out
    run(cmd)
    return out


def build(cfg: Config) -> Path:
    ff = ffmpeg_bin()
    w, h = cfg.size
    print(f"\n[{cfg.fmt}] {len(cfg.cuts)} shots → {w}x{h} @ {cfg.fps}fps")
    print(f"      source: {cfg.video}")
    if not cfg.dry_run:
        cfg.workdir.mkdir(parents=True, exist_ok=True)

    parts: list[Path] = []
    title_len = 0.0
    if cfg.title:
        card = GRAPHICS / FORMATS[cfg.fmt]["title"]
        if not card.exists():
            sys.exit(f"missing {card} — run scripts/make_graphics.py first")
        title_len = 2.2
        parts.append(build_card(cfg, card, cfg.workdir / "title.mp4", title_len, ff))

    total = 0.0
    for i, cut in enumerate(cfg.cuts, 1):
        total += cut.seconds
        print(f"  {i:02d}. {seconds_to_ts(cut.start)} → {seconds_to_ts(cut.end)}"
              f"  ({cut.seconds:5.2f}s){'  slow ' + str(cut.speed) if cut.speed != 1 else ''}"
              f"{'  zoom' if cut.zoom else ''}  {cut.label}")
        parts.append(build_segment(cfg, cut, i, ff))

    if cfg.end:
        card = GRAPHICS / FORMATS[cfg.fmt]["end"]
        if card.exists():
            parts.append(build_card(cfg, card, cfg.workdir / "end.mp4", 2.0, ff))

    body = cfg.workdir / "body.mp4"
    body, starts = crossfade_join(cfg, parts, body, ff)
    cut_starts = starts[1 if cfg.title else 0:]  # skip the title card clip
    shot_spans = list(zip(cut_starts, [cut.seconds for cut in cfg.cuts]))

    reel_len = total + title_len + (2.0 if cfg.end else 0) - cfg.xfade * (len(parts) - 1)
    flag = "  ⚠ over 90s, trim a shot" if total + title_len > 90 else ""
    print(f"      ≈ {reel_len:.1f}s reel (shots {total:.1f}s){flag}")

    out = Path(cfg.out_for(cfg.fmt))
    finish(cfg, body, out, ff, shot_spans)
    if not cfg.dry_run:
        print(f"      → {out}  ({probe_duration(out):.1f}s)")
    return out


# --------------------------------------------------------------------------- #
# cli
# --------------------------------------------------------------------------- #
def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--video", required=True, type=Path, help="match recording")
    ap.add_argument("--cutlist", required=True, type=Path, help="shot list (see cutlist.txt)")
    ap.add_argument("--out", default=Path("reel.mp4"), type=Path)
    ap.add_argument("--format", default="16:9", choices=["16:9", "9:16", "both"])
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--xfade", type=float, default=0.25, help="crossfade seconds")
    ap.add_argument("--crf", type=int, default=18)
    ap.add_argument("--preset", default="slow")
    ap.add_argument("--music", type=Path, help="music bed to loop under the reel")
    ap.add_argument("--music-gain", type=float, default=0.22)
    ap.add_argument("--no-title", action="store_true")
    ap.add_argument("--no-end", action="store_true")
    ap.add_argument("--no-lower-third", action="store_true")
    ap.add_argument("--tags", action="store_true", help="burn each shot's label as a caption")
    ap.add_argument("--vertical-fit", default="pad", choices=["pad", "fill"],
                    help="9:16 framing: blurred pad (default) or centre crop")
    ap.add_argument("--smooth-slowmo", action="store_true",
                    help="motion-interpolate slow-mo (slower render, smoother)")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)

    if not args.video.exists():
        sys.exit(f"no such video: {args.video}")
    if not args.cutlist.exists():
        sys.exit(f"no such cut-list: {args.cutlist}")

    duration = probe_duration(args.video)
    cuts = parse_cutlist(args.cutlist, duration)
    print(f"source {args.video.name}: {seconds_to_ts(duration)} "
          f"({args.cutlist.name}: {len(cuts)} shots)")

    formats = ["16:9", "9:16"] if args.format == "both" else [args.format]
    for fmt in formats:
        cfg = Config(
            video=args.video, cuts=cuts, fmt=fmt, fps=args.fps, xfade=args.xfade,
            crf=args.crf, preset=args.preset, title=not args.no_title,
            end=not args.no_end, lower_third=not args.no_lower_third,
            vertical_fit=args.vertical_fit, tags=args.tags, smooth_slowmo=args.smooth_slowmo, music=args.music, music_gain=args.music_gain,
            dry_run=args.dry_run, out=args.out,
        )
        cfg.fmt_out = len(formats) > 1 or args.format == "9:16"
        build(cfg)


if __name__ == "__main__":
    main()
