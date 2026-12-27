const assert = require('assert');
const { isPublicAddress } = require('../src/public-address');

describe('Public address check', function() {

    it('should allow public addresses', function() {
        for (const address of ['1.1.1.1', '93.184.216.34', '172.32.0.1', '2606:4700:4700::1111']) {
            assert(isPublicAddress(address), address);
        }
    });

    it('should block internal and special addresses', function() {
        for (const address of [
            '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.31.0.1',
            '192.168.1.1', '224.0.0.1', '255.255.255.255', '::', '::1', '::ffff:10.0.0.1',
            '64:ff9b::a00:1', 'fc00::1', 'fe80::1', '2002:a00:1::', 'not-an-ip'
        ]) {
            assert(!isPublicAddress(address), address);
        }
    });

});
