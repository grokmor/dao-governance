pragma solidity ^0.8.28;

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
    }

    uint256 public constant VOTING_DURATION = 60;
    uint256 public constant CREDITS = 100;
    mapping(address => uint256) public tokens;
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    mapping(uint256 => mapping(address => address)) public delegatedTo;
    mapping(uint256 => mapping(address => uint256)) public received;
    mapping(uint256 => mapping(address => uint256)) public creditsSpent;
    Proposal[] public proposals;

    event ProposalCreated(uint256 indexed id, address author);
    event VoteCast(uint256 indexed id, address voter, uint8 choice, uint256 weight);
    event Delegated(uint256 indexed id, address from, address to, uint256 weight);

    constructor(address[3] memory members) {
        for (uint256 i = 0; i < 3; i++) {
            require(members[i] != address(0) && tokens[members[i]] == 0, "Invalid member");
            tokens[members[i]] = i == 0 ? 500 : (i == 1 ? 300 : 200);
        }
    }

    function createProposal(string memory title, Strategy strategy) external {
        require(tokens[msg.sender] > 0, "Not a member");
        require(bytes(title).length > 0, "Empty title");
        uint256 quorum = strategy == Strategy.Equal ? 2 : (strategy == Strategy.Quadratic ? 6 : 200);
        proposals.push(Proposal(title, strategy, block.timestamp + VOTING_DURATION, quorum, 0, 0, 0));
        emit ProposalCreated(proposals.length - 1, msg.sender);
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
        require(to != msg.sender && tokens[to] > 0, "Invalid delegate");
        require(!hasVoted[id][to] && delegatedTo[id][to] == address(0), "Delegate already acted");
        uint256 weight = votingPower(id, msg.sender);
        delegatedTo[id][msg.sender] = to;
        received[id][to] += weight;
        emit Delegated(id, msg.sender, to, weight);
    }

    function votingPower(uint256 id, address member) public view returns (uint256) {
        if (tokens[member] == 0 || delegatedTo[id][member] != address(0)) return 0;
        Strategy strategy = proposals[id].strategy;
        if (strategy == Strategy.Equal) return 1;
        if (strategy == Strategy.Quadratic) return 10;
        return tokens[member] + (strategy == Strategy.Delegated ? received[id][member] : 0);
    }

    function _checkVoter(uint256 id) private view {
        require(tokens[msg.sender] > 0, "Not a member");
        require(block.timestamp < proposals[id].deadline, "Voting ended");
        require(!hasVoted[id][msg.sender], "Already voted");
        require(delegatedTo[id][msg.sender] == address(0), "Already delegated");
    }

    function proposalCount() external view returns (uint256) {
        return proposals.length;
    }

    function result(uint256 id) external view returns (uint8) {
        Proposal storage proposal = proposals[id];
        if (block.timestamp < proposal.deadline) return 0;
        bool quorum = proposal.forVotes + proposal.abstainVotes >= proposal.quorum;
        return quorum && proposal.forVotes > proposal.againstVotes ? 1 : 2;
    }
}
