const paramHelper = require('./param-helper');
const sharp = require('sharp');
const config = require('../config');
const HttpError = require('./http-error');
const { writeFileAtomic } = require('./file-helper');

// 'outside' keeps the proportions, so a long, thin image can become far larger than requested
async function checkOutputSize(filePath, params) {
    if (params.fit !== 'outside') {
        return;
    }

    const { width, height } = (await sharp(filePath).metadata()).autoOrient;
    const scale = Math.max(params.width / width, params.height / height);

    if (Math.round(Math.max(width, height) * scale) > config.MaxDimension) {
        throw new HttpError(400, 'The resized image would be larger than ' + config.MaxDimension + ' pixels');
    }
}

async function resize(filePath, params) {

    await checkOutputSize(filePath, params);

    const resizedImageName = paramHelper.getResizedFileName(params);

    const image = sharp(filePath)
        .autoOrient() // Apply the EXIF orientation, which is not kept in the output
        .resize(params.width, params.height, {
            fit: params.fit,
            background: config.ImageBackground
        })
        .timeout({ seconds: config.ResizeTimeoutSeconds });

    // JPEG has no transparency, and would show transparent areas as black
    if (params.format === 'jpg' || params.format === 'jpeg') {
        image.flatten({ background: config.ImageBackground });
    }

    let buffer;
    try {
        buffer = await image.toFormat(params.format).toBuffer();
    }
    catch (e) {
        if (e.message.includes('timeout')) {
            throw new HttpError(504, 'The image took too long to resize');
        }
        throw e;
    }

    await writeFileAtomic('./tmp/' + resizedImageName, buffer);

    return resizedImageName;
}


module.exports = {
    resize
};
