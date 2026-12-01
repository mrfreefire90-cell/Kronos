"""Offline tests (no ComfyUI needed). Run: python -m pytest tests -q"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from chuis import director, media, modules  # noqa: E402
from chuis import workflows as W  # noqa: E402


def test_all_workflows_load_and_bindings_point_at_real_nodes():
    wfs = W.load_all()
    assert len(wfs) >= 40
    for wf in wfs.values():
        g = wf.graph()
        for name, b in wf.inputs.items():
            for t in (b if isinstance(b, list) else [b]):
                assert str(t["nodeId"]) in g, f"{wf.id}.{name} -> missing node {t['nodeId']}"
        for o in wf.outputs:
            assert str(o["nodeId"]) in g, f"{wf.id} output node {o['nodeId']} missing"


def test_bind_scalar_and_multi_target():
    wf = W.get("video-ltxv-2b-image")
    g = W.bind(wf, {"prompt": "hola", "width": 320, "height": 576, "seed": 5, "image": "x.png"})
    assert g["3"]["inputs"]["text"] == "hola"
    assert g["5"]["inputs"]["width"] == 320 and g["15"]["inputs"]["width"] == 320
    assert g["9"]["inputs"]["noise_seed"] == 5
    assert g["14"]["inputs"]["image"] == "x.png"


def test_bind_rejects_unknown_input():
    with pytest.raises(KeyError):
        W.bind(W.get("image-sd-turbo"), {"nope": 1})


def test_random_seed():
    g = W.bind(W.get("image-sd-turbo"), {"seed": -1})
    assert isinstance(g["7"]["inputs"]["noise_seed"], int) and g["7"]["inputs"]["noise_seed"] >= 0


def test_modules_reference_existing_workflows():
    wfs = W.load_all()
    assert len(modules.MODULES) == 22
    for m in modules.MODULES:
        for k, v in m["engines"].items():
            for wid in (v if isinstance(v, list) else [v]):
                if k in ("local", "pipeline"):
                    continue
                assert wid in wfs, f"module {m['id']} -> unknown workflow {wid}"


@pytest.mark.parametrize("dur", director.DURATIONS)
def test_auto_plan_durations(dur):
    p = director.validate(director.auto_plan("una idea", dur, "16:9"))
    assert abs(sum(s["duration"] for s in p["scenes"]) - dur) < 0.2
    assert p["scenes"][0]["beat"] == "hook"


def test_validate_rejects_unknown_character():
    plan = {"characters": [], "scenes": [{"characters": ["ghost"]}]}
    with pytest.raises(ValueError):
        director.validate(plan)


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg missing")
def test_media_concat_and_aspect(tmp_path):
    for i, color in enumerate(["red", "blue"]):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"color={color}:s=320x240:d=1",
                        "-pix_fmt", "yuv420p", str(tmp_path / f"c{i}.mp4")], check=True)
    out = media.concat([tmp_path / "c0.mp4", tmp_path / "c1.mp4"], tmp_path / "o.mp4", 288, 512, crossfade=0.2)
    info = media.probe(out)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    assert (v["width"], v["height"]) == (288, 512)
    assert abs(media.duration(out) - 1.8) < 0.15
    srt = media.write_srt([(0, 1, "hola")], tmp_path / "s.srt")
    assert "00:00:00,000 --> 00:00:01,000" in srt.read_text()


def test_skills_exist():
    skills = Path(__file__).resolve().parents[2] / ".claude" / "skills"
    names = {"video-director", "image-generator", "motion-control", "character-swap", "lip-sync", "ugc-studio",
             "cinema-studio", "storyboard", "viral-remake", "product-video", "video-upscale", "telenovela", "grwm", "tiktok-go"}
    for n in names:
        md = (skills / n / "SKILL.md").read_text()
        assert md.startswith("---\nname: " + n)
        assert (skills / n / "scripts" / "run.sh").exists()
        json.loads((skills / n / "config.json").read_text())
