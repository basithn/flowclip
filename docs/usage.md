# flowclip usage guide

## Start

The folders below are for the project-folder setup. For an npm install, see "Installed with npm" in the README.

```text
Double-click flowclip.cmd. A menu opens:
  1  Let the AI draft the flow     (needs an API key, see below)
  2  Use my own flow               (load a .md/.json file, or paste it and type END)
  3  Get the sample files and the AI prompt

Then: check the text preview -> [Enter] shows the final picture (cover.png)
      -> [P] plays the animation in your browser -> [Enter] makes video.mp4 and video.gif
      ([M] MP4 only, [G] GIF only, [I] image only).
Everything is saved in outputs\<date>_<title>\ :
  flow.md  cover.png  preview.html  video.mp4  video.gif  caption.txt
```

## MP4 or GIF on LinkedIn

```text
video.mp4  post it with the VIDEO button. 30 fps, plays as a video.
video.gif  post it with the PHOTO button (the video button freezes it). 15 fps, loops
           like an image. LinkedIn takes GIFs up to 5 MB; the tool shrinks the GIF to
           720 wide if needed and warns if it is still too big.
If the MP4 can't be made on a PC, the tool still makes the GIF and tells you why.
```

## API key (only for menu option 1)

```text
Open config.json (in this folder; created on first run) in Notepad and replace
  PASTE_YOUR_OPENAI_API_KEY_HERE   with your OpenAI key.
Instead of the file you can set the OPENAI_API_KEY environment variable.
Keep config.json private once it holds a key: don't share or commit it.
```

## Styles, dark / light and fonts

```text
At the picture preview press  T  to change style or  F  to change font. Enter still makes the video.
Menu 4 does the same without a flow and sets your default. The last menu pick is remembered.
6 styles, each dark and light: Classic, Minimal, Blueprint, Pastel, Neon, High Contrast.
Sample pictures are in outputs\style-previews\ (drawn on your PC the first time you open the style list).
To add or change a style, edit assets\themes\presets.json (colours as #rrggbb).
Fonts: put .ttf, .otf, .woff or .woff2 files in the assets\fonts\ folder (see assets\fonts\README.txt).
A flow file can also say "style:", "theme:" and "font:".
Which wins: menu pick or command line, then the flow file, then your last pick, then config.json.
To forget your last pick, delete style-choice.json.
```

## Long flows: split into several videos

```text
A flow with more than 6 steps shows  [S] split into 2 videos (01-06, 07-12)  after the preview.
Press S, choose the steps per video (Enter = 6), then:
  [Enter] make all videos now    [M] / [G] / [I] all MP4 / GIF / image only    [O] one at a time, with preview
Each part is saved in outputs\<date>_<title>\part-1\, part-2\ ... with its own video and caption.
Parts show a "PART 1/2" badge, keep numbering across parts (part 2 starts at 07), keep all actors
in sequence flows, and end with "Continued in Part 2 of 2". The last part keeps your footer.
Readability: many children per step make parts small. 4 steps per video or 2-3 children per step
read best; the tool shows a tip when parts will be dense.
Up to 24 steps can be split. Try it with outputs\samples\flow-sample-long.md (menu 3).
Don't paste two flows into one file; write one long flow and split it.
```

## No API key?

```text
Menu 3 saves ai-prompt.txt. Paste it into ChatGPT or Claude, replace <<TOPIC>> with your topic,
and save the reply as a .md file. Then use menu 2.
```

## Flow format

```text
See outputs\samples\flow-sample-tree.md and flow-sample-sequence.md (created by menu 3).
layout: tree      a topic tree with cards (3-8 items per video)
layout: sequence  actors in columns, messages one by one (2-5 actors, 3-10 messages per video)
Longer flows (up to 24 steps) are split into several videos, see above.
Anything the AI is unsure about is marked "(verify)". The tool warns you; remove the marker once checked.
```

## Settings (config.json)

```text
branding.credit / creditNote   name and line shown at the bottom of every video
branding.hashtags              added to caption.txt
video.theme                    "dark" or "light"
video.style / video.font       default style id and font file name
video.stepMs                   time per item in milliseconds (default 1100)
video.format                   "both" (default), "mp4", "gif" or "png"
video.gifFps / gifWidth        GIF smoothness (default 15) and width (default 1080)
video.gifMaxMB                 GIF size limit before shrinking (default 5, LinkedIn's limit)
browser.path                   only if Edge isn't found: full path to msedge.exe or chrome.exe
```

## Command line

```text
flowclip sample
flowclip check  path\to\flow.md
flowclip render path\to\flow.md      (no questions; good for batches)
flowclip render path\to\flow.md --format=gif     (or mp4, both, or png for the image only)
flowclip render path\to\flow.md --split          (or --split=4: steps per video)

flowclip render path\to\flow.md --style=neon --theme=light --font="Lora-wght"
flowclip previews                                       (redraw the style sample pictures)
```

## How it works

```text
The video is drawn and encoded (H.264 MP4, 1080x1350, 30 fps; GIF, 15 fps) inside Microsoft Edge,
which comes with Windows; Chrome is used if Edge isn't available. Nothing is uploaded
anywhere, except your topic text to the AI provider when you use menu 1.
```

## Pipeline layout (GIF or image)

A top-to-bottom chain of stages, with people on the left and systems or tools on the right. It makes `video.gif`, `cover.png` and `caption.txt`, or just the image and caption ([I] or `--format=png`). In the GIF, each stage appears in turn: card, arrows, then the link to the next stage. There is no MP4, splitting is not available, and the AI option does not draft it.

```
layout: pipeline
columns: People | Agents | Systems & Tools

## Stage name
desc: What the stage does
out: first output, second output
human: Title | note | arrow to the box | arrow back | small heading
system: Title | note | arrow to the box | arrow back | small heading
```

Use `tool:` in place of `system:` for a plain box. Leave an arrow label empty to leave that arrow out. 3-5 stages work best. Full example: `samples/flow-sample-pipeline.md`.
