const fs = require("fs");
const config = require('../config');

const folderPath = './tmp/';

// Size of the cache folder, as of the last cleanup plus what was written since
let cacheBytes = 0;
let cleanup = null;


async function getCachedFiles(){

    const files = [];

    for (const name of await fs.promises.readdir(folderPath)) {

        if (name === ".gitkeep"){
            continue;
        }

        try {
            const stat = await fs.promises.stat(folderPath + name);

            if (stat.isFile()) {
                files.push({ name, size: stat.size, modified: stat.mtimeMs });
            }
        }
        catch (e) {
            // Requests rename and delete files while this runs, so skip any that are gone
            if (e.code !== 'ENOENT') {
                throw e;
            }
        }
    }

    return files;
}


async function cleanCache(){

    cacheBytes = 0;

    const files = await getCachedFiles();
    files.sort((a, b) => a.modified - b.modified);

    let total = files.reduce((sum, file) => sum + file.size, 0);
    const oldestAllowed = Date.now() - config.CacheDuration * 60 * 60 * 1000;

    // Go a little below the limit, so that the next write does not need another cleanup
    const target = total > config.MaxCacheBytes ? config.MaxCacheBytes * 0.9 : Infinity;
    let counter = 0;

    // Oldest first
    for (const file of files) {
        if (file.modified >= oldestAllowed && total <= target) {
            break;
        }

        await fs.promises.rm(folderPath + file.name, { force: true });
        total -= file.size;
        counter++;
    }

    // Writes during the cleanup were added in the meantime
    cacheBytes += total;

    return counter;
}


// Deletes expired files, then the oldest ones while the cache is over its size limit
function runCacheCleanupTask(){
    if (!cleanup) {
        cleanup = cleanCache().finally(() => { cleanup = null; });
    }

    return cleanup;
}


// Call after adding a file, so the cache cannot outgrow its limit between scheduled cleanups
function addToCacheSize(bytes){
    cacheBytes += bytes;

    if (cacheBytes > config.MaxCacheBytes && !cleanup) {
        runCacheCleanupTask().catch(e => console.error('Cache cleanup failed', e));
    }
}


module.exports = {
    runCacheCleanupTask, addToCacheSize
}
