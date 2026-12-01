import { describe, expect, it } from 'vitest'
import { DEFAULT_TEXT_SIZE, stepTextSize, validTextSize } from './textSize'

describe('text size', () => {
  it('falls back to the default for missing or odd values', () => {
    expect(validTextSize(null)).toBe(DEFAULT_TEXT_SIZE)
    expect(validTextSize('abc')).toBe(DEFAULT_TEXT_SIZE)
    expect(validTextSize('95')).toBe(DEFAULT_TEXT_SIZE)
    expect(validTextSize('110')).toBe(110)
  })
  it('steps up and down and stops at the ends', () => {
    expect(stepTextSize(90, 1)).toBe(100)
    expect(stepTextSize(90, -1)).toBe(80)
    expect(stepTextSize(70, -1)).toBe(70)
    expect(stepTextSize(130, 1)).toBe(130)
  })
})
