// Records the portrait (9:16) promo videos from the real app, frame by frame,
// and writes the narration script timed to each one.
// 1. npm run build && npx vite preview --port 4173
// 2. node scripts/promo-videos.cjs <pricing|modeling|using> [out folder] [--draft] [--clean]
//    --photo=<jpg> bounces a 3:4 portrait in over the greeting (kept out of the repo).
//    --draft is quick and rough; --clean leaves the narration captions off.
// Needs Playwright with Chromium, and ffmpeg.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:4173';
const [which, outDir = 'promo'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const DRAFT = process.argv.includes('--draft');
const PHOTO = (process.argv.find((a) => a.startsWith('--photo=')) || '').slice(8);
const CLEAN = process.argv.includes('--clean');
const FPS = DRAFT ? 6 : 30;
const APP = { w: 390, h: 560 }; // the phone screen inside the video
// The stage is 540 × 960: headline on top, the phone in this window, then the
// narration. Below about 800 TikTok puts its own text.
const WIN = { top: 142, bottom: 650 };
const CENTER = { x: 270, y: (WIN.top + WIN.bottom) / 2 }; // where the camera's focus lands
const WORDS_PER_SEC = 2.6;

const STAGE = `<!doctype html><meta name=viewport content="width=540"><style>
*{box-sizing:border-box}html,body{margin:0;width:540px;height:960px;overflow:hidden;font-family:Inter,system-ui,sans-serif}
body{background:radial-gradient(120% 70% at 50% 35%,#1d5788 0,#123a5c 45%,#0a2238 100%)}
#phone{position:absolute;left:0;top:0;width:${APP.w}px;height:${APP.h}px;transform-origin:0 0;border-radius:26px;overflow:hidden;box-shadow:0 0 0 5px #0a1826,0 0 0 6.5px #35516b,0 26px 60px #0009}
iframe{border:0;width:100%;height:100%;display:block;background:#f4f1ea}
#scrim{position:absolute;inset:0 0 auto 0;height:${WIN.top + 12}px;background:linear-gradient(#0f3352 88%,#0f335200)}
#base{position:absolute;inset:${WIN.bottom - 4}px 0 0 0;background:linear-gradient(#0c294100,#0c2941 12px,#0a2238)}
#me{position:absolute;left:90px;top:156px;width:360px;height:480px;border-radius:26px;border:6px solid #fff;background-size:cover;background-position:center;box-shadow:0 24px 60px #000a;opacity:0;pointer-events:none}
#say{position:absolute;left:52px;right:52px;top:${WIN.bottom + 8}px;height:142px;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:700;font-size:28px;line-height:1.22;letter-spacing:-.4px;color:#b4c8d9;text-wrap:balance}
#say i{font-style:normal}#say .on{color:#ffb04a}#say .done{color:#fff}
#cap{position:absolute;left:30px;right:30px;top:58px;height:78px;display:flex;align-items:center;justify-content:center;text-align:center;color:#fff;font-weight:800;font-size:34px;line-height:1.1;letter-spacing:-.8px;text-wrap:balance}
#cap,#scrim,#base,#say,#end,#finger,#ring{pointer-events:none}
#cap b{color:#f6a53a;font-weight:800}
#finger{position:absolute;left:-23px;top:-23px;width:46px;height:46px;border-radius:50%;background:#ffffffb8;border:3px solid #e8912d;box-shadow:0 5px 16px #0007}
#ring{position:absolute;left:-23px;top:-23px;width:46px;height:46px;border-radius:50%;border:4px solid #e8912d}
#end{position:absolute;inset:0;background:radial-gradient(120% 70% at 50% 35%,#1d5788 0,#123a5c 45%,#0a2238 100%);color:#fff;text-align:center;opacity:0}
#end .pic{position:absolute;left:45px;top:178px;width:450px;height:270px;border-radius:22px;background-size:cover;background-position:center;box-shadow:0 20px 50px #0008}
#end h1{position:absolute;left:30px;right:30px;top:62px;font-size:44px;line-height:1.06;letter-spacing:-1.2px;margin:0;font-weight:800;text-wrap:balance}
#end .url{position:absolute;left:45px;width:450px;top:474px;background:#e8912d;color:#10273c;font-weight:800;font-size:32px;letter-spacing:-.6px;padding:20px 0;border-radius:18px}
#end p{position:absolute;left:45px;right:45px;top:566px;font-size:19px;line-height:1.4;margin:0;color:#cfe0ee}
</style><div id=phone><iframe id=app src="/"></iframe></div><div id=ring></div><div id=finger></div><div id=scrim></div><div id=base></div><div id=me></div><div id=cap></div>
<div id=end><h1></h1><div class=pic></div><div class=url>design.guyanaframe.com</div><p>Prices are estimates, subject to contractor review.</p></div><div id=say></div>
<script>window.draw=(s)=>{const $=(q)=>document.querySelector(q);
$('#phone').style.transform='translate('+(${CENTER.x}-s.fx*s.z)+'px,'+(${CENTER.y}-s.fy*s.z)+'px) scale('+s.z+')';
const f=$('#finger'),r=$('#ring');f.style.opacity=s.show;f.style.transform='translate('+s.x+'px,'+s.y+'px) scale('+(1-.24*s.press)+')';
r.style.opacity=s.ring>=1?0:(1-s.ring)*.9;r.style.transform='translate('+s.rx+'px,'+s.ry+'px) scale('+(1+s.ring*1.7)+')';
const c=$('#cap');if(window.lastCap!==s.cap)c.innerHTML=window.lastCap=s.cap;c.style.opacity=s.capIn;c.style.transform='translateY('+(1-s.capIn)*16+'px)';
const y=$('#say');if(window.lastSay!==s.say)y.innerHTML=window.lastSay=s.say;[...y.querySelectorAll('i')].forEach((w,i)=>{w.className=i<s.word?'done':i===s.word?'on':''});
const m=$('#me');m.style.opacity=s.meOn;m.style.transform='translateY('+s.meY+'px) rotate('+s.meTurn+'deg) scale('+s.meZ+')';
const e=$('#end');e.style.opacity=s.end;if(s.end>0){e.querySelector('h1').innerHTML=s.endTitle;e.querySelector('.pic').style.backgroundImage='url('+s.endPic+')';e.querySelector('.pic').style.transform='scale('+(.94+.06*s.end)+')'}
// Step the app's own CSS transitions by one video frame, so they play at true speed.
for(const a of $('#app').contentDocument.getAnimations()){if(a.playState==='finished')continue;a.pause();const end=a.effect.getComputedTiming().endTime,n=(+a.currentTime||0)+s.dt;if(n>=end&&isFinite(end))a.finish();else a.currentTime=n}
};</script>`;

/** The line as shown, with the second each word should be said. */
const SITE = 'design dot Guyana Frame dot com';
function spoken(say, sec) {
  const parts = say.replace(SITE, '@').split(/\s+/).map((w) => ({ text: w.replace('@', 'design.guyanaframe.com'), size: w.replace('@', SITE).length + 3 + (/[.?!]$/.test(w) ? 7 : /,$/.test(w) ? 3 : 0) }));
  const total = parts.reduce((n, p) => n + p.size, 0);
  let t = 0;
  const from = parts.map((p) => { const at = t; t += (p.size / total) * sec; return at; });
  return { html: `<span>${parts.map((p) => `<i>${p.text}</i>`).join(' ')}</span>`, from: [...from, sec] };
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a, b, t) => a + (b - a) * t;

/** The portrait springs up from below, settles, then drops away. */
const GREET_SEC = 2.6;
function greet(s, t) {
  const gone = (t - GREET_SEC) / 0.4;
  if (gone >= 1) { s.meOn = 0; return; }
  const left = Math.exp(-6.5 * t) * Math.cos(11 * t); // 1 → 0, overshooting
  s.meOn = 1;
  s.meY = 620 * left; s.meZ = 1 - 0.45 * left; s.meTurn = -2 + 14 * left;
  if (gone > 0) { const k = gone * gone * (2.4 * gone - 1.4); s.meY += 900 * k; s.meTurn += 10 * k; } // a small hop first
}

async function recorder(page, file) {
  const cdp = await page.context().newCDPSession(page);
  const app = page.frames().find((f) => f !== page.mainFrame());
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17',
    '-vf', 'scale=1080:1920:in_range=full:out_range=tv,format=yuv420p', '-r', '30', '-c:a', 'aac', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  let frames = 0;
  // Finger position is in app pixels; the stage position follows the camera.
  const s = { z: 0.84, fx: APP.w / 2, fy: APP.h / 2, ax: 300, ay: 760, show: 0, press: 0, ring: 1, rx: 0, ry: 0, cap: '', capIn: 0, end: 0, endTitle: '', endPic: '', say: '', word: -1, meOn: 0, meY: 0, meZ: 1, meTurn: 0, dt: 1000 / FPS };
  const tweens = new Set();
  let line = { from: [], start: 0 };
  let rate = 1; // above 1 plays a scene faster
  const stage = (x, y) => ({ x: CENTER.x + (x - s.fx) * s.z, y: CENTER.y + (y - s.fy) * s.z });

  const frame = async () => {
    for (const t of tweens) {
      t.t = Math.min(1, t.t + 1 / FPS / t.sec);
      const k = t.linear ? t.t : ease(t.t);
      for (const key of Object.keys(t.to)) s[key] = lerp(t.from[key], t.to[key], k);
      if (t.t >= 1) tweens.delete(t);
    }
    s.ring = Math.min(1, s.ring + 1 / FPS / 0.45);
    Object.assign(s, stage(s.ax, s.ay));
    if (PHOTO) greet(s, frames / FPS);
    s.word = line.from.filter((t) => t <= frames / FPS - line.start).length - 1;
    await page.evaluate((v) => new Promise((r) => { window.draw(v); requestAnimationFrame(() => requestAnimationFrame(r)); }), s);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true });
    if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    frames++;
  };
  const time = () => frames / FPS;
  const tween = (to, sec, linear) => {
    for (const t of tweens) for (const k of Object.keys(to)) delete t.to[k];
    tweens.add({ from: { ...s }, to, sec: sec / rate, t: 0, linear });
  };
  const wait = async (sec) => { const n = Math.max(1, Math.round((sec / rate) * FPS)); for (let i = 0; i < n; i++) await frame(); };
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...stage(p.x, p.y), id })) });
  /** Middle of an element, in app pixels. */
  const spot = async (sel, text, at = [0.5, 0.5]) => {
    const l = app.locator(sel, text ? { hasText: text } : {}).first();
    await l.waitFor({ timeout: 8000 });
    return l.evaluate((e, k) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width * k[0], y: r.y + r.height * k[1] }; }, at);
  };
  const go = async (p, sec = 0.5) => {
    if (s.show < 0.5) tween({ show: 1 }, 0.25);
    tween({ ax: p.x, ay: p.y }, sec);
    await wait(sec);
  };
  const press = async () => {
    Object.assign(s, { press: 1, ring: 0 }, (({ x, y }) => ({ rx: x, ry: y }))(stage(s.ax, s.ay)));
    await touch('touchStart', [{ x: s.ax, y: s.ay }]);
    await page.waitForTimeout(50);
    await touch('touchEnd', []);
    await page.waitForTimeout(60);
    tween({ press: 0 }, 0.25);
    await wait(0.15);
  };
  const R = {
    page, app, s, time, wait, spot, frame,
    speed: (k) => { rate = k; },
    /** Look closer: zoom, and the app pixel to centre on. */
    cam: (zoom, x = APP.w / 2, y = APP.h / 2, sec = 0.8) => {
      const z = zoom * 0.84;
      // Never pan past the edge of the phone.
      const keep = (v, size, room) => (size * z <= room ? size / 2 : Math.min(size - room / 2 / z, Math.max(room / 2 / z, v)));
      tween({ z, fx: keep(x, APP.w, 508), fy: keep(y, APP.h, WIN.bottom - WIN.top - 10) }, sec);
    },
    say: (text, sec) => { if (CLEAN) return; const l = spoken(text, sec); line = { from: l.from, start: frames / FPS }; s.say = l.html; },
    caption: (html) => { s.cap = `<span>${html}</span>`; s.capIn = frames ? 0 : 1; if (frames) tween({ capIn: 1 }, 0.3); },
    hide: () => tween({ show: 0 }, 0.3),
    go,
    tapAt: async (p, sec) => { await go(p, sec); await press(); },
    tap: async (sel, text, sec, at) => { await go(await spot(sel, text, at), sec); await press(); },
    drag: async (a, b, sec = 1) => {
      await go(a, 0.5);
      s.press = 1;
      await touch('touchStart', [a]);
      const n = Math.round(sec * FPS);
      for (let i = 1; i <= n; i++) {
        const k = ease(i / n);
        s.ax = lerp(a.x, b.x, k); s.ay = lerp(a.y, b.y, k);
        await touch('touchMove', [{ x: s.ax, y: s.ay }]);
        await frame();
      }
      // Come to rest before letting go, or the browser reads it as a fling.
      for (let i = 0; i < 6; i++) { await page.waitForTimeout(30); await touch('touchMove', [b]); }
      await touch('touchEnd', []);
      tween({ press: 0 }, 0.25);
      await wait(0.15);
    },
    /** Two fingers: spread apart (k > 1) or pinch together. */
    pinch: async (c, k, sec = 1) => {
      const d = 60, at = (g) => [{ x: c.x - g, y: c.y + g * 0.4 }, { x: c.x + g, y: c.y - g * 0.4 }];
      await touch('touchStart', at(d));
      const n = Math.round(sec * FPS);
      for (let i = 1; i <= n; i++) { await touch('touchMove', at(d * lerp(1, k, ease(i / n)))); await frame(); }
      await page.waitForTimeout(80);
      await touch('touchEnd', []);
      await wait(0.1);
    },
    /** Swipe a scrolling area so an element ends up `y` pixels from the top of the screen. */
    scroll: async (box, sel, text, y, sec = 1.2) => {
      const p = await spot(sel, text, [0.5, 0]);
      const dy = p.y - y, from = await app.locator(box).evaluate((e) => e.scrollTop);
      const n = Math.round(sec * FPS);
      for (let i = 1; i <= n; i++) { await app.locator(box).evaluate((e, v) => { e.scrollTop = v; }, from + dy * ease(i / n)); await frame(); }
    },
    end: async (title, pic, sec) => { s.endTitle = title; s.endPic = pic; tween({ show: 0 }, 0.2); tween({ end: 1 }, 0.5); await wait(sec); },
    finish: () => new Promise((r) => { ff.on('close', r); ff.stdin.end(); }),
  };
  return R;
}

// Each scene: what Mateo says, the headline on screen, and what the app does.
// A scene lasts at least as long as the line takes to say.
const VIDEOS = {
  pricing: [
    ["Hey Guyana, it's Mateo. You want to know what your house would cost to build? Let me show you.", 'What will your<br>house <b>cost?</b>', async (r) => {
      r.cam(1.08, 195, 330, 3); await r.wait(3.2); await r.scroll('.picker', '.tcard', 'Demerara', 200, 1.6); await r.scroll('.picker', '.picker-head', '', 12, 1.2);
    }],
    ['First, pick your finish. Good, better, or best.', '<b>1.</b> Pick your finish', async (r) => {
      r.cam(1.3, 195, 235, 0.7);
      await r.tap('.tier', 'Good', 0.6); await r.wait(0.35); await r.tap('.tier', 'Best', 0.45); await r.wait(0.35); await r.tap('.tier', 'Better', 0.4);
    }],
    ['Then pick a house. Every one already has a price, in Guyanese dollars.', '<b>2.</b> Pick a house', async (r) => {
      r.hide(); r.cam(1.1, 195, 350, 0.8);
      await r.scroll('.picker', '.tcard', 'Parapet', 90, 1.5); await r.wait(0.5); await r.scroll('.picker', '.tcard', 'Courtyard', 150, 1.3); r.cam(1.25, 195, 340, 0.6); await r.wait(0.9);
      await r.tap('.tcard', 'Courtyard', 0.5, [0.5, 0.7]);
    }],
    ['This one has three bedrooms and two baths. About twenty-four million.', '3 bed, 2 bath:<br><b>about G$24 million</b>', async (r) => {
      r.hide(); r.cam(1.12, 195, 330, 0.8); await r.wait(1.8); r.cam(1.6, 255, 450, 0.9); await r.wait(1.2);
    }],
    ["Tap the price to see what's in it. Frame, roof, wiring, plumbing, even the septic.", 'See <b>what you’re<br>paying for</b>', async (r) => {
      r.cam(1.2, 195, 400, 0.9); await r.tap('.total-pill', '', 0.6); r.hide(); await r.wait(1.3);
      await r.scroll('.sheet-body', '.sheet-body li', 'Builder supervision', 470, 2.4);
    }],
    ['It shows you steel next to concrete block.', '<b>Steel</b> vs <b>block</b>', async (r) => {
      await r.scroll('.sheet-body', '.compare-card', '', 290, 1.2); r.cam(1.35, 195, 400, 0.6); await r.wait(1.4);
    }],
    ['Too much? Change the finish and watch the price move.', 'Change it.<br><b>Watch the price.</b>', async (r) => {
      await r.tap('.sheet-close', '', 0.4); r.cam(1.15, 195, 360, 0.6); await r.tap('.mbtn', 'Design', 0.45); await r.wait(0.3);
      await r.tap('.drawer-item', 'Finish', 0.4); await r.wait(0.4); r.cam(1.35, 195, 410, 0.6);
      await r.tap('.sheet-body button', 'Neat and practical', 0.5); await r.wait(0.3); await r.tap('.sheet-close', '', 0.4); r.hide(); r.cam(1.6, 255, 450, 0.7); await r.wait(1.3);
    }],
    ["It's an estimate, so confirm it with your contractor. Try it at design dot Guyana Frame dot com.", '', async (r) => {
      await r.end('What will <span style="color:#f6a53a">your</span> house cost?', '/templates/middle-modern.jpg', 5);
    }],
  ],

  modeling: [
    ["Hey Guyana, it's Mateo. Watch me draw a house on my phone, and walk around it in 3D.", 'Draw a house.<br><b>See it in 3D.</b>', async (r) => {
      r.cam(1.15, 195, 280, 2.5); await r.wait(3); await r.tap('.scratch', '', 0.7); r.cam(1.05, 195, 330, 0.7); await r.wait(1);
    }],
    ['Drag out the outside walls.', '<b>1.</b> Drag the walls', async (r) => { await r.drag(await at(r, 0, 0), await at(r, 30, 24), 1.6); await r.wait(0.4); }],
    ['Add a couple of walls inside, and it makes the rooms for you.', '<b>2.</b> Split it into rooms', async (r) => {
      await close(r); await tool(r, 'Walls');
      await r.tapAt(await at(r, 18, 0), 0.4); await r.tapAt(await at(r, 18, 24), 0.45); await r.tap('.plan-hint button', 'Done', 0.4);
      await r.tapAt(await at(r, 18, 12), 0.4); await r.tapAt(await at(r, 30, 12), 0.4); await r.tap('.plan-hint button', 'Done', 0.4);
    }],
    ['Tap to add doors. Tap to add windows. The price moves every time.', '<b>3.</b> Doors &amp; windows', async (r) => {
      r.speed(1.7);
      await tool(r, 'Door'); await r.tapAt(await at(r, 9, 24), 0.4); await close(r); await r.tapAt(await at(r, 18, 9), 0.35); await close(r); await r.tapAt(await at(r, 18, 15), 0.3); await close(r);
      await tool(r, 'Window'); for (const [x, y] of [[24, 0], [30, 18], [24, 24], [3.5, 24], [0, 12]]) { await r.tapAt(await at(r, x, y), 0.25); await close(r); }
    }],
    ['Now put your furniture in. Stove, bed, sofa, dining table. It is all to scale.', '<b>4.</b> Furnish it', async (r) => {
      r.speed(1.7);
      for (const [g, k, x, y] of [['Kitchen', 'Stove', 26.5, 1.4], ['Bedroom', 'Queen bed', 25, 20.2], ['Living', 'Sofa', 9, 14], ['Dining', '6 seats', 9, 6]]) {
        await r.tap('.mbtn-tool', '', 0.3); await tab(r, 'Furniture'); await r.tap('.furn-tab', g, 0.25); await r.tap('.drawer-item', k, 0.3); await r.tapAt(await at(r, x, y), 0.35); await close(r);
      }
      await r.tap('.mbtn', 'Select', 0.3);
    }],
    ['Tap View, then 3D. That is your house.', 'Tap <b>View → 3D</b>', async (r) => {
      await r.tap('.view-btn', '', 0.5); await r.tap('.view-pop button', 'The finished house', 0.4); r.hide();
      await r.app.locator('canvas').waitFor(); await r.page.waitForTimeout(3500); await r.wait(0.6);
      await r.pinch({ x: 195, y: 300 }, 1.75, 1); r.cam(1.1, 195, 315, 0.6);
      await r.drag({ x: 290, y: 330 }, { x: 90, y: 345 }, 2.4);
    }],
    ['Lift the roof off and look inside.', 'Take the <b>roof off</b>', async (r) => {
      await r.tap('.view3d-bar button', 'No roof', 0.4); await r.page.waitForTimeout(500); await r.drag({ x: 200, y: 260 }, { x: 215, y: 400 }, 1.3); await r.drag({ x: 100, y: 360 }, { x: 250, y: 360 }, 1.4);
    }],
    ['And this gives you an idea of the steel frame behind the walls. Studs, joists, and trusses.', 'The <b>steel frame</b><br>inside the walls', async (r) => {
      await r.tap('.view3d-bar button', 'Outside', 0.3); await r.page.waitForTimeout(400); await r.drag({ x: 200, y: 420 }, { x: 180, y: 255 }, 0.8); await r.tap('.view-btn', '', 0.3); await r.tap('.view-check', '', 0.3); await r.page.waitForTimeout(1500);
      await r.drag({ x: 290, y: 350 }, { x: 90, y: 350 }, 2.4); r.hide(); await r.wait(0.5);
    }],
    ['Draw yours at design dot Guyana Frame dot com. Send me what you make.', '', async (r) => {
      await r.end('Draw yours <span style="color:#f6a53a">tonight.</span>', '/templates/yp-modern.jpg', 4);
    }],
  ],

  using: [
    ["Hey Guyana, it's Mateo. Here's how to design your house on your phone.", 'Design your house<br><b>on your phone</b>', async (r) => {
      r.cam(1.08, 195, 330, 2.5); await r.wait(2.4); await r.scroll('.picker', '.seg', '', 60, 1.2);
    }],
    ['Start with a house that is close to what you want.', '<b>1.</b> Pick a house', async (r) => {
      await r.tap('.seg button', 'Classic', 0.5); await r.wait(0.3); r.hide(); await r.scroll('.picker', '.tcard', 'Gallery House', 130, 1.1); await r.tap('.tcard', 'Gallery House', 0.5, [0.5, 0.6]);
      r.hide(); r.cam(1.08, 195, 340, 0.6); await r.wait(0.7);
    }],
    ['Tap anything to pick it up, then drag it where you want.', '<b>2.</b> Tap it. Drag it.', async (r) => {
      const a = await at(r, ...SOFA); r.cam(1.35, 170, 370, 0.7);
      await r.tapAt(a, 0.7); await r.wait(0.4); await r.drag(await at(r, ...SOFA), await at(r, SOFA[0] + 0.6, SOFA[1] - 3), 1.2); await r.wait(0.2); await close(r);
    }],
    ['Tap a door to change it. Sliding, French, whatever you like.', '<b>3.</b> Change the doors', async (r) => {
      await r.tapAt(await at(r, ...FRONT_DOOR), 0.6); await r.wait(0.4); r.cam(1.3, 195, 400, 0.6);
      for (const n of ['Sliding', 'French']) { const b = r.app.locator('.door-style', { hasText: n }).first(); if (!(await b.count())) continue; await b.evaluate((e) => e.scrollIntoView({ block: 'nearest', inline: 'center' })); await r.tapAt(await r.spot('.door-style', n), 0.45); await r.wait(0.35); }
      await close(r);
    }],
    ['Tap Add for walls, windows and furniture.', '<b>4.</b> Tap <b>Add</b>', async (r) => {
      r.cam(1.15, 195, 360, 0.6); await r.tap('.mbtn-tool', '', 0.45); await r.wait(0.4); await tab(r, 'Furniture'); await r.wait(0.2); await r.tap('.furn-tab', 'Living', 0.35); await r.tap('.drawer-item', 'Armchair', 0.4);
      await r.tapAt(await at(r, ...CHAIR), 0.5); await close(r); await r.tap('.mbtn', 'Select', 0.3);
    }],
    ['Tap Design for the roof and the colours.', '<b>5.</b> Roof &amp; colours', async (r) => {
      r.cam(1.08, 195, 322, 0.6); await r.tap('.view-btn', '', 0.6); await r.tap('.view-pop button', 'The finished house', 0.35); await r.app.locator('canvas').waitFor(); await r.page.waitForTimeout(3500);
      await r.pinch({ x: 195, y: 290 }, 1.6, 0.8);
      await r.tap('.mbtn', 'Design', 0.4); await r.tap('.drawer-item', 'Colours', 0.35); await r.wait(0.3);
      await colours(r);
    }],
    ['Spin it around and see how it looks.', 'Spin it <b>in 3D</b>', async (r) => {
      await r.tap('.sheet-close', '', 0.35); r.cam(1.08, 195, 322, 0.6); await r.drag({ x: 290, y: 340 }, { x: 80, y: 350 }, 2.6);
    }],
    ['Then hit Share, and send it to your family on WhatsApp. You can download the drawings too.', '<b>6.</b> Share it', async (r) => {
      await r.tap('.share-btn', '', 0.5); await r.wait(0.3); r.cam(1.3, 195, 400, 0.7); await r.go(await r.spot('.btn.wa'), 0.7); await r.wait(1.6);
      await r.scroll('.sheet-body', '.sheet-body h3', 'Drawings', 370, 1); await r.go(await r.spot('.sheet-body button', 'drawing set'), 0.5); await r.wait(0.8);
    }],
    ["It's at design dot Guyana Frame dot com. Go and try it.", '', async (r) => {
      await r.end('Design <span style="color:#f6a53a">your</span> house today', '/templates/moderate-classic.jpg', 4);
    }],
  ],
};

// ── Helpers that know the app ──
const close = async (r) => { const c = r.app.locator('.inspector .close'); if (await c.count()) { await c.evaluate((e) => e.click()); await r.wait(0.1); } };
const tab = (r, name) => r.tap('.drawer-tabs button', name, 0.25);
const tool = async (r, name) => { await r.tap('.mbtn-tool', '', 0.35); await tab(r, 'Build'); await r.tap('.drawer-item', name, 0.3); };
/** Plan feet → app pixels, however the plan is panned or zoomed. */
const map = async (r) => {
  await r.wait(0.05);
  return r.app.evaluate(() => {
    const m = document.querySelector('#plan-g').getScreenCTM();
    return { k: m.a, x: m.e, y: m.f };
  });
};
const at = async (r, x, y) => { const m = await map(r); return { x: m.x + x * m.k, y: m.y + y * m.k }; };
// Places in the Gallery House (src/templates/catalog.ts), in plan feet.
const SOFA = [1.75, 25], FRONT_DOOR = [7, 32], CHAIR = [9.8, 21.5];
const ROOFS = [1, 3];
const colours = async (r) => {
  // The roof colours: the second row of swatches.
  const row = r.app.locator('.sheet-body .swatches').nth(1).locator('button');
  const n = await row.count();
  await row.first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
  for (const i of ROOFS) if (i < n) { const b = await row.nth(i).evaluate((e) => { const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; }); await r.tapAt(b, 0.4); await r.wait(0.4); }
};

(async () => {
  const scenes = VIDEOS[which];
  if (!scenes) throw new Error(`Pick one of: ${Object.keys(VIDEOS).join(', ')}`);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: DRAFT ? 1 : 2, isMobile: true, hasTouch: true })).newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.route('**/__stage', (r) => r.fulfill({ contentType: 'text/html', body: STAGE }));
  // Record only: nothing is counted or saved online.
  await page.route(/_vercel|supabase\.co/, (r) => r.abort());
  await page.goto(`${BASE}/__stage`);
  await page.frameLocator('#app').locator('.tcard').first().waitFor();
  if (PHOTO) await page.evaluate((u) => { document.querySelector('#me').style.backgroundImage = `url(${u})`; }, `data:image/jpeg;base64,${fs.readFileSync(PHOTO).toString('base64')}`);
  await page.waitForTimeout(800);
  const file = path.join(outDir, `${which}${CLEAN ? '-no-captions' : ''}.mp4`);
  const r = await recorder(page, file);
  const timing = [];
  for (const [say, cap, act] of scenes) {
    const start = r.time(), need = say.split(/\s+/).length / WORDS_PER_SEC + 0.35;
    r.caption(cap);
    r.say(say, need - 0.35);
    await act(r);
    r.speed(1);
    const left = need - (r.time() - start);
    if (left > 0) await r.wait(left);
    timing.push({ start, end: r.time(), need, say, cap });
    console.log(`${which} ${start.toFixed(1)}–${r.time().toFixed(1)}s (${need.toFixed(1)}s to say) ${say}`);
  }
  await r.finish();
  await browser.close();
  fs.writeFileSync(path.join(outDir, `${which}.json`), JSON.stringify(timing, null, 1));
})();
