"""웹 화면 버전: python app.py 실행 후 브라우저에서 http://localhost:7860"""

import tempfile

import gradio as gr

from subtitle_maker.pipeline import Options, run
from subtitle_maker.splitter import split_script


def preview(script, max_chars):
    chunks = split_script(script or "", max_chars=int(max_chars))
    return "\n".join(f"{i + 1:>3}. {c}" for i, c in enumerate(chunks))


def process(video, script, max_chars, timing, whisper_model, langs, burn, api_key):
    if not video or not script.strip():
        raise gr.Error("영상과 통자막을 모두 넣어 주세요.")
    logs = []
    out_dir = tempfile.mkdtemp(prefix="subs_")
    files = run(
        video, script, out_dir,
        Options(
            max_chars=int(max_chars), timing=timing, whisper_model=whisper_model,
            langs=tuple(langs), translate=bool(langs),
            burn=None if burn == "안 함" else burn, api_key=api_key or None,
        ),
        log=logs.append,
    )
    video_out = str(files.pop("video")) if "video" in files else None
    return "\n".join(logs), [str(p) for p in files.values()], video_out


with gr.Blocks(title="자동 자막 메이커") as demo:
    gr.Markdown("## 🎬 자동 자막 메이커\n통자막을 넣으면 자동으로 나누고, 음성에 싱크를 맞추고, 영어·중국어로 번역합니다.")
    with gr.Row():
        with gr.Column():
            video = gr.Video(label="영상")
            script = gr.Textbox(label="통자막 (한국어 대본 전체)", lines=12)
            max_chars = gr.Slider(8, 40, value=18, step=1, label="자막 한 줄 최대 글자 수")
            split_preview = gr.Textbox(label="분할 미리보기", lines=8, interactive=False)
        with gr.Column():
            timing = gr.Radio(["whisper", "even"], value="whisper",
                              label="싱크 방식 (whisper=음성 인식 / even=균등 배분)")
            whisper_model = gr.Dropdown(["tiny", "base", "small", "medium", "large-v3"],
                                        value="small", label="Whisper 모델 (클수록 정확·느림)")
            langs = gr.CheckboxGroup(["en", "zh"], value=["en", "zh"], label="번역 언어")
            burn = gr.Dropdown(["안 함", "ko", "en", "zh", "ko+en", "ko+zh"], value="안 함",
                               label="영상에 자막 입히기")
            api_key = gr.Textbox(label="Anthropic API Key (환경변수 ANTHROPIC_API_KEY 있으면 비워도 됨)",
                                 type="password")
            btn = gr.Button("자막 만들기", variant="primary")
            log = gr.Textbox(label="진행 상황", lines=6)
            out_files = gr.File(label="SRT 파일", file_count="multiple")
            out_video = gr.Video(label="자막 입힌 영상")

    script.change(preview, [script, max_chars], split_preview)
    max_chars.change(preview, [script, max_chars], split_preview)
    btn.click(process, [video, script, max_chars, timing, whisper_model, langs, burn, api_key],
              [log, out_files, out_video])

if __name__ == "__main__":
    demo.launch()
