import { gachaApi, setUnauthorizedHandler } from '../api';

describe('gachaApi', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  function respondWith(body: unknown, init: { ok?: boolean; status?: number } = {}) {
    fetchMock = jest.fn().mockResolvedValue({
      ok: init.ok ?? true,
      status: init.status ?? 200,
      json: async () => body,
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  }

  function lastCall() {
    const [url, config] = fetchMock.mock.calls[0];
    return { url: url as string, config: config as RequestInit };
  }

  afterEach(() => {
    global.fetch = originalFetch;
    setUnauthorizedHandler(() => {});
  });

  test('getBanner issues a GET to /gacha/banner', async () => {
    respondWith({ success: true, data: { banner: null } });

    await gachaApi.getBanner();

    const { url, config } = lastCall();
    expect(url).toMatch(/\/gacha\/banner$/);
    expect(config.method).toBeUndefined();
    expect(config.body).toBeUndefined();
  });

  test('getBanner sends no Authorization header without a token', async () => {
    respondWith({ success: true, data: { banner: null } });

    await gachaApi.getBanner();

    expect(lastCall().config.headers).not.toHaveProperty('Authorization');
  });

  test('claimFreePull POSTs to /gacha/pull/free with no body', async () => {
    respondWith({ success: true, data: {} });

    await gachaApi.claimFreePull();

    const { url, config } = lastCall();
    expect(url).toMatch(/\/gacha\/pull\/free$/);
    expect(config.method).toBe('POST');
    expect(config.body).toBeUndefined();
  });

  test('buyPull POSTs to /gacha/pull/paid with no body', async () => {
    respondWith({ success: true, data: {} });

    await gachaApi.buyPull();

    const { url, config } = lastCall();
    expect(url).toMatch(/\/gacha\/pull\/paid$/);
    expect(config.method).toBe('POST');
    expect(config.body).toBeUndefined();
  });

  test('redeem POSTs the itemId to /gacha/redeem', async () => {
    respondWith({ success: true, data: {} });

    await gachaApi.redeem('item-123');

    const { url, config } = lastCall();
    expect(url).toMatch(/\/gacha\/redeem$/);
    expect(config.method).toBe('POST');
    expect(JSON.parse(config.body as string)).toEqual({ itemId: 'item-123' });
  });

  test('getClaimCounts GETs /gacha/admin/claims with from and to query params', async () => {
    respondWith({ success: true, data: { daily: [], weekly: [] } });

    await gachaApi.getClaimCounts({ from: '2026-01-01', to: '2026-01-31' });

    const { url, config } = lastCall();
    expect(url).toMatch(/\/gacha\/admin\/claims\?from=2026-01-01&to=2026-01-31$/);
    expect(config.method).toBeUndefined();
  });

  test('returns the parsed response body', async () => {
    const body = { success: true, data: { daily: [{ day: '2026-01-01', claimers: 3 }], weekly: [] } };
    respondWith(body);

    await expect(gachaApi.getClaimCounts({ from: '2026-01-01', to: '2026-01-01' })).resolves.toEqual(body);
  });

  test.each([
    ['claimFreePull', () => gachaApi.claimFreePull(), 409, 'You already claimed your free pull today'],
    ['buyPull', () => gachaApi.buyPull(), 400, 'Insufficient points balance'],
    ['redeem', () => gachaApi.redeem('item-123'), 400, 'Not enough tickets'],
    ['getClaimCounts', () => gachaApi.getClaimCounts({ from: 'a', to: 'b' }), 400, 'Range too large'],
  ])('%s surfaces the server message on a failed response', async (_name, call, status, message) => {
    respondWith({ success: false, message }, { ok: false, status });

    await expect(call()).rejects.toThrow(message);
  });

  test('a 401 throws Unauthorized and notifies the handler without navigating', async () => {
    const before = window.location.href;
    const handler = jest.fn();
    setUnauthorizedHandler(handler);
    respondWith({ message: 'Invalid token' }, { ok: false, status: 401 });

    await expect(gachaApi.getBanner()).rejects.toThrow('Unauthorized');

    expect(handler).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe(before);
  });
});
