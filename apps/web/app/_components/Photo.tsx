'use client';

import Image from 'next/image';
import { useCallback, useState } from 'react';
import { canResize } from '../../lib/media';

/** Fills its parent, which must be `relative` or `absolute`. Sends the size the screen needs, or the original when the address cannot be resized. */
export function Photo({ src, alt, sizes, className = '', priority = false, onError, fallback }: { src: string; alt: string; sizes: string; className?: string; priority?: boolean; onError?: () => void; fallback?: string }) {
  const [broken, setBroken] = useState('');
  const failed = useCallback(() => { setBroken(src); onError?.(); }, [src, onError]);
  // A picture can fail before the page is ready to hear about it, so also look at it once.
  const check = useCallback((image: HTMLImageElement | null) => { if (image?.complete && !image.naturalWidth && image.currentSrc) failed(); }, [failed]);
  const shown = broken === src && fallback ? fallback : src;
  if (canResize(shown)) return <Image key={shown} ref={check} src={shown} alt={alt} fill sizes={sizes} priority={priority} className={className} onError={failed} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img key={shown} ref={check} src={shown} alt={alt} loading={priority ? 'eager' : 'lazy'} decoding="async" className={`absolute inset-0 h-full w-full ${className}`} onError={failed} />;
}
