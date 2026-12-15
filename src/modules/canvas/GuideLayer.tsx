import type { GuideLine } from '../../lib/guides'

/** 拖动对齐参考线：画在世界坐标系里，随画布缩放一起变换。 */
export function GuideLayer({ guides }: { guides: GuideLine[] }) {
  if (guides.length === 0) return null
  return (
    <svg className="guide-layer" aria-hidden="true">
      {guides.map((guide, index) =>
        guide.axis === 'x' ? (
          <line
            key={`x-${index}`}
            x1={guide.position}
            y1={guide.start}
            x2={guide.position}
            y2={guide.end}
          />
        ) : (
          <line
            key={`y-${index}`}
            x1={guide.start}
            y1={guide.position}
            x2={guide.end}
            y2={guide.position}
          />
        ),
      )}
    </svg>
  )
}
