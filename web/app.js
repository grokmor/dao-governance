import { JsonRpcProvider, Contract, ZeroAddress } from "/ethers.js";

const $ = selector => document.querySelector(selector);
const escape = text => String(text).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const names = ["Token-weighted", "One member, one vote", "Quadratic", "Delegated"];
const hints = [
  "Voting power equals the number of GOV tokens.",
  "Each of the three members has one vote.",
  "Each proposal gives you 100 credits: n votes cost n² credits.",
  "Vote with your GOV or delegate your voting power to another member.",
];
let provider, config, dao, signer, busy = false, refreshing = false, rendered = "";
const memberName = address => `Member ${config.members.findIndex(a => a.toLowerCase() === address.toLowerCase()) + 1}`;
const controls = disabled => document.querySelectorAll("button, select").forEach(el => el.disabled = disabled);
const showError = error => $("#message").textContent = error.reason || error.shortMessage || error.message;
$("#strategy").onchange = () => $("#hint").textContent = hints[Number($("#strategy").value)];
$("#strategy").onchange();

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const address = await signer.getAddress();
    const cards = [];
    for (let i = Number(await dao.proposalCount()) - 1; i >= 0; i--) {
      const [p, result, voted, delegate, power] = await Promise.all([
        dao.proposals(i), dao.result(i), dao.hasVoted(i, address),
        dao.delegatedTo(i, address), dao.votingPower(i, address),
      ]);
      const strategy = Number(p.strategy);
      let action = "";
      if (Number(result) === 0 && !voted && delegate === ZeroAddress) {
        const quantity = strategy === 2 ? `<label>Votes <input data-votes type="number" min="1" max="10" step="1" value="1"></label><small data-cost>Cost: 1 of 100 credits</small>` : `<small>Your voting power: ${power}</small>`;
        const targets = config.members.filter(a => a.toLowerCase() !== address.toLowerCase()).map(a => `<option value="${a}">${memberName(a)}</option>`).join("");
        const delegation = strategy === 3 ? `<div class="delegate"><select data-delegate aria-label="Delegate to"><option value="">Select a member…</option>${targets}</select><button data-action="delegate">Delegate</button></div>` : "";
        action = `${quantity}<div class="choices"><button data-choice="1">For</button><button data-choice="0">Against</button><button data-choice="2">Abstain</button></div>${delegation}`;
      }
      const participation = delegate !== ZeroAddress ? `Delegated to: ${memberName(delegate)}` : (voted ? "Your vote has been recorded" : "");
      cards.push(`<article data-id="${i}"><small>${names[strategy]} · Ends at ${new Date(Number(p.deadline) * 1000).toLocaleTimeString("en-GB")}</small><h3>${escape(p.title)}</h3><p>For: ${p.forVotes} · Against: ${p.againstVotes} · Abstain: ${p.abstainVotes}</p><small>Quorum: ${p.forVotes + p.abstainVotes} / ${p.quorum} (for + abstain)</small><p><strong>${["Voting open", "Approved", "Rejected"][Number(result)]}</strong>${participation ? ` · ${participation}` : ""}</p>${action}</article>`);
    }
    const html = cards.join("") || "<p>No proposals yet.</p>";
    if (html !== rendered) { $("#proposals").innerHTML = html; rendered = html; }
    if (busy) controls(true);
  } finally { refreshing = false; }
}

async function action(callback) {
  if (busy) return;
  busy = true;
  controls(true);
  try {
    $("#message").textContent = "Please wait…";
    const tx = await callback();
    if (tx?.wait) await tx.wait();
    await refresh();
    $("#message").textContent = "";
  } catch (error) { showError(error); }
  finally { busy = false; controls(false); }
}

$("#create").onsubmit = event => {
  event.preventDefault();
  action(() => {
    const title = $("#title").value.trim();
    if (!title) throw new Error("Enter a proposal title.");
    return dao.connect(signer).createProposal(title, Number($("#strategy").value));
  });
};
$("#proposals").onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  const card = button.closest("article");
  action(() => {
    const contract = dao.connect(signer);
    if (button.dataset.action === "delegate") {
      const target = card.querySelector("[data-delegate]").value;
      if (!target) throw new Error("Select a member to delegate to.");
      return contract.delegate(card.dataset.id, target);
    }
    const input = card.querySelector("[data-votes]");
    const votes = input ? Number(input.value) : 0;
    if (input && (!Number.isInteger(votes) || votes < 1 || votes > 10)) throw new Error("Choose 1 to 10 votes.");
    return contract.vote(card.dataset.id, Number(button.dataset.choice), votes);
  });
};
$("#proposals").oninput = event => {
  if (event.target.matches("[data-votes]")) {
    const n = Number(event.target.value);
    event.target.closest("article").querySelector("[data-cost]").textContent = Number.isInteger(n) && n >= 1 && n <= 10 ? `Cost: ${n * n} of 100 credits` : "Choose 1 to 10 votes";
  }
};
$("#member").onchange = () => action(async () => { signer = await provider.getSigner(Number($("#member").value)); });

async function init() {
  controls(true);
  const response = await fetch("/deployment.json", { cache: "no-store" });
  if (!response.ok) throw new Error("Start the project with npm start.");
  config = await response.json();
  provider = new JsonRpcProvider(config.rpcUrl, undefined, { cacheTimeout: -1 });
  if ((await provider.getNetwork()).chainId !== 31337n || await provider.getCode(config.address) === "0x") throw new Error("Restart npm start and reload this page.");
  dao = new Contract(config.address, config.abi, provider);
  const balances = await Promise.all(config.members.map(a => dao.tokens(a)));
  $("#member").innerHTML = config.members.map((_, i) => `<option value="${i}">Member ${i + 1} · ${balances[i]} GOV</option>`).join("");
  signer = await provider.getSigner(0);
  await refresh();
  controls(false);
  $("#message").textContent = "";
  setInterval(() => { if (!busy) refresh().catch(showError); }, 2000);
}
init().catch(showError);
