const fs = require('node:fs');
const path = require('node:path');
const hre = require('hardhat');

/**
 * Deploy the Perfect Seal settlement contract to Ethereum Sepolia.
 *
 * Required environment:
 *   PRIVATE_KEY       deployer key, never written to disk by this script
 *   SEPOLIA_RPC_URL   optional; hardhat.config.js falls back to a public RPC
 *
 * Usage:
 *   npx hardhat run scripts/deploy-sepolia.js --network sepolia
 */
async function main() {
  const network = await hre.ethers.provider.getNetwork();
  if (Number(network.chainId) !== 11155111) {
    throw new Error(`Expected Sepolia chainId 11155111, got ${network.chainId}`);
  }

  const [deployer] = await hre.ethers.getSigners();
  if (!deployer) {
    throw new Error('No deployer signer. Set PRIVATE_KEY in the environment.');
  }

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`Network: sepolia (${network.chainId})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance: ${hre.ethers.formatEther(balance)} ETH`);

  const Factory = await hre.ethers.getContractFactory('VickreyZamaAuction');
  const auction = await Factory.deploy();
  const deploymentTx = auction.deploymentTransaction();
  console.log(`Deployment transaction: ${deploymentTx.hash}`);

  await auction.waitForDeployment();
  const address = await auction.getAddress();
  const receipt = await deploymentTx.wait();

  const record = {
    network: {
      name: 'sepolia',
      chainId: Number(network.chainId),
      explorer: 'https://sepolia.etherscan.io',
    },
    contract: {
      name: 'VickreyZamaAuction',
      address,
      deployer: deployer.address,
      deploymentTx: deploymentTx.hash,
      blockNumber: receipt.blockNumber,
      deployedAt: new Date().toISOString(),
    },
    demo: {
      openSeatIndex: 3,
      seatLabels: ['Count Veridio', 'Donna Superba', 'Il Gobbo', 'You'],
      lots: [],
    },
  };

  const outDir = path.join(__dirname, '..', 'deployments');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'sepolia.json');
  fs.writeFileSync(outFile, `${JSON.stringify(record, null, 2)}\n`);

  console.log(`VickreyZamaAuction: ${address}`);
  console.log(`Explorer: ${record.network.explorer}/address/${address}`);
  console.log(`Deployment record: ${outFile}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
