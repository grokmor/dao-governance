import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const children = new Set();
let stopped = false;
const env = { ...process.env, CHOKIDAR_USEPOLLING: "1" };

function stop(code = 0) {
  if (stopped) return;
  stopped = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

function run(command, args, background = false) {
  if (stopped) throw new Error("Startup stopped");
  const child = spawn(command, args, {
    cwd: root, env, stdio: background ? ["ignore", "ignore", "inherit"] : "inherit",
    shell: process.platform === "win32" && command === "npm",
  });
  children.add(child);
  const done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", code => {
      children.delete(child);
      code === 0 ? resolve() : reject(new Error(`${command}: exit code ${code}`));
    });
  });
  if (background) done.then(() => {
    if (!stopped) { console.error(`${command} stopped`); stop(1); }
  }, error => { if (!stopped) { console.error(error.message); stop(1); } });
  return done;
}

async function freePort(preferred) {
  const probe = port => new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const selected = server.address().port;
      server.close(() => resolve(selected));
    });
  });
  try { return await probe(preferred); }
  catch (error) { if (error.code !== "EADDRINUSE") throw error; return probe(0); }
}

async function waitReady(url, rpc = false) {
  for (let i = 0; i < 80 && !stopped; i++) {
    try {
      const options = rpc ? {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
      } : {};
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(1000) });
      if (response.ok && (!rpc || (await response.json()).result === "0x7a69")) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Failed to start ${url}`);
}

try {
  const node = process.execPath;
  if (["hardhat", "ethers", "solc", "@openzeppelin/contracts"].some(name => !existsSync(new URL(`../node_modules/${name}/package.json`, import.meta.url)))) {
    console.log("Installing dependencies…");
    await run("npm", ["ci", "--cache", ".local/npm-cache", "--no-audit", "--no-fund"]);
  }
  await run(node, ["node_modules/hardhat/dist/src/cli.js", "compile"]);
  const rpcPort = await freePort(Number(process.env.DAO_RPC_PORT || 8545));
  const webPort = await freePort(Number(process.env.DAO_WEB_PORT || 3000));
  if (process.env.DAO_RPC_PORT && rpcPort !== Number(process.env.DAO_RPC_PORT)) throw new Error("The configured RPC port is already in use");
  if (process.env.DAO_WEB_PORT && webPort !== Number(process.env.DAO_WEB_PORT)) throw new Error("The configured web port is already in use");
  env.DAO_RPC_URL = `http://127.0.0.1:${rpcPort}`;
  env.DAO_WEB_PORT = String(webPort);
  run(node, ["node_modules/hardhat/dist/src/cli.js", "node", "--hostname", "127.0.0.1", "--port", String(rpcPort)], true);
  await waitReady(env.DAO_RPC_URL, true);
  await run(node, ["scripts/deploy.js"]);
  const pythonCommand = process.platform === "win32" ? "python" : "python3";
  run(pythonCommand, ["server.py"], true);
  await waitReady(`http://127.0.0.1:${webPort}`);
  console.log(`Open http://127.0.0.1:${webPort}\nStop: Ctrl+C`);
} catch (error) {
  if (!stopped) console.error(error.message);
  stop(1);
}
