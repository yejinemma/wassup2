"""Claude API로 한국어 자막을 영어·중국어로 번역.

자막 줄 수가 정확히 유지되도록 JSON 스키마(structured outputs)로 받고,
앞뒤 문맥을 함께 보내 자연스러운 '자막체' 번역이 되게 한다.
"""

from __future__ import annotations

import json

import anthropic

from .models import Cue

MODEL = "claude-opus-5-5"
BATCH = 60  # 한 번에 보낼 자막 줄 수

LANG_NAMES = {
    "en": "English",
    "zh": "Simplified Chinese (简体中文)",
    "zh-TW": "Traditional Chinese (繁體中文)",
    "ja": "Japanese",
}

SYSTEM = """You are a professional subtitle translator for Korean videos (vlogs, YouTube, short-form).
Translate each numbered Korean subtitle line into the requested languages.
Rules:
- Keep exactly one translation per input line, same ids, same order. Never merge or split lines.
- Lines are fragments of continuous speech; use the surrounding lines for context so the
  translations read naturally when shown one after another.
- Subtitle style: short, natural, spoken. No explanations, no quotes, no notes.
- Keep proper nouns, brand names and numbers accurate."""


def _schema(langs: list[str]) -> dict:
    return {
        "type": "object",
        "properties": {
            "lines": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {"id": {"type": "integer"}, **{l: {"type": "string"} for l in langs}},
                    "required": ["id", *langs],
                    "additionalProperties": False,
                },
            }
        },
        "required": ["lines"],
        "additionalProperties": False,
    }


def _call(client: anthropic.Anthropic, prompt: str, langs: list[str]) -> dict:
    response = client.beta.messages.create(
        model=MODEL,
        max_tokens=16000,
        system=SYSTEM,
        messages=[{"role": "user", "content": prompt}],
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": _schema(langs)}},
        # 안전 분류기가 드물게 요청을 거절하면 서버가 다른 모델로 자동 재시도
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )
    if response.stop_reason == "refusal":
        raise RuntimeError("번역 요청이 거절되었습니다 (stop_reason=refusal).")
    if response.stop_reason == "max_tokens":
        raise RuntimeError("응답이 잘렸습니다. BATCH 크기를 줄여 주세요.")
    text = next(b.text for b in response.content if b.type == "text")
    return json.loads(text)


def translate_cues(
    cues: list[Cue], langs: list[str] = ("en", "zh"), api_key: str | None = None, progress=None
) -> list[Cue]:
    langs = list(langs)
    client = anthropic.Anthropic(api_key=api_key) if api_key else anthropic.Anthropic()
    lang_desc = ", ".join(f'"{l}" = {LANG_NAMES.get(l, l)}' for l in langs)

    for start in range(0, len(cues), BATCH):
        batch = cues[start : start + BATCH]
        before = " / ".join(c.ko for c in cues[max(0, start - 5) : start])
        after = " / ".join(c.ko for c in cues[start + BATCH : start + BATCH + 5])
        lines = "\n".join(f"{c.index}: {c.ko}" for c in batch)
        prompt = (
            f"Target languages (JSON keys): {lang_desc}\n\n"
            + (f"[Previous context, do not translate]\n{before}\n\n" if before else "")
            + f"[Lines to translate]\n{lines}\n"
            + (f"\n[Following context, do not translate]\n{after}\n" if after else "")
        )
        data = _call(client, prompt, langs)
        by_id = {item["id"]: item for item in data["lines"]}
        missing = [c.index for c in batch if c.index not in by_id]
        if missing:
            raise RuntimeError(f"번역 결과에 누락된 줄이 있습니다: {missing}")
        for c in batch:
            for l in langs:
                c.translations[l] = by_id[c.index][l].strip()
        if progress:
            progress(min((start + len(batch)) / len(cues), 1.0))
    return cues
