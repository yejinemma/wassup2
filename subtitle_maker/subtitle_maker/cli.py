import argparse
from pathlib import Path

from .pipeline import Options, run


def main() -> None:
    p = argparse.ArgumentParser(description="통자막 → 자동 분할 + 싱크 + 영어/중국어 번역 자막")
    p.add_argument("video", help="영상 파일 경로")
    p.add_argument("script", help="통자막(대본) .txt 파일 경로")
    p.add_argument("-o", "--out", default="output", help="결과 폴더 (기본: output)")
    p.add_argument("--max-chars", type=int, default=18, help="자막 한 줄 최대 글자 수 (기본 18)")
    p.add_argument("--timing", choices=["whisper", "even"], default="whisper",
                   help="whisper: 음성에 싱크 / even: 글자 수 비율로 균등 배분")
    p.add_argument("--whisper-model", default="small", help="tiny/base/small/medium/large-v3")
    p.add_argument("--langs", default="en,zh", help="번역 언어 (쉼표 구분, 기본 en,zh)")
    p.add_argument("--no-translate", action="store_true", help="번역하지 않고 한국어 자막만")
    p.add_argument("--burn", help="영상에 입힐 자막 (예: ko, en, ko+en)")
    a = p.parse_args()

    files = run(
        a.video,
        Path(a.script).read_text(encoding="utf-8"),
        a.out,
        Options(
            max_chars=a.max_chars, timing=a.timing, whisper_model=a.whisper_model,
            langs=tuple(l.strip() for l in a.langs.split(",") if l.strip()),
            translate=not a.no_translate, burn=a.burn,
        ),
    )
    for k, v in files.items():
        print(f"  {k:8s} → {v}")


if __name__ == "__main__":
    main()
