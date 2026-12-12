import { readFile, writeFile } from "node:fs/promises";
import { JsonRpcProvider, ContractFactory, parseEther } from "ethers";

const rpcUrl = process.env.DAO_RPC_URL || "http://127.0.0.1:8545";
const provider = new JsonRpcProvider(rpcUrl);
try {
  if ((await provider.getNetwork()).chainId !== 31337n) throw new Error("Local network 31337 is required");
  const members = await Promise.all([0, 1, 2].map(async i => (await provider.getSigner(i)).getAddress()));
  const artifact = JSON.parse(await readFile("artifacts/contracts/DAO.sol/DAO.json", "utf8"));
  const tokenArtifact = JSON.parse(await readFile("artifacts/contracts/GovernanceToken.sol/GovernanceToken.json", "utf8"));
  const dao = await new ContractFactory(artifact.abi, artifact.bytecode, await provider.getSigner(0)).deploy(members, { value: parseEther("10") });
  await dao.waitForDeployment();
  await writeFile("web/deployment.json", JSON.stringify({
    rpcUrl: process.env.DAO_PUBLIC_RPC_URL || rpcUrl, address: await dao.getAddress(), abi: artifact.abi, members,
    token: await dao.governanceToken(), tokenAbi: tokenArtifact.abi,
  }, null, 2));
} finally {
  provider.destroy();
}
