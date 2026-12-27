const fs = require('fs');
const { randomUUID } = require('crypto');

// Write to a temporary name first, so other requests never see a partial file
async function writeFileAtomic(filePath, buffer) {
    const partialPath = filePath + '.' + randomUUID() + '.partial';

    try {
        await fs.promises.writeFile(partialPath, buffer);
        await fs.promises.rename(partialPath, filePath);
    } catch (e) {
        await fs.promises.rm(partialPath, { force: true });
        throw e;
    }
}

module.exports = {
    writeFileAtomic
};
