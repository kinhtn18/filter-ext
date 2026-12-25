import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import type { AppendixItem } from '../types';
import { cleanWhitespace, normalizeText } from '../utils/text';

// Register bundled worker on globalThis so pdfjs-dist runs in fake-worker mode
// inside MV3 content scripts without cross-origin Web Worker errors.
(globalThis as unknown as { pdfjsWorker?: unknown }).pdfjsWorker = pdfjsWorker;

export interface ParsedPdfAppendix {
  items: AppendixItem[];
  rawText: string;
  pageCount: number;
}

interface PositionedText {
  str: string;
  x: number;
  y: number;
  width: number;
}

interface VisualLine {
  y: number;
  items: PositionedText[];
}

interface ColumnBounds {
  stt: [number, number];
  tenTBYT: [number, number];
  chungLoai: [number, number];
  maSanPham: [number, number];
  quyCach: [number, number];
  tenCoSoSanXuat: [number, number];
  diaChiCoSoSanXuat: [number, number];
  nuocSanXuat: [number, number];
}

const COLUMN_KEYS: (keyof ColumnBounds)[] = [
  'stt',
  'tenTBYT',
  'chungLoai',
  'maSanPham',
  'quyCach',
  'tenCoSoSanXuat',
  'diaChiCoSoSanXuat',
  'nuocSanXuat',
];

function groupIntoVisualLines(items: PositionedText[], yTolerance = 3.5): VisualLine[] {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) return b.y - a.y; // Top-to-bottom (higher Y first in PDF coords)
    return a.x - b.x;
  });

  const lines: VisualLine[] = [];
  for (const item of sorted) {
    const existing = lines.find((line) => Math.abs(line.y - item.y) <= yTolerance);
    if (existing) {
      existing.items.push(item);
    } else {
      lines.push({ y: item.y, items: [item] });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
  }
  return lines;
}

function detectColumnBounds(lines: VisualLine[], pageWidth: number): { bounds: ColumnBounds; headerEndIndex: number } | null {
  // Look for a band of 1-4 consecutive lines that contain the MoH appendix table headers
  let headerStart = -1;
  let headerEnd = -1;

  for (let i = 0; i < Math.min(lines.length, 30); i++) {
    const lineText = normalizeText(lines[i].items.map((it) => it.str).join(' '));
    if (
      lineText.includes('stt') &&
      (lineText.includes('chung loai') || lineText.includes('ten thiet bi') || lineText.includes('ma san pham'))
    ) {
      headerStart = i;
      headerEnd = Math.min(lines.length - 1, i + 3);
      break;
    }
  }

  if (headerStart < 0) return null;

  // Gather X positions of header keywords across the header band
  const anchors: Partial<Record<keyof ColumnBounds, number>> = {};
  for (let i = headerStart; i <= headerEnd; i++) {
    const lineItems = lines[i].items;
    // Check single items and adjacent pairs for multi-word header labels
    for (let j = 0; j < lineItems.length; j++) {
      const single = normalizeText(lineItems[j].str);
      const pair = j + 1 < lineItems.length ? normalizeText(`${lineItems[j].str} ${lineItems[j + 1].str}`) : single;
      const x = lineItems[j].x;

      if (anchors.stt === undefined && single === 'stt') anchors.stt = x;
      if (anchors.tenTBYT === undefined && (pair.includes('ten thiet bi') || pair.includes('ten trang thiet bi'))) {
        anchors.tenTBYT = x;
      }
      if (anchors.chungLoai === undefined && (single.includes('chung') || pair.includes('chung loai'))) {
        anchors.chungLoai = x;
      }
      if (anchors.maSanPham === undefined && (pair.includes('ma san pham') || single === 'ma')) {
        anchors.maSanPham = x;
      }
      if (anchors.quyCach === undefined && (pair.includes('quy cach') || single === 'quy')) {
        anchors.quyCach = x;
      }
      if (anchors.tenCoSoSanXuat === undefined && (pair.includes('ten co so') || pair.includes('co so san'))) {
        anchors.tenCoSoSanXuat = x;
      }
      if (anchors.diaChiCoSoSanXuat === undefined && (pair.includes('dia chi') || single === 'dia')) {
        anchors.diaChiCoSoSanXuat = x;
      }
      if (anchors.nuocSanXuat === undefined && (pair.includes('nuoc san') || single === 'nuoc')) {
        anchors.nuocSanXuat = x;
      }
    }
  }

  // Refine headerEnd: stop header band before the first row starting with "1" in STT column
  for (let i = headerStart + 1; i <= Math.min(lines.length - 1, headerStart + 5); i++) {
    const firstItem = lines[i].items[0];
    if (firstItem && /^\d+$/.test(cleanWhitespace(firstItem.str)) && firstItem.x < (anchors.tenTBYT ?? 90)) {
      headerEnd = i - 1;
      break;
    }
  }

  // Need at least 4 detected column anchors to trust the layout
  const foundKeys = COLUMN_KEYS.filter((k) => anchors[k] !== undefined);
  if (foundKeys.length < 4) return null;

  // Fill any missing column anchor by linear interpolation between neighbors
  const xs: number[] = COLUMN_KEYS.map((k) => anchors[k] ?? -1);
  if (xs[0] < 0) xs[0] = 20;
  if (xs[xs.length - 1] < 0) xs[xs.length - 1] = pageWidth * 0.88;

  for (let i = 1; i < xs.length - 1; i++) {
    if (xs[i] < 0) {
      let prev = i - 1;
      while (prev > 0 && xs[prev] < 0) prev--;
      let next = i + 1;
      while (next < xs.length - 1 && xs[next] < 0) next++;
      const ratio = (i - prev) / (next - prev);
      xs[i] = xs[prev] + (xs[next] - xs[prev]) * ratio;
    }
  }

  // Build non-overlapping intervals using left-biased splits (text in PDF cells is usually left-aligned)
  const bounds = {} as ColumnBounds;
  for (let i = 0; i < COLUMN_KEYS.length; i++) {
    const left = i === 0 ? 0 : xs[i] - 6;
    const right = i === COLUMN_KEYS.length - 1 ? pageWidth + 50 : xs[i + 1] - 6;
    bounds[COLUMN_KEYS[i]] = [left, right];
  }

  return { bounds, headerEndIndex: headerEnd };
}

function defaultColumnBounds(pageWidth: number): ColumnBounds {
  // Proportional fallback for standard landscape A4 MoH PHU_LUC 8-column table
  const ratios = [0, 0.055, 0.21, 0.34, 0.46, 0.56, 0.72, 0.89, 1.05];
  const bounds = {} as ColumnBounds;
  for (let i = 0; i < COLUMN_KEYS.length; i++) {
    bounds[COLUMN_KEYS[i]] = [pageWidth * ratios[i], pageWidth * ratios[i + 1]];
  }
  return bounds;
}

function classifyColumn(x: number, bounds: ColumnBounds): keyof ColumnBounds {
  for (const key of COLUMN_KEYS) {
    const [left, right] = bounds[key];
    if (x >= left && x < right) return key;
  }
  return 'nuocSanXuat';
}

function isRepeatedHeaderOrFooter(lineText: string): boolean {
  const norm = normalizeText(lineText);
  if (!norm) return true;
  if (norm.startsWith('trang ') && /\d+\s*\/\s*\d+/.test(norm)) return true;
  if (norm.includes('bang ke chi tiet trang thiet bi y te')) return true;
  if (norm.includes('stt') && (norm.includes('chung loai') || norm.includes('ma san pham'))) return true;
  return false;
}

function createEmptyAppendixItem(stt: string): AppendixItem {
  return {
    stt,
    tenTBYT: '',
    chungLoai: '',
    maSanPham: '',
    quyCach: '',
    tenCoSoSanXuat: '',
    diaChiCoSoSanXuat: '',
    nuocSanXuat: '',
    rawLine: '',
  };
}

function appendField(current: string, addition: string): string {
  const clean = cleanWhitespace(addition);
  if (!clean) return current;
  return current ? `${current} ${clean}` : clean;
}

/**
 * Parse a `PHU_LUC_*.pdf` ArrayBuffer into structured `AppendixItem[]` + full `rawText`.
 */
export async function parseAppendixPdf(data: ArrayBuffer | Uint8Array): Promise<ParsedPdfAppendix> {
  const uint8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  const loadingTask = pdfjsLib.getDocument({
    data: uint8,
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;

  const allItems: AppendixItem[] = [];
  const rawPages: string[] = [];
  let activeBounds: ColumnBounds | null = null;
  let currentItem: AppendixItem | null = null;

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();

    const positioned: PositionedText[] = [];
    for (const rawItem of textContent.items) {
      if (!('str' in rawItem)) continue;
      const str = cleanWhitespace(rawItem.str);
      if (!str) continue;
      const transform = rawItem.transform;
      positioned.push({
        str,
        x: transform[4],
        y: transform[5],
        width: rawItem.width ?? 0,
      });
    }

    const lines = groupIntoVisualLines(positioned);
    rawPages.push(lines.map((l) => l.items.map((it) => it.str).join(' ')).join('\n'));

    const detected = detectColumnBounds(lines, viewport.width);
    let startLineIndex = 0;
    if (detected) {
      activeBounds = detected.bounds;
      startLineIndex = detected.headerEndIndex + 1;
    } else if (!activeBounds) {
      activeBounds = defaultColumnBounds(viewport.width);
    }

    for (let i = startLineIndex; i < lines.length; i++) {
      const line = lines[i];
      const fullLineText = cleanWhitespace(line.items.map((it) => it.str).join(' '));
      if (isRepeatedHeaderOrFooter(fullLineText)) continue;

      const cols: Record<keyof ColumnBounds, string> = {
        stt: '',
        tenTBYT: '',
        chungLoai: '',
        maSanPham: '',
        quyCach: '',
        tenCoSoSanXuat: '',
        diaChiCoSoSanXuat: '',
        nuocSanXuat: '',
      };

      for (const item of line.items) {
        const col = classifyColumn(item.x, activeBounds);
        cols[col] = appendField(cols[col], item.str);
      }

      // A pure integer in the STT column marks a new product row
      if (/^\d+$/.test(cols.stt)) {
        if (currentItem) {
          allItems.push(currentItem);
        }
        currentItem = createEmptyAppendixItem(cols.stt);
      }

      if (!currentItem) continue;

      currentItem.tenTBYT = appendField(currentItem.tenTBYT, cols.tenTBYT);
      currentItem.chungLoai = appendField(currentItem.chungLoai, cols.chungLoai);
      currentItem.maSanPham = appendField(currentItem.maSanPham, cols.maSanPham);
      currentItem.quyCach = appendField(currentItem.quyCach, cols.quyCach);
      currentItem.tenCoSoSanXuat = appendField(currentItem.tenCoSoSanXuat, cols.tenCoSoSanXuat);
      currentItem.diaChiCoSoSanXuat = appendField(currentItem.diaChiCoSoSanXuat, cols.diaChiCoSoSanXuat);
      currentItem.nuocSanXuat = appendField(currentItem.nuocSanXuat, cols.nuocSanXuat);
      currentItem.rawLine = appendField(currentItem.rawLine, fullLineText);
    }
  }

  if (currentItem) {
    allItems.push(currentItem);
  }

  await loadingTask.destroy();

  return {
    items: allItems,
    rawText: rawPages.join('\n'),
    pageCount,
  };
}
