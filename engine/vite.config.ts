import { defineConfig } from "vite";

export default defineConfig({
  // 플레이그라운드가 저장소의 sprites/actions/atlas.*를 사본 없이 읽도록 저장소 루트까지 연다
  server: { fs: { allow: [".."] } },
  // 빌드 산출물(dist/)은 오버레이 실행 파일에 내장하는 웹뷰 페이지 하나다 (overlay/tauri.conf.json의 frontendDist)
  build: { rolldownOptions: { input: "overlay.html" } },
});
