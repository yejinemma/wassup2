"""통자막(긴 한국어 대본)을 화면에 띄우기 좋은 길이의 자막 조각으로 나눈다."""

from __future__ import annotations

import re

# 문장 끝으로 볼 패턴: 마침표/물음표/느낌표/말줄임표, 또는 줄바꿈
_SENTENCE_END = re.compile(r"(?<=[.!?。！？…~])\s+|\n+")
# 이 어미/조사로 끝나는 어절 뒤는 끊기 좋은 지점 (점수가 낮을수록 우선)
_CONNECTIVES = ("는데", "지만", "니까", "어서", "아서", "면서", "도록", "려고", "거나", "든지",
                "자마자", "고", "며", "면", "서")
_PARTICLES = ("에서", "으로", "은", "는", "이", "가", "을", "를", "에", "로", "와", "과", "도", "만", "의")


def _break_score(word: str) -> int:
    if re.search(r"[,，、;:]$", word):
        return 0
    if word.endswith(_CONNECTIVES):
        return 1
    if word.endswith(_PARTICLES):
        return 2
    return 3


def _visual_len(text: str) -> int:
    """공백을 제외한 글자 수 (자막 길이 기준)."""
    return len(re.sub(r"\s", "", text))


def split_sentences(script: str) -> list[str]:
    parts = _SENTENCE_END.split(script.strip())
    return [p.strip() for p in parts if p and p.strip()]


def _split_long(text: str, max_chars: int) -> list[str]:
    """max_chars를 넘는 문장을 자연스러운 지점에서 둘로 나누기를 반복한다.

    끊는 위치는 (구두점 > 연결어미 > 조사 > 기타 띄어쓰기) 우선순위와
    양쪽 길이 균형을 함께 고려해 고른다.
    """
    if _visual_len(text) <= max_chars:
        return [text]
    words = text.split()
    if len(words) < 2:  # 띄어쓰기가 없으면 글자 수로 강제 분할
        return [text[i : i + max_chars] for i in range(0, len(text), max_chars)]

    total = _visual_len(text)
    best, best_cost = 1, float("inf")
    for i in range(1, len(words)):
        left = _visual_len("".join(words[:i]))
        imbalance = abs(left - (total - left)) / total  # 0(완전 균형) ~ 1
        cost = _break_score(words[i - 1]) + imbalance * 4
        if cost < best_cost:
            best, best_cost = i, cost
    return _split_long(" ".join(words[:best]), max_chars) + _split_long(" ".join(words[best:]), max_chars)


def _merge_tiny(chunks: list[str], min_chars: int, max_chars: int) -> list[str]:
    """너무 짧은 조각(예: '네.')은 앞/뒤 조각과 합친다."""
    out: list[str] = []
    for c in chunks:
        if out and _visual_len(c) < min_chars and _visual_len(out[-1] + c) <= max_chars:
            out[-1] = f"{out[-1]} {c}"
        else:
            out.append(c)
    # 맨 앞 조각이 너무 짧으면 다음과 합침
    if len(out) > 1 and _visual_len(out[0]) < min_chars and _visual_len(out[0] + out[1]) <= max_chars:
        out[1] = f"{out[0]} {out[1]}"
        out.pop(0)
    return out


def split_script(script: str, max_chars: int = 18, min_chars: int = 4) -> list[str]:
    """통자막을 자막 조각 리스트로 변환.

    max_chars: 한 자막에 들어갈 최대 글자 수(공백 제외). 캡컷 기본 느낌은 15~20자.
    min_chars: 이보다 짧은 조각은 이웃과 합친다.
    """
    chunks: list[str] = []
    for sentence in split_sentences(script):
        chunks.extend(_split_long(sentence, max_chars))
    return _merge_tiny(chunks, min_chars, max_chars)
