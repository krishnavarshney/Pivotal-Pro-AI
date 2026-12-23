import { inTurn, SLOW } from './storage';

describe('inTurn', () => {
  it('runs one at a time per key, and goes on after a failure', async () => {
    let running = 0;
    let most = 0;
    const run = async (fails: boolean) => {
      most = Math.max(most, ++running);
      await new Promise((done) => setTimeout(done, 5));
      running--;
      if (fails) throw new Error('broken');
      return 'ok';
    };
    const results = await Promise.allSettled(
      [true, false, false].map((fails) => inTurn('a', () => run(fails))),
    );
    expect(results.map((r) => r.status)).toEqual([
      'rejected',
      'fulfilled',
      'fulfilled',
    ]);
    expect(most).toBe(1);
  });

  it('does not wait forever for one that hangs', async () => {
    jest.useFakeTimers();
    void inTurn('b', () => new Promise(() => {}));
    const next = inTurn('b', () => Promise.resolve('ok'));
    await jest.advanceTimersByTimeAsync(SLOW.maxWait + SLOW.timeout);
    await expect(next).resolves.toBe('ok');
    jest.useRealTimers();
  });
});
