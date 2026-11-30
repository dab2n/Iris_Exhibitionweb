// Iris 웹(127.0.0.1:8787/notes/) 화면 녹화 → 시나리오 Web 05-02·05-03·05-06 영상, 05-04·05-05 정지 화면
// node tools/uirec.mjs [장면...]   결과: rec/<장면>.mp4 (2배 해상도, 50fps), rec/<장면>.png
// 헤드리스 크롬(playwright 캐시) + CDP 스크린캐스트. 커서는 페이지에 그린 화살표.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const OUT = path.join(ROOT, 'rec'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = os.homedir() + '/Library/Caches/ms-playwright/chromium-1223/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL0 = 'http://127.0.0.1:8787/notes/', MEET = URL0 + '#/m/2026-06-15';
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 느리게 찍기: 페이지 시간(타이머·rAF·CSS 애니메이션·미디어)을 SLOW 배로 늦춰 찍고, 영상으로 만들 때 다시 빠르게 → 실시간 캡처가 느려도 50fps
const SLOW = +(process.env.SLOW || 0.25);
const wait = ms => sleep(ms / SLOW);
const TIME = `(() => { const R = ${SLOW}; const pn = performance.now.bind(performance), dn = Date.now, T0 = pn(), D0 = dn();
  const now = () => T0 + (pn() - T0) * R; performance.now = now; Date.now = () => D0 + (dn() - D0) * R;
  const st = setTimeout, si = setInterval; window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / R, ...a); window.setInterval = (f, ms, ...a) => si(f, (ms || 0) / R, ...a);
  const raf = requestAnimationFrame; window.requestAnimationFrame = f => raf(() => f(now()));
  const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate');
  Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', { get() { return this.__pr || 1; }, set(v) { this.__pr = v; d.set.call(this, v * R); } });
  const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { d.set.call(this, (this.__pr || 1) * R); return pl.call(this); }; })();`;

const CURSOR = `(() => { if (location.port === '8787') { const seed = { 'mn.tip.zoom': '1', 'mn.tip.follow': '1', 'mn.project': '"newton"', 'mn.mode.newton': '"my"' };
  for (const k in seed) if (localStorage.getItem(k) === null) localStorage.setItem(k, seed[k]); }  // 처음 보는 사람용 안내 팝업 끔
  const c = document.createElement('div'); c.id = '__cur';
  c.innerHTML = '<svg width="22" height="30" viewBox="0 0 22 30"><path d="M2 2 L2 24 L7.5 18.8 L11.4 27.6 L15 26 L11.2 17.4 L18.6 17.4 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { display: 'none', position: 'fixed', left: '0', top: '0', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(-2px,-2px)', filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,.35))' });
  const put = () => document.documentElement && !c.isConnected && document.documentElement.appendChild(c);
  addEventListener('mousemove', e => { put(); c.style.display = ''; c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  addEventListener('DOMContentLoaded', put); })();`;

async function main(scenes) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'uirec-'));
  const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9339', `--user-data-dir=${prof}`, '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=1440,900', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
  try {
    let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); ver = await fetch('http://127.0.0.1:9339/json/list').then(r => r.json()).catch(() => null); }
    const ws = new WebSocket(ver.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const pend = new Map(), on = {};
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (on[d.method]) on[d.method](d.params); };
    const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; if (process.env.DBG) console.error(method);
      const to = setTimeout(() => rej(new Error('시간 초과 ' + method)), 20000); const r0 = res; res = v => { clearTimeout(to); r0(v); }; pend.set(i, d => d.error ? rej(new Error(method + ' ' + d.error.message)) : res(d.result)); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async expr => (await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
    await cdp('Page.enable'); await cdp('Page.bringToFront'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true }); await cdp('Page.addScriptToEvaluateOnNewDocument', { source: CURSOR }); await cdp('Animation.enable');

    let mx = 720, my = 450;
    const mouse = (type, x, y, extra = {}) => cdp('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, ...extra });
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    async function move(x, y, ms = 700) { const x0 = mx, y0 = my, n = Math.max(2, Math.round(ms / 16));
      for (let i = 1; i <= n; i++) { const t = ease(i / n); await mouse('mouseMoved', x0 + (x - x0) * t, y0 + (y - y0) * t); await wait(ms / n); } mx = x; my = y; }
    async function click(x, y, ms) { await move(x, y, ms); await wait(180); await mouse('mousePressed', x, y); await wait(90); await mouse('mouseReleased', x, y); }
    // 글자로 요소 찾기: 보이는 것 중 가장 작은 것의 가운데
    const find = (text, sel = '*') => ev(`(() => { const docs = [[document, 0, 0]];
      for (const f of document.querySelectorAll('iframe')) { try { const b = f.getBoundingClientRect(); if (b.width && f.contentDocument) docs.push([f.contentDocument, b.left, b.top]); } catch (e) {} }
      const r = docs.flatMap(([d, ox, oy]) => [...d.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.textContent.includes(${JSON.stringify(text)}))
        .map(e => { const b = e.getBoundingClientRect(); return [b.width * b.height, ox + b.left + b.width / 2, oy + b.top + b.height / 2, b]; }))
        .filter(([a, x, y, b]) => a > 0 && y > 0 && y < innerHeight && x > 0 && x < innerWidth).sort((a, b) => a[0] - b[0])[0];
      return r ? [r[1], r[2]] : null; })()`);
    async function clickText(text, sel, ms, dx = 0, dy = 0) { const p = await find(text, sel); if (!p) throw new Error('없음: ' + text); await click(p[0] + dx, p[1] + dy, ms); }
    async function wheel(x, y, total, ms) {  // (x,y) 아래 스크롤 칸을 페이지 안에서 부드럽게 내림(헤드리스에서 휠 입력이 멈춤)
      await ev(`new Promise(done => { let e = document.elementFromPoint(${x}, ${y}); while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
        e = e || document.scrollingElement; const y0 = e.scrollTop, t0 = performance.now(), E = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        (function f(now) { const t = Math.min(1, (now - t0) / ${ms}); e.scrollTop = y0 + ${total} * E(t); t < 1 ? requestAnimationFrame(f) : done(1); })(t0); })`); }

    let timeScript = null;
    async function open(url, w, h) {
      const { windowId } = await cdp('Browser.getWindowForTarget');
      await cdp('Browser.setWindowBounds', { windowId, bounds: { width: w, height: h } }); await sleep(300);
      const [iw, ih] = await ev('[innerWidth, innerHeight]');  // 창 테두리만큼 보정
      if (iw !== w || ih !== h) await cdp('Browser.setWindowBounds', { windowId, bounds: { width: 2 * w - iw, height: 2 * h - ih } });
      await cdp('Page.navigate', { url: 'about:blank' }); await sleep(200);
      if (!timeScript) timeScript = (await cdp('Page.addScriptToEvaluateOnNewDocument', { source: TIME })).identifier;
      await cdp('Page.navigate', { url }); await wait(2500);
      await cdp('Animation.setPlaybackRate', { playbackRate: SLOW });
      await ev(`document.fonts.ready.then(() => 1)`); await mouse('mouseMoved', mx, my); await wait(400);
    }
    async function record(name, fn) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uirec-f-')); const frames = [];
      on['Page.screencastFrame'] = p => { const f = path.join(dir, String(frames.length).padStart(5, '0') + '.jpg');
        fs.writeFileSync(f, Buffer.from(p.data, 'base64')); frames.push([f, p.metadata.timestamp]); cdp('Page.screencastFrameAck', { sessionId: p.sessionId }); };
      await cdp('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 4000, maxHeight: 4000, everyNthFrame: 1 });
      await wait(300); await fn(); await wait(100);
      const tEnd = Date.now() / 1000; await cdp('Page.stopScreencast'); await sleep(300);
      // 프레임마다 다음 프레임까지 길이로 → 50fps 고정
      const t0 = frames[0][1]; let list = '';
      frames.forEach(([f, t], i) => { const nx = i + 1 < frames.length ? frames[i + 1][1] : Math.max(t + 0.02, tEnd);
        list += `file '${f}'\nduration ${(nx - t).toFixed(4)}\n`; });
      list += `file '${frames.at(-1)[0]}'\n`; fs.writeFileSync(path.join(dir, 'list.txt'), list);
      execFileSync('nice', ['-n', '19', 'ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
        '-fps_mode', 'cfr', '-r', '50', '-c:v', 'libx264', '-crf', '12', '-preset', 'slow', '-threads', '3', '-vf', `setpts=PTS*${SLOW},crop=trunc(iw/2)*2:trunc(ih/2)*2:0:0`, '-pix_fmt', 'yuv420p', path.join(OUT, name + '.mp4')]);
      fs.copyFileSync(frames.at(-1)[0], path.join(OUT, name + '-last.png'));
      console.log(name, frames.length, 'frames', ((tEnd - t0) * SLOW).toFixed(1) + 's', (frames.length / ((tEnd - t0) * SLOW)).toFixed(0) + 'fps'); fs.rmSync(dir, { recursive: true });
    }
    const shot = async name => fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    const hideCursor = v => ev(`[document, ...[...document.querySelectorAll('iframe')].map(f => { try { return f.contentDocument; } catch (e) {} })].forEach(d => { const c = d && d.getElementById('__cur'); if (c) c.style.opacity = '${v ? 0 : 1}'; })`);  // 플로우 맵은 iframe 안 → 거기 커서도

    const S = {
      // 홈 → 최근 회의 '1주차 회의' 열기
      '05-02': async () => { mx = 900; my = 520; await open(URL0, 1512, 979);
        await record('05-02', async () => { await wait(900); await clickText('1주차 회의', 'a[href="#/m/2026-06-15"]', 1100); await wait(3200); }); },
      // 요약을 내려 읽다가 플로우 맵으로
      '05-03': async () => { mx = 1000; my = 520; await open(MEET, 1680, 1050);
        await record('05-03', async () => { await wait(700); await wheel(1000, 480, 900, 2600); await wait(900);
          await clickText('플로우 맵', 'button,a,[role=tab],div,span', 900); await wait(3000); }); },
      // 안건 확대 → 의견 카드 누르면 원문이 그 자리로 가서 재생
      '05-06': async () => { mx = 1000; my = 560; await open(MEET + '/map', 1680, 1050);
        await record('05-06', async () => { await wait(700); await clickText('사용자 여정별 필요 기능', '*', 900); await wait(1600);
          await clickText('워밍업', '*', 800); await wait(4500); }); },
      // 정지 화면: 요약 안건별(05-04), 안건 확대(05-05)
      '05-04': async () => { await open(MEET, 1680, 1050); await hideCursor(true);
        await ev(`(() => { const h = [...document.querySelectorAll('*')].find(e => e.children.length === 0 && /논의 쟁점|안건별/.test(e.textContent)); if (h) h.scrollIntoView({ block: 'start' }); return !!h; })()`);
        await wait(800); await shot('05-04'); },
      '05-05': async () => { mx = 1300; my = 600; await open(MEET + '/map', 1680, 1050); await hideCursor(true);
        await clickText('사용자 여정별 필요 기능', '*', 10); await wait(2000); await mouse('mouseMoved', 1300, 600); await hideCursor(true); await shot('05-05'); },
    };
    // 시나리오 Mobile 06(05-16) 에이전틱 넛지: 발표 웹(~/IRIS-presentation) 36→37→38장(버뮤다)을 그대로 찍음
    const key = k => cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: 39 }).then(() => cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: 39 }));
    S['05-16'] = async () => { await open('file://' + os.homedir() + '/IRIS-presentation/index.html#36', 1920, 1080); await hideCursor(true);
      await record('05-16', async () => { await wait(2600); await key('ArrowRight'); await wait(2800); await key('ArrowRight'); await wait(3800); }); };
    S.probe = async () => { for (const [w, h] of [[1920, 1200], [1680, 1050]]) { for (const u of [URL0, MEET, MEET + '/map']) {
      await open(u, w, h); await hideCursor(true); await shot(`probe-${w}-${u.split('/').pop() || 'home'}`); } } };
    S.gprobe = async () => { await open(URL0, 1512, 812); await ev(`document.querySelectorAll('a[href*="mail.google.com"]').forEach(a => a.removeAttribute('target'))`);
      const p = await ev(`(() => { const b = document.querySelector('a[href*="mail.google.com"]').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
      await click(p[0], p[1], 300); await sleep(6000); await hideCursor(true); await shot('gprobe'); console.log(await ev('location.host + location.pathname')); };
    for (const s of scenes.length ? scenes : Object.keys(S)) await S[s]();
    ws.close();
  } finally { ch.kill('SIGKILL'); await sleep(300); fs.rmSync(prof, { recursive: true, force: true }); }
}
main(process.argv.slice(2)).catch(e => { console.error(e); process.exit(1); });
