const downloader = require('./downloader');
const paramHelper = require('./param-helper');
const resizer = require('./resizer');
const HttpError = require('./http-error');
const fs = require('fs');
const util = require('util');
const readFile = util.promisify(fs.readFile);
const fileExists = util.promisify(fs.exists);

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
        await downloader.download(params.url, fileName);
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
        await resizer.resize(originalFilePath, params);
    }
    catch (e) {
        // The download may be corrupt, so let the next request fetch it again
        await fs.promises.rm(originalFilePath, { force: true });
        throw e;
    }
}

// Handle request
async function resizeImage(req, res) {

    try {
        const params = paramHelper.getParams(req);
        const resizedFileName = paramHelper.getResizedFileName(params);
        const resizedFilePath = './tmp/' + resizedFileName;

        await runOnce(resizedFileName, () => createResized(params, resizedFilePath));

        const file = await readFile(resizedFilePath);
        res.setHeader('Content-Type', 'image/' + (params.format === 'jpg' ? 'jpeg' : params.format));
        res.end(file);
    }
    catch (e) {
        if (e instanceof HttpError) {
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
