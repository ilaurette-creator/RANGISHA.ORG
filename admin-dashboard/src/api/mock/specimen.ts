// Generates SPECIMEN images for the mock API. They are deliberately generic:
// grey bars instead of text, a silhouette instead of a face, and a large
// "SPECIMEN — FICTIONAL" mark. They do not reproduce the design of any real
// Rwandan document. Uploaded files are never stored or displayed in demo mode;
// a specimen is shown in their place.

import type { DocumentTypeCode } from '@/api/types';

const TINTS: Record<DocumentTypeCode, string> = {
  NATIONAL_ID: '#dfe9f5',
  PASSPORT: '#e3e0f2',
  DRIVING_LICENCE: '#f3e6da',
  HEALTH_INSURANCE: '#dcefe6',
  BIRTH_CERTIFICATE: '#f1ecdc',
  STUDENT_CARD: '#e2eef0',
  BANK_CARD: '#e6e6e6',
  OTHER: '#ececec',
};

function escapeXml(text: string): string {
  return text.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);
}

export function specimenSvg(opts: {
  documentType: DocumentTypeCode;
  side: 'DOCUMENT_FRONT' | 'DOCUMENT_BACK';
  watermark: string;
  seed: number;
}): string {
  const tint = TINTS[opts.documentType];
  const wm = escapeXml(opts.watermark);
  const bars = Array.from({ length: 5 }, (_, i) => {
    const w = 140 + ((opts.seed * (i + 3)) % 130);
    return `<rect x="${opts.side === 'DOCUMENT_FRONT' ? 220 : 40}" y="${92 + i * 34}" width="${w}" height="12" rx="6" fill="#9aa5b1"/>`;
  }).join('');
  const face =
    opts.side === 'DOCUMENT_FRONT'
      ? `<rect x="40" y="84" width="150" height="180" rx="10" fill="#c9d1da"/>
         <circle cx="115" cy="150" r="34" fill="#a7b2bf"/>
         <path d="M60 252c8-44 102-44 110 0" fill="#a7b2bf"/>`
      : `<rect x="40" y="250" width="520" height="22" rx="4" fill="#b9c2cc"/>
         <rect x="40" y="280" width="420" height="22" rx="4" fill="#b9c2cc"/>`;
  const tiled = Array.from({ length: 4 }, (_, row) =>
    `<text x="${-60 + row * 40}" y="${110 + row * 95}" transform="rotate(-18 300 190)" font-size="15" fill="#5b6470" fill-opacity="0.35" font-family="system-ui, sans-serif">${wm} · ${wm}</text>`,
  ).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 380" width="600" height="380">
  <rect width="600" height="380" rx="22" fill="${tint}"/>
  <rect x="0" y="0" width="600" height="56" rx="22" fill="#5b6470" fill-opacity="0.18"/>
  <text x="40" y="37" font-size="18" font-weight="700" fill="#3b434d" font-family="system-ui, sans-serif">SAMPLE DOCUMENT · NOT VALID</text>
  ${face}
  ${bars}
  <text x="300" y="215" text-anchor="middle" transform="rotate(-18 300 190)" font-size="54" font-weight="800"
        fill="#b42318" fill-opacity="0.22" font-family="system-ui, sans-serif">SPECIMEN — FICTIONAL</text>
  ${tiled}
  <text x="40" y="355" font-size="13" fill="#3b434d" font-family="system-ui, sans-serif">${opts.side === 'DOCUMENT_FRONT' ? 'Front' : 'Back'} · Rangisha demo data</text>
</svg>`;
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
