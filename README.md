# PinSpin

A browser extension that floats a website video above your other apps, and rotates it quickly.

> **Status: in development.** Unit tested, and checked in Chrome on YouTube. Not yet checked in Edge or on other sites.

## Features (version 1)

- **Float:** point at a video (at least 200×120) and click the **Float** button at its top-left corner to open it in an always-on-top window
- **Quick rotate:** one ⟳ button turns the video 90° (Shift+click turns it back); the window turns with it, so the video fills it
- **Play and pause** inside the floating window
- **Progress bar and time** like YouTube: a red line shows how much you have watched, the ☰ menu shows `watched / total` (or LIVE), and clicking or dragging the bar jumps to that point
- **Simple controls:** only «, play/pause, » and ☰ sit on the video; time, rotate, mirror, speed, A–B loop and download are in the ☰ menu
- **Skip** back or forward (5 seconds by default, 1–60 in the popup's settings)
- **Mirror:** flip the video left to right, for following dance or exercise steps
- **Speed:** 0.25× to 2×; click for faster, Shift+click for slower
- **A–B loop:** click at the start and end of a part to repeat it, click again to stop
- **Download:** ⬇ in the ☰ menu saves the video to your Downloads folder, with a choice of the qualities the page offers; only for videos you own or are allowed to save
- **Trim:** mark a part with A–B and ⬇ saves only that part, without losing quality
- **Per-site memory:** switch on "Remember" in the popup and that site's videos open with the rotation, mirror and speed you last used there
- **Live Pin:** from the popup, pick a tab, window or screen, drag over the part you want, and float it live above other apps; rotate, mirror and pause work there too
- **Restore:** closing the window returns each video to its page, with its original style and controls
- **Remembers** the window size between uses
- **Toolbar popup:** click the PinSpin icon to see the videos on the page (pick one to jump to it), turn PinSpin on or off for the current site, change the rotate key and window size, and read a short how-to

## Requirements

- Chrome or Edge 116 or later, on a desktop computer
- Node.js 22 or later (for development)

## Development setup

```bash
npm install
npm test
npm run build
```

Then load the extension:

1. Open `chrome://extensions` (or `edge://extensions`)
2. Turn on **Developer mode**
3. Click **Load unpacked** and select the `dist` folder

After changing the code, run `npm run build` and press the reload icon on the extension card.

Code is in `src/content` (page script, floating window, layout math), `src/popup` (toolbar popup), `src/pin` (Live Pin page), `src/background` (downloads), `src/offscreen` (hidden page that cuts videos, using [Mediabunny](https://mediabunny.dev)) and `src/shared` (settings, popup messages); tests are in `tests/`.

## Keyboard shortcuts

These work inside the floating window.

| Key | Action |
| --- | --- |
| `R` | Rotate right |
| `Shift` + `R` | Rotate left |
| `←` / `→` | Skip back / forward |
| `M` | Mirror |

## Known limits

- Only one floating window at a time; floating another video sends the first one back
- The extension cannot choose where the window appears on screen
- Closing the original tab closes the window
- The window only opens from a real click
- Live Pin stops when its tab is closed, and a minimized window stops updating
- On a Mac, pinning a window or the screen needs Chrome allowed under Privacy & Security → Screen Recording; pinning a tab does not
- Download works for ordinary video files only: not YouTube, copy-protected videos, or videos streamed in pieces (HLS/DASH). It lists only the qualities found in the page's own video tag, and some sites refuse downloads made outside their page
- A trimmed file is cut without re-encoding, so it can hold up to a few seconds from before A. MP4 files tell the player to skip them, but some players show them. Parts over about 2 GB fail
- Videos inside frames (embedded from another site) are not supported
- Some protected or custom video players may not work, for example ones that rebuild their player when the video leaves the page
- The popup cannot open the floating window itself: Chrome only allows that from a click on the page, so the popup takes you to the video and you click **Float** there

## Tech stack

Manifest V3, TypeScript, Vite with CRXJS, Document Picture-in-Picture API, Vitest

## Roadmap

- [x] Float, rotate and restore one video
- [x] Float button and playback controls
- [x] Saved settings and shortcuts
- [ ] Testing in Chrome and Edge
- [ ] Later: videos from a different tab
