import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWithRetry } from '../src/core/scanner';

describe('fetchWithRetry', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retries on HTTP 503 and succeeds when server recovers', async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      .mockResolvedValueOnce(
        new Response('<div id="oep-hoso-content"><p>- Chủng loại: <span class="text_value">NF-F13</span></p></div>', {
          status: 200,
        })
      );
    vi.stubGlobal('fetch', mockFetch);

    const limiter = { delayMs: 1, nextAllowedAt: 0, cooldownUntil: 0, consecutiveOk: 0 };
    const ac = new AbortController();

    const resp = await fetchWithRetry(
      'https://vimda.moh.gov.vn/detail/824907',
      limiter,
      ac.signal,
      (html) => html.includes('oep-hoso-content')
    );

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(resp.status).toBe(200);
    expect(await resp.text()).toContain('NF-F13');
  });
});
