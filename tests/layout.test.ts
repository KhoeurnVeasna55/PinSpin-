import { expect, test } from 'vitest'
import { nearestCorner, rotate, rotatedBox } from '../src/content/layout'

test('rotate wraps', () => {
  expect(rotate(270, 90)).toBe(0)
  expect(rotate(0, -90)).toBe(270)
})
test('sideways swaps the box', () => {
  expect(rotatedBox(90, 480, 270)).toEqual({ width: 270, height: 480 })
  expect(rotatedBox(180, 480, 270)).toEqual({ width: 480, height: 270 })
})

test('nearestCorner picks the closest corner', () => {
  expect(nearestCorner(10, 10, 480, 270)).toBe('tl')
  expect(nearestCorner(470, 260, 480, 270)).toBe('br')
  expect(nearestCorner(470, 10, 480, 270)).toBe('tr')
  expect(nearestCorner(10, 260, 480, 270)).toBe('bl')
})
