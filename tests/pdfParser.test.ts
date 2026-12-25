import { describe, expect, it } from 'vitest';
import { parseAppendixPdf } from '../src/parsers/pdfParser';

describe('parseAppendixPdf', () => {
  it('extracts text from a PDF buffer using bundled legacy pdfjs-dist', async () => {
    const minimalPdf = new TextEncoder().encode(
      '%PDF-1.4\n' +
        '1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n' +
        '2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n' +
        '3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n' +
        '4 0 obj<< /Length 44 >>stream\n' +
        'BT /F1 12 Tf 50 700 Td (IHC-402 Test) Tj ET\n' +
        'endstream\nendobj\n' +
        '5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n' +
        'xref\n0 6\n' +
        '0000000000 65535 f \n' +
        '0000000009 00000 n \n' +
        '0000000058 00000 n \n' +
        '0000000115 00000 n \n' +
        '0000000241 00000 n \n' +
        '0000000335 00000 n \n' +
        'trailer<< /Size 6 /Root 1 0 R >>\nstartxref\n405\n%%EOF'
    );

    const result = await parseAppendixPdf(minimalPdf);
    expect(result.pageCount).toBe(1);
    expect(result.rawText).toContain('IHC-402 Test');
  });
});
