pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract GovernanceToken is ERC20 {
    constructor(address[3] memory members) ERC20("DAO Governance", "GOV") {
        _mint(members[0], 500);
        _mint(members[1], 300);
        _mint(members[2], 200);
    }

    function decimals() public pure override returns (uint8) {
        return 0;
    }
}
