// 스펙: specs/2026-12-09-livelier-resting-and-working-cats.md
// 지표 1 다양성: 같은 시드의 30분 모의 실행으로 쉬는 고양이 1마리 창과 2×2 4마리 창의 그림이 바뀌지 않은 시간 비율, 나온 유휴 동작
//    종류 수, 멈춰 있던 자세·자리의 가짓수, 같은 차례가 잇따라 나온 최대 횟수, 도구 많은 턴의 그림 가짓수를 잰다
// 지표 2 비용 상한(답): 쉬는 고양이 4마리 30분의 다시 그리기는 평균 초당 1.5회 이하다
// VITE_NYANG_VARIETY_REPORT=1을 주면 스펙의 전후 표에 옮길 값을 출력한다
//    (VITE_NYANG_VARIETY_REPORT=1 npx vitest run --silent=false tests/resting_and_working_cats_vary_within_one_and_a_half_redraws_a_second.test.ts)
import { expect, it } from "vitest";
import { measureRest, measureToolTurn, screenRate, type RestReport } from "./variety";

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const ONE = ["r1"];
const FOUR = ["r1", "r2", "r3", "r4"];
const REPORT = import.meta.env.VITE_NYANG_VARIETY_REPORT === "1";

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const fixed = (value: number, digits = 2) => value.toFixed(digits);
const span = (values: number[], digits = 2) =>
  `${fixed(mean(values), digits)} (${fixed(Math.min(...values), digits)}–${fixed(Math.max(...values), digits)})`;

it("지표 2: 쉬는 고양이 4마리 창의 30분은 시드 1–24, 배율 1·2 모두 오버레이 호스트로 세어 초당 1.5회 이하로 다시 그린다", () => {
  for (const scale of [1, 2]) {
    for (const seed of SEEDS) {
      expect(measureRest(FOUR, seed, scale).rate, `시드 ${seed}, 배율 ${scale}`).toBeLessThanOrEqual(1.5);
    }
  }
});

it("지표 2: 쉬는 고양이 1마리 창도 시드 1–24에서 초당 1.5회 이하로 다시 그린다", () => {
  for (const seed of SEEDS) expect(measureRest(ONE, seed, 1).rate, `시드 ${seed}`).toBeLessThanOrEqual(1.5);
});

it.runIf(REPORT)("지표 1·2 보고: 스펙의 전후 표에 옮길 값", () => {
  const lines: string[] = [];
  const rows = (label: string, reports: RestReport[]) => {
    lines.push(`### ${label} (시드 1–24, 배율 1, 30분)`);
    lines.push("| 값 | 평균 (최소–최대) |", "|---|---|");
    lines.push(`| 초당 다시 그리기 | ${span(reports.map((r) => r.rate))} |`);
    lines.push(`| 그림이 바뀌지 않은 1초 구간 비율 | ${span(reports.map((r) => r.still), 3)} |`);
    lines.push(`| 가장 긴 멈춤(초) | ${span(reports.map((r) => r.longest), 0)} |`);
    lines.push(`| 나온 유휴 동작 종류 수 | ${span(reports.map((r) => r.kinds), 1)} |`);
    lines.push(`| 3초 넘게 멈춰 있던 자세 가짓수 | ${span(reports.map((r) => r.poses), 1)} |`);
    lines.push(`| 3초 넘게 멈춰 있던 자리 가짓수 | ${span(reports.map((r) => r.spots), 1)} |`);
    lines.push(`| 같은 차례가 잇따라 나온 최대 횟수 | ${span(reports.map((r) => r.repeats), 1)} |`);
    lines.push(`| 차례 수 | ${span(reports.map((r) => r.turns), 1)} |`);
    lines.push("");
  };
  rows("쉬는 고양이 1마리 창", SEEDS.map((seed) => measureRest(ONE, seed, 1)));
  rows("2×2 4마리 창", SEEDS.map((seed) => measureRest(FOUR, seed, 1)));
  const turn = measureToolTurn();
  lines.push(`### 도구 많은 턴 (142초, variety.ts의 TOOL_TURN)`);
  lines.push(`그림 가짓수 ${turn.pictures}(고양이 그림 ${turn.cat}), 턴 동안 다시 그리기 ${turn.changes}회`, "");
  lines.push("### 2×2 4마리 창 시드별 초당 다시 그리기 (오버레이 호스트 / 예산 테스트 호스트 144Hz)");
  lines.push("| 시드 | 배율 1 | 배율 2 | 144Hz 배율 1 | 144Hz 배율 2 |", "|---|---|---|---|---|");
  const table = SEEDS.map((seed) => [1, 2].map((scale) => measureRest(FOUR, seed, scale).rate).concat([1, 2].map((scale) => screenRate(FOUR, seed, scale))));
  table.forEach((row, i) => lines.push(`| ${SEEDS[i]} | ${row.map((value) => fixed(value)).join(" | ")} |`));
  lines.push(`| 평균 | ${[0, 1, 2, 3].map((c) => fixed(mean(table.map((row) => row[c])))).join(" | ")} |`);
  lines.push(`| 최대 | ${[0, 1, 2, 3].map((c) => fixed(Math.max(...table.map((row) => row[c])))).join(" | ")} |`);
  console.log(lines.join("\n"));
}, 600_000);
