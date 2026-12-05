import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { colors, cssVariables, palette, tradeButton } from "@/config/theme";

const globalsCss = readFileSync(
  fileURLToPath(new URL("../../app/globals.css", import.meta.url)),
  "utf8",
);

function cssVar(name: string): string | undefined {
  const match = globalsCss.match(new RegExp(`${name}:\\s*([^;]+);`));
  return match?.[1]?.trim();
}

describe("디자인 토큰 (SPEC 3장)", () => {
  it("기본 토큰 값이 SPEC과 같다", () => {
    expect(colors).toEqual({
      primary: "#3182F6",
      background: "#FFFFFF",
      backgroundSecondary: "#F4F6F8",
      textPrimary: "#191F28",
      textSecondary: "#8B95A1",
      border: "#E5E8EB",
      rise: "#F04452",
      fall: "#3182F6",
    });
  });

  it("매매 버튼 색: 매수 빨강, 매도 파랑, 관망 회색", () => {
    expect(tradeButton.buy.background).toBe("#F04452");
    expect(tradeButton.sell.background).toBe("#3182F6");
    expect(tradeButton.hold).toEqual({ background: "#F4F6F8", text: "#191F28" });
  });

  it("보조 컬러 진한 색", () => {
    expect(palette.orange.solid).toBe("#F08C00");
    expect(palette.green.solid).toBe("#12A150");
    expect(palette.purple.solid).toBe("#7C5CE6");
  });

  it("globals.css @theme 값이 config/theme.ts와 일치한다", () => {
    for (const [name, value] of Object.entries(cssVariables)) {
      expect(cssVar(name), name).toBe(value);
    }
  });
});
