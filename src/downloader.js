const http = require('http');
const https = require('https');
const net = require('net');
const sharp = require('sharp');
const config = require('../config');
const HttpError = require('./http-error');
const { writeFileAtomic } = require('./file-helper');
const { isPublicAddress, publicLookup } = require('./public-address');

const MaxRedirects = 5;
const RedirectCodes = [301, 302, 303, 307, 308];
const SupportedInputs = ['jpeg', 'png', 'webp', 'gif', 'tiff', 'heif'];

function parseUrl(value, base) {
    let url;

    try {
        url = new URL(value, base);
    } catch {
        throw new HttpError(400, 'A valid image url is required');
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new HttpError(400, 'Only http and https image urls are supported');
    }

    // Literal IPs never reach the lookup function, so check them here
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (!config.AllowPrivateHosts && net.isIP(host) && !isPublicAddress(host)) {
        throw new HttpError(400, 'The image url must point to a public host');
    }

    return url;
}

function request(url, signal) {
    return new Promise((resolve, reject) => {
        const options = { signal, headers: { 'User-Agent': 'image-resizer' } };
        if (!config.AllowPrivateHosts) {
            options.lookup = publicLookup;
        }

        (url.protocol === 'https:' ? https : http).get(url, options, resolve).on('error', reject);
    });
}

async function fetchImage(value, signal) {
    let url = parseUrl(value);

    for (let redirects = 0; redirects <= MaxRedirects; redirects++) {
        const response = await request(url, signal);

        if (RedirectCodes.includes(response.statusCode) && response.headers.location) {
            response.destroy();
            url = parseUrl(response.headers.location, url);
            continue;
        }

        if (response.statusCode !== 200) {
            response.destroy();
            throw new HttpError(502, 'The image host responded with status ' + response.statusCode);
        }

        const chunks = [];
        let size = 0;

        // Leaving this loop early also destroys the response
        for await (const chunk of response) {
            size += chunk.length;
            if (size > config.MaxDownloadBytes) {
                throw new HttpError(413, 'The image is too large');
            }
            chunks.push(chunk);
        }

        return Buffer.concat(chunks);
    }

    throw new HttpError(502, 'The image url redirected too many times');
}

async function checkIsImage(buffer) {
    let format;

    try {
        format = (await sharp(buffer).metadata()).format;
    } catch {
        // Not readable as an image, reported below
    }

    if (!SupportedInputs.includes(format)) {
        throw new HttpError(415, 'The url did not return a supported image');
    }
}

async function download(url, fileName) {
    const signal = AbortSignal.timeout(config.DownloadTimeoutSeconds * 1000);
    let buffer;

    try {
        buffer = await fetchImage(url, signal);
    } catch (e) {
        if (e instanceof HttpError) {
            throw e;
        }
        if (signal.aborted) {
            throw new HttpError(504, 'The image host took too long to respond');
        }
        if (e.code === 'EBLOCKED') {
            throw new HttpError(400, 'The image url must point to a public host');
        }
        throw new HttpError(502, 'The image could not be downloaded');
    }

    await checkIsImage(buffer);
    await writeFileAtomic('./tmp/' + fileName, buffer);

    return fileName;
}


module.exports = {
     download
};
