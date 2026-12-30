const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("./app");

let server;
let baseUrl;

test.before(async () => {
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
    if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("health endpoint responds without starting MongoDB", async () => {
    const response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { message: "Server is healthy" });
});

test("monitor routes require a valid bearer token", async () => {
    const response = await fetch(`${baseUrl}/api/monitors`);
    assert.equal(response.status, 401);
    assert.match((await response.json()).message, /token/i);
});

test("unknown routes return a JSON 404", async () => {
    const response = await fetch(`${baseUrl}/unknown-route`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { message: "Route not found" });
});

test("malformed JSON returns a clear client error", async () => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{"
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { message: "Request body must be valid JSON" });
});
