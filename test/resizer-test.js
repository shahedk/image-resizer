const assert = require('assert');
const fs = require('fs');
const sharp = require('sharp');
const config = require('../config');
const paramHelper = require('../src/param-helper');
const resizer = require('../src/resizer');

describe('Resizer', function() {

    const files = [];

    afterEach(function() {
        for (const file of files.splice(0)) {
            fs.rmSync(file, { force: true });
        }
    });

    async function resize(input, query) {
        const url = 'resizer-test-' + process.pid;
        const params = paramHelper.getParams({ query: { url, ...query } });
        const inputPath = './tmp/' + url;
        const outputPath = './tmp/' + paramHelper.getResizedFileName(params);
        files.push(inputPath, outputPath);

        fs.writeFileSync(inputPath, input);
        await resizer.resize(inputPath, params);

        const { data, info } = await sharp(fs.readFileSync(outputPath))
            .removeAlpha().raw().toBuffer({ resolveWithObject: true });

        return {
            width: info.width,
            height: info.height,
            pixel(x, y) {
                const start = (y * info.width + x) * info.channels;
                return [...data.subarray(start, start + 3)];
            }
        };
    }

    function assertColour(actual, expected) {
        // Allow for lossy compression
        assert(actual.every((value, i) => Math.abs(value - expected[i]) <= 12), actual + ' is not close to ' + expected);
    }

    // 40x60, with a different colour in each corner
    const corners = [[0, 0, 'red'], [20, 0, 'lime'], [0, 30, 'blue'], [20, 30, 'white']];
    function upright() {
        return sharp({ create: { width: 40, height: 60, channels: 3, background: 'black' } })
            .composite(corners.map(([left, top, background]) => ({
                left, top, input: { create: { width: 20, height: 30, channels: 3, background } }
            })))
            .png().toBuffer();
    }

    it('should turn photos upright for every EXIF orientation', async function() {
        const image = await upright();

        // How a camera would store the upright image for each orientation: [mirror, then rotate]
        const stored = {
            1: [false, 0], 2: [true, 0], 3: [false, 180], 4: [true, 180],
            5: [true, 270], 6: [false, 270], 7: [true, 90], 8: [false, 90]
        };

        for (const [orientation, [mirror, angle]] of Object.entries(stored)) {
            const mirrored = await sharp(image).flop(mirror).png().toBuffer();
            const rotated = await sharp(mirrored).rotate(angle).png().toBuffer();
            const photo = await sharp(rotated).withMetadata({ orientation: Number(orientation) })
                .jpeg({ quality: 100, chromaSubsampling: '4:4:4' }).toBuffer();

            const result = await resize(photo, { w: 40, h: 60, f: 'png' });

            assertColour(result.pixel(10, 15), [255, 0, 0]);
            assertColour(result.pixel(30, 15), [0, 255, 0]);
            assertColour(result.pixel(10, 45), [0, 0, 255]);
            assertColour(result.pixel(30, 45), [255, 255, 255]);
        }
    });

    it('should apply each fit mode', async function() {
        const image = await upright();
        const { r, g, b } = config.ImageBackground;

        for (const [fit, width, height] of [
            ['contain', 90, 60], ['cover', 90, 60], ['fill', 90, 60], ['inside', 40, 60], ['outside', 90, 135]
        ]) {
            const result = await resize(image, { w: 90, h: 60, f: 'png', fit });
            assert.deepStrictEqual([result.width, result.height], [width, height], fit);

            if (fit === 'contain') {
                assertColour(result.pixel(2, 2), [r, g, b]);
            }
            if (fit === 'fill') {
                assertColour(result.pixel(2, 2), [255, 0, 0]);
                assertColour(result.pixel(87, 57), [255, 255, 255]);
            }
        }
    });

    it('should use the background colour for transparent areas in jpg', async function() {
        const image = await sharp({
            create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
        }).png().toBuffer();
        const { r, g, b } = config.ImageBackground;

        for (const f of ['jpg', 'jpeg']) {
            assertColour((await resize(image, { w: 20, h: 20, f })).pixel(10, 10), [r, g, b]);
        }
    });

});
