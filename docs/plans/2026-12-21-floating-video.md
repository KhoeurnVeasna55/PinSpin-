# Floating Video Extension Implementation Plan

> For agentic workers: REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A desktop Chrome and Edge extension that floats a website video above other apps, rotates it, and shows a second video inside the same window.

**Architecture:** A content script in the top page adds a Float button to videos. A click opens a Document Picture-in-Picture window and moves the real video element into it, leaving a placeholder to restore it. Layout math is kept in pure functions so it can be unit tested.

**Tech Stack:** Manifest V3, TypeScript, Vite, @crxjs/vite-plugin, plain HTML/CSS, `chrome.storage`, Vitest with jsdom, Node 22.

**Spec:** https://claude.ai/artifact/JDjUXJehf2YzS5Z1XEXwnG (Floating video extension design)

## Global Constraints

- Chrome and Edge 116 or later, desktop only.
- One floating window at a time.
- No backend, no accounts, no phone app.
- Second video comes from the same page only.
- The window opens only from a real click.
- Permissions: `storage`, plus the content script match `<all_urls>`. Nothing else.
- Content script runs in the top frame only. Videos inside iframes are not supported in version 1.

## Review Focus

1. The site replaces the page while floating (YouTube next video): closing must not throw or lose the page. Task 1.
2. The video had its own inline style or `controls` setting: both come back exactly. Task 1.
3. Float is clicked again while a window is open: the first video returns before the new one moves. Task 2.
4. Portrait or not-yet-loaded video (size 0x0) is rotated: it stays inside the window. Task 1.
5. The second video picked is the main video: it is ignored. Task 3.

## Files

- `manifest.config.ts`, `vite.config.ts`, `package.json`: setup
- `src/content/index.ts`: entry, finds videos
- `src/content/videoHost.ts`: move a video and restore it
- `src/content/layout.ts`: rotation and corner math
- `src/content/floatButton.ts`: Float button on page videos
- `src/content/pipSession.ts`: the floating window and its controls
- `src/content/pip.css`: floating window style
- `src/shared/settings.ts`: saved settings
- `tests/*.test.ts`: unit tests

## Task 1: Float, rotate and restore one video (risk test)

**Files:** Create the setup files, `src/content/{index,videoHost,layout}.ts`, `tests/{videoHost,layout}.test.ts`

**Interfaces:**
- Produces: `type Angle = 0 | 90 | 180 | 270`
- Produces: `rotate(angle: Angle, step: 90 | -90): Angle`
- Produces: `rotatedBox(angle: Angle, w: number, h: number): { width: number; height: number }`
- Produces: `takeVideo(video: HTMLVideoElement, into: HTMLElement): () => void` (returns restore)

- [ ] Step 1: Set up the project with `"type": "module"`, script `test: vitest run`, jsdom environment, and `git init`.
- [ ] Step 2: Write failing tests

```ts
test('rotate wraps', () => {
  expect(rotate(270, 90)).toBe(0);
  expect(rotate(0, -90)).toBe(270);
});
test('sideways swaps the box', () => {
  expect(rotatedBox(90, 480, 270)).toEqual({ width: 270, height: 480 });
  expect(rotatedBox(180, 480, 270)).toEqual({ width: 480, height: 270 });
});
test('restore returns place, style and controls', () => {
  document.body.innerHTML = '<div id="a"><video style="width: 10px"></video><p></p></div><div id="b"></div>';
  const v = document.querySelector('video')!;
  const restore = takeVideo(v, document.getElementById('b')!);
  v.style.width = '100%'; v.controls = true;
  restore();
  expect(v.nextElementSibling?.tagName).toBe('P');
  expect(v.getAttribute('style')).toBe('width: 10px');
  expect(v.controls).toBe(false);
});
test('restore does not throw when the page removed the placeholder', () => {
  document.body.innerHTML = '<div id="a"><video></video></div><div id="b"></div>';
  const v = document.querySelector('video')!;
  const restore = takeVideo(v, document.getElementById('b')!);
  document.getElementById('a')!.remove();
  expect(restore).not.toThrow();
  expect(v.isConnected).toBe(false);
});
```

- [ ] Step 3: Run `npm test`. Expected: FAIL, functions not defined.
- [ ] Step 4: Implement the three functions. The video box is sized with `rotatedBox` from the window size (not the video size), centered with `translate(-50%, -50%) rotate(Ndeg)`, with `object-fit: contain`.
- [ ] Step 5: In `index.ts`, add a temporary button that floats the first video. `R` rotates right, `Shift+R` left. Restore on the window's `pagehide`; resume playback if it was playing.
- [ ] Step 6: Run `npm test` (PASS), then `npm run build` and load `dist` as an unpacked extension.
- [ ] Step 7: Manual check on YouTube and your two other most used sites: it floats, stays above another app, keeps playing, rotates, returns. If your main site fails, stop and rethink. If `documentPictureInPicture` is unavailable to the content script, retry with `world: 'MAIN'` and report it, because `chrome.storage` is not available there.
- [ ] Step 8: Commit `feat: float, rotate and restore a video`.

## Task 2: Float button and playback controls

**Files:** Create `src/content/{floatButton,pipSession}.ts`, `pip.css`, `tests/pipSession.test.ts`

**Interfaces:**
- Consumes: `takeVideo`, `rotate`, `rotatedBox`
- Produces: `openSession(video: HTMLVideoElement): Promise<PipSession>`
- Produces: `interface PipSession { window: Window; main: HTMLVideoElement; rotate(step: 90 | -90): void; close(): void }`
- Produces: `watchVideos(onFloat: (v: HTMLVideoElement) => void): void`

- [ ] Step 1: Write failing test `opening a second session restores the first video`: stub `documentPictureInPicture.requestWindow` with a fake window, open video A then B, expect A back in its parent and `session.main === B`.
- [ ] Step 2: Run `npm test`. Expected: FAIL.
- [ ] Step 3: Implement. Default window 480x270. Buttons: play/pause, rotate left, rotate right. Call `requestWindow` directly in the click handler, before any other `await`.
- [ ] Step 4: `watchVideos` shows the button on videos at least 200x120, including ones added later (`MutationObserver`). Remove the temporary button.
- [ ] Step 5: Run `npm test` (PASS) and check by hand. Commit `feat: float button and controls`.

## Task 3: Second video with drag and swap

**Files:** Modify `pipSession.ts`, `layout.ts`, `pip.css`; add tests

**Interfaces:**
- Produces: `type Corner = 'tl' | 'tr' | 'bl' | 'br'`
- Produces: `nearestCorner(x: number, y: number, w: number, h: number): Corner`
- Adds to `PipSession`: `addSecond(v: HTMLVideoElement): void`, `swap(): void`, `second: HTMLVideoElement | null`

- [ ] Step 1: Write failing tests: `nearestCorner(10, 10, 480, 270)` is `'tl'`; `nearestCorner(470, 260, 480, 270)` is `'br'`; `addSecond(main)` leaves `second === null`; `swap()` exchanges `main` and `second`; `close()` restores both.
- [ ] Step 2: Run `npm test`. Expected: FAIL.
- [ ] Step 3: Implement. A "+" button lists the other videos on the page. The second video is 30% of window width, starts `br`, snaps to the nearest corner after a drag. Rotation applies to the main video only.
- [ ] Step 4: Run `npm test` (PASS), check by hand. Commit `feat: second video`.

## Task 4: Saved settings and shortcuts

**Files:** Create `src/shared/settings.ts`, `tests/settings.test.ts`; modify `pipSession.ts`, `manifest.config.ts`

**Interfaces:**
- Produces: `interface Settings { width: number; height: number; rotateKey: string }`
- Produces: `loadSettings(): Promise<Settings>`, `saveSettings(patch: Partial<Settings>): Promise<void>`

- [ ] Step 1: Write failing tests with a fake `chrome.storage.local`: empty storage gives `{ width: 480, height: 270, rotateKey: 'r' }`; saving `{ width: 640 }` keeps the other two.
- [ ] Step 2: Run `npm test`. Expected: FAIL.
- [ ] Step 3: Implement. Load once at startup so the click handler does not wait. Save the window size on resize.
- [ ] Step 4: Run `npm test` (PASS). Commit `feat: remember settings`.

## Task 5: Check in Chrome and Edge

**Files:** Create `README.md`

- [ ] Step 1: Run `npm test && npm run build`. Expected: all pass, `dist` created.
- [ ] Step 2: In both browsers, check each Version 1 item in the spec and the five Review Focus cases. Write failures down and fix each with a test first.
- [ ] Step 3: Write the README (install, shortcuts, known limits). Commit `docs: add readme`.
