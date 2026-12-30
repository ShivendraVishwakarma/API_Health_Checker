const dns = require("node:dns").promises;
const http = require("node:http");
const https = require("node:https");
const net = require("node:net");

const ipv4BlockedRanges = [
    ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10],
    ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
    ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24],
    ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
    ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]
];

const ipv4ToBigInt = (address) => address.split(".").reduce(
    (value, part) => (value << 8n) | BigInt(Number(part)), 0n
);

const inIpv4Range = (address, network, prefix) => {
    const shift = BigInt(32 - prefix);
    return (ipv4ToBigInt(address) >> shift) === (ipv4ToBigInt(network) >> shift);
};

const parseIpv6 = (address) => {
    let normalized = address.toLowerCase();
    if (normalized.includes(".")) {
        const lastColon = normalized.lastIndexOf(":");
        const ipv4 = normalized.slice(lastColon + 1).split(".").map(Number);
        if (ipv4.length !== 4 || ipv4.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
            return null;
        }
        const high = ((ipv4[0] << 8) | ipv4[1]).toString(16);
        const low = ((ipv4[2] << 8) | ipv4[3]).toString(16);
        normalized = `${normalized.slice(0, lastColon)}:${high}:${low}`;
    }

    const halves = normalized.split("::");
    if (halves.length > 2) return null;
    const left = halves[0] ? halves[0].split(":") : [];
    const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
    const missing = 8 - left.length - right.length;
    if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;

    const groups = [...left, ...Array(missing).fill("0"), ...right];
    if (groups.length !== 8 || groups.some((part) => !/^[0-9a-f]{1,4}$/.test(part))) return null;
    return groups.map((part) => Number.parseInt(part, 16));
};

const isPublicIp = (address) => {
    const family = net.isIP(address);
    if (family === 4) {
        return !ipv4BlockedRanges.some(([network, prefix]) => inIpv4Range(address, network, prefix));
    }
    if (family !== 6) return false;

    const groups = parseIpv6(address);
    if (!groups) return false;
    const allZero = groups.every((group) => group === 0);
    const loopback = groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1;
    const ipv4Mapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
    const first = groups[0];
    const second = groups[1];
    const special2001 = first === 0x2001 && (second <= 0x01ff || second === 0x0db8);

    return !allZero && !loopback && !ipv4Mapped &&
        (first & 0xfe00) !== 0xfc00 &&
        (first & 0xffc0) !== 0xfe80 &&
        (first & 0xff00) !== 0xff00 &&
        !special2001 && !(first === 0x0100 && second === 0);
};

const parseMonitorUrl = (value) => {
    if (typeof value !== "string" || value.length > 2048) {
        const error = new Error("Enter a valid HTTP or HTTPS URL no longer than 2048 characters.");
        error.code = "URL_INVALID";
        throw error;
    }

    let url;
    try {
        url = new URL(value);
    } catch {
        const error = new Error("Enter a valid HTTP or HTTPS URL.");
        error.code = "URL_INVALID";
        throw error;
    }

    if (! ["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        const error = new Error("Use an HTTP or HTTPS URL without embedded login credentials.");
        error.code = "URL_INVALID";
        throw error;
    }
    if (!url.hostname || url.hostname.endsWith(".localhost") || url.hostname === "localhost") {
        const error = new Error("Local and private network addresses cannot be monitored.");
        error.code = "URL_BLOCKED";
        throw error;
    }

    return url;
};

const resolvePublicAddresses = async (hostname) => {
    const cleanHostname = hostname.replace(/^\[|\]$/g, "");
    const family = net.isIP(cleanHostname);
    let addresses;
    if (family) {
        addresses = [{ address: cleanHostname, family }];
    } else {
        let timer;
        try {
            addresses = await Promise.race([
                dns.lookup(cleanHostname, { all: true, verbatim: true }),
                new Promise((resolve, reject) => {
                    timer = setTimeout(() => reject(new Error("DNS lookup timed out.")), 5000);
                })
            ]);
        } finally {
            clearTimeout(timer);
        }
    }

    if (!addresses.length || addresses.some(({ address }) => !isPublicIp(address))) {
        const error = new Error("This URL resolves to a local or private network address and cannot be monitored.");
        error.code = "URL_BLOCKED";
        throw error;
    }
    return addresses;
};

const requestOnce = (url, address, timeoutMs) => new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    const pinnedLookup = (_host, options, callback) => {
        if (typeof options === "function") {
            callback = options;
            options = {};
        }
        if (options?.all) return callback(null, [address]);
        return callback(null, address.address, address.family);
    };
    const request = transport.request({
        protocol: url.protocol,
        hostname,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: { "User-Agent": "API_Health_Checker/1.0", Accept: "*/*" },
        lookup: pinnedLookup,
        servername: net.isIP(hostname) ? undefined : hostname
    }, (response) => {
        response.resume();
        response.on("end", () => {
            clearTimeout(deadlineTimer);
            resolve({ statusCode: response.statusCode || 0, location: response.headers.location });
        });
    });

    const deadlineTimer = setTimeout(() => request.destroy(new Error("Request timed out.")), timeoutMs);
    request.on("error", (error) => {
        clearTimeout(deadlineTimer);
        reject(error);
    });
    request.end();
});

const checkPublicUrl = async (input, { timeoutMs = 10000, maxRedirects = 5 } = {}) => {
    const startedAt = Date.now();
    let url = parseMonitorUrl(input);

    for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
        const addresses = await resolvePublicAddresses(url.hostname);
        const result = await requestOnce(url, addresses[0], timeoutMs);
        if (result.statusCode >= 300 && result.statusCode < 400 && result.location) {
            if (redirectCount === maxRedirects) throw new Error("The endpoint redirected too many times.");
            url = parseMonitorUrl(new URL(result.location, url).toString());
            continue;
        }

        return {
            status: result.statusCode >= 200 && result.statusCode < 400 ? "up" : "down",
            statusCode: result.statusCode,
            responseTimeMs: Date.now() - startedAt,
            error: result.statusCode >= 400 ? `Endpoint returned HTTP ${result.statusCode}.` : ""
        };
    }

    throw new Error("The endpoint could not be checked.");
};

module.exports = { checkPublicUrl, isPublicIp, parseMonitorUrl, resolvePublicAddresses };
