const md5 = require('md5');
const config = require('../config');
const HttpError = require('./http-error');

const FitModes = ['cover', 'contain', 'fill', 'inside', 'outside'];

function getFileName(params){
    var urlHash = md5(params.url);

    return urlHash;
}

function getResizedFileName(params){
    var urlHash = md5(params.url);
    var fileName = urlHash + '_' + params.height + '_' + params.width + '_' + params.fit + "." + params.format;

    return fileName;
}

function getParams(req){

    /*
     * Get values from URL Params
     */
    let url = req.query.url;
    let width = req.query.w ? req.query.w : req.query.width;
    let height = req.query.h ? req.query.h : req.query.height;
    let format = req.query.f ? req.query.f : req.query.format;
    let fit = String(req.query.fit ? req.query.fit : config.DefaultImageFitPolicy).toLowerCase();

    if( !FitModes.includes(fit) ){
        // Fall back to default
        fit = config.DefaultImageFitPolicy.toLocaleString();
    }

    width = parseInt(width);
    height = parseInt(height);

    if(format === undefined){
        format = "png";
    }
    else{
        format = String(format).toLowerCase();

        // check if its one of the supported format
        if( format === "png" ||
            format === "jpeg" ||
            format === "jpg" ||
            format === "webp" ||
            format === "tiff"
        )
        {
            // OK, its one of the supported format
        }
        else {
            format = config.DefaultOutputImageFormat;
        }
    }

    /*
     * Set default settings as needed
     */
    if(isNaN(width)){
        width = config.DefaultWidth;
    }

    if(isNaN(height)){
        height = config.DefaultHeight;
    }

    if(typeof url !== 'string' || url === ''){
        throw new HttpError(400, 'The url parameter is required');
    }

    for(const size of [width, height]){
        if(size < 1 || size > config.MaxDimension){
            throw new HttpError(400, 'Width and height must be between 1 and ' + config.MaxDimension);
        }
    }

    return {
        height : height,
        width: width,
        url : url,
        format : format,
        fit : fit
    }
}


module.exports = {
    getFileName, getParams , getResizedFileName
}
