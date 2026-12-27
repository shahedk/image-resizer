const downloader = require('./downloader');
const paramHelper = require('./param-helper');
const resizer = require('./resizer');
const HttpError = require('./http-error');
const fs = require('fs');
const util = require('util');
const readFile = util.promisify(fs.readFile);
const fileExists = util.promisify(fs.exists);

// Handle request
async function resizeImage(req, res) {

    try {
        const params = paramHelper.getParams(req);
        const fileName = paramHelper.getFileName(params);
        const resizedFileName = paramHelper.getResizedFileName(params);

        const originalFilePath = './tmp/' + fileName;
        const resizedFilePath = './tmp/' + resizedFileName;


        // Resize file if not available in cache
        if (!await fileExists(resizedFilePath)) {

            // Download file if not available in cache
            if (!await fileExists(originalFilePath)) {
                await downloader.download(params.url, fileName);
            }

            await resizer.resize(originalFilePath, params);
        }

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
