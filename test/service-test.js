const assert = require('assert');
const fs = require('fs');
const sharp = require('sharp');
const config = require('../config');
const app = require('../src/app');
const { listen, startImageHost, unique } = require('./helper');

describe('Resize service', function() {

    const originalConfig = { ...config };
    const originalCache = new Set(fs.readdirSync('./tmp'));
    let host, service;

    before(async function() {
        host = await startImageHost();
        service = await listen(app);
    });

    beforeEach(function() {
        Object.assign(config, originalConfig, { AllowPrivateHosts: true });
    });

    after(function() {
        Object.assign(config, originalConfig);
        host.server.closeAllConnections();
        host.server.close();
        app.close();
        app.server.closeAllConnections();

        for (const file of fs.readdirSync('./tmp')) {
            if (!originalCache.has(file)) {
                fs.rmSync('./tmp/' + file);
            }
        }
    });

    function resize(params) {
        return fetch(service + '/resize?' + new URLSearchParams(params));
    }

    async function assertStatus(params, status) {
        const response = await resize(params);
        const body = await response.text();
        assert.strictEqual(response.status, status, body);
    }

    it('should return an image with the requested size and format', async function() {
        for (const [f, format] of [['png', 'png'], ['jpg', 'jpeg'], ['webp', 'webp'], ['tiff', 'tiff']]) {
            const response = await resize({ url: unique(host.url + '/image.png'), w: 100, h: 80, f });
            assert.strictEqual(response.status, 200);
            assert.strictEqual(response.headers.get('content-type'), 'image/' + format);

            const image = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
            assert.deepStrictEqual([image.width, image.height, image.format], [100, 80, format]);
        }
    });

    it('should serve repeat requests from the cache', async function() {
        const url = unique(host.url + '/image.png');
        await assertStatus({ url }, 200);

        let requests = 0;
        const count = () => requests++;
        host.server.on('request', count);
        await assertStatus({ url }, 200);
        await assertStatus({ url, w: 50 }, 200);
        host.server.off('request', count);

        assert.strictEqual(requests, 0);
    });

    it('should follow redirects, up to a limit', async function() {
        await assertStatus({ url: unique(host.url + '/redirect') }, 200);
        await assertStatus({ url: unique(host.url + '/loop') }, 502);
    });

    it('should reject invalid parameters', async function() {
        const url = host.url + '/image.png';
        await assertStatus({}, 400);
        await assertStatus({ url: 'nonsense' }, 400);
        await assertStatus({ url: 'file:///etc/passwd' }, 400);
        await assertStatus({ url, w: -5 }, 400);
        await assertStatus({ url, h: 0 }, 400);
        await assertStatus({ url, w: config.MaxDimension + 1 }, 400);
    });

    it('should report image host failures and keep running', async function() {
        config.DownloadTimeoutSeconds = 0.3;
        await assertStatus({ url: 'http://127.0.0.1:1/image.png' }, 502);
        await assertStatus({ url: unique(host.url + '/missing') }, 502);
        await assertStatus({ url: unique(host.url + '/text') }, 415);
        await assertStatus({ url: unique(host.url + '/slow') }, 504);
        config.DownloadTimeoutSeconds = originalConfig.DownloadTimeoutSeconds;
        config.MaxDownloadBytes = 1000;
        await assertStatus({ url: unique(host.url + '/large') }, 413);
        config.MaxDownloadBytes = originalConfig.MaxDownloadBytes;
        await assertStatus({ url: unique(host.url + '/image.png') }, 200);
    });

    it('should refuse private hosts by default', async function() {
        config.AllowPrivateHosts = false;
        const port = new URL(host.url).port;
        for (const name of ['127.0.0.1', '2130706433', '[::1]', '[::ffff:127.0.0.1]', 'localhost']) {
            await assertStatus({ url: unique('http://' + name + ':' + port + '/image.png') }, 400);
        }
    });

    it('should serve the landing page as html', async function() {
        const response = await fetch(service + '/');
        assert.strictEqual(response.status, 200);
        assert.match(response.headers.get('content-type'), /^text\/html/);
        assert.match(await response.text(), /Image Resizer/);
    });

});
