const paramHelper = require('./param-helper');
const sharp = require('sharp');
const config = require('../config');
const { writeFileAtomic } = require('./file-helper');

async function resize(filePath, params) {

    const resizedImageName = paramHelper.getResizedFileName(params);

    const buffer = await sharp(filePath)
        .resize(params.width, params.height, {
            fit: params.fit,
            background: config.ImageBackground
        })
        .toFormat(params.format)
        .toBuffer();

    await writeFileAtomic('./tmp/' + resizedImageName, buffer);

    return resizedImageName;
}


module.exports = {
    resize
};
