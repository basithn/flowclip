# flowclip

Turn what you learned into an animated flow video (MP4 + GIF) from a short text file. 1080x1350 (4:5), made for LinkedIn and Instagram feeds.

<img src="docs/demo.gif" alt="flowclip demo" width="420">

- Three layouts: **tree** (what is made of what), **sequence** (who talks to whom, in what order) and **pipeline** (stages with the people and systems around them; GIF or image, no MP4)
- Write the flow yourself, use any chatbot with the bundled prompt, or let OpenAI draft it with your API key
- 6 styles in dark and light, custom fonts, long flows split into parts
- Ready-to-paste caption for each video
- Rendering happens locally in Edge or Chrome

## Requirements

- [Node.js](https://nodejs.org) 20 or newer
- Microsoft Edge or Google Chrome
- Built for Windows

## Quick start

```bash
git clone https://github.com/basithn/flowclip.git
cd flowclip
npm install
```

Windows: double-click `flowclip.cmd`. Other systems: `npm start`.

Try a sample without any API key:

```bash
node src/cli.js render samples/flow-sample-sequence.md
```

The files appear in `outputs/<date>_<title>/`.

### Installed with npm

```bash
npm install -g flowclip
flowclip
```

When installed this way, your files are kept outside the install folder:

- Settings and API key: `.flowclip/config.json` in your home folder
- Your own fonts: `.flowclip/fonts/` in your home folder
- Videos and samples: `flowclip-outputs/` in the folder you run `flowclip` from

The paths for `config.json` and outputs elsewhere on this page apply to the project-folder setup.

## API key (optional)

Only needed if you want the AI to draft flows. It uses OpenAI: set `OPENAI_API_KEY`, or put your key in `config.json` (created from `config.example.json` on first run).

`config.json` is git-ignored. Never commit it or share it. When you use the AI option, your topic text is sent to the provider you chose.

## Documentation

[Usage guide](docs/usage.md): menu, flow format, styles, fonts, splitting, settings and command line.

## Project layout

```
flowclip.cmd          Windows launcher
config.example.json   settings template
src/cli.js            menu and commands
src/lib/              parsing, validation, AI, rendering control
src/renderer/         canvas drawing and MP4/GIF encoding
assets/               fonts and colour presets
samples/              example flows and the AI prompt
docs/                 usage guide and demo
```

## Licence

[MIT](LICENSE). Bundled libraries and fonts keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Not affiliated with or endorsed by LinkedIn, Instagram or OpenAI.
