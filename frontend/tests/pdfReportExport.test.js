import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPdfReportBytes } from '../src/utils/pdfReportExport.js';

test('buildPdfReportBytes produces valid multi-page PDF 1.4 structure with escaped text', () => {
  const longSection = Array.from({ length: 70 }, (_, i) => `Line item ${i + 1}: (verified)`).join('\n');
  const bytes = buildPdfReportBytes({
    title: 'Q4 Reliability & Latency Report',
    subtitle: 'Prepared for Leadership',
    markdownContent: `# Executive Summary\n\n- **Latency improved** by 60%\n\n${longSection}`,
  });

  assert.ok(bytes instanceof Uint8Array);
  const text = new TextDecoder('latin1').decode(bytes);
  assert.ok(text.startsWith('%PDF-1.4\n'), 'PDF must start with %PDF-1.4 header');
  assert.match(text, /\/Type \/Catalog/);
  assert.match(text, /\/Count 2/, 'Long content should paginate into at least 2 pages');
  assert.match(text, /\(Q4 Reliability & Latency Report\) Tj/);
  assert.match(text, /\(Line item 1: \\\(verified\\\)\) Tj/);
  assert.match(text, /xref\n0 /);
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'PDF must end with %%EOF trailer');
});
