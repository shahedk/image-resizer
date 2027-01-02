const assert = require('assert');
const fs = require('fs');
const config = require('../config');
const cacheHelper = require('../src/cache-helper');

describe('Cache cleanup', function() {

    const oldFile = './tmp/cache-test-old';
    const newFile = './tmp/cache-test-new';

    before(function() {
        fs.mkdirSync('./tmp', { recursive: true });
    });

    afterEach(function() {
        fs.rmSync(oldFile, { force: true });
        fs.rmSync(newFile, { force: true });
    });

    it('should delete only expired files', async function() {
        fs.writeFileSync(oldFile, 'x');
        fs.writeFileSync(newFile, 'x');
        const expired = Date.now() / 1000 - (config.CacheDuration + 1) * 60 * 60;
        fs.utimesSync(oldFile, expired, expired);

        await cacheHelper.runCacheCleanupTask();

        assert(!fs.existsSync(oldFile));
        assert(fs.existsSync(newFile));
    });

    it('should delete the oldest files when the cache is too large', async function() {
        const originalMax = config.MaxCacheBytes;
        const now = Date.now() / 1000;
        fs.writeFileSync(oldFile, Buffer.alloc(1000));
        fs.writeFileSync(newFile, Buffer.alloc(1000));
        fs.utimesSync(oldFile, now - 60, now - 60);

        try {
            config.MaxCacheBytes = 1500;
            await cacheHelper.runCacheCleanupTask();
        } finally {
            config.MaxCacheBytes = originalMax;
        }

        assert(!fs.existsSync(oldFile));
        assert(fs.existsSync(newFile));
    });

    it('should skip files that disappear while it runs', async function() {
        const expired = Date.now() / 1000 - (config.CacheDuration + 1) * 60 * 60;
        fs.writeFileSync(oldFile, 'x');
        fs.utimesSync(oldFile, expired, expired);

        // A dangling link is listed, but fails with ENOENT like a file that was just removed.
        // Directory order varies, so put one on each side of the expired file.
        const missing = ['./tmp/cache-test-a', './tmp/cache-test-z'];
        try {
            for (const file of missing) {
                fs.symlinkSync('does-not-exist', file);
            }

            await cacheHelper.runCacheCleanupTask();
        } finally {
            for (const file of missing) {
                fs.rmSync(file, { force: true });
            }
        }

        assert(!fs.existsSync(oldFile));
    });

});
