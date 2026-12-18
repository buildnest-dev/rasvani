import Image, { type ImageProps } from 'next/image';

const originalPhotos = new Set([
  '/images/research-silao-khaja.webp',
  '/images/snack-thekua.webp',
  '/images/bihar-gallery/snack-thekua.webp',
]);

export function BiharDishImage({ src, alt, unoptimized, ...props }: ImageProps) {
  // These supplied photos are already WebP. Serve them without recompressing.
  const showOriginal = typeof src === 'string' && originalPhotos.has(src);
  return <Image {...props} src={src} alt={alt} unoptimized={showOriginal || unoptimized} />;
}
