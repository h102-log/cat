// 실험 11의 끝까지 이어 보기(broker.sh)가 쓴다. 브로커 ws에 붙어 받은 메시지를 한 줄씩 남긴다.
// 사용: node listen.mjs <port> <token> <기록 파일>
import { appendFileSync } from "node:fs";

const [port, token, out] = process.argv.slice(2);
const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${token}`);
ws.onmessage = (event) => appendFileSync(out, `${JSON.stringify({ t: Date.now(), msg: JSON.parse(event.data) })}\n`);
ws.onclose = () => process.exit(0);
ws.onerror = () => process.exit(1);
