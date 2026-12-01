"""자막 조각에 시간(타임코드)을 붙인다.

1) whisper 모드: 음성 인식(faster-whisper)으로 단어별 타임스탬프를 얻은 뒤,
   사용자가 준 대본 글자와 인식된 글자를 문자 단위로 정렬해 시간을 매핑한다.
   → 인식이 조금 틀려도 '내 대본 그대로' 자막이 나오고, 싱크만 음성에 맞춰진다.
2) even 모드: 음성 인식 없이 영상 길이를 글자 수 비율로 나눈다 (빠른 초안용).
"""

from __future__ import annotations

import json
import re
import subprocess
from dataclasses import dataclass
from difflib import SequenceMatcher

from .models import Cue


@dataclass
class TimedChar:
    ch: str
    start: float
    end: float


def _norm(text: str) -> str:
    """정렬용 정규화: 공백·문장부호 제거, 소문자."""
    return re.sub(r"[\s\W_]+", "", text).lower()


def media_duration(path: str) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", path],
        capture_output=True, text=True, check=True,
    ).stdout
    return float(json.loads(out)["format"]["duration"])


# ----------------------------------------------------------------- whisper
def transcribe_chars(
    media_path: str, model_size: str = "small", device: str = "auto", progress=None
) -> list[TimedChar]:
    """faster-whisper로 음성 인식 → 글자 단위 타임라인."""
    from faster_whisper import WhisperModel  # 무거운 import는 필요할 때만

    compute_type = "int8" if device in ("cpu", "auto") else "float16"
    model = WhisperModel(model_size, device=device, compute_type=compute_type)
    segments, info = model.transcribe(
        media_path, language="ko", word_timestamps=True, vad_filter=True
    )
    chars: list[TimedChar] = []
    for seg in segments:
        if progress and info.duration:
            progress(min(seg.end / info.duration, 1.0))
        for w in seg.words or []:
            letters = _norm(w.word)
            if not letters:
                continue
            step = (w.end - w.start) / len(letters)
            for i, ch in enumerate(letters):
                chars.append(TimedChar(ch, w.start + i * step, w.start + (i + 1) * step))
    return chars


def align_chunks(chunks: list[str], asr: list[TimedChar], total: float | None = None) -> list[Cue]:
    """대본 조각들과 음성인식 글자 타임라인을 문자 단위로 정렬."""
    script_chars: list[str] = []
    owner: list[int] = []  # 각 대본 글자가 몇 번째 조각 소속인지
    for ci, chunk in enumerate(chunks):
        for ch in _norm(chunk):
            script_chars.append(ch)
            owner.append(ci)

    a = "".join(script_chars)
    b = "".join(c.ch for c in asr)
    times: list[tuple[float, float] | None] = [None] * len(a)
    for blk in SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(blk.size):
            t = asr[blk.b + k]
            times[blk.a + k] = (t.start, t.end)

    _interpolate(times, total if total is not None else (asr[-1].end if asr else 0.0))

    cues: list[Cue] = []
    for ci, chunk in enumerate(chunks):
        idx = [i for i, o in enumerate(owner) if o == ci]
        if not idx:  # 문장부호뿐인 조각 등
            prev_end = cues[-1].end if cues else 0.0
            cues.append(Cue(ci, prev_end, prev_end + 0.5, chunk))
            continue
        cues.append(Cue(ci, times[idx[0]][0], times[idx[-1]][1], chunk))
    return _polish(cues, total)


def _interpolate(times: list, total: float) -> None:
    """매칭 안 된 글자는 앞뒤 매칭 글자 사이를 선형 보간."""
    n = len(times)
    i = 0
    while i < n:
        if times[i] is not None:
            i += 1
            continue
        j = i
        while j < n and times[j] is None:
            j += 1
        left = times[i - 1][1] if i > 0 else (times[j][0] if j < n else 0.0)
        right = times[j][0] if j < n else max(total, left)
        if i == 0 and j < n:
            left = max(0.0, right - 0.25 * (j - i))  # 앞부분 누락: 글자당 0.25초 가정
        if j == n and right <= left:
            right = left + 0.25 * (j - i)
        step = (right - left) / (j - i)
        for k in range(i, j):
            times[k] = (left + (k - i) * step, left + (k - i + 1) * step)
        i = j


# ----------------------------------------------------------------- even
def even_timing(chunks: list[str], total: float, start: float = 0.0) -> list[Cue]:
    weights = [max(len(_norm(c)), 1) for c in chunks]
    span = max(total - start, 0.1)
    unit = span / sum(weights)
    cues, t = [], start
    for i, (c, w) in enumerate(zip(chunks, weights)):
        cues.append(Cue(i, t, t + w * unit, c))
        t += w * unit
    return cues


# ----------------------------------------------------------------- polish
def _polish(cues: list[Cue], total: float | None, min_dur: float = 0.7, gap: float = 0.04) -> list[Cue]:
    """겹침 제거, 너무 짧은 자막 늘리기, 짧은 공백은 메워 깜빡임 방지."""
    for i, c in enumerate(cues):
        if c.end - c.start < min_dur:
            c.end = c.start + min_dur
        if i + 1 < len(cues):
            nxt = cues[i + 1]
            if c.end > nxt.start - gap:
                c.end = max(c.start + 0.2, nxt.start - gap)
            elif nxt.start - c.end < 0.3:  # 짧은 틈은 이어 붙임
                c.end = nxt.start - gap
    if total and cues and cues[-1].end > total:
        cues[-1].end = max(cues[-1].start + 0.2, total)
    for i, c in enumerate(cues):
        c.index = i
    return cues
