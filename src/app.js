const restify = require('restify');
const httpHandler = require('./http-handler');
const cacheHelper = require('./cache-helper');


// Initialize server
const server = restify.createServer();


// Enable plugins
server.use(restify.plugins.queryParser());


// Register handlers
server.get('/resize/', httpHandler.resizeImage);
server.get('/resize', httpHandler.resizeImage);
server.get('/', httpHandler.landingPage);


function start() {
  server.listen(process.env.PORT || 80, function() {
    console.log('%s listening at %s', server.name, server.url);
  });

  // Run Cache cleanup task in the background (on startup, then every 10 minutes)
  async function cleanCache(){
    try {
      await cacheHelper.runCacheCleanupTask();
    }
    catch (e) {
      console.error('Cache cleanup failed', e);
    }
  }

  cleanCache();
  setInterval(cleanCache, 1000 * 60 * 10);
}


// Tests load the server without starting it
if (require.main === module) {
  start();
}


module.exports = server;
