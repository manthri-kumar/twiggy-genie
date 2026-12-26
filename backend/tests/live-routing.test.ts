import {describe,it,expect} from 'vitest';

describe('Genie discovery routing',()=>{
  it('keeps assessment sessions on the official catalogue',async()=>{
    process.env.MONGODB_URI??='mongodb://localhost:27017/test';
    process.env.JWT_SECRET??='test-secret-at-least-thirty-two-characters';
    const {liveDiscoveryIntent}=await import('../src/agent.js');
    expect(liveDiscoveryIntent('Find restaurants near me',true)).toBe(false);
    expect(liveDiscoveryIntent('Find restaurants near me')).toBe(true);
    for(const text of ['Order biryani','Get me a light Jain lunch','Cancel my order','Swap this for a less spicy restaurant dish','Make it two'])
      expect(liveDiscoveryIntent(text)).toBe(false);
  });
});
