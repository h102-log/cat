import { defineConfig } from "vite";

export default defineConfig({
  // 플레이그라운드가 저장소의 sprites/actions/atlas.*를 사본 없이 읽도록 저장소 루트까지 연다
  server: { fs: { allow: [".."] } },
});
