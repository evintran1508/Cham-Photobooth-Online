import { DEFAULT_STRIP_CAPTION, STRIP_BRAND_PARTS } from '../lib/stripCaption'

export function StripCaption() {
  return (
    <span role="img" aria-label={DEFAULT_STRIP_CAPTION} className="inline-flex items-center gap-[0.35em]">
      {STRIP_BRAND_PARTS.map((part) => {
        const height = part.displayHeight / 28
        return (
          <span
            key={part.src}
            aria-hidden="true"
            className="block shrink-0 bg-current"
            style={{
              height: `${height}em`,
              width: `${height * part.width / part.height}em`,
              maskImage: `url(${part.src})`,
              maskSize: 'auto 100%',
              maskPosition: 'left center',
              maskRepeat: 'no-repeat',
            }}
          />
        )
      })}
    </span>
  )
}
