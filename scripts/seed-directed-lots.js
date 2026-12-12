const fs = require('node:fs');
const path = require('node:path');
const { randomInt } = require('node:crypto');
const hre = require('hardhat');

/**
 * Directed seeding for the Perfect Seal table.
 *
 * Unlike seed-demo-lots.js, each lot is directed: house bids are drawn with
 * personality logic scaled to the lot estimate, and the PUBLIC performance
 * (posture + hunger facts, never plaintexts) is persisted in the deployment
 * record. Tells onchain therefore genuinely correlate with the encrypted
 * bids because they were derived from them at the one moment anyone knew
 * them. Posture narrows a distribution; it never reveals a number.
 *
 * Epistemic rules kept intact:
 *  - plaintext bids are never written anywhere
 *  - posture is a coarse leak (strong/weak), the same leak a player at a
 *    real table would get by watching behaviour
 *
 * Usage:
 *   SEED_PRIVATE_KEY=0x... npx hardhat run scripts/seed-directed-lots.js --network sepolia
 */

const LOT_CATALOG = [
  {
    title: 'The Cartographer’s Pearl Astrolabe',
    estimate: 64,
    note: 'Complete, perhaps too complete. One silver ring is newer than its brothers.',
    prestige: true,
  },
  {
    title: 'Seventeen Letters of a Cardinal',
    estimate: 52,
    note: 'The wax is unbroken. The numbering is not.',
  },
  {
    title: 'A Mourning Fan of Black Lace',
    estimate: 43,
    note: 'Vanity survived the mourning. So did a hidden monogram.',
  },
  {
    title: 'The Lion’s Milk-Venetian Clock',
    estimate: 71,
    note: 'It strikes thirteen when the lagoon fog is thick.',
    prestige: true,
  },
  {
    title: 'A Reliquary Without a Saint',
    estimate: 38,
    note: 'Empty reliquaries are common. Empty ones this heavy are not.',
  },
];

function normalizeKey(key, label) {
  if (!key) return null;
  const trimmed = key.trim();
  const withPrefix = trimmed.startsWith('0x') ? trimmed : `0x${trimmed}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(withPrefix)) {
    throw new Error(`${label} must be a 32-byte hex private key`);
  }
  return withPrefix;
}

function deriveHouseKey(masterKey, index) {
  return hre.ethers.keccak256(
    hre.ethers.solidityPacked(
      ['bytes32', 'string'],
      [masterKey, `vickrey-perfect-seal-directed-house-${index}`]
    )
  );
}

// Personality engine — mirrors the practice table, scaled to estimate.
// Returns { plaintext, performance } where performance is the only part
// that may be persisted.
function directedBid(characterIndex, estimate, prestige) {
  const est = Math.max(10, estimate);
  const r = (lo, hi) => randomInt(Math.round(lo * 100), Math.round(hi * 100) + 1) / 100;
  if (characterIndex === 0) {
    // Count Veridio: disciplined shade, occasionally exacting.
    const proportion = r(0.86, 0.95);
    const plaintext = Math.max(5, Math.round(est * proportion));
    return {
      plaintext,
      performance: { posture: proportion >= 0.9 ? 'strong' : 'weak' },
    };
  }
  if (characterIndex === 1) {
    // Donna Superba: prestige hunger when the lot feeds her name.
    const prestigeHungry = Boolean(prestige) && randomInt(100) < 55;
    const proportion = prestigeHungry ? r(1.12, 1.4) : r(0.72, 0.9);
    const plaintext = Math.max(5, Math.round(est * proportion));
    return {
      plaintext,
      performance: { posture: proportion >= 0.85 ? 'strong' : 'weak', prestigeHungry },
    };
  }
  // Il Gobbo: predatory underbidder, sometimes lunging when he smells weakness.
  const lunging = randomInt(100) < 25;
  const proportion = lunging ? r(0.9, 1.02) : r(0.74, 0.88);
  const plaintext = Math.max(5, Math.round(est * proportion));
  return {
    plaintext,
    performance: { posture: proportion >= 0.82 ? 'strong' : 'weak' },
  };
}

function parseEvent(receipt, contract, eventName) {
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed && parsed.name === eventName) return parsed;
    } catch (_) {
      // Not every log belongs to this contract/interface.
    }
  }
  return null;
}

async function main() {
  const network = await hre.ethers.provider.getNetwork();
  if (Number(network.chainId) !== 11155111) {
    throw new Error(`Expected Sepolia chainId 11155111, got ${network.chainId}`);
  }

  const [seeder] = await hre.ethers.getSigners();
  if (!seeder) throw new Error('No seeder signer. Set SEED_PRIVATE_KEY or PRIVATE_KEY.');

  const deploymentFile = path.join(__dirname, '..', 'deployments', 'sepolia.json');
  const record = JSON.parse(fs.readFileSync(deploymentFile, 'utf8'));
  const contractAddress = record.contract && record.contract.address;
  if (!contractAddress) throw new Error('deployments/sepolia.json has no contract.address');

  const masterKey = normalizeKey(process.env.SEED_PRIVATE_KEY || process.env.PRIVATE_KEY, 'SEED_PRIVATE_KEY');
  const provider = hre.ethers.provider;
  const auction = await hre.ethers.getContractAt('VickreyZamaAuction', contractAddress, seeder);
  const houseWallets = [0, 1, 2].map((index) =>
    new hre.ethers.Wallet(deriveHouseKey(masterKey, index), provider)
  );

  const lotCount = Math.max(1, Number(process.env.DEMO_LOT_COUNT || 5));
  const closeHours = Math.max(1, Number(process.env.DEMO_LOT_CLOSE_HOURS || 720));
  const fee = await provider.getFeeData();
  const gasPrice = fee.gasPrice || hre.ethers.parseUnits('1.5', 'gwei');
  const perBidUpperBound = 450000n * gasPrice;
  const desiredHouseBalance = perBidUpperBound * BigInt(lotCount) + hre.ethers.parseEther('0.00002');

  const seederBalance = await provider.getBalance(seeder.address);
  console.log(`Contract: ${contractAddress}`);
  console.log(`Seeder: ${seeder.address} (balance ${hre.ethers.formatEther(seederBalance)} ETH)`);
  console.log(`Creating ${lotCount} directed lot(s), closing in ${closeHours}h. Plaintexts will not be recorded.`);

  for (const wallet of houseWallets) {
    const balance = await provider.getBalance(wallet.address);
    if (balance < desiredHouseBalance) {
      const topUp = desiredHouseBalance - balance;
      const tx = await seeder.sendTransaction({ to: wallet.address, value: topUp });
      console.log(`Funding house wallet ${wallet.address}: ${tx.hash}`);
      await tx.wait();
    }
  }

  const sdk = await import('@zama-fhe/relayer-sdk/node');
  const instance = await sdk.createInstance({
    ...sdk.SepoliaConfig,
    network: hre.network.config.url,
  });

  if (!record.demo) {
    record.demo = { openSeatIndex: 3, seatLabels: ['Count Veridio', 'Donna Superba', 'Il Gobbo', 'You'], lots: [] };
  }
  if (!Array.isArray(record.demo.lots)) record.demo.lots = [];

  for (let i = 0; i < lotCount; i++) {
    const predictedLotId = await auction.nextLotId();
    const catalogEntry = LOT_CATALOG[Number(predictedLotId) % LOT_CATALOG.length];
    const latestBlock = await provider.getBlock('latest');
    const closeTime = latestBlock.timestamp + closeHours * 3600;
    const seats = [houseWallets[0].address, houseWallets[1].address, houseWallets[2].address, hre.ethers.ZeroAddress];
    const commitment = hre.ethers.keccak256(
      hre.ethers.toUtf8Bytes(
        JSON.stringify({
          game: 'vickrey-perfect-seal',
          contract: contractAddress,
          lotId: Number(predictedLotId),
          title: catalogEntry.title,
          estimate: catalogEntry.estimate,
          directed: true,
        })
      )
    );

    const createTx = await auction.createLot(commitment, closeTime, seats);
    const createReceipt = await createTx.wait();
    const created = parseEvent(createReceipt, auction, 'LotCreated');
    const lotId = created ? Number(created.args.lotId) : Number(predictedLotId);
    console.log(`Lot ${lotId} created: ${createTx.hash}`);

    const bidRecords = [];
    const performance = {};
    const names = ['count', 'donna', 'gobbo'];
    for (let seat = 0; seat < 3; seat++) {
      const wallet = houseWallets[seat];
      const directed = directedBid(seat, catalogEntry.estimate, catalogEntry.prestige);
      performance[names[seat]] = directed.performance;
      const input = instance.createEncryptedInput(contractAddress, wallet.address);
      input.add32(directed.plaintext);
      const encrypted = await input.encrypt();
      const handle = hre.ethers.hexlify(encrypted.handles[0]);
      const proof = hre.ethers.hexlify(encrypted.inputProof);
      const bidTx = await auction.connect(wallet).submitBid(lotId, handle, proof);
      const bidReceipt = await bidTx.wait();
      bidRecords.push({
        seat,
        bidder: wallet.address,
        cipher: handle,
        txHash: bidReceipt.hash,
        blockNumber: bidReceipt.blockNumber,
      });
      console.log(`Lot ${lotId} seat ${seat} encrypted bid submitted: ${bidTx.hash}`);
      // plaintext is dropped here and exists nowhere else.
    }

    record.demo.lots.push({
      lotId,
      title: catalogEntry.title,
      estimate: catalogEntry.estimate,
      note: catalogEntry.note,
      prestige: Boolean(catalogEntry.prestige),
      commitment,
      closeTime,
      openSeatIndex: 3,
      seats,
      createdTx: createTx.hash,
      createdBlock: createReceipt.blockNumber,
      seededBidCount: 3,
      houseBidCiphers: bidRecords,
      performance,
      directed: true,
    });
  }

  record.demo.updatedAt = new Date().toISOString();
  fs.writeFileSync(deploymentFile, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`Deployment record updated: ${deploymentFile}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
