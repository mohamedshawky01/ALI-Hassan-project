import test from 'node:test';
import assert from 'node:assert/strict';
import { RequestSequencer } from './RequestSequencer';

test('RequestSequencer aborts superseded requests and resolves only latest', async () => {
  const sequencer = new RequestSequencer();
  let firstAborted = false;

  const firstPromise = sequencer.run(
    (signal) =>
      new Promise<string>((resolve) => {
        signal.addEventListener('abort', () => {
          firstAborted = true;
        });
        setTimeout(() => resolve('stale-result'), 40);
      }),
  );

  const secondPromise = sequencer.run(
    () =>
      new Promise<string>((resolve) => {
        setTimeout(() => resolve('fresh-result'), 10);
      }),
  );

  const [res1, res2] = await Promise.all([firstPromise, secondPromise]);
  assert.equal(firstAborted, true);
  assert.deepEqual(res1, { status: 'superseded' });
  assert.deepEqual(res2, { status: 'ok', data: 'fresh-result' });
});
