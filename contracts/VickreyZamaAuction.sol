// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title VickreyZamaAuction
 * @notice Fixed-four-seat encrypted Vickrey settlement proof of concept.
 *
 * Each seat may submit one encrypted bid. Seats may either be assigned at lot
 * creation or left open as `address(0)`; the first otherwise-unassigned bidder
 * claims the lowest remaining open seat when submitting. Once every seat has
 * bid, anyone can settle the lot immediately because no further inputs are
 * possible. After the close time, missing seats are treated as zero bids so a
 * non-participant cannot grief settlement. The contract computes the highest
 * bid, second-highest bid, and deterministic winner seat under FHE.
 * Only the winner seat index and second price are made publicly decryptable;
 * the individual bid ciphertexts remain private to their bidders.
 *
 * Tie rule: the earliest seat index among equal highest bids wins.
 */
contract VickreyZamaAuction is ZamaEthereumConfig {
    uint8 public constant SEAT_COUNT = 4;

    struct Lot {
        address creator;
        bytes32 lotCommitment;
        uint64 closeTime;
        uint8 bidCount;
        bool settled;
    }

    uint256 public nextLotId;

    mapping(uint256 => Lot) private _lots;
    mapping(uint256 => mapping(uint8 => address)) private _seatBidders;
    mapping(uint256 => mapping(address => uint8)) private _seatNumbers;
    mapping(uint256 => mapping(uint8 => euint32)) private _bids;
    mapping(uint256 => mapping(uint8 => bool)) private _hasBid;
    mapping(uint256 => euint8) private _winnerIndexes;
    mapping(uint256 => euint32) private _secondPrices;

    event LotCreated(
        uint256 indexed lotId,
        address indexed creator,
        bytes32 lotCommitment,
        uint64 closeTime,
        address[4] seats
    );

    event BidSubmitted(
        uint256 indexed lotId,
        uint8 indexed seat,
        address indexed bidder,
        bytes32 bidCipher
    );

    event LotSettled(
        uint256 indexed lotId,
        bytes32 winnerIndexCipher,
        bytes32 secondPriceCipher
    );

    error LotNotFound(uint256 lotId);
    error InvalidCloseTime(uint64 closeTime);
    error DuplicateSeat(address seat);
    error NoOpenSeat(uint256 lotId, address bidder);
    error BiddingClosed(uint256 lotId);
    error BidAlreadySubmitted(uint256 lotId, uint8 seat, address bidder);
    error BiddingStillOpen(uint256 lotId);
    error NoBids(uint256 lotId);
    error InvalidSeatIndex(uint8 seat);
    error AlreadySettled(uint256 lotId);
    error NotSettled(uint256 lotId);

    function createLot(
        bytes32 lotCommitment,
        uint64 closeTime,
        address[4] calldata seats
    ) external returns (uint256 lotId) {
        if (closeTime <= block.timestamp) revert InvalidCloseTime(closeTime);

        lotId = nextLotId;
        nextLotId = lotId + 1;

        _lots[lotId] = Lot({
            creator: msg.sender,
            lotCommitment: lotCommitment,
            closeTime: closeTime,
            bidCount: 0,
            settled: false
        });

        for (uint8 i = 0; i < SEAT_COUNT; i++) {
            address seat = seats[i];
            if (seat != address(0)) {
                if (_seatNumbers[lotId][seat] != 0) revert DuplicateSeat(seat);
                // Store one-based seat numbers so zero means "not yet seated".
                _seatNumbers[lotId][seat] = i + 1;
            }

            _seatBidders[lotId][i] = seat;
        }

        emit LotCreated(lotId, msg.sender, lotCommitment, closeTime, seats);
    }

    function submitBid(
        uint256 lotId,
        externalEuint32 encryptedBid,
        bytes calldata inputProof
    ) external {
        Lot storage lot = _lots[lotId];
        if (lot.closeTime == 0) revert LotNotFound(lotId);
        if (lot.settled) revert AlreadySettled(lotId);
        if (block.timestamp >= lot.closeTime) revert BiddingClosed(lotId);

        uint8 seatNumber = _seatNumbers[lotId][msg.sender];
        uint8 seat;
        if (seatNumber == 0) {
            seat = _firstOpenSeat(lotId);
            if (seat == SEAT_COUNT) revert NoOpenSeat(lotId, msg.sender);
            _seatBidders[lotId][seat] = msg.sender;
            _seatNumbers[lotId][msg.sender] = seat + 1;
        } else {
            seat = seatNumber - 1;
        }
        if (_hasBid[lotId][seat]) revert BidAlreadySubmitted(lotId, seat, msg.sender);

        euint32 bid = FHE.fromExternal(encryptedBid, inputProof);
        _bids[lotId][seat] = bid;
        _hasBid[lotId][seat] = true;
        lot.bidCount += 1;

        FHE.allowThis(bid);
        FHE.allow(bid, msg.sender);

        emit BidSubmitted(lotId, seat, msg.sender, euint32.unwrap(bid));
    }

    /**
     * @notice Settle the lot. Settlement is permissionless. If all four seats
     * have bid it may happen before `closeTime`, because no further bids are
     * possible. After close time, missing seats are treated as zero bids.
     */
    function closeAndReveal(uint256 lotId) external {
        Lot storage lot = _lots[lotId];
        if (lot.closeTime == 0) revert LotNotFound(lotId);
        if (lot.settled) revert AlreadySettled(lotId);

        bool allBidsSubmitted = lot.bidCount == SEAT_COUNT;
        if (!allBidsSubmitted && block.timestamp < lot.closeTime) {
            revert BiddingStillOpen(lotId);
        }
        if (lot.bidCount == 0) {
            revert NoBids(lotId);
        }

        euint32 bid0 = _bids[lotId][0];
        euint32 bid1 = _bids[lotId][1];
        euint32 bid2 = _bids[lotId][2];
        euint32 bid3 = _bids[lotId][3];

        (euint32 highest, euint32 secondPrice) = _topTwo(bid0, bid1, bid2, bid3);
        euint8 winnerIndex = _winnerSeat(
            highest,
            bid0,
            bid1,
            bid2,
            bid3,
            _hasBid[lotId][0],
            _hasBid[lotId][1],
            _hasBid[lotId][2],
            _hasBid[lotId][3]
        );

        lot.settled = true;
        _winnerIndexes[lotId] = winnerIndex;
        _secondPrices[lotId] = secondPrice;

        FHE.allowThis(winnerIndex);
        FHE.makePubliclyDecryptable(winnerIndex);
        FHE.allowThis(secondPrice);
        FHE.makePubliclyDecryptable(secondPrice);

        emit LotSettled(
            lotId,
            euint8.unwrap(winnerIndex),
            euint32.unwrap(secondPrice)
        );
    }

    function _firstOpenSeat(uint256 lotId) internal view returns (uint8) {
        for (uint8 i = 0; i < SEAT_COUNT; i++) {
            if (_seatBidders[lotId][i] == address(0)) return i;
        }
        return SEAT_COUNT;
    }

    /**
     * @dev Tournament-style encrypted top-two calculation.
     *
     * The overall winner must be one of the two first-round winners. The
     * second-highest value is either the other first-round winner or the best
     * first-round loser. Using native encrypted min/max avoids plaintext
     * branching and is cheaper than a full four-input sorting network.
     */
    function _topTwo(
        euint32 bid0,
        euint32 bid1,
        euint32 bid2,
        euint32 bid3
    ) internal returns (euint32 highest, euint32 secondPrice) {
        euint32 max01 = FHE.max(bid0, bid1);
        euint32 min01 = FHE.min(bid0, bid1);
        euint32 max23 = FHE.max(bid2, bid3);
        euint32 min23 = FHE.min(bid2, bid3);

        highest = FHE.max(max01, max23);
        euint32 otherFinalist = FHE.min(max01, max23);
        euint32 bestFirstRoundLoser = FHE.max(min01, min23);
        secondPrice = FHE.max(otherFinalist, bestFirstRoundLoser);
    }

    /**
     * @dev Encrypted deterministic winner selection. Participating seats are
     * scanned in reverse order so lower seat indices overwrite later ties; the
     * earliest participating seat among equal highest bids wins. Missing seats
     * still contribute zero to the reserve price in `_topTwo`, but cannot win.
     */
    function _winnerSeat(
        euint32 highest,
        euint32 bid0,
        euint32 bid1,
        euint32 bid2,
        euint32 bid3,
        bool has0,
        bool has1,
        bool has2,
        bool has3
    ) internal returns (euint8 winnerIndex) {
        winnerIndex = FHE.asEuint8(SEAT_COUNT);
        if (has3) {
            winnerIndex = FHE.select(FHE.eq(bid3, highest), FHE.asEuint8(3), winnerIndex);
        }
        if (has2) {
            winnerIndex = FHE.select(FHE.eq(bid2, highest), FHE.asEuint8(2), winnerIndex);
        }
        if (has1) {
            winnerIndex = FHE.select(FHE.eq(bid1, highest), FHE.asEuint8(1), winnerIndex);
        }
        if (has0) {
            winnerIndex = FHE.select(FHE.eq(bid0, highest), FHE.asEuint8(0), winnerIndex);
        }
    }

    function getLot(uint256 lotId) external view returns (Lot memory) {
        Lot memory lot = _lots[lotId];
        if (lot.closeTime == 0) revert LotNotFound(lotId);
        return lot;
    }

    function seatsOf(uint256 lotId) external view returns (address[4] memory seats) {
        if (_lots[lotId].closeTime == 0) revert LotNotFound(lotId);
        for (uint8 i = 0; i < SEAT_COUNT; i++) {
            seats[i] = _seatBidders[lotId][i];
        }
    }

    function bidCipher(uint256 lotId, uint8 seat) external view returns (euint32) {
        if (_lots[lotId].closeTime == 0) revert LotNotFound(lotId);
        if (seat >= SEAT_COUNT) revert InvalidSeatIndex(seat);
        return _bids[lotId][seat];
    }

    function winnerIndexCipher(uint256 lotId) external view returns (euint8) {
        if (!_lots[lotId].settled) revert NotSettled(lotId);
        return _winnerIndexes[lotId];
    }

    function secondPriceCipher(uint256 lotId) external view returns (euint32) {
        if (!_lots[lotId].settled) revert NotSettled(lotId);
        return _secondPrices[lotId];
    }
}
