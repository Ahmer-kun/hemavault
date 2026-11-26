import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkInCampaignRegistration } from './campaigns';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('campaign check-in API', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the donor reference to the campaign check-in endpoint', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        jsonResponse({
          data: {
            donor: { id: 'donor-1', publicCode: 'DONOR-1', name: 'Ada Lovelace' },
            registrationStatus: 'CHECKED_IN',
            registrationCheckedInAt: '2026-11-24T10:00:00.000Z',
            donation: { id: 'donation-1' },
          },
          meta: { requestId: 'req-test' },
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await checkInCampaignRegistration('campaign-1', 'DONOR-1');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/campaigns/campaign-1/check-ins');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ donorReference: 'DONOR-1' }));
  });
});
