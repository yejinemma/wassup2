from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from . import aligner
from .burn import burn_subtitles
from .models import Cue
from .splitter import split_script
from .srt import write_srt
from .translator import translate_cues


@dataclass
class Options:
    max_chars: int = 18
    timing: str = "whisper"  # "whisper" | "even"
    whisper_model: str = "small"
    langs: tuple[str, ...] = ("en", "zh")
    translate: bool = True
    burn: str | None = None  # None | "ko" | "en" | "zh" | "ko+en" ...
    api_key: str | None = None


def run(video: str, script: str, out_dir: str, opt: Options, log=print) -> dict[str, Path]:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    stem = Path(video).stem

    chunks = split_script(script, max_chars=opt.max_chars)
    log(f"✂️  자막 {len(chunks)}개로 분할")

    total = aligner.media_duration(video)
    if opt.timing == "whisper":
        log(f"🎧 음성 인식으로 싱크 맞추는 중 (whisper {opt.whisper_model})…")
        asr = aligner.transcribe_chars(video, model_size=opt.whisper_model)
        cues: list[Cue] = aligner.align_chunks(chunks, asr, total)
    else:
        cues = aligner.even_timing(chunks, total)
    log("⏱️  타임코드 생성 완료")

    if opt.translate and opt.langs:
        log(f"🌏 번역 중: {', '.join(opt.langs)}")
        translate_cues(cues, opt.langs, api_key=opt.api_key)

    files: dict[str, Path] = {"ko": write_srt(cues, ["ko"], out / f"{stem}.ko.srt")}
    if opt.translate:
        for l in opt.langs:
            files[l] = write_srt(cues, [l], out / f"{stem}.{l}.srt")
            files[f"ko+{l}"] = write_srt(cues, ["ko", l], out / f"{stem}.ko+{l}.srt")

    if opt.burn:
        key = opt.burn
        if key not in files:
            files[key] = write_srt(cues, key.split("+"), out / f"{stem}.{key}.srt")
        log(f"🎬 영상에 [{key}] 자막 입히는 중…")
        files["video"] = burn_subtitles(video, str(files[key]), str(out / f"{stem}.{key}.mp4"))

    log("✅ 완료")
    return files
