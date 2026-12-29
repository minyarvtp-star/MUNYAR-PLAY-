const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const net = require("node:net");

async function freePort() {
  return await new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const port = s.address().port;
      s.close(() => resolve(port));
    });
  });
}
test("health endpoint and web shell are served", async t => {
  const port = await freePort();
  const child = spawn(process.execPath, ["server.js"], {
    cwd: process.cwd(), env: { ...process.env, PORT: String(port) }, stdio: ["ignore","pipe","pipe"]
  });
  let stderr = "";
  child.stderr.on("data", chunk => stderr += chunk);
  t.after(() => child.kill("SIGTERM"));
  let response;
  for (let attempt=0; attempt<40; attempt++) {
    try { response = await fetch("http://127.0.0.1:"+port+"/api/health"); break; }
    catch { await new Promise(r => setTimeout(r,100)); }
  }
  assert.ok(response, "server did not become ready: "+stderr);
  assert.equal(response.status,200);
  const health = await response.json();
  assert.equal(health.ok,true);
  assert.equal(health.service,"FAMILY");
  const page = await fetch("http://127.0.0.1:"+port+"/");
  assert.equal(page.status,200);
  assert.match(await page.text(),/FAMILY/);
});
