const test = require("node:test");
const assert = require("node:assert/strict");
const { isPublicIp, parseMonitorUrl, resolvePublicAddresses } = require("./urlSafety");

test("accepts normal HTTP and HTTPS URLs", () => {
    assert.equal(parseMonitorUrl("https://status.example.com/health").protocol, "https:");
    assert.equal(parseMonitorUrl("http://203.0.113.10/health").protocol, "http:");
});

test("rejects unsupported schemes and embedded credentials", () => {
    assert.throws(() => parseMonitorUrl("file:///etc/passwd"), /HTTP or HTTPS/);
    assert.throws(() => parseMonitorUrl("https://user:pass@example.com/health"), /credentials/);
});

test("rejects localhost addresses", () => {
    assert.throws(() => parseMonitorUrl("http://localhost/health"), (error) => error.code === "URL_BLOCKED");
    assert.throws(() => parseMonitorUrl("https://service.localhost/health"), /Local and private/);
});

test("rejects private IP literals before making a request", async () => {
    await assert.rejects(resolvePublicAddresses("127.0.0.1"), (error) => error.code === "URL_BLOCKED");
    await assert.rejects(resolvePublicAddresses("192.168.1.2"), (error) => error.code === "URL_BLOCKED");
});

test("classifies private, loopback, and link-local addresses as blocked", () => {
    for (const address of ["10.1.2.3", "172.20.1.1", "192.168.1.4", "127.0.0.1", "169.254.1.2", "::1", "fd00::1", "fe80::1"]) {
        assert.equal(isPublicIp(address), false, `${address} should be blocked`);
    }
});

test("classifies public addresses as allowed", () => {
    for (const address of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) {
        assert.equal(isPublicIp(address), true, `${address} should be allowed`);
    }
});
