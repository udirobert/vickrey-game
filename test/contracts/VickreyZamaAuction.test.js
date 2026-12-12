const { expect } = require('chai');
const { ethers, fhevm } = require('hardhat');
const { FhevmType } = require('@fhevm/hardhat-plugin');

/**
 * Mock-coprocessor tests for the fixed-four-seat Perfect Seal settlement
 * spike. Plaintext bids are only inputs to the client-side encryptor; every
 * contract assertion reads ciphertext handles through the FHEVM ACL and
 * decrypts only through the mock relayer.
 */
describe('VickreyZamaAuction', () => {
  let auction;
  let auctionAddress;
  let creator;
  let player;
  let count;
  let braggart;
  let gobbo;
  let outsider;
  let seatSigners;

  before(async function () {
    if (!fhevm.isMock) {
      console.warn('Skipping: this suite requires the FHEVM mock coprocessor');
      this.skip();
    }
  });

  beforeEach(async () => {
    [creator, player, count, braggart, gobbo, outsider] = await ethers.getSigners();
    seatSigners = [player, count, braggart, gobbo];

    const Factory = await ethers.getContractFactory('VickreyZamaAuction');
    auction = await Factory.deploy();
    await auction.waitForDeployment();
    auctionAddress = await auction.getAddress();
  });

  async function createLot() {
    const lotId = await auction.nextLotId();
    const latest = await ethers.provider.getBlock('latest');
    const closeTime = latest.timestamp + 3600;
    const commitment = ethers.keccak256(ethers.toUtf8Bytes(`perfect-seal-lot-${lotId}`));
    const seats = seatSigners.map((signer) => signer.address);

    await expect(auction.connect(creator).createLot(commitment, closeTime, seats))
      .to.emit(auction, 'LotCreated')
      .withArgs(lotId, creator.address, commitment, closeTime, seats);

    return lotId;
  }

  async function encryptBid(user, value) {
    return fhevm.createEncryptedInput(auctionAddress, user.address).add32(value).encrypt();
  }

  async function submitBids(lotId, amounts) {
    for (let i = 0; i < amounts.length; i++) {
      const encrypted = await encryptBid(seatSigners[i], amounts[i]);
      await expect(
        auction.connect(seatSigners[i]).submitBid(lotId, encrypted.handles[0], encrypted.inputProof)
      ).to.emit(auction, 'BidSubmitted');
    }
  }

  async function settle(lotId, amounts) {
    await submitBids(lotId, amounts);
    await expect(auction.closeAndReveal(lotId)).to.emit(auction, 'LotSettled');
  }

  async function publicWinnerIndex(lotId) {
    const handle = await auction.winnerIndexCipher(lotId);
    return fhevm.publicDecryptEuint(FhevmType.euint8, handle);
  }

  async function publicSecondPrice(lotId) {
    const handle = await auction.secondPriceCipher(lotId);
    return fhevm.publicDecryptEuint(FhevmType.euint32, handle);
  }

  async function userBid(user, lotId, seat) {
    const handle = await auction.bidCipher(lotId, seat);
    return fhevm.userDecryptEuint(FhevmType.euint32, handle, auctionAddress, user);
  }

  async function expectDecryptionFailure(promise, messagePattern) {
    let error;
    try {
      await promise;
    } catch (caught) {
      error = caught;
    }
    expect(error, 'expected decryption to fail').to.exist;
    expect(String(error.message)).to.match(messagePattern);
  }

  function permutations(values) {
    if (values.length <= 1) return [values];
    return values.flatMap((value, index) => {
      const rest = values.slice(0, index).concat(values.slice(index + 1));
      return permutations(rest).map((tail) => [value].concat(tail));
    });
  }

  describe('encrypted settlement', () => {
    it('computes the winner seat and second price for distinct bids', async () => {
      const lotId = await createLot();
      await settle(lotId, [17, 42, 31, 9]);

      expect(await publicWinnerIndex(lotId)).to.equal(1n);
      expect(await publicSecondPrice(lotId)).to.equal(31n);
    });

    it('finds the winner when the highest bid is in the last seat', async () => {
      const lotId = await createLot();
      await settle(lotId, [10, 20, 30, 40]);

      expect(await publicWinnerIndex(lotId)).to.equal(3n);
      expect(await publicSecondPrice(lotId)).to.equal(30n);
    });

    it('matches plaintext Vickrey settlement for every distinct-bid permutation', async () => {
      const amounts = [10, 20, 30, 40];

      for (const bids of permutations(amounts)) {
        const lotId = await createLot();
        await settle(lotId, bids);

        const highest = Math.max(...bids);
        const expectedWinner = BigInt(bids.indexOf(highest));
        const expectedSecondPrice = BigInt(
          bids
            .slice()
            .sort((a, b) => b - a)[1]
        );

        expect(await publicWinnerIndex(lotId)).to.equal(expectedWinner);
        expect(await publicSecondPrice(lotId)).to.equal(expectedSecondPrice);
      }
    });

    it('stays within the current FHEVM transaction HCU limits during settlement', async () => {
      const lotId = await createLot();
      await submitBids(lotId, [17, 42, 31, 9]);

      const tx = await auction.closeAndReveal(lotId);
      const receipt = await tx.wait();
      const hcu = fhevm.computeTransactionHCU(receipt);

      // HCULimit.sol in @fhevm/host-contracts 0.10.0: 20m total HCU
      // per transaction and 5m sequential HCU depth per transaction.
      expect(hcu.globalHCU).to.be.lessThan(20_000_000);
      expect(hcu.maxHCUDepth).to.be.lessThan(5_000_000);
    });

    it('uses earliest-seat order as the deterministic tie-break', async () => {
      const lotId = await createLot();
      await settle(lotId, [50, 50, 20, 10]);

      expect(await publicWinnerIndex(lotId)).to.equal(0n);
      expect(await publicSecondPrice(lotId)).to.equal(50n);
    });

    it('breaks later-seat ties deterministically', async () => {
      const lotId = await createLot();
      await settle(lotId, [20, 50, 50, 10]);

      expect(await publicWinnerIndex(lotId)).to.equal(1n);
      expect(await publicSecondPrice(lotId)).to.equal(50n);
    });

    it('settles correctly when all bids are equal', async () => {
      const lotId = await createLot();
      await settle(lotId, [33, 33, 33, 33]);

      expect(await publicWinnerIndex(lotId)).to.equal(0n);
      expect(await publicSecondPrice(lotId)).to.equal(33n);
    });
  });

  describe('reveal permissions', () => {
    it('lets each bidder user-decrypt their own bid but not another bidder\'s bid', async () => {
      const lotId = await createLot();
      await settle(lotId, [17, 42, 31, 9]);

      expect(await userBid(player, lotId, 0)).to.equal(17n);
      expect(await userBid(count, lotId, 1)).to.equal(42n);
      await expectDecryptionFailure(userBid(count, lotId, 0), /not authorized to user decrypt/);
      await expectDecryptionFailure(userBid(outsider, lotId, 0), /not authorized to user decrypt/);
    });

    it('does not make losing bid ciphertexts publicly decryptable', async () => {
      const lotId = await createLot();
      await settle(lotId, [17, 42, 31, 9]);

      for (const losingSeat of [0, 2, 3]) {
        const handle = await auction.bidCipher(lotId, losingSeat);
        await expectDecryptionFailure(
          fhevm.publicDecryptEuint(FhevmType.euint32, handle),
          /not allowed for public decryption/
        );
      }
    });

    it('does not make the winning bid ciphertext publicly decryptable', async () => {
      const lotId = await createLot();
      await settle(lotId, [17, 42, 31, 9]);

      const winningBidHandle = await auction.bidCipher(lotId, 1);
      await expectDecryptionFailure(
        fhevm.publicDecryptEuint(FhevmType.euint32, winningBidHandle),
        /not allowed for public decryption/
      );

      // The two intended settlement outputs remain publicly decryptable.
      expect(await publicWinnerIndex(lotId)).to.equal(1n);
      expect(await publicSecondPrice(lotId)).to.equal(31n);
    });
  });

  describe('auction lifecycle guards', () => {
    it('lets an unassigned bidder claim the lowest open seat while bidding', async () => {
      const lotId = await auction.nextLotId();
      const latest = await ethers.provider.getBlock('latest');
      const commitment = ethers.keccak256(ethers.toUtf8Bytes('open-seat-demo'));
      const initialSeats = [count.address, braggart.address, gobbo.address, ethers.ZeroAddress];
      await auction.connect(creator).createLot(commitment, latest.timestamp + 3600, initialSeats);

      const houseSeats = [count, braggart, gobbo];
      const houseBids = [20, 30, 25];
      for (let i = 0; i < houseSeats.length; i++) {
        const encrypted = await encryptBid(houseSeats[i], houseBids[i]);
        await auction.connect(houseSeats[i]).submitBid(lotId, encrypted.handles[0], encrypted.inputProof);
      }

      const encrypted = await encryptBid(player, 64);
      await expect(auction.connect(player).submitBid(lotId, encrypted.handles[0], encrypted.inputProof))
        .to.emit(auction, 'BidSubmitted');

      expect(await auction.seatsOf(lotId)).to.deep.equal([
        count.address,
        braggart.address,
        gobbo.address,
        player.address,
      ]);

      await auction.closeAndReveal(lotId);
      expect(await publicWinnerIndex(lotId)).to.equal(3n);
      expect(await publicSecondPrice(lotId)).to.equal(30n);
    });

    it('rejects duplicate seats', async () => {
      const latest = await ethers.provider.getBlock('latest');
      const seats = [player.address, player.address, braggart.address, gobbo.address];
      await expect(
        auction.createLot(ethers.ZeroHash, latest.timestamp + 3600, seats)
      ).to.be.revertedWithCustomError(auction, 'DuplicateSeat');
    });

    it('rejects bids from non-seats and duplicate bids from a seat', async () => {
      const lotId = await createLot();
      const encryptedOutsider = await encryptBid(outsider, 10);
      await expect(
        auction.connect(outsider).submitBid(lotId, encryptedOutsider.handles[0], encryptedOutsider.inputProof)
      ).to.be.revertedWithCustomError(auction, 'NoOpenSeat');

      const first = await encryptBid(player, 10);
      await auction.connect(player).submitBid(lotId, first.handles[0], first.inputProof);
      const second = await encryptBid(player, 11);
      await expect(
        auction.connect(player).submitBid(lotId, second.handles[0], second.inputProof)
      ).to.be.revertedWithCustomError(auction, 'BidAlreadySubmitted');
    });

    it('rejects early settlement until all four bids are present', async () => {
      const lotId = await createLot();
      const encrypted = await encryptBid(player, 10);
      await auction.connect(player).submitBid(lotId, encrypted.handles[0], encrypted.inputProof);

      await expect(auction.closeAndReveal(lotId)).to.be.revertedWithCustomError(
        auction,
        'BiddingStillOpen'
      );
    });

    it('treats missing seats as zero bids after close time', async () => {
      const lotId = await createLot();
      const encrypted = await encryptBid(player, 25);
      await auction.connect(player).submitBid(lotId, encrypted.handles[0], encrypted.inputProof);

      await ethers.provider.send('evm_increaseTime', [3700]);
      await ethers.provider.send('evm_mine', []);
      await auction.closeAndReveal(lotId);

      expect(await publicWinnerIndex(lotId)).to.equal(0n);
      expect(await publicSecondPrice(lotId)).to.equal(0n);
    });

    it('does not let a missing zero-value seat win a tie', async () => {
      const lotId = await createLot();
      const encryptedZero = await encryptBid(count, 0);
      await auction.connect(count).submitBid(lotId, encryptedZero.handles[0], encryptedZero.inputProof);

      await ethers.provider.send('evm_increaseTime', [3700]);
      await ethers.provider.send('evm_mine', []);
      await auction.closeAndReveal(lotId);

      // Seat 0 is empty and therefore also zero-valued, but only seats that
      // actually submitted are eligible to win. Count is seat 1.
      expect(await publicWinnerIndex(lotId)).to.equal(1n);
      expect(await publicSecondPrice(lotId)).to.equal(0n);
    });

    it('rejects settlement when no seat has bid', async () => {
      const lotId = await createLot();
      await ethers.provider.send('evm_increaseTime', [3700]);
      await ethers.provider.send('evm_mine', []);

      await expect(auction.closeAndReveal(lotId)).to.be.revertedWithCustomError(
        auction,
        'NoBids'
      );
    });

    it('rejects bids after close time', async () => {
      const lotId = await createLot();
      await ethers.provider.send('evm_increaseTime', [3700]);
      await ethers.provider.send('evm_mine', []);

      const encrypted = await encryptBid(player, 10);
      await expect(
        auction.connect(player).submitBid(lotId, encrypted.handles[0], encrypted.inputProof)
      ).to.be.revertedWithCustomError(auction, 'BiddingClosed');
    });

    it('rejects settlement before settlement outputs exist', async () => {
      const lotId = await createLot();
      await expect(auction.winnerIndexCipher(lotId)).to.be.revertedWithCustomError(
        auction,
        'NotSettled'
      );
      await expect(auction.secondPriceCipher(lotId)).to.be.revertedWithCustomError(
        auction,
        'NotSettled'
      );
    });
  });
});
