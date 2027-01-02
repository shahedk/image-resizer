const http = require('http');
const sharp = require('sharp');
const config = require('../config');

function listen(server) {
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
        resolve('http://127.0.0.1:' + server.address().port);
    }));
}

// Local image host, so the tests need no network access
async function startImageHost() {
    const image = await sharp({
        create: { width: 300, height: 200, channels: 3, background: 'red' }
    }).png().toBuffer();

    const thin = await sharp({
        create: { width: 2000, height: 10, channels: 3, background: 'red' }
    }).png().toBuffer();

    let corruptSent = false;

    const server = http.createServer((req, res) => {
        const path = req.url.split('?')[0];

        if (path === '/image.png') {
            res.end(image);
        } else if (path === '/thin.png') {
            res.end(thin);
        } else if (path === '/corrupt-once') {
            // Cut short the first time, but with a readable header
            res.end(corruptSent ? image : image.subarray(0, image.length / 2));
            corruptSent = true;
        } else if (path === '/redirect') {
            res.writeHead(302, { Location: '/image.png' });
            res.end();
        } else if (path === '/loop') {
            res.writeHead(302, { Location: '/loop' });
            res.end();
        } else if (path === '/text') {
            res.end('not an image');
        } else if (path === '/large') {
            res.end(Buffer.alloc(config.MaxDownloadBytes + 1));
        } else if (path === '/slow') {
            res.write('x'); // Never finishes
        } else {
            res.writeHead(404);
            res.end();
        }
    });

    return { server, url: await listen(server) };
}

// Every url is unique, so the cache in ./tmp cannot affect results
let counter = 0;
function unique(url) {
    return url + '?' + process.pid + '-' + Date.now() + '-' + counter++;
}

module.exports = {
    listen, startImageHost, unique
};
