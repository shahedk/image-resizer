const downloader = require('./downloader');
const paramHelper = require('./param-helper');
const resizer = require('./resizer');
const HttpError = require('./http-error');
const config = require('../config');
const { createLimiter } = require('./limiter');
const fs = require('fs');
const util = require('util');
const readFile = util.promisify(fs.readFile);
const fileExists = util.promisify(fs.exists);

const limitDownloads = createLimiter(() => config.MaxConcurrentDownloads);
const limitResizes = createLimiter(() => config.MaxConcurrentResizes);

// Work in progress by file name, so simultaneous requests share one download or resize
const jobs = new Map();

function runOnce(fileName, job) {
    if (!jobs.has(fileName)) {
        jobs.set(fileName, job().finally(() => jobs.delete(fileName)));
    }

    return jobs.get(fileName);
}

async function createOriginal(params, fileName, filePath) {
    // Download file if not available in cache
    if (!await fileExists(filePath)) {
        await limitDownloads(() => downloader.download(params.url, fileName));
    }
}

async function createResized(params, resizedFilePath) {
    // Resize file if not available in cache
    if (await fileExists(resizedFilePath)) {
        return;
    }

    const fileName = paramHelper.getFileName(params);
    const originalFilePath = './tmp/' + fileName;

    await runOnce(fileName, () => createOriginal(params, fileName, originalFilePath));

    try {
        await limitResizes(() => resizer.resize(originalFilePath, params));
    }
    catch (e) {
        // Refused or timed out, so the download is fine
        if (e instanceof HttpError) {
            throw e;
        }

        // The download may be corrupt, so let the next request fetch it again
        await fs.promises.rm(originalFilePath, { force: true });
        throw e;
    }
}

async function getResized(params, fileName, filePath) {
    await runOnce(fileName, () => createResized(params, filePath));

    try {
        return await readFile(filePath);
    }
    catch (e) {
        if (e.code !== 'ENOENT') {
            throw e;
        }
    }

    // A cache cleanup removed the file just before it was read, so create it again
    await runOnce(fileName, () => createResized(params, filePath));
    return readFile(filePath);
}

// Handle request
async function resizeImage(req, res) {

    try {
        const params = paramHelper.getParams(req);
        const resizedFileName = paramHelper.getResizedFileName(params);
        const resizedFilePath = './tmp/' + resizedFileName;

        const file = await getResized(params, resizedFileName, resizedFilePath);
        res.setHeader('Content-Type', 'image/' + (params.format === 'jpg' ? 'jpeg' : params.format));
        res.end(file);
    }
    catch (e) {
        if (e instanceof HttpError) {
            if (e.statusCode === 503) {
                res.setHeader('Retry-After', '5');
            }
            res.send(e.statusCode, { message: e.message });
        }
        else {
            console.error('Failed to resize image', e);
            res.send(500, { message: 'The image could not be resized' });
        }
    }

}

async function landingPage(req, res) {
    const file = await readFile('./src/wwwroot/index.html');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(file);
}


module.exports = {
    resizeImage,
    landingPage
};
