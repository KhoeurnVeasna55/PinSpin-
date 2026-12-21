# Float Video

A Chrome and Edge extension (version 116 or later, desktop) that floats a website video in a window above your other apps, rotates it, and can show a second video from the same page inside that window.

## Install

```bash
npm install
npm run build
```

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and pick the `dist` folder.

After changing the code, run `npm run build` and press the reload icon on the extension card.

## Use

- Point at a video (at least 200×120). A **Float** button appears at its top-left corner. Click it.
- In the floating window, hover to show the controls:
  - **▶ / ❚❚** play or pause
  - **⟲ / ⟳** rotate left or right by 90°. Keyboard: **R** right, **Shift+R** left.
  - **+** pick a second video from the same page. It appears small in the bottom-right corner. Drag it; it snaps to the nearest corner.
  - **⇄** swap the main and second videos.
  - **Esc** closes the video list.
- Close the window and every video goes back to where it was on the page.

The window size is remembered between uses.

## Known limits

- One floating window at a time. Floating another video sends the first one back.
- The browser decides where the window appears; drag it where you want it.
- Closing the original tab closes the window.
- The window only opens from a real click.
- Videos inside iframes (many embedded players) are not supported.
- Some sites rebuild their player when the video leaves the page and may not work.
- The rotate key can only be changed through `chrome.storage.local` (`rotateKey`); there is no options page yet.

## Develop

```bash
npm test        # unit tests (Vitest + jsdom)
npm run build   # type-check and build into dist/
```

Code is in `src/content` (page script, floating window, layout math) and `src/shared/settings.ts`.
