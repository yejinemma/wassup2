from __future__ import annotations

from pathlib import Path

from .models import Cue


def fmt_time(seconds: float) -> str:
    ms = max(0, int(round(seconds * 1000)))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def to_srt(cues: list[Cue], langs: list[str]) -> str:
    """langs가 여러 개면 한 자막 안에 줄바꿈으로 함께 표시 (이중 자막)."""
    blocks = []
    for i, c in enumerate(cues, 1):
        lines = [c.text(lang) for lang in langs if c.text(lang)]
        blocks.append(f"{i}\n{fmt_time(c.start)} --> {fmt_time(c.end)}\n" + "\n".join(lines))
    return "\n\n".join(blocks) + "\n"


def write_srt(cues: list[Cue], langs: list[str], path: str | Path) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(to_srt(cues, langs), encoding="utf-8")
    return path
