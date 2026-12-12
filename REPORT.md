# Decentralized Voting and DAO Governance

## 1. Problem Statement

Community decisions are often managed by a single organiser who collects votes, counts them and announces the result. Participants must trust that the organiser applies the rules consistently and does not count the same person more than once. Different voting rules can also produce different outcomes, even when participants express the same preferences.

This project explores how a smart contract can define and enforce a small community's voting process. It provides a shared record of proposals and votes and demonstrates four ways of distributing voting power. Approved funding requests can also be executed against a shared treasury, completing the decision-making process. The application runs on a local Ethereum development network so that these mechanisms can be explored without real funds or a public deployment.

## 2. Objectives and Scope

The objective is to build a simple application in which members can create proposals, vote, view a result calculated according to predefined rules and execute approved decisions.

The project covers:

- Three predefined members initially holding 500, 300 and 200 transferable ERC20 GOV tokens.
- A choice of token-weighted, equal, quadratic or delegated voting for each proposal.
- Three ballot options: For, Against and Abstain.
- A 60-second voting period, a quorum requirement and a strict majority rule.
- A saved balance snapshot for each proposal, preventing subsequent GOV transfers from changing its voting weights.
- A shared treasury initially funded with 10 local ETH and one-time execution of approved payments.
- Browser-wallet connection and a readable history of on-chain actions.
- A browser interface and a single-command local launch.

GOV is a transferable ERC20 token with zero decimal places and a fixed total supply of 1,000. Membership is maintained separately: receiving tokens does not make a new address eligible to create proposals or vote. The equal-vote strategy treats the three registered addresses as separate members, without verifying real-world identities. Approved proposals either record a decision on-chain or transfer a specified amount of ETH from the treasury. The local blockchain is recreated on each launch, so proposal history is limited to the running session.

## 3. Requirements (Functional & Non-functional)

### Functional Requirements

| ID | Requirement |
| --- | --- |
| F1 | Allow the user to select one of the three predefined members. |
| F2 | Allow a member to create a proposal with a non-empty title and a selected voting strategy. |
| F3 | Accept For, Against or Abstain votes while the proposal is open. |
| F4 | Calculate voting power using the strategy selected for that proposal. |
| F5 | In quadratic voting, accept 1–10 votes and record their squared credit cost within a 100-credit budget. |
| F6 | In delegated voting, allow a member to transfer voting power to another eligible member for that proposal. |
| F7 | Reject repeated voting, voting after delegation, invalid choices and votes or delegation after the deadline. |
| F8 | Display proposal totals, quorum progress and the current result, updating them automatically. |
| F9 | Connect an EIP-1193 wallet, check the local network and distinguish registered from unregistered addresses. |
| F10 | Transfer GOV while preserving previously saved proposal balances. |
| F11 | Create funding requests and execute approved actions once, rejecting early, rejected or repeated execution. |
| F12 | Display treasury funds, snapshot blocks and transaction records for independent inspection. |

### Non-functional Requirements

| Area | Requirement |
| --- | --- |
| Usability | Start the application with `npm start`, including dependency installation when dependencies are missing. |
| Consistency | Enforce eligibility, deadlines, vote counting, delegation and execution rules in the contract rather than relying on browser controls. |
| Transparency | Make proposal data, saved balances and vote totals readable from the contracts and expose events and transaction hashes in the interface. |
| Simplicity | Retain the existing governance contract and interface, adding a small ERC20 token contract and keeping Python as a static server. |
| Reproducibility | Use pinned dependencies, a local Solidity compiler and a fresh local network for each launch. |
| Local operation | Bind the application services to the local machine and require no real cryptocurrency. |

## 4. Approach and Design

The system separates presentation from decision-making. The browser submits transactions and displays contract data. The DAO contract determines which actions are valid, how results are calculated and when treasury funds may be transferred. A separate GOV contract implements the token using OpenZeppelin ERC20. The Python server delivers the interface files and does not count votes or authorise payments.

| Component | Responsibility |
| --- | --- |
| DAO contract | Store members, proposal snapshots and treasury funds; validate actions, count votes and execute approved decisions. |
| GOV token contract | Maintain a fixed token supply and support standard ERC20 balance and transfer operations. |
| JavaScript interface | Select a local account or connect a wallet, create proposals, vote, delegate, transfer GOV, execute decisions and inspect records. |
| Hardhat network | Execute transactions in a local Ethereum-compatible environment. |
| Python server | Serve HTML, CSS, JavaScript and deployment information. |
| Node.js launcher | Install dependencies when needed, compile, start services and deploy the contract. |

### Voting Strategies

| Strategy | Vote weight | Quorum |
| --- | --- | --- |
| Token-weighted | The member's GOV balance saved when the proposal is created; initial balances are 500, 300 and 200. | 200 weighted votes |
| One member, one vote | One vote for each registered member. | 2 votes |
| Quadratic | The member chooses `n` votes, costing `n²` credits from a budget of 100. | 6 votes |
| Delegated | The member's saved GOV balance plus proposal-specific voting power received from other members. | 200 weighted votes |

Quorum counts **For + Abstain**. After the deadline, a proposal is approved only if quorum is reached and **For > Against**. A tie, insufficient quorum or abstentions without supporting votes cannot approve a proposal.

Quadratic voting gives each member a separate budget for each proposal. For example, six votes cost 36 credits. A member submits one ballot; unused credits are not carried forward.

Delegation is also proposal-specific. A member may vote or delegate once. The recipient must not already have voted or delegated. A recipient can pass the combined weight onward, but cannot send it back to an address that has already delegated. These checks prevent delegation cycles and double counting. Delegation cannot be revoked within the proposal.

At creation, the DAO reads and stores the token balances of all three registered members in one transaction. Token-weighted and delegated voting use these saved values, not live balances. A transfer can therefore affect a new proposal but cannot move voting power in an existing one. Equal and quadratic voting depend on registered membership rather than the current token balance.

### Proposal Lifecycle

A member creates a proposal and selects its strategy. The contract stores its deadline, quorum, balance snapshot and optional payment recipient and amount. During the next 60 seconds, eligible members vote or, where supported, delegate. After the deadline, the read-only result function reports Approved or Rejected automatically.

An approved proposal can then be executed by a transaction from any address. For a funding proposal, execution transfers the requested ETH to its recipient. For a proposal without a payment, execution records the approved decision. The result changes to Executed and repeat execution is rejected. Contracts do not initiate transactions themselves: the interface provides the execution button, while the contract enforces the approval conditions.

The treasury is controlled by the voting rules rather than a personal withdrawal function. Execution marks the proposal before making an external payment. A failed payment reverts the transaction, including that mark. Funding requests do not reserve money: if other approved payments exhaust the treasury, a later request remains approved but cannot execute until sufficient funds are deposited.

## 5. Implementation

The application uses Solidity 0.8.28, OpenZeppelin Contracts 5.6.1, JavaScript with ethers 6.17.0, Hardhat 3.21.2 and Python's standard HTTP server library.

| File | Implementation |
| --- | --- |
| `contracts/DAO.sol` | Retains the four strategies and adds membership checks, proposal balance snapshots, treasury funding and one-time execution. |
| `contracts/GovernanceToken.sol` | Implements the fixed-supply ERC20 GOV token and its initial distribution. |
| `scripts/start.js` | Coordinates dependency installation, compilation, network startup, deployment and the web server. |
| `scripts/deploy.js` | Deploys the DAO with 10 local ETH, creates the GOV token and writes the addresses, ABIs and member list to `web/deployment.json`. |
| `hardhat.config.js` | Configures the local compiler and network, including automatic block production. |
| `server.py` | Serves the interface and the installed ethers browser module. |
| `web/index.html`, `web/style.css`, `web/app.js` | Implement the English-language voting interface and contract interaction. |

The contract stores each proposal's title, strategy, deadline, quorum and three vote totals. Additional fields record the snapshot block, payment recipient, requested amount and execution status. Separate mappings track saved token balances, eligibility, voting, delegation, received voting power and quadratic credit spending. Contract checks reject invalid actions before updating the totals.

The interface reads the deployed contracts through the local JSON-RPC endpoint. Predefined unlocked local accounts remain available, and an EIP-1193 browser wallet can also be connected. The wallet path checks both chain ID and genesis block hash to detect an accidental connection to a different local network. Unregistered wallet addresses cannot create proposals or vote, although anyone can trigger an already approved action. Proposal data is refreshed approximately every two seconds. Proposal titles are escaped before insertion into the page.

Each proposal's On-chain record shows creation, voting, delegation and execution events with their block numbers and transaction hashes. The wallet details section exposes the RPC endpoint and contract addresses. Participants can compare the displayed totals with contract getters, saved balances and transaction receipts instead of relying on a separate backend result.

Different strategies can be compared using the same member preferences and the initial token allocation. Suppose Member 1 votes Against and Members 2 and 3 vote For. Token-weighted voting produces 500 For and 500 Against, so the proposal is rejected. Equal voting produces two For and one Against, meeting its quorum and approving the proposal.

To run the application, install Node.js 24 and Python 3.10+, then execute:

```bash
npm start
```

The launcher prints the interface URL. It selects alternative ports if the preferred ports are occupied and stops its services when the user presses `Ctrl+C`. The first dependency installation requires internet access.

The completed implementation was checked with ten local contract scenarios covering the ERC20 supply, eligibility, saved balances after transfers, voting strategies, execution, duplicate execution and unsuccessful payments. Browser checks covered a funding request through to a 0.5 ETH payment, GOV transfers, quadratic voting, delegation and transaction history. Wallet connection, wallet-based voting, unregistered addresses and a mismatched genesis block were exercised with a local EIP-1193 test provider. A specific third-party wallet extension was not manually tested. A clean launch without installed dependencies also verified installation, compilation, deployment, automatic block production and shutdown of all services.

### Coverage of the Presentation

| Presentation topic | Implementation or boundary |
| --- | --- |
| Members, proposals and contract-enforced decisions | Three registered members, four voting strategies and on-chain validation. |
| Wallet, governance tokens and voting interface | Local account selection, browser-wallet connection, ERC20 GOV and the existing browser interface. |
| Create → vote → count → check rules → approve → execute | Funding requests complete the full cycle, including an actual transfer of local ETH. |
| Token-weighted, equal, quadratic and delegated voting | All four are selectable for each proposal. |
| Whale influence and low participation | Equal and quadratic alternatives, visible quorum progress and delegation demonstrate the mechanisms discussed. |
| Sybil attacks and vote manipulation | An explicit eligibility allowlist and proposal balance snapshots are enforced; the allowlist is not proof of unique personhood. |
| Contract bugs and safeguards | Validation, single-action voting, single-use execution and local verification are implemented; no independent audit is claimed. |
| DeFi, universities, open-source projects and communities | Polls and treasury requests demonstrate reusable governance actions. These domains and Uniswap are application examples from the presentation, not integrations implemented by this project. |

The presentation's $2,000 budget is an illustrative use case. The implementation uses local ETH and does not introduce an exchange-rate feed or a claim of dollar equivalence.

## 6. Conclusion

The project implements a compact, working example of DAO-style governance. The existing voting application has been extended with transferable governance tokens, saved proposal balances, wallet connection and execution of approved actions. Eligibility, vote weights, delegation, deadlines, quorum, majority and one-time execution are enforced by contracts, while the interface makes the process accessible through a browser.

The four strategies demonstrate that governance outcomes depend on how influence is distributed, not only on participants' preferences. The implementation covers the presentation's local proposal-to-execution workflow, while its predefined members, session-based storage and local operator-controlled network distinguish it from a production governance system. A public deployment would still require independent review, a real-world membership process and operational safeguards; the implemented mechanisms do not eliminate concentrated ownership or establish universal identity.
