import {beforeAll,describe,it,expect,vi} from 'vitest';
let llm:typeof import('../src/llm.js');
beforeAll(async()=>{
  process.env.MONGODB_URI='mongodb://localhost/test';
  process.env.JWT_SECRET='test-secret-at-least-thirty-two-characters';
  process.env.GROQ_API_KEY='test-key';
  llm=await import('../src/llm.js');
});
describe('provider fallback',()=>{
  it('respects exhausted allowance headers on successful responses before issuing another request',async()=>{
    const events:import('../src/llm.js').ProviderAttempt[]=[];
    const fetcher=vi.fn().mockResolvedValue(new Response('',{status:200,headers:{'x-ratelimit-remaining-requests':'0','x-ratelimit-reset-requests':'2h'}}));
    const wrapped=llm.modelFetch('groq','successful-last-request',e=>events.push(e),fetcher as typeof fetch);
    expect((await wrapped('https://example.test')).status).toBe(200);
    expect((await wrapped('https://example.test')).status).toBe(429);
    expect(fetcher).toHaveBeenCalledTimes(1);expect(events[1].cached).toBe(true);
  });
  it('keeps cooldowns independent between models and never leaks credentials',async()=>{
    const events:import('../src/llm.js').ProviderAttempt[]=[];
    const fetcher=vi.fn().mockResolvedValueOnce(new Response('',{status:429,headers:{'retry-after':'600','x-ratelimit-remaining-requests':'0','authorization':'secret'}}))
      .mockResolvedValueOnce(new Response('',{status:200}));
    const primary=llm.modelFetch('groq','exhausted',e=>events.push(e),fetcher as typeof fetch);
    const alternate=llm.modelFetch('groq','available',e=>events.push(e),fetcher as typeof fetch);
    expect((await primary('https://example.test')).status).toBe(429);
    expect((await primary('https://example.test')).status).toBe(429);
    expect((await alternate('https://example.test')).status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(events[1].cached).toBe(true);
    expect(JSON.stringify(events)).not.toContain('secret');
  });
  it('uses the token reset when Retry-After is absent and request quota remains',async()=>{
    const events:import('../src/llm.js').ProviderAttempt[]=[];
    const fetcher=vi.fn().mockResolvedValue(new Response('',{status:429,headers:{'x-ratelimit-remaining-requests':'99','x-ratelimit-remaining-tokens':'4909','x-ratelimit-reset-tokens':'23.182s'}}));
    const started=Date.now();const wrapped=llm.modelFetch('groq','header-reset-test',e=>events.push(e),fetcher as typeof fetch);
    expect((await wrapped('https://example.test')).status).toBe(429);
    expect(events[0].waitUntil-started).toBeGreaterThanOrEqual(23182);
    expect(events[0].waitUntil-started).toBeLessThan(24182);
  });
  it('bounds transient outage backoff and reuses the model cooldown',async()=>{
    const events:import('../src/llm.js').ProviderAttempt[]=[];
    const fetcher=vi.fn().mockResolvedValue(new Response('',{status:503}));
    const wrapped=llm.modelFetch('groq','temporary-outage',e=>events.push(e),fetcher as typeof fetch);
    expect((await wrapped('https://example.test')).status).toBe(503);
    expect(events[0].waitUntil).toBeGreaterThan(Date.now());
    expect(events[0].waitUntil-Date.now()).toBeLessThanOrEqual(750);
    expect((await wrapped('https://example.test')).status).toBe(503);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('falls back on an HTTP quota rejection before any stream or tool is executed',async()=>{
    const events:import('../src/llm.js').ProviderAttempt[]=[];
    const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({error:{message:'quota exhausted'}}),{status:429,headers:{'Content-Type':'application/json','retry-after':'600'}}))
      .mockResolvedValueOnce(new Response('data: [DONE]\n\n',{status:200,headers:{'Content-Type':'text/event-stream'}}));
    vi.stubGlobal('fetch',fetcher);
    try{
      const model=llm.agentModel(e=>events.push(e));
      const result=await model.doStream({prompt:[{role:'user',content:[{type:'text',text:'test'}]}]});
      expect(result.stream).toBeDefined();
      expect(events.map(e=>e.status)).toEqual([429,200]);
      expect(events[0].model).not.toBe(events[1].model);
    }finally{vi.unstubAllGlobals();}
  });
  it('uses the documented Qwen instruct mode only on the Qwen fallback',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({error:{message:'quota exhausted'}}),{status:429,headers:{'Content-Type':'application/json','retry-after':'600'}}))
      .mockResolvedValueOnce(new Response('data: [DONE]\n\n',{status:200,headers:{'Content-Type':'text/event-stream'}}));
    vi.stubGlobal('fetch',fetcher);
    try{
      await llm.agentModel(()=>{}).doStream({prompt:[{role:'user',content:[{type:'text',text:'test'}]}]});
      const body=JSON.parse(fetcher.mock.calls.at(-1)![1].body as string);
      expect(body.model).toBe('qwen/qwen3.8-27b');expect(body.reasoning_effort).toBe('none');
    }finally{vi.unstubAllGlobals();}
  });

});
