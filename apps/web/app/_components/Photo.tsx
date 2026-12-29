import Image from 'next/image';
import { canResize } from '../../lib/media';

/** Fills its (positioned) parent. Sends the size the screen needs, or the original when the address cannot be resized. */
export function Photo({ src, alt, sizes, className = '', priority = false, onError }: { src: string; alt: string; sizes: string; className?: string; priority?: boolean; onError?: () => void }) {
  if (canResize(src)) return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={className} onError={onError} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} decoding="async" className={`absolute inset-0 h-full w-full ${className}`} onError={onError} />;
}
