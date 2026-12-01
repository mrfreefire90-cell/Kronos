"""Local media tools that run without a GPU: voice (Piper TTS), editing and
analysis (ffmpeg / ffprobe). Every function here produces real files."""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import wave
from pathlib import Path

from . import config

VOICES_DIR = config.STUDIO_ROOT / "models" / "voices"
VOICE_ALIASES = {
    "es-mx-male": "es_MX-claude-high",
    "es-ar-female": "es_AR-daniela-high",
    "en-us": "en_US-lessac-medium",
}


def _run(cmd: list[str]) -> str:
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"{cmd[0]} failed ({p.returncode}): {p.stderr[-3000:]}")
    return p.stdout


def ffmpeg(*args: str) -> None:
    _run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args])


# ------------------------------------------------------------------ voice
def list_voices() -> list[str]:
    return sorted(p.name[:-5] for p in VOICES_DIR.glob("*.onnx"))


def tts(text: str, out_wav: str | Path, voice: str = "es-mx-male", speed: float = 1.0) -> Path:
    """Text to speech with Piper (local, CPU). Returns the wav path."""
    from piper import PiperVoice, SynthesisConfig  # lazy: optional dependency

    name = VOICE_ALIASES.get(voice, voice)
    model = VOICES_DIR / f"{name}.onnx"
    if not model.exists():
        raise FileNotFoundError(f"Voice '{name}' not installed in {VOICES_DIR}. Installed: {list_voices()}")
    pv = PiperVoice.load(str(model))
    out = Path(out_wav)
    out.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out), "wb") as wf:
        pv.synthesize_wav(text, wf, syn_config=SynthesisConfig(length_scale=1.0 / max(speed, 0.1)))
    return out


# --------------------------------------------------------------- probing
def probe(path: str | Path) -> dict:
    return json.loads(_run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format",
                            "-show_streams", str(path)]))


def duration(path: str | Path) -> float:
    return float(probe(path)["format"]["duration"])


def has_audio(path: str | Path) -> bool:
    return any(s["codec_type"] == "audio" for s in probe(path)["streams"])


# --------------------------------------------------------------- editing
def fit_aspect(src: str | Path, dst: str | Path, width: int, height: int, fps: int = 24) -> Path:
    """Scale + center-crop a clip to an exact frame size (9:16, 16:9, 1:1 ...)."""
    vf = (f"scale={width}:{height}:force_original_aspect_ratio=increase,"
          f"crop={width}:{height},setsar=1,fps={fps}")
    ffmpeg("-i", str(src), "-vf", vf, "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", str(dst))
    return Path(dst)


def still_to_clip(image: str | Path, dst: str | Path, seconds: float, width: int, height: int,
                  fps: int = 24, zoom: bool = True) -> Path:
    """Ken-Burns clip from a still. Not AI motion: used only as an explicit fallback."""
    frames = max(1, int(seconds * fps))
    if zoom:
        vf = (f"scale={width * 2}:{height * 2}:force_original_aspect_ratio=increase,crop={width * 2}:{height * 2},"
              f"zoompan=z='min(zoom+0.0008,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
              f":d={frames}:s={width}x{height}:fps={fps},setsar=1")
    else:
        vf = f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},setsar=1"
    ffmpeg("-loop", "1", "-i", str(image), "-vf", vf, "-t", f"{seconds:.3f}", "-r", str(fps),
           "-c:v", "libx264", "-pix_fmt", "yuv420p", str(dst))
    return Path(dst)


def retime(src: str | Path, dst: str | Path, seconds: float) -> Path:
    """Make a clip exactly `seconds` long: slow it down / speed it up (no frame dropping beyond 2x)."""
    d = duration(src)
    factor = seconds / d
    ffmpeg("-i", str(src), "-vf", f"setpts={factor:.5f}*PTS", "-an", "-t", f"{seconds:.3f}",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", str(dst))
    return Path(dst)


def mux_audio(video: str | Path, audio: str | Path, dst: str | Path, pad_video: bool = True) -> Path:
    """Put an audio track on a clip. If the audio is longer, the last frame is held."""
    vd, ad = duration(video), duration(audio)
    vf = []
    if pad_video and ad > vd:
        vf = ["-vf", f"tpad=stop_mode=clone:stop_duration={ad - vd + 0.05:.3f}"]
    ffmpeg("-i", str(video), "-i", str(audio), *vf, "-map", "0:v:0", "-map", "1:a:0",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
           "-t", f"{max(vd, ad):.3f}", str(dst))
    return Path(dst)


def ensure_audio(src: str | Path, dst: str | Path) -> Path:
    """Add a silent stereo track so clips with and without sound can be concatenated."""
    if has_audio(src):
        shutil.copy(src, dst)
        return Path(dst)
    ffmpeg("-i", str(src), "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-shortest",
           "-c:v", "copy", "-c:a", "aac", str(dst))
    return Path(dst)


def concat(clips: list[str | Path], dst: str | Path, width: int, height: int, fps: int = 24,
           crossfade: float = 0.0) -> Path:
    """Join clips (re-encoded to one size/fps). Optional video+audio crossfade between clips."""
    clips = [Path(c) for c in clips]
    if not clips:
        raise ValueError("no clips to concatenate")
    inputs: list[str] = []
    for c in clips:
        inputs += ["-i", str(c)]
    norm = []
    for i, c in enumerate(clips):
        norm.append(f"[{i}:v]scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},"
                    f"setsar=1,fps={fps},format=yuv420p[v{i}]")
        if has_audio(c):
            norm.append(f"[{i}:a]aresample=44100,aformat=channel_layouts=stereo[a{i}]")
        else:
            norm.append(f"anullsrc=r=44100:cl=stereo,atrim=0:{duration(c):.3f}[a{i}]")
    if crossfade <= 0 or len(clips) == 1:
        chain = "".join(f"[v{i}][a{i}]" for i in range(len(clips)))
        filt = ";".join(norm) + f";{chain}concat=n={len(clips)}:v=1:a=1[v][a]"
    else:
        durs = [duration(c) for c in clips]
        parts = list(norm)
        vprev, aprev, t = "v0", "a0", durs[0]
        for i in range(1, len(clips)):
            off = t - crossfade
            parts.append(f"[{vprev}][v{i}]xfade=transition=fade:duration={crossfade}:offset={off:.3f}[vx{i}]")
            parts.append(f"[{aprev}][a{i}]acrossfade=d={crossfade}[ax{i}]")
            vprev, aprev, t = f"vx{i}", f"ax{i}", off + durs[i]
        filt = ";".join(parts) + f";[{vprev}]null[v];[{aprev}]anull[a]"
    ffmpeg(*inputs, "-filter_complex", filt, "-map", "[v]", "-map", "[a]", "-c:v", "libx264",
           "-pix_fmt", "yuv420p", "-crf", "18", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(dst))
    return Path(dst)


def mix_music(video: str | Path, music: str | Path, dst: str | Path, music_db: float = -18.0) -> Path:
    ffmpeg("-i", str(video), "-stream_loop", "-1", "-i", str(music), "-filter_complex",
           f"[1:a]volume={music_db}dB[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0[a]",
           "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", str(dst))
    return Path(dst)


def burn_subtitles(video: str | Path, srt: str | Path, dst: str | Path, font_size: int = 14) -> Path:
    style = f"FontName=DejaVu Sans,FontSize={font_size},PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Alignment=2,MarginV=40"
    ffmpeg("-i", str(video), "-vf", f"subtitles={srt}:force_style='{style}'", "-c:a", "copy", str(dst))
    return Path(dst)


def write_srt(cues: list[tuple[float, float, str]], dst: str | Path) -> Path:
    def ts(t: float) -> str:
        h, rem = divmod(t, 3600)
        m, s = divmod(rem, 60)
        return f"{int(h):02}:{int(m):02}:{int(s):02},{int((s % 1) * 1000):03}"
    lines = [f"{i}\n{ts(a)} --> {ts(b)}\n{txt}\n" for i, (a, b, txt) in enumerate(cues, 1)]
    Path(dst).write_text("\n".join(lines), encoding="utf-8")
    return Path(dst)


def trim(src: str | Path, dst: str | Path, start: float, end: float) -> Path:
    ffmpeg("-ss", f"{start:.3f}", "-to", f"{end:.3f}", "-i", str(src), "-c:v", "libx264",
           "-pix_fmt", "yuv420p", "-c:a", "aac", str(dst))
    return Path(dst)


def upscale_video_lanczos(src: str | Path, dst: str | Path, scale: float = 2.0) -> Path:
    """Classic (non-AI) upscale + light sharpening. The AI path is the SeedVR2 workflow."""
    ffmpeg("-i", str(src), "-vf", f"scale=iw*{scale}:ih*{scale}:flags=lanczos,unsharp=5:5:0.6",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-c:a", "copy", str(dst))
    return Path(dst)


def extract_audio(src: str | Path, dst: str | Path) -> Path:
    ffmpeg("-i", str(src), "-vn", "-ac", "1", "-ar", "16000", str(dst))
    return Path(dst)


def extract_frame(src: str | Path, dst: str | Path, at: float = 0.0) -> Path:
    ffmpeg("-ss", f"{at:.3f}", "-i", str(src), "-frames:v", "1", str(dst))
    return Path(dst)


def last_frame(src: str | Path, dst: str | Path) -> Path:
    ffmpeg("-sseof", "-0.1", "-i", str(src), "-update", "1", "-frames:v", "1", str(dst))
    return Path(dst)


# --------------------------------------------------------------- analysis
def analyze_reference(video: str | Path, out_dir: str | Path, threshold: float = 0.3) -> dict:
    """Reference Video Analyzer: metadata, shot cuts, keyframes per shot, motion energy, loudness."""
    video, out = Path(video), Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    meta = probe(video)
    vstream = next(s for s in meta["streams"] if s["codec_type"] == "video")
    dur = float(meta["format"]["duration"])
    num, den = (vstream.get("avg_frame_rate") or "0/1").split("/")
    fps = float(num) / float(den or 1) if float(den or 1) else 0.0

    p = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(video), "-vf",
                        f"select='gt(scene,{threshold})',showinfo", "-an", "-f", "null", "-"],
                       capture_output=True, text=True)
    cuts = [float(x) for x in re.findall(r"pts_time:([0-9.]+)", p.stderr)]
    bounds = [0.0] + cuts + [dur]
    shots = []
    for i in range(len(bounds) - 1):
        a, b = bounds[i], bounds[i + 1]
        if b - a < 0.15:
            continue
        kf = out / f"shot_{len(shots) + 1:02d}.jpg"
        extract_frame(video, kf, at=(a + b) / 2)
        shots.append({"index": len(shots) + 1, "start": round(a, 3), "end": round(b, 3),
                      "duration": round(b - a, 3), "keyframe": str(kf)})

    # Motion energy: mean absolute frame difference per second (0-255 scale).
    p = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(video), "-vf",
                        "fps=4,scale=160:-2,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG",
                        "-an", "-f", "null", "-"], capture_output=True, text=True)
    motion = [float(x) for x in re.findall(r"lavfi\.signalstats\.YAVG=([0-9.]+)", p.stderr)]
    loud = None
    if any(s["codec_type"] == "audio" for s in meta["streams"]):
        p = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(video), "-af", "ebur128", "-f", "null", "-"],
                           capture_output=True, text=True)
        m = re.findall(r"I:\s+(-?[0-9.]+) LUFS", p.stderr)
        loud = float(m[-1]) if m else None
    report = {
        "file": str(video), "duration": dur, "fps": round(fps, 3),
        "width": vstream.get("width"), "height": vstream.get("height"),
        "aspect": f"{vstream.get('width')}:{vstream.get('height')}",
        "has_audio": loud is not None, "loudness_lufs": loud,
        "shots": shots, "shot_count": len(shots),
        "avg_shot_length": round(dur / max(len(shots), 1), 3),
        "motion_energy_avg": round(sum(motion) / len(motion), 2) if motion else None,
        "motion_energy_peak": round(max(motion), 2) if motion else None,
        "pacing": ("fast" if dur / max(len(shots), 1) < 1.5 else "medium" if dur / max(len(shots), 1) < 4 else "slow"),
    }
    (out / "analysis.json").write_text(json.dumps(report, indent=2))
    return report
