from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Cue:
    index: int
    start: float  # seconds
    end: float  # seconds
    ko: str
    translations: dict[str, str] = field(default_factory=dict)  # {"en": ..., "zh": ...}

    def text(self, lang: str) -> str:
        return self.ko if lang == "ko" else self.translations.get(lang, "")
