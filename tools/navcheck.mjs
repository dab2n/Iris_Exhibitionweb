// 전시 웹 장 넘김 중 상단 메뉴 띠가 검게 깜빡이는지: 헤드리스 크롬으로 → 끝까지, ← 처음까지 넘기며 스크린캐스트 프레임을 모두 저장
// node tools/navcheck.mjs [URL] [출력폴더]   → 출력폴더/NNNNN.jpg + frames.json([파일, 시각, 장 번호])
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const URL = process.argv[2] || 'https://dab2n.github.io/Iris_Exhibitionweb/', OUT = process.argv[3] || 'navcheck'; fs.mkdirSync(OUT, { recursive: true });
const CHROME = os.homedir() + '/Library/Caches/ms-playwright/chromium-1223/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'navck-'));
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9341', `--user-data-dir=${prof}`, '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1920,1080', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank'], { stdio: 'ignore' });
try {
  let t; for (let i = 0; i < 60 && !(t && t.find(x => x.type === 'page')); i++) { await sleep(250); t = await fetch('http://127.0.0.1:9341/json/list').then(r => r.json()).catch(() => null); }
  const ws = new WebSocket(t.find(x => x.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map(), on = {};
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } else if (on[d.method]) on[d.method](d.params); };
  const cdp = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async e => (await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result.value;
  await cdp('Page.enable'); const { windowId } = await cdp('Browser.getWindowForTarget');
  await cdp('Browser.setWindowBounds', { windowId, bounds: { width: 1920, height: 1080 } }); await sleep(300);
  const [iw, ih] = await ev('[innerWidth, innerHeight]'); if (iw !== 1920 || ih !== 1080) await cdp('Browser.setWindowBounds', { windowId, bounds: { width: 3840 - iw, height: 2160 - ih } });
  if (process.env.SLOWNET) { await cdp('Network.enable'); await cdp('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: +process.env.SLOWNET * 125000, uploadThroughput: 500000 }); }  // SLOWNET=Mbps
  await cdp('Page.navigate', { url: URL }); await sleep(+(process.env.WAIT0 || 5000));
  const frames = []; let curSlide = 0;
  on['Page.screencastFrame'] = p => { const f = path.join(OUT, String(frames.length).padStart(5, '0') + '.jpg'); fs.writeFileSync(f, Buffer.from(p.data, 'base64')); frames.push([f, p.metadata.timestamp, curSlide]); cdp('Page.screencastFrameAck', { sessionId: p.sessionId }); };
  await cdp('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 });
  const n = await ev('slides.length'); const key = k => cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: k === 'ArrowRight' ? 39 : 37 }).then(() => cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: k === 'ArrowRight' ? 39 : 37 }));
  const DWELL = +(process.env.DWELL || 1600);
  if (process.env.SCEN === 'onto') {  // 온톨로지 장: 이전 장 → 들어와 끝까지, 앱 열고 닫기, 다음 장 → 다시 뒤로
    const i = await ev(`slides.findIndex(s => s.key === ONTO_SLIDE)`); const step = async (e, ms, s) => { await ev(e); curSlide = s; await sleep(ms); };
    await step(`go(${i - 1})`, 2500, i - 1); await step(`go(${i})`, 22000, i); await step(`openOnto()`, 6000, 100); await step(`closeOnto()`, 3000, i);
    await step(`go(${i + 1})`, 3000, i + 1); await step(`go(${i})`, 8000, i); await step(`go(${i - 1})`, 3000, i - 1);
    await cdp('Page.stopScreencast'); await sleep(300); fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify({ keys: await ev('slides.map(s => s.key)'), frames })); console.log(frames.length, 'frames'); ws.close(); ch.kill('SIGKILL'); process.exit(0); }
  if (process.env.SCEN === 'manual') {  // 스크롤 장에서 손으로 움직인 뒤(수동 모드) 앞뒤로 나가기
    for (const k of await ev(`Object.keys(CAM)`)) { const i = await ev(`slides.findIndex(s => s.key === '${k}')`);
      for (const d of [1, -1]) { await ev(`go(${i})`); curSlide = i; await sleep(2500); await ev(`manual(slides[${i}])`); await sleep(800); await ev(`go(${i + d})`); curSlide = i + d; await sleep(1500); } }
    await cdp('Page.stopScreencast'); await sleep(300); fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify({ keys: await ev('slides.map(s => s.key)'), frames })); console.log(frames.length, 'frames'); ws.close(); process.exit(0); }
  for (let i = 1; i < n; i++) { await ev(`go(${i})`); curSlide = i; await sleep(DWELL); }        // 다음
  for (let i = n - 2; i >= 0; i--) { await ev(`go(${i})`); curSlide = i; await sleep(DWELL); }    // 이전
  await cdp('Page.stopScreencast'); await sleep(300);
  fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify({ keys: await ev('slides.map(s => s.key)'), frames }));
  console.log(frames.length, 'frames', n, 'slides'); ws.close();
} finally { ch.kill('SIGKILL'); await sleep(300); fs.rmSync(prof, { recursive: true, force: true }); }
