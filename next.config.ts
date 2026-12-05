import type { NextConfig } from "next";

/**
 * 앱인토스 WebView 대비 정적 빌드 (SPEC 14장)
 * - SSR, API Routes, 서버 액션, 미들웨어를 쓰지 않는다.
 * - next/image 최적화를 끈다 (정적 export에서는 최적화 서버가 없다).
 * - 동적 경로 대신 쿼리 파라미터를 쓴다 (예: /report?id=...).
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
