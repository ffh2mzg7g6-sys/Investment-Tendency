/**
 * 브라우저 난수로 ID·시드를 만든다. crypto를 쓸 수 없는 환경(비보안 WebView 등)에서는 Math.random으로 대신한다.
 */

function randomUint32Array(length: number): Uint32Array {
  const out = new Uint32Array(length);
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === "function") {
    c.getRandomValues(out);
  } else {
    for (let i = 0; i < length; i += 1) out[i] = Math.floor(Math.random() * 0x100000000);
  }
  return out;
}

/** 0 ~ 2^32-1 정수 시드 */
export function randomSeed(): number {
  return randomUint32Array(1)[0]!;
}

/** 32자리 16진수 ID */
export function randomId(): string {
  return Array.from(randomUint32Array(4), (n) => n.toString(16).padStart(8, "0")).join("");
}
