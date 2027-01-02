const assert = require('assert');
const config = require('../config');
const { createLimiter } = require('../src/limiter');

describe('Limiter', function() {

    const originalMax = config.MaxQueuedJobs;

    afterEach(function() {
        config.MaxQueuedJobs = originalMax;
    });

    it('should limit running jobs and refuse jobs when the queue is full', async function() {
        config.MaxQueuedJobs = 2;
        const limit = createLimiter(() => 2);
        let running = 0, most = 0;

        const job = async () => {
            most = Math.max(most, ++running);
            await new Promise(resolve => setTimeout(resolve, 10));
            running--;
        };

        const results = await Promise.allSettled([1, 2, 3, 4, 5].map(() => limit(job)));

        assert.deepStrictEqual(results.map(r => r.status),
            ['fulfilled', 'fulfilled', 'fulfilled', 'fulfilled', 'rejected']);
        assert.strictEqual(results[4].reason.statusCode, 503);
        assert.strictEqual(most, 2);
    });

    it('should free the place of a job that fails', async function() {
        const limit = createLimiter(() => 1);
        const failed = limit(async () => { throw new Error('expected'); });
        const next = limit(async () => 'done');

        await assert.rejects(failed, /expected/);
        assert.strictEqual(await next, 'done');
        assert.strictEqual(await limit(async () => 'again'), 'again');
    });

});
