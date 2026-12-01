# 🎬 자동 자막 메이커 (Auto Subtitle Maker)

캡컷처럼 **통자막(대본 전체)** 을 넣으면

1. ✂️ **자동 분할** – 구두점 → 연결어미(~는데, ~고, ~니까) → 조사 순으로 자연스러운 위치에서 끊어 한 줄 N자 이내로 나눔
2. ⏱️ **자동 싱크** – Whisper 음성 인식 결과와 내 대본을 글자 단위로 맞춰 타임코드 생성
   (인식이 조금 틀려도 자막 내용은 **내 대본 그대로**, 시간만 음성에 맞춤)
3. 🌏 **자동 번역** – Claude API로 한국어 → 영어 · 중국어(간체) 번역 (앞뒤 문맥 반영, 줄 수 보존)
4. 💾 **SRT 저장 / 영상에 입히기** – 한국어·영어·중국어·이중자막(ko+en, ko+zh) SRT, 필요하면 ffmpeg로 하드섭

## 설치

```bash
cd subtitle_maker
pip install -r requirements.txt
# ffmpeg 필요: macOS `brew install ffmpeg` / Windows `winget install ffmpeg`
export ANTHROPIC_API_KEY=sk-ant-...   # 번역용
```

## 사용법

### 1) 웹 화면 (추천)

```bash
python app.py     # → http://localhost:7860
```
영상 업로드 → 통자막 붙여넣기(분할 미리보기가 바로 보임) → **자막 만들기**

### 2) 터미널

```bash
python -m subtitle_maker 영상.mp4 대본.txt -o output
python -m subtitle_maker 영상.mp4 대본.txt --burn ko+en        # 이중자막 영상까지
python -m subtitle_maker 영상.mp4 대본.txt --timing even --no-translate   # 빠른 초안
```

| 옵션 | 설명 | 기본값 |
|---|---|---|
| `--max-chars` | 자막 한 줄 최대 글자 수(공백 제외) | 18 |
| `--timing` | `whisper` 음성 싱크 / `even` 글자 수 비율 균등 배분 | whisper |
| `--whisper-model` | tiny, base, small, medium, large-v3 (클수록 정확·느림) | small |
| `--langs` | 번역 언어 (쉼표 구분) | en,zh |
| `--no-translate` | 번역 생략 | |
| `--burn` | 영상에 입힐 자막 (`ko`, `en`, `zh`, `ko+en` …) | |

### 결과물 (`output/`)

```
영상.ko.srt   영상.en.srt   영상.zh.srt   영상.ko+en.srt   영상.ko+zh.srt   (영상.ko+en.mp4)
```
SRT는 캡컷·프리미어·파이널컷·유튜브에 바로 불러올 수 있습니다.

## 구조

```
subtitle_maker/
├── splitter.py    통자막 → 자막 조각
├── aligner.py     Whisper 인식 + 글자 정렬 → 타임코드 (또는 균등 배분)
├── translator.py  Claude API 번역 (structured outputs로 줄 수 보장)
├── srt.py         SRT 저장
├── burn.py        ffmpeg 하드섭
├── pipeline.py    전체 흐름
└── cli.py         터미널 명령
app.py             Gradio 웹 화면
```

## 팁
- 첫 실행 시 Whisper 모델을 내려받습니다(small ≈ 500MB). GPU가 있으면 훨씬 빠릅니다.
- 하드섭 글꼴은 기본 `Noto Sans CJK KR`. 없으면 `burn.py`의 `font` 값을 설치된 한글/중국어 글꼴로 바꾸세요.
- 번역 모델은 `translator.py`의 `MODEL`에서 바꿀 수 있습니다.
