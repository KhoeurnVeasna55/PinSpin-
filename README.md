# PinSpin

A browser extension that floats a website video above your other apps, rotates it quickly, and shows a second video inside the same window.

> **Status: in development.** The features below are planned and not yet released.

## Features (version 1)

- **Float:** a button on each video opens it in an always-on-top window
- **Quick rotate:** turn the video 90° left or right
- **Second video:** add another video from the same page, drag it to a corner, or swap it with the main one
- **Play and pause** inside the floating window
- **Restore:** closing the window returns each video to its page

## Requirements

- Chrome or Edge 116 or later, on a desktop computer
- Node.js 22 (for development)

## Development setup

These steps apply once the source code is added.

```bash
npm install
npm test
npm run build
```

Then load the extension:

1. Open `chrome://extensions` (or `edge://extensions`)
2. Turn on **Developer mode**
3. Click **Load unpacked** and select the `dist` folder

## Keyboard shortcuts

These work inside the floating window.

| Key | Action |
| --- | --- |
| `R` | Rotate right |
| `Shift` + `R` | Rotate left |

## Known limits

- Only one floating window at a time
- The extension cannot choose where the window appears on screen
- Closing the original tab closes the window
- Videos inside frames (embedded from another site) are not supported
- Some protected or custom video players may not work

## Tech stack

Manifest V3, TypeScript, Vite with CRXJS, Document Picture-in-Picture API, Vitest

## Roadmap

- [ ] Float, rotate and restore one video
- [ ] Float button and playback controls
- [ ] Second video with drag and swap
- [ ] Saved settings and shortcuts
- [ ] Testing in Chrome and Edge
- [ ] Later: videos from a different tab
