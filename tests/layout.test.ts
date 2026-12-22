import { expect, test } from 'vitest'
import { cropInset, dragRect, fitLongSide, formatTime, nextSpeed, rotate, rotatedBox, skipTo } from '../src/content/layout'

test('rotate wraps', () => {
  expect(rotate(270, 90)).toBe(0)
  expect(rotate(0, -90)).toBe(270)
})
test('sideways swaps the box', () => {
  expect(rotatedBox(90, 480, 270)).toEqual({ width: 270, height: 480 })
  expect(rotatedBox(180, 480, 270)).toEqual({ width: 480, height: 270 })
})

test('skipTo stays inside the video', () => {
  expect(skipTo(10, -5, 60)).toBe(5)
  expect(skipTo(2, -5, 60)).toBe(0)
  expect(skipTo(58, 5, 60)).toBe(60)
  expect(skipTo(100, 5, Infinity)).toBe(105) // live stream
  expect(skipTo(3, 5, NaN)).toBe(8) // not loaded yet
})

test('formatTime reads like YouTube', () => {
  expect(formatTime(0)).toBe('0:00')
  expect(formatTime(65.7)).toBe('1:05')
  expect(formatTime(3725)).toBe('1:02:05')
  expect(formatTime(NaN)).toBe('0:00')
})

test('nextSpeed steps through the presets and wraps', () => {
  expect(nextSpeed(1, 1)).toBe(1.25)
  expect(nextSpeed(1, -1)).toBe(0.75)
  expect(nextSpeed(2, 1)).toBe(0.25)
  expect(nextSpeed(0.25, -1)).toBe(2)
  expect(nextSpeed(1.1, 1)).toBe(1.25) // a speed the site picked
})

test('dragRect works in any direction, stays inside, and ignores a plain click', () => {
  expect(dragRect(0.75, 0.5, 0.25, 0.25)).toEqual({ x: 0.25, y: 0.25, w: 0.5, h: 0.25 })
  expect(dragRect(0.5, 0.5, 2, -1)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 })
  expect(dragRect(0.5, 0.5, 0.505, 0.9)).toBeNull()
})

test('cropInset is top right bottom left', () => {
  expect(cropInset({ x: 0.25, y: 0.125, w: 0.5, h: 0.25 })).toBe('inset(12.5% 25% 62.5% 25%)')
})

test('fitLongSide keeps the shape', () => {
  expect(fitLongSide(1000, 500, 480)).toEqual({ width: 480, height: 240 })
  expect(fitLongSide(300, 600, 480)).toEqual({ width: 240, height: 480 })
})
