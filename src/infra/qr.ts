import { renderSVG } from 'uqr';

/** Crisp, offline QR code as an SVG string (uqr, MIT). */
export function qrSvg(text: string, dark = '#07142B', light = '#F4EFE6'): string {
  return renderSVG(text, { ecc: 'M', border: 2, pixelSize: 8, blackColor: dark, whiteColor: light });
}
