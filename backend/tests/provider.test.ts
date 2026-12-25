import {describe,it,expect,vi} from 'vitest';
import {createProviderFetch,retryAfterMs,resetMs} from '../src/provider.js';
describe('provider retry policy',()=>{
  it('parses seconds and HTTP dates',()=>{
    expect(retryAfterMs('3')).toBe(3000);
    expect(retryAfterMs('Thu, 01 Jan 1970 00:00:05 GMT',2000)).toBe(3000);
    expect(retryAfterMs('invalid')).toBeUndefined();
    expect(resetMs('1m2.5s')).toBe(62500);
  });
  it('honours long rate limits without retrying and avoids retrying authentication',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(new Response('',{status:429,headers:{'Retry-After':'60'}}));
    const wrapped=createProviderFetch(fetcher as typeof fetch);
    expect((await wrapped('https://example.test')).status).toBe(429);
    expect((await wrapped('https://example.test')).status).toBe(429);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const auth=vi.fn().mockResolvedValue(new Response('',{status:401}));
    expect((await createProviderFetch(auth as typeof fetch)('https://example.test')).status).toBe(401);
    expect(auth).toHaveBeenCalledTimes(1);
  });
});
