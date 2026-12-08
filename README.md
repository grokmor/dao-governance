# DAO Voting

Requires Node.js 24 and Python 3.10+.

```bash
npm start
```

The first run installs dependencies automatically and requires internet access. The command starts the local blockchain, deploys the contract and serves the interface. Open the URL printed in the terminal. Press Ctrl+C to stop all services. Each launch starts with fresh proposals.

Select a member, create a proposal and choose a voting strategy. Voting lasts 60 seconds; results update automatically.

| Strategy | Voting power | Quorum |
| --- | --- | --- |
| Token-weighted | 500, 300 or 200 GOV | 200 |
| One member, one vote | One vote per registered member | 2 |
| Quadratic | 100 credits per proposal; n votes cost n² credits | 6 |
| Delegated | Transfer your GOV voting power to another member | 200 |

Quorum counts For + Abstain. Approval requires strictly more For than Against votes. Each member can vote or delegate once per proposal. Delegation can be passed onward before voting. Quadratic credits reset for each proposal.

The three local accounts represent registered members. GOV balances are fixed voting weights.
