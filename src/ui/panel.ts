import type { FilterCriteria, ScanProgress } from '../types';
import { clearCache, getCacheCount } from '../core/cache';
import { hasActiveCriteria } from '../core/filterEngine';
import { runFilterScan } from '../core/scanner';
import { PORTLET_NS } from '../parsers/listParser';
import { buildGoogleSearchUrl, type GoogleSearchScope } from '../utils/googleSearch';
import { TableEnhancer } from './tableEnhancer';

const STORAGE_KEY = 'vfp_saved_criteria_v1';

const DEFAULT_CRITERIA: FilterCriteria = {
  manufacturer: '',
  owner: '',
  subtype: '',
  productCode: '',
  scanAppendixPdf: true,
  maxPages: 1,
};

async function loadSavedCriteria(): Promise<FilterCriteria> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const result = await chrome.storage.local.get(STORAGE_KEY);
      if (result[STORAGE_KEY]) {
        return { ...DEFAULT_CRITERIA, ...result[STORAGE_KEY] };
      }
    } else {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULT_CRITERIA, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_CRITERIA };
}

async function saveCriteria(criteria: FilterCriteria): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [STORAGE_KEY]: criteria });
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(criteria));
    }
  } catch {
    // Ignore storage errors
  }
}

export async function mountFilterPanel(doc: Document): Promise<void> {
  if (doc.getElementById('vfp-panel')) return;

  const anchorEl =
    doc.querySelector<HTMLElement>(`form#${PORTLET_NS}fm`) ??
    doc.querySelector<HTMLElement>('table.oep-table');
  if (!anchorEl) return;

  const enhancer = new TableEnhancer(doc);
  if (!enhancer.hasTable()) return;

  const saved = await loadSavedCriteria();

  const panel = doc.createElement('section');
  panel.id = 'vfp-panel';
  panel.innerHTML = `
    <div class="vfp-header">
      <div class="vfp-title-wrap">
        <span class="vfp-badge-ext">VIMDA Filter+</span>
        <h3 class="vfp-title">Bộ lọc mở rộng (Chi tiết hồ sơ &amp; Phụ lục cụm sản phẩm)</h3>
        <span class="vfp-subtitle">Hỗ trợ lọc không dấu • Ngăn cách nhiều từ khóa bằng dấu <code>;</code></span>
      </div>
      <button type="button" class="vfp-collapse-btn" id="vfp-toggle-btn">Thu gọn</button>
    </div>

    <div class="vfp-body" id="vfp-body">
      <div class="vfp-grid">
        <div class="vfp-field">
          <label for="vfp-manufacturer">Hãng sản xuất (Cơ sở SX / Nước SX)</label>
          <input type="text" id="vfp-manufacturer" placeholder="VD: Mindray, Roche, Japan..." />
        </div>
        <div class="vfp-field">
          <label for="vfp-owner">Hãng chủ sở hữu</label>
          <input type="text" id="vfp-owner" placeholder="VD: Oxoid, Abbott, Siemens..." />
        </div>
        <div class="vfp-field">
          <label for="vfp-subtype">Chủng loại</label>
          <input type="text" id="vfp-subtype" placeholder="VD: Electronic Thermometer..." />
        </div>
        <div class="vfp-field">
          <label for="vfp-product-code">Mã sản phẩm</label>
          <input type="text" id="vfp-product-code" placeholder="VD: MT-811; REF-202..." />
        </div>
      </div>

      <div class="vfp-controls">
        <div class="vfp-options">
          <label class="vfp-checkbox-label" title="Tự động tải và đọc file PHU_LUC_*.pdf đối với các hồ sơ theo cụm (≥ 2 sản phẩm)">
            <input type="checkbox" id="vfp-scan-pdf" />
            <span>Quét Phụ lục PDF (hồ sơ theo cụm ≥ 2 SP)</span>
          </label>
          <label class="vfp-scope-label">
            <span>Phạm vi:</span>
            <select id="vfp-max-pages" class="vfp-scope-select">
              <option value="1">Trang hiện tại</option>
              <option value="2">2 trang (tối đa 150 hồ sơ)</option>
              <option value="5">5 trang (tối đa 375 hồ sơ)</option>
              <option value="10">10 trang (tối đa 750 hồ sơ)</option>
            </select>
          </label>
        </div>

        <div class="vfp-actions">
          <button type="button" class="vfp-btn vfp-btn-primary" id="vfp-run-btn">Lọc nâng cao</button>
          <button type="button" class="vfp-btn vfp-btn-google" id="vfp-google-all-btn" title="Tìm tức thì trên toàn bộ 125.000+ hồ sơ qua Google Index (kể cả PDF)">Tìm nhanh toàn cổng ↗</button>
          <button type="button" class="vfp-btn vfp-btn-google-outline" id="vfp-google-pdf-btn" title="Chỉ tìm bên trong các file PHU_LUC_*.pdf của hồ sơ theo cụm qua Google Index">Tìm Phụ lục PDF ↗</button>
          <button type="button" class="vfp-btn vfp-btn-danger" id="vfp-stop-btn" style="display:none;">Dừng</button>
          <button type="button" class="vfp-btn vfp-btn-secondary" id="vfp-reset-btn">Xóa lọc</button>
          <button type="button" class="vfp-btn vfp-btn-ghost" id="vfp-clear-cache-btn" title="Xóa dữ liệu hồ sơ đã lưu tạm trong trình duyệt">Cache: 0</button>
        </div>
      </div>

      <div class="vfp-hint">
        Mẹo: Dùng <strong>Tìm nhanh toàn cổng ↗</strong> (Google Index) để tìm tức thì trong 1 giây trên toàn bộ lịch sử VIMDA; dùng <strong>Lọc nâng cao</strong> để quét real-time các hồ sơ mới nộp (nên lọc gốc phía trên trước).
      </div>

      <div class="vfp-status-bar" id="vfp-status-bar">
        <div class="vfp-status-text" id="vfp-status-text"></div>
        <div class="vfp-progress-track">
          <div class="vfp-progress-fill" id="vfp-progress-fill"></div>
        </div>
      </div>
    </div>
  `;

  if (anchorEl.tagName.toLowerCase() === 'form') {
    anchorEl.insertAdjacentElement('afterend', panel);
  } else {
    anchorEl.insertAdjacentElement('beforebegin', panel);
  }

  // Element references
  const toggleBtn = panel.querySelector<HTMLButtonElement>('#vfp-toggle-btn')!;
  const bodyEl = panel.querySelector<HTMLElement>('#vfp-body')!;
  const mfgInput = panel.querySelector<HTMLInputElement>('#vfp-manufacturer')!;
  const ownerInput = panel.querySelector<HTMLInputElement>('#vfp-owner')!;
  const subtypeInput = panel.querySelector<HTMLInputElement>('#vfp-subtype')!;
  const codeInput = panel.querySelector<HTMLInputElement>('#vfp-product-code')!;
  const scanPdfCheckbox = panel.querySelector<HTMLInputElement>('#vfp-scan-pdf')!;
  const maxPagesSelect = panel.querySelector<HTMLSelectElement>('#vfp-max-pages')!;
  const runBtn = panel.querySelector<HTMLButtonElement>('#vfp-run-btn')!;
  const googleAllBtn = panel.querySelector<HTMLButtonElement>('#vfp-google-all-btn')!;
  const googlePdfBtn = panel.querySelector<HTMLButtonElement>('#vfp-google-pdf-btn')!;
  const stopBtn = panel.querySelector<HTMLButtonElement>('#vfp-stop-btn')!;
  const resetBtn = panel.querySelector<HTMLButtonElement>('#vfp-reset-btn')!;
  const clearCacheBtn = panel.querySelector<HTMLButtonElement>('#vfp-clear-cache-btn')!;
  const statusBar = panel.querySelector<HTMLElement>('#vfp-status-bar')!;
  const statusText = panel.querySelector<HTMLElement>('#vfp-status-text')!;
  const progressFill = panel.querySelector<HTMLElement>('#vfp-progress-fill')!;

  // Hydrate saved values
  mfgInput.value = saved.manufacturer;
  ownerInput.value = saved.owner;
  subtypeInput.value = saved.subtype;
  codeInput.value = saved.productCode;
  scanPdfCheckbox.checked = saved.scanAppendixPdf;
  maxPagesSelect.value = String(saved.maxPages);

  async function refreshCacheBadge(): Promise<void> {
    const count = await getCacheCount();
    clearCacheBtn.textContent = `Xóa cache (${count})`;
  }
  await refreshCacheBadge();

  function readCriteria(): FilterCriteria {
    return {
      manufacturer: mfgInput.value.trim(),
      owner: ownerInput.value.trim(),
      subtype: subtypeInput.value.trim(),
      productCode: codeInput.value.trim(),
      scanAppendixPdf: scanPdfCheckbox.checked,
      maxPages: parseInt(maxPagesSelect.value, 10) || 1,
    };
  }

  function updateProgressUI(progress: ScanProgress): void {
    statusBar.classList.add('vfp-visible');
    statusText.textContent = progress.message;
    const pct =
      progress.phase === 'pages'
        ? Math.min(20, Math.round((progress.currentPage / Math.max(1, progress.totalPagesToScan)) * 20))
        : progress.totalRows > 0
          ? Math.round((progress.processedRows / progress.totalRows) * 100)
          : progress.phase === 'done'
            ? 100
            : 0;
    progressFill.style.width = `${pct}%`;
  }

  let activeController: AbortController | null = null;

  async function startScan(): Promise<void> {
    const criteria = readCriteria();
    await saveCriteria(criteria);

    if (!hasActiveCriteria(criteria)) {
      statusBar.classList.add('vfp-visible');
      statusText.textContent = 'Vui lòng nhập ít nhất 1 trường (Hãng SX, Chủ sở hữu, Chủng loại hoặc Mã sản phẩm).';
      progressFill.style.width = '0%';
      return;
    }

    if (activeController) {
      activeController.abort();
    }
    activeController = new AbortController();

    runBtn.disabled = true;
    stopBtn.style.display = 'inline-flex';
    enhancer.prepareScan(criteria.maxPages > 1);

    try {
      const finalProgress = await runFilterScan(doc, criteria, activeController.signal, {
        onRowResult: (res) => enhancer.applyRowResult(res),
        onProgress: (prog) => updateProgressUI(prog),
      });
      enhancer.finalizeScan(finalProgress.matchedRows);
    } finally {
      runBtn.disabled = false;
      stopBtn.style.display = 'none';
      activeController = null;
      await refreshCacheBadge();
    }
  }

  // Event listeners
  toggleBtn.addEventListener('click', () => {
    const collapsed = bodyEl.classList.toggle('vfp-collapsed');
    toggleBtn.textContent = collapsed ? 'Mở rộng' : 'Thu gọn';
  });

  async function openGoogleSearch(scope: GoogleSearchScope): Promise<void> {
    const criteria = readCriteria();
    await saveCriteria(criteria);
    if (!hasActiveCriteria(criteria)) {
      statusBar.classList.add('vfp-visible');
      statusText.textContent = 'Vui lòng nhập ít nhất 1 trường trước khi tìm nhanh trên Google.';
      progressFill.style.width = '0%';
      return;
    }
    const url = buildGoogleSearchUrl(criteria, scope);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  runBtn.addEventListener('click', () => {
    void startScan();
  });

  googleAllBtn.addEventListener('click', () => {
    void openGoogleSearch('all');
  });

  googlePdfBtn.addEventListener('click', () => {
    void openGoogleSearch('appendix');
  });

  stopBtn.addEventListener('click', () => {
    activeController?.abort();
  });

  resetBtn.addEventListener('click', async () => {
    activeController?.abort();
    mfgInput.value = '';
    ownerInput.value = '';
    subtypeInput.value = '';
    codeInput.value = '';
    enhancer.restoreOriginal();
    statusBar.classList.remove('vfp-visible');
    await saveCriteria(readCriteria());
  });

  clearCacheBtn.addEventListener('click', async () => {
    await clearCache();
    await refreshCacheBadge();
    statusBar.classList.add('vfp-visible');
    statusText.textContent = 'Đã xóa bộ nhớ đệm (cache).';
    progressFill.style.width = '0%';
  });

  // Press Enter in any input to trigger scan immediately
  for (const input of [mfgInput, ownerInput, subtypeInput, codeInput]) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void startScan();
      }
    });
  }
}
