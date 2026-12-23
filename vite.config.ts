/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.config'

export default defineConfig({
  plugins: [crx({ manifest })],
  build: { rollupOptions: { input: { pin: 'src/pin/index.html', offscreen: 'src/offscreen/index.html' } } }, // opened by code, so not in the manifest
  test: { environment: 'jsdom' },
})
