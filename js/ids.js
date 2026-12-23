export function createId() {
  const randomWords = new Uint32Array(2);
  globalThis.crypto.getRandomValues(randomWords);
  const id = (BigInt(randomWords[0] & 0x001fffff) << 32n) | BigInt(randomWords[1]);
  return Number(id) || Date.now();
}
