const paramHelper = require('./param-helper');
const sharp = require('sharp');
const config = require('../config');
const { writeFileAtomic } = require('./file-helper');

async function resize(filePath, params) {

    const resizedImageName = paramHelper.getResizedFileName(params);

    const image = sharp(filePath)
        .autoOrient() // Apply the EXIF orientation, which is not kept in the output
        .resize(params.width, params.height, {
            fit: params.fit,
            background: config.ImageBackground
        });

    // JPEG has no transparency, and would show transparent areas as black
    if (params.format === 'jpg' || params.format === 'jpeg') {
        image.flatten({ background: config.ImageBackground });
    }

    const buffer = await image.toFormat(params.format).toBuffer();

    await writeFileAtomic('./tmp/' + resizedImageName, buffer);

    return resizedImageName;
}


module.exports = {
    resize
};
