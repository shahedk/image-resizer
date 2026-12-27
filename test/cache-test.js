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

});
