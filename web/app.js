import { JsonRpcProvider, BrowserProvider, Contract, ZeroAddress, formatEther, parseEther, isAddress } from "./ethers.js";

const $ = selector => document.querySelector(selector);
const escape = text => String(text).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const names = ["Token-weighted", "One member, one vote", "Quadratic", "Delegated"];
const hints = [
  "Voting power uses the GOV balance saved when the proposal is created.",
  "Each of the three members has one vote.",
  "Each proposal gives you 100 credits: n votes cost n² credits.",
  "Vote with your GOV or delegate your voting power to another member.",
];
let provider, config, dao, token, signer, walletProvider, usingWallet = false, eligible = false;
let busy = false, refreshing = null, rendered = "";
const memberName = address => {
  const index = config.members.findIndex(a => a.toLowerCase() === address.toLowerCase());
  return index >= 0 ? `Member ${index + 1}` : `${address.slice(0, 6)}…${address.slice(-4)}`;
};
const controls = disabled => {
  document.querySelectorAll("button, select").forEach(el => el.disabled = disabled);
  if (!disabled) $("#create button").disabled = !eligible;
};
const showError = error => $("#message").textContent = error.reason || error.shortMessage || error.message;
$("#strategy").onchange = () => $("#hint").textContent = hints[Number($("#strategy").value)];
$("#strategy").onchange();
$("#funding").onchange = () => {
  $("#funding-fields").hidden = !$("#funding").checked;
  $("#recipient").required = $("#amount").required = $("#funding").checked;
};

async function refresh(force = false) {
  if (refreshing) {
    await refreshing;
    if (!force) return;
  }
  refreshing = render();
  try { await refreshing; }
  finally { refreshing = null; }
}

async function render() {
    const address = await signer.getAddress();
    const [registered, balance, treasury, balances, logs] = await Promise.all([
      dao.isMember(address), token.balanceOf(address), provider.getBalance(config.address),
      Promise.all(config.members.map(a => dao.tokens(a))), dao.queryFilter("*", 0),
    ]);
    eligible = registered;
    $("#account").textContent = `${usingWallet ? "Wallet" : "Local account"}: ${memberName(address)} · ${balance} GOV${eligible ? "" : " · Not a registered member"}`;
    $("#treasury").textContent = formatEther(treasury);
    for (let i = 0; i < balances.length; i++) $("#member").options[i].textContent = `Member ${i + 1} · ${balances[i]} GOV`;
    const history = new Map();
    for (const log of logs) {
      if (!log.fragment || log.args.id === undefined) continue;
      const a = log.args;
      const name = log.fragment.name;
      let text;
      if (name === "ProposalCreated") text = `${memberName(a.author)} created the proposal`;
      if (name === "VoteCast") text = `${memberName(a.voter)} voted ${["Against", "For", "Abstain"][Number(a.choice)]} with weight ${a.weight}`;
      if (name === "Delegated") text = `${memberName(a.from)} delegated ${a.weight} to ${memberName(a.to)}`;
      if (name === "ProposalExecuted") text = a.amount > 0n ? `Paid ${formatEther(a.amount)} ETH to ${a.recipient}` : "Decision recorded";
      if (!text) continue;
      const key = a.id.toString();
      if (!history.has(key)) history.set(key, []);
      history.get(key).push(`<li>${escape(text)} · Block ${log.blockNumber}<br><code>${log.transactionHash}</code></li>`);
    }
    const cards = [];
    for (let i = Number(await dao.proposalCount()) - 1; i >= 0; i--) {
      const [p, result, voted, delegate, power] = await Promise.all([
        dao.proposals(i), dao.result(i), dao.hasVoted(i, address),
        dao.delegatedTo(i, address), dao.votingPower(i, address),
      ]);
      const strategy = Number(p.strategy);
      let action = "";
      if (eligible && Number(result) === 0 && !voted && delegate === ZeroAddress) {
        const quantity = strategy === 2 ? `<label>Votes <input data-votes type="number" min="1" max="10" step="1" value="1"></label><small data-cost>Cost: 1 of 100 credits</small>` : `<small>Your voting power: ${power}</small>`;
        const targets = config.members.filter(a => a.toLowerCase() !== address.toLowerCase()).map(a => `<option value="${a}">${memberName(a)}</option>`).join("");
        const delegation = strategy === 3 ? `<div class="delegate"><select data-delegate aria-label="Delegate to"><option value="">Select a member…</option>${targets}</select><button data-action="delegate">Delegate</button></div>` : "";
        action = `${quantity}<div class="choices"><button data-choice="1">For</button><button data-choice="0">Against</button><button data-choice="2">Abstain</button></div>${delegation}`;
      }
      if (Number(result) === 1) action = `<button data-action="execute">${p.amount > 0n ? "Execute payment" : "Record decision"}</button>`;
      const participation = delegate !== ZeroAddress ? `Delegated to: ${memberName(delegate)}` : (voted ? "Your vote has been recorded" : "");
      const payment = p.amount > 0n ? `<p>Request: ${formatEther(p.amount)} ETH → <code>${p.recipient}</code></p>` : "";
      const record = `<details><summary>On-chain record</summary><p>Snapshot block: ${p.snapshotBlock}</p><ul>${(history.get(String(i)) || []).join("")}</ul></details>`;
      cards.push(`<article data-id="${i}"><small>${names[strategy]} · Ends at ${new Date(Number(p.deadline) * 1000).toLocaleTimeString("en-GB")}</small><h3>${escape(p.title)}</h3>${payment}<p>For: ${p.forVotes} · Against: ${p.againstVotes} · Abstain: ${p.abstainVotes}</p><small>Quorum: ${p.forVotes + p.abstainVotes} / ${p.quorum} (for + abstain)</small><p><strong>${["Voting open", "Approved", "Rejected", "Executed"][Number(result)]}</strong>${participation ? ` · ${participation}` : ""}</p>${action}${record}</article>`);
    }
    const html = cards.join("") || "<p>No proposals yet.</p>";
    if (html !== rendered) { $("#proposals").innerHTML = html; rendered = html; }
    controls(busy);
}

async function checkWallet(wallet) {
  if ((await wallet.getNetwork()).chainId !== 31337n) throw new Error(`Use chain 31337 with RPC ${config.rpcUrl}`);
  const [actual, expected] = await Promise.all([wallet.getBlock(0), provider.getBlock(0)]);
  if (!actual || !expected || actual.hash !== expected.hash) throw new Error(`Wallet is on another local network. Set its RPC to ${config.rpcUrl}`);
}

async function write(contract, method, args) {
  if (usingWallet) await checkWallet(walletProvider);
  return contract.connect(signer)[method](...args);
}

async function localAccount() {
  usingWallet = false;
  walletProvider?.destroy();
  walletProvider = undefined;
  signer = await provider.getSigner(Number($("#member").value));
  $("#wallet").textContent = "Connect wallet";
}

async function action(callback) {
  if (busy) return;
  busy = true;
  controls(true);
  try {
    $("#message").textContent = "Please wait…";
    const tx = await callback();
    const receipt = tx?.wait ? await tx.wait() : null;
    await refresh(true);
    $("#message").textContent = receipt ? `Confirmed in block ${receipt.blockNumber} · ${receipt.hash}` : "";
  } catch (error) { showError(error); }
  finally { busy = false; controls(false); }
}

$("#create").onsubmit = event => {
  event.preventDefault();
  action(() => {
    const title = $("#title").value.trim();
    if (!title) throw new Error("Enter a proposal title.");
    const strategy = Number($("#strategy").value);
    if ($("#funding").checked) {
      const recipient = $("#recipient").value.trim();
      if (!isAddress(recipient) || recipient === ZeroAddress) throw new Error("Enter a valid payment recipient.");
      const amount = parseEther($("#amount").value);
      if (amount <= 0n) throw new Error("The payment amount must be positive.");
      return write(dao, "createFundingProposal", [title, strategy, recipient, amount]);
    }
    return write(dao, "createProposal", [title, strategy]);
  });
};
$("#proposals").onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  const card = button.closest("article");
  action(() => {
    if (button.dataset.action === "execute") return write(dao, "execute", [card.dataset.id]);
    if (button.dataset.action === "delegate") {
      const target = card.querySelector("[data-delegate]").value;
      if (!target) throw new Error("Select a member to delegate to.");
      return write(dao, "delegate", [card.dataset.id, target]);
    }
    const input = card.querySelector("[data-votes]");
    const votes = input ? Number(input.value) : 0;
    if (input && (!Number.isInteger(votes) || votes < 1 || votes > 10)) throw new Error("Choose 1 to 10 votes.");
    return write(dao, "vote", [card.dataset.id, Number(button.dataset.choice), votes]);
  });
};
$("#proposals").oninput = event => {
  if (event.target.matches("[data-votes]")) {
    const n = Number(event.target.value);
    event.target.closest("article").querySelector("[data-cost]").textContent = Number.isInteger(n) && n >= 1 && n <= 10 ? `Cost: ${n * n} of 100 credits` : "Choose 1 to 10 votes";
  }
};
$("#member").onchange = () => action(localAccount);
$("#wallet").onclick = () => action(async () => {
  if (usingWallet) return localAccount();
  if (!window.ethereum) throw new Error("No browser wallet found. You can use the local accounts.");
  const wallet = new BrowserProvider(window.ethereum, undefined, { cacheTimeout: -1 });
  try {
    await wallet.send("eth_requestAccounts", []);
    await checkWallet(wallet);
    const account = await wallet.getSigner();
    walletProvider = wallet;
    signer = account;
    usingWallet = true;
    $("#wallet").textContent = "Disconnect wallet";
  } catch (error) { wallet.destroy(); throw error; }
});
$("#transfer").onsubmit = event => {
  event.preventDefault();
  action(() => {
    const to = $("#transfer-to").value.trim();
    const amount = $("#transfer-amount").value.trim();
    if (!isAddress(to) || to === ZeroAddress) throw new Error("Enter a valid GOV recipient.");
    if (!/^\d+$/.test(amount) || BigInt(amount) <= 0n) throw new Error("Enter a positive whole GOV amount.");
    return write(token, "transfer", [to, BigInt(amount)]);
  });
};

async function init() {
  controls(true);
  const response = await fetch("./deployment.json", { cache: "no-store" });
  if (!response.ok) throw new Error("Start the project with npm start.");
  config = await response.json();
  provider = new JsonRpcProvider(config.rpcUrl, undefined, { cacheTimeout: -1 });
  if ((await provider.getNetwork()).chainId !== 31337n || await provider.getCode(config.address) === "0x") throw new Error("Restart npm start and reload this page.");
  dao = new Contract(config.address, config.abi, provider);
  token = new Contract(config.token, config.tokenAbi, provider);
  const balances = await Promise.all(config.members.map(a => dao.tokens(a)));
  $("#member").innerHTML = config.members.map((_, i) => `<option value="${i}">Member ${i + 1} · ${balances[i]} GOV</option>`).join("");
  $("#member-addresses").innerHTML = config.members.map(a => `<option value="${a}">${memberName(a)}</option>`).join("");
  $("#recipient").value = config.members[2];
  $("#rpc").textContent = config.rpcUrl;
  $("#dao-address").textContent = config.address;
  $("#token-address").textContent = config.token;
  signer = await provider.getSigner(0);
  await refresh();
  controls(false);
  $("#message").textContent = "";
  if (window.ethereum?.on) {
    window.ethereum.on("accountsChanged", () => { if (usingWallet) location.reload(); });
    window.ethereum.on("chainChanged", () => { if (usingWallet) location.reload(); });
  }
  setInterval(() => { if (!busy) refresh().catch(showError); }, 2000);
}
init().catch(showError);
