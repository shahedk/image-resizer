const config = require('../config');
const HttpError = require('./http-error');

// Runs at most getMax() jobs at a time. Others wait in line, and are refused when the line is full.
function createLimiter(getMax) {
    const waiting = [];
    let running = 0;

    return async function limit(job) {
        if (running >= getMax()) {
            if (waiting.length >= config.MaxQueuedJobs) {
                throw new HttpError(503, 'The service is busy, try again later');
            }

            // The job that finishes hands its place over, so running stays the same
            await new Promise(resolve => waiting.push(resolve));
        }
        else {
            running++;
        }

        try {
            return await job();
        }
        finally {
            if (waiting.length) {
                waiting.shift()();
            }
            else {
                running--;
            }
        }
    };
}

module.exports = {
    createLimiter
};
