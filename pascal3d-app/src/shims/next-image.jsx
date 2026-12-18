// patch PASCAL3D: the 3D page is not a Next.js app — Pascal's few next/image uses become a plain <img> (no image server).
import { forwardRef } from 'react';
const Image = forwardRef(function Image(props, ref) {
  const { src, alt, width, height, fill, priority, unoptimized, quality, placeholder, blurDataURL, loader, sizes, style, onLoadingComplete, ...rest } = props || {};
  const url = src && typeof src === 'object' ? src.src : src;
  const st = fill ? Object.assign({ position: 'absolute', inset: 0, width: '100%', height: '100%' }, style || {}) : style;
  return <img ref={ref} src={url} alt={alt || ''} width={fill ? undefined : width} height={fill ? undefined : height} style={st} loading={priority ? 'eager' : 'lazy'} decoding="async" {...rest} />;
});
export default Image;
export function getImageProps(p) { return { props: { src: p && p.src, alt: (p && p.alt) || '' } }; }
