import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

export default {
  solidity: { version: "0.8.28", path: require.resolve("solc/soljson.js") },
  networks: {
    node: { type: "edr-simulated", chainId: 31337, mining: { auto: true, interval: 1000 } },
  },
};
