const dns = require('dns');
const net = require('net');

const blockedV4 = new net.BlockList();
for (const [address, prefix] of [
    ['0.0.0.0', 8],       // "this" network
    ['10.0.0.0', 8],      // private
    ['100.64.0.0', 10],   // carrier-grade NAT
    ['127.0.0.0', 8],     // loopback
    ['169.254.0.0', 16],  // link-local, including cloud metadata
    ['172.16.0.0', 12],   // private
    ['192.0.0.0', 24],    // protocol assignments
    ['192.0.2.0', 24],    // documentation
    ['192.88.99.0', 24],  // 6to4 relay
    ['192.168.0.0', 16],  // private
    ['198.18.0.0', 15],   // benchmarking
    ['198.51.100.0', 24], // documentation
    ['203.0.113.0', 24],  // documentation
    ['224.0.0.0', 3]      // multicast, reserved and broadcast
]) {
    blockedV4.addSubnet(address, prefix, 'ipv4');
}

// Only global unicast is allowed for IPv6, minus ranges that can embed an IPv4 address
const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

const blockedV6 = new net.BlockList();
blockedV6.addSubnet('2001::', 23, 'ipv6');     // protocol assignments, including Teredo
blockedV6.addSubnet('2001:db8::', 32, 'ipv6'); // documentation
blockedV6.addSubnet('2002::', 16, 'ipv6');     // 6to4

function isPublicAddress(address) {
    switch (net.isIP(address)) {
        case 4: return !blockedV4.check(address, 'ipv4');
        case 6: return globalV6.check(address, 'ipv6') && !blockedV6.check(address, 'ipv6');
        default: return false;
    }
}

// Drop-in for dns.lookup that refuses non-public addresses. Checking here, rather than
// before the request, means the address checked is the address connected to.
function publicLookup(hostname, options, callback) {
    dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) {
            return callback(err);
        }

        if (!addresses.length || !addresses.every(a => isPublicAddress(a.address))) {
            return callback(Object.assign(new Error('Address is not public'), { code: 'EBLOCKED' }));
        }

        if (options.all) {
            return callback(null, addresses);
        }

        callback(null, addresses[0].address, addresses[0].family);
    });
}

module.exports = {
    isPublicAddress, publicLookup
};
