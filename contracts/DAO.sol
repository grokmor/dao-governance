pragma solidity ^0.8.28;

import {GovernanceToken} from "./GovernanceToken.sol";

contract DAO {
    enum Strategy { Token, Equal, Quadratic, Delegated }

    struct Proposal {
        string title;
        Strategy strategy;
        uint256 deadline;
        uint256 quorum;
        uint256 forVotes;
        uint256 againstVotes;
        uint256 abstainVotes;
        uint256 snapshotBlock;
        address recipient;
        uint256 amount;
        bool executed;
    }

    uint256 public constant VOTING_DURATION = 60;
    uint256 public constant CREDITS = 100;
    GovernanceToken public immutable governanceToken;
    address[3] public members;
    mapping(address => bool) public isMember;
    mapping(uint256 => mapping(address => uint256)) public proposalTokens;
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    mapping(uint256 => mapping(address => address)) public delegatedTo;
    mapping(uint256 => mapping(address => uint256)) public received;
    mapping(uint256 => mapping(address => uint256)) public creditsSpent;
    Proposal[] public proposals;

    event ProposalCreated(uint256 indexed id, address author);
    event VoteCast(uint256 indexed id, address voter, uint8 choice, uint256 weight);
    event Delegated(uint256 indexed id, address from, address to, uint256 weight);
    event TreasuryFunded(address indexed sender, uint256 amount);
    event ProposalExecuted(uint256 indexed id, address recipient, uint256 amount);

    constructor(address[3] memory initialMembers) payable {
        for (uint256 i = 0; i < 3; i++) {
            address member = initialMembers[i];
            require(member != address(0) && !isMember[member], "Invalid member");
            isMember[member] = true;
            members[i] = member;
        }
        governanceToken = new GovernanceToken(initialMembers);
        if (msg.value > 0) emit TreasuryFunded(msg.sender, msg.value);
    }

    receive() external payable {
        emit TreasuryFunded(msg.sender, msg.value);
    }

    function tokens(address member) public view returns (uint256) {
        return governanceToken.balanceOf(member);
    }

    function createProposal(string memory title, Strategy strategy) external {
        _createProposal(title, strategy, address(0), 0);
    }

    function createFundingProposal(string memory title, Strategy strategy, address recipient, uint256 amount) external {
        require(recipient != address(0) && recipient != address(this), "Invalid recipient");
        require(amount > 0 && amount <= address(this).balance, "Invalid funding amount");
        _createProposal(title, strategy, recipient, amount);
    }

    function _createProposal(string memory title, Strategy strategy, address recipient, uint256 amount) private {
        require(isMember[msg.sender], "Not a member");
        require(bytes(title).length > 0, "Empty title");
        uint256 id = proposals.length;
        proposals.push();
        Proposal storage proposal = proposals[id];
        proposal.title = title;
        proposal.strategy = strategy;
        proposal.deadline = block.timestamp + VOTING_DURATION;
        proposal.quorum = strategy == Strategy.Equal ? 2 : (strategy == Strategy.Quadratic ? 6 : 200);
        proposal.snapshotBlock = block.number;
        proposal.recipient = recipient;
        proposal.amount = amount;
        for (uint256 i = 0; i < 3; i++) {
            proposalTokens[id][members[i]] = tokens(members[i]);
        }
        emit ProposalCreated(id, msg.sender);
    }

    function vote(uint256 id, uint8 choice, uint256 votes) external {
        _checkVoter(id);
        require(choice <= 2, "Invalid choice");
        Proposal storage proposal = proposals[id];
        uint256 weight;
        if (proposal.strategy == Strategy.Quadratic) {
            require(votes > 0 && votes <= 10, "Choose 1 to 10 votes");
            uint256 cost = votes * votes;
            require(cost <= CREDITS, "Not enough credits");
            creditsSpent[id][msg.sender] = cost;
            weight = votes;
        } else {
            require(votes == 0, "Amount only for quadratic");
            weight = votingPower(id, msg.sender);
        }
        hasVoted[id][msg.sender] = true;
        if (choice == 0) proposal.againstVotes += weight;
        else if (choice == 1) proposal.forVotes += weight;
        else proposal.abstainVotes += weight;
        emit VoteCast(id, msg.sender, choice, weight);
    }

    function delegate(uint256 id, address to) external {
        _checkVoter(id);
        require(proposals[id].strategy == Strategy.Delegated, "Not delegated strategy");
        require(to != msg.sender && isMember[to], "Invalid delegate");
        require(!hasVoted[id][to] && delegatedTo[id][to] == address(0), "Delegate already acted");
        uint256 weight = votingPower(id, msg.sender);
        delegatedTo[id][msg.sender] = to;
        received[id][to] += weight;
        emit Delegated(id, msg.sender, to, weight);
    }

    function votingPower(uint256 id, address member) public view returns (uint256) {
        if (!isMember[member] || delegatedTo[id][member] != address(0)) return 0;
        Strategy strategy = proposals[id].strategy;
        if (strategy == Strategy.Equal) return 1;
        if (strategy == Strategy.Quadratic) return 10;
        return proposalTokens[id][member] + (strategy == Strategy.Delegated ? received[id][member] : 0);
    }

    function _checkVoter(uint256 id) private view {
        require(isMember[msg.sender], "Not a member");
        require(block.timestamp < proposals[id].deadline, "Voting ended");
        require(!hasVoted[id][msg.sender], "Already voted");
        require(delegatedTo[id][msg.sender] == address(0), "Already delegated");
    }

    function proposalCount() external view returns (uint256) {
        return proposals.length;
    }

    function result(uint256 id) external view returns (uint8) {
        return _result(id);
    }

    function _result(uint256 id) private view returns (uint8) {
        Proposal storage proposal = proposals[id];
        if (proposal.executed) return 3;
        if (block.timestamp < proposal.deadline) return 0;
        bool quorum = proposal.forVotes + proposal.abstainVotes >= proposal.quorum;
        return quorum && proposal.forVotes > proposal.againstVotes ? 1 : 2;
    }

    function execute(uint256 id) external {
        Proposal storage proposal = proposals[id];
        require(!proposal.executed, "Already executed");
        require(_result(id) == 1, "Proposal not approved");
        require(proposal.amount <= address(this).balance, "Insufficient treasury funds");
        proposal.executed = true;
        if (proposal.amount > 0) {
            (bool sent, ) = payable(proposal.recipient).call{value: proposal.amount}("");
            require(sent, "Payment failed");
        }
        emit ProposalExecuted(id, proposal.recipient, proposal.amount);
    }
}
