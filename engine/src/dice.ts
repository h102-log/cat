// 난수를 굴리지 않고 문자열에서 무작위 값을 고른다. 같은 입력이면 같은 그림이고, 유휴 동작의 난수(dice) 순서를 밀지 않는다.

/** 문자열에서 고른 0 이상 1 미만의 수. FNV-1a 32비트에 murmur3의 마지막 섞기를 더했다. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** lo 이상 hi 이하의 정수 하나. roll은 0 이상 1 미만이다. */
export const between = (lo: number, hi: number, roll: number) => lo + Math.floor(roll * (hi - lo + 1));
