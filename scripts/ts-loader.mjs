/**
 * 의존성 없이 scripts/*.ts를 Node로 실행하기 위한 모듈 훅.
 * - Node 기본 타입 제거(type stripping)로 .ts를 실행한다.
 * - `@/x` 경로 별칭을 저장소 루트로 바꾼다 (tsconfig paths와 같음).
 * - 확장자 없는 상대 경로·별칭은 .ts → .tsx → /index.ts 순으로 찾는다 (bundler 해석과 같음).
 * - 속성 없는 JSON import(`import x from "./a.json"`)를 기본 내보내기로 읽는다.
 *
 * 사용: node --import ./scripts/ts-loader.mjs scripts/<file>.ts
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const candidates = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function findFile(basePath) {
  for (const suffix of candidates) {
    const p = basePath + suffix;
    if (existsSync(p) && statSync(p).isFile()) return p;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    let basePath = null;
    if (specifier.startsWith("@/")) {
      basePath = root + specifier.slice(2);
    } else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      basePath = fileURLToPath(new URL(specifier, context.parentURL));
    }
    if (basePath !== null) {
      const found = findFile(basePath);
      if (found) return { url: pathToFileURL(found).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".json")) {
      const source = readFileSync(fileURLToPath(url), "utf8");
      return { format: "module", source: `export default ${source};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
