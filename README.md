# Karaoke Frame

[![Karaoke Frame: turn any song into a karaoke video](docs/cover.png)](https://schneewittchelchen.github.io/karaoke-frame/)

Free, open source karaoke video maker. Add a song and its lyrics, and get a video in which every word lights up as it is sung. Everything runs locally on your Mac or Windows PC: no account, no upload, no API key.

**[Website](https://schneewittchelchen.github.io/karaoke-frame/)** · **[Install](#install)** · **[Report a problem](https://github.com/Schneewittchelchen/karaoke-frame/issues)**

## Features

- Removes the vocals and times every word automatically, even in fast rap. Screamed or overlapping vocals may need a few manual corrections.
- Ten templates, three text layouts, free choice of position, font and colours
- Title card with song and artist before the music starts, can be switched off
- Moving cursor before each entry, countdown dots in long breaks
- Second voice: ad-libs in brackets run at the same time as the lead
- Editor with timeline, tap-along timing and undo
- Exports MP4 in 1080p at 30 fps

![The editor with video preview and templates](docs/editor.jpg)

The interface is in English and German; switch at the top right of the start page. It has been tested with English and German songs.

## Install

You need about 8 GB of free disk space (more with an NVIDIA card) and ideally 16 GB of memory.

### 1. Install the tools

**Mac** (Apple silicon), in the Terminal with [Homebrew](https://brew.sh):

```sh
brew install git node python ffmpeg
```

**Windows 10 or 11** (64-bit), in the Command Prompt (`cmd`):

```bat
winget install Git.Git
winget install OpenJS.NodeJS.LTS
winget install Python.Python.3.12
winget install Gyan.FFmpeg
winget install Microsoft.VCRedist.2015+.x64
```

Then close the window and open a new one, so that the new programs are found.

### 2. Install Karaoke Frame

The same on both systems:

```sh
git clone https://github.com/Schneewittchelchen/karaoke-frame.git
cd karaoke-frame
npm install
npm run setup
```

`npm run setup` runs once. It creates the Python environments and downloads the audio models. If it is interrupted, just run it again.

### About the models

The models are too large for Git and are **not** in this repository. `npm run setup` downloads them (about 5 GB) from their original sources into the `models` folder. After that, Karaoke Frame works offline.

| Model | Purpose |
|---|---|
| Mel-Band RoFormer | Separate vocals and music, best quality |
| HTDemucs | Separate vocals and music, fast mode |
| Whisper large-v3-turbo | Listen to the vocals |
| wav2vec2 LV60K | Word timing for English |
| MMS_FA | Word timing for other languages |

### Speed

| Computer | Runs on |
|---|---|
| Mac with Apple silicon | Built-in GPU |
| Windows with an NVIDIA card | NVIDIA GPU, detected during setup |
| Windows without an NVIDIA card | Processor. This is much slower, so start with the mode **Fast** |

Karaoke Frame was developed on a Mac. Windows support is new, so please open an issue if something does not work.

## Use

```sh
npm start
```

Open <http://127.0.0.1:3000>, then:

1. Choose an audio file, paste the lyrics and click **Create karaoke video**.
2. Wait for the analysis. On an M4, a four-minute song takes about six minutes in the best quality.
3. Pick a template, correct single words if needed and click **Render video**.
4. Click **Download video**.

Tips:

- One lyric line per row. Section marks such as `[Chorus]` are ignored.
- Put ad-libs in brackets after the lead line: `I'm going home (going home)`.
- Words the recognition was unsure about are orange. Select a line and use **Tap along** to tap its timing with the space bar.

## Problems

| Problem | Solution |
|---|---|
| `ffmpeg is missing` or `Python 3 is missing` | Do step 1, open a new terminal and run `npm run setup` again |
| Windows: `npm.ps1 cannot be loaded` | Use the Command Prompt (`cmd`) instead of PowerShell |
| Port 3000 is in use | Mac: `PORT=3001 npm start`. Windows: `set PORT=3001`, then `npm start` |
| The computer gets slow during the analysis | Close programs that need a lot of memory, or choose **Fast** |
| Page stays blank after an update | Restart `npm start` and reload the page |

To remove Karaoke Frame, delete the project folder.

## How it works

1. **Separate:** Mel-Band RoFormer removes the vocals in two passes. The fast mode uses HTDemucs.
2. **Listen:** Whisper large-v3-turbo transcribes the vocals to get rough positions.
3. **Align:** wav2vec2 (English) or MMS_FA (other languages) places each word of your lyrics, then word starts snap to audible onsets.
4. **Draw:** the same canvas renderer draws the browser preview and the final video.

| Folder | Contents |
|---|---|
| `app/`, `server/` | Nuxt interface and API |
| `shared/` | Renderer, templates, timing rules |
| `audio/` | Separation, transcription, alignment (Python) |
| `scripts/` | Setup and video export |
| `data/`, `models/` | Your songs and the models, not part of the repository |

Run the tests with `npm test`.

## Licence and rights

The code is under the [MIT licence](LICENSE). The models are downloaded separately and have their own licences. The MMS_FA weights are CC BY-NC 4.0, so they are not for commercial use.

Only publish videos of songs you have the rights to.

If Karaoke Frame is useful to you, a ⭐ helps the project. You can also [buy me a coffee](https://buymeacoffee.com/schneewittelchen) ☕

Built with the help of [Claude Code](https://claude.com/claude-code).
