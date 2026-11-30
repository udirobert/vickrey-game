// Real commit-reveal. Not theatre.
//
// The primitive: at seal time, hash(bid ‖ nonce ‖ round ‖ bidder) is
// published into the lion's mouth — immutable, hidden. At reveal, the
// envelope is opened and anyone may recompute the hash. If the contents
// were substituted, verification fails. Always. Mechanically.
//
// The honest nuance the game teaches: detection is certain *when someone
// verifies*. It is not automatic. The social layer — accusations,
// inquisitorial audits — decides what gets checked. A substitution that
// is never verified stands. That is vickrey's real claim: the seal does
// not prevent tampering; it makes tampering detectable.

export async function sha256hex(text) {
  const data = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function makeNonce(rng) {
  return Math.floor(rng.next() * 0xffffffff).toString(16).padStart(8, '0');
}

async function commitment(bid, nonce, round, bidderId) {
  return sha256hex(`${bid}|${nonce}|r${round}|${bidderId}`);
}

// Seal a bid: returns the published commitment (goes in the lion's mouth)
// and the secret opening (bid + nonce) the bidder keeps.
export async function seal(bid, nonce, round, bidderId) {
  const hash = await commitment(bid, nonce, round, bidderId);
  return {
    published: hash,            // immutable, in the mouth
    opening: { bid, nonce },    // the true contents
  };
}

// Open an envelope at reveal: given the published commitment and the
// disclosed contents, verify. This is the act the whole game turns on.
export async function openAndVerify(published, opening, round, bidderId) {
  const recompute = await commitment(opening.bid, opening.nonce, round, bidderId);
  return {
    ok: recompute === published,
    recompute,
    published,
  };
}

export function shortHash(hash) {
  return hash ? hash.slice(0, 8) : '—';
}
