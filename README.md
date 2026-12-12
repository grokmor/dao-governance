# DAO Voting

Requires Node.js 24 and Python 3.10+.

```bash
npm start
```

The first run installs dependencies automatically and requires internet access. The command starts the local blockchain, deploys the contract and serves the interface. Open the URL printed in the terminal. Press Ctrl+C to stop all services. Each launch starts with fresh proposals.

Select a member, create a proposal and choose a voting strategy. Voting lasts 60 seconds; results update automatically.

The DAO starts with 10 local ETH. Enable **Request treasury funding** to propose a payment, enter a recipient and amount, and vote as usual. After approval, **Execute payment** transfers the funds once. For proposals without a payment, **Record decision** stores execution of the approved decision on-chain.

**GOV and wallet details** shows the contract addresses, local RPC URL and a GOV transfer form. Each proposal saves the three members' balances when it is created, so later transfers cannot move voting power in an existing proposal. **On-chain record** lists the creation, votes, delegation and execution transactions.

| Strategy | Voting power | Quorum |
| --- | --- | --- |
| Token-weighted | GOV balance saved for the proposal | 200 |
| One member, one vote | One vote per registered member | 2 |
| Quadratic | 100 credits per proposal; n votes cost n² credits | 6 |
| Delegated | Delegate your saved GOV voting power to another member | 200 |

Quorum counts For + Abstain. Approval requires strictly more For than Against votes. Each member can vote or delegate once per proposal. Delegation can be passed onward before voting. Quadratic credits reset for each proposal.

The three local accounts represent registered members. The ERC20 GOV token starts with 500, 300 and 200 tokens and has a fixed total supply of 1,000 whole tokens. Token transfers do not create new members. Equal and quadratic voting remain available to registered members even if their current GOV balance is zero.

Use **Connect wallet** with an EIP-1193 browser wallet, or continue with the local account selector. Configure the wallet for chain ID 31337 and the RPC URL shown in **GOV and wallet details**. A wallet using one of the registered addresses can create proposals and vote. Other addresses can view the decisions and execute already approved actions. The app checks both chain ID and the genesis block hash before using a connected wallet.

This implements the presentation's local voting and funding workflow. The three-address allowlist demonstrates eligibility; it does not verify real-world identity. Concentrated ownership, public-network operation and independent auditing remain outside the demonstration.

For hosting behind a reverse proxy, set `DAO_WEB_PORT` and `DAO_RPC_PORT` to fixed loopback ports, and `DAO_PUBLIC_RPC_URL` to the external HTTPS URL ending in `/rpc`. Forward the application path to the web port, stripping the path prefix. The web server forwards supported JSON-RPC requests to the local blockchain; network administration methods remain unavailable through this endpoint.
