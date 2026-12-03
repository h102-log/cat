/** 전체 프레임을 반복 재생할 때 경과 시간 elapsedMs에 보일 프레임 번호. 시작 전(음수)에는 첫 프레임이다. */
export function frameAt(frames: number, frameMs: number, elapsedMs: number): number {
  return Math.floor(Math.max(0, elapsedMs) / frameMs) % frames;
}
