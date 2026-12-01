"""ffmpeg로 자막을 영상에 입히기(하드섭)."""

from __future__ import annotations

import subprocess
from pathlib import Path


def _escape(path: str) -> str:
    # ffmpeg filter 문법용 이스케이프
    return path.replace("\\", "/").replace(":", r"\:").replace("'", r"\'")


def burn_subtitles(
    video: str, srt: str, out: str, font: str = "Noto Sans CJK KR", font_size: int = 16
) -> Path:
    style = (
        f"FontName={font},FontSize={font_size},PrimaryColour=&H00FFFFFF,"
        "OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=0,MarginV=30"
    )
    vf = f"subtitles='{_escape(str(srt))}':charenc=UTF-8:force_style='{style}'"
    subprocess.run(
        ["ffmpeg", "-y", "-i", video, "-vf", vf, "-c:a", "copy", out],
        check=True, capture_output=True,
    )
    return Path(out)
