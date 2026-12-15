import { describe, expect, it } from 'vitest'
import { snapBounds, unionBounds } from './guides'

describe('画布拖动对齐吸附', () => {
  it('左边缘接近时水平吸附并给出参考线', () => {
    const result = snapBounds(
      { minX: 0, minY: 0, maxX: 100, maxY: 50 },
      [{ minX: 5, minY: 120, maxX: 105, maxY: 170 }],
    )
    expect(result.dx).toBeCloseTo(5)
    expect(result.dy).toBe(0)
    const guide = result.guides.find((item) => item.axis === 'x')
    expect(guide?.position).toBeCloseTo(5)
    expect(guide?.start).toBe(0)
    expect(guide?.end).toBe(170)
  })

  it('超出阈值不吸附', () => {
    const result = snapBounds(
      { minX: 0, minY: 0, maxX: 100, maxY: 50 },
      [{ minX: 40, minY: 240, maxX: 140, maxY: 290 }],
    )
    expect(result.dx).toBe(0)
    expect(result.dy).toBe(0)
    expect(result.guides).toHaveLength(0)
  })

  it('同时吸附水平与垂直中线', () => {
    const result = snapBounds(
      { minX: 0, minY: 0, maxX: 100, maxY: 100 },
      [{ minX: 120, minY: 3, maxX: 220, maxY: 103 }],
    )
    expect(result.dx).toBe(0)
    expect(result.dy).toBeCloseTo(3)
    expect(result.guides).toHaveLength(1)
    expect(result.guides[0].axis).toBe('y')
  })

  it('选择最近的参考目标', () => {
    const result = snapBounds(
      { minX: 0, minY: 0, maxX: 100, maxY: 50 },
      [
        { minX: 6, minY: 200, maxX: 106, maxY: 250 },
        { minX: 2, minY: 400, maxX: 102, maxY: 450 },
      ],
    )
    expect(result.dx).toBeCloseTo(2)
  })

  it('多节点包围盒合并', () => {
    const union = unionBounds([
      { minX: 0, minY: 10, maxX: 50, maxY: 60 },
      { minX: -20, minY: 30, maxX: 40, maxY: 90 },
    ])
    expect(union).toEqual({ minX: -20, minY: 10, maxX: 50, maxY: 90 })
    expect(unionBounds([])).toBeNull()
  })
})
