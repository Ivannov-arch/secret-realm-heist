import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('C:/Users/Ivannov Kennedy/AppData/Local/npm-cache/_npx/12484af0ccde23df/node_modules/puppeteer-core');

const GAME_ROOT = 'C:/Coding/Hackathons/2026/secret-realm-heist';
const OUT_DIR = 'C:/Coding/Hackathons/2026/secret-realm-heist/promo-video/shared';
const CHROME_PATH = 'C:/Users/Ivannov Kennedy/.cache/hyperframes/chrome/chrome-headless-shell/win64-158.0.8127.107/chrome-headless-shell-win64/chrome-headless-shell.exe';
const FPS = 30;
const DT_MS = 1000 / FPS;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

const COUNTER_OBJECTS = {
  abyss_run2: [
    { id: 'wall_wire_dynamic', habit: 'wall_hugging', type: 'tripwire', trapKind: 'damage', pos: [7, 15], label: 'Blood-Silk Trap along balustrade', line: 'You cling to the stone railings like a shadow. Watch for blood-silk wire.' },
    { id: 'shortcut_wire_south', habit: 'shortcuts', type: 'tripwire', trapKind: 'slow', pos: [8, 12], label: 'Mire-Bind Trap on Arched Bridge', line: 'The arched bridge grows predictable. Let spirit mire weigh down your boots.' },
    { id: 'vent_guard', habit: 'vents', type: 'guard_move', guardId: 'terrace_guard', waypoints: [[4, 3], [8, 3]], label: 'Terrace Sentinel holds Paifang Arch', line: 'You keep slipping through the Paifang gate. My sentinel waits there now.' },
  ],
  abyss_run3: [
    { id: 'wall_wire_dynamic', habit: 'wall_hugging', type: 'tripwire', trapKind: 'damage', pos: [7, 15], label: 'Blood-Silk Trap along balustrade', line: 'You cling to the stone railings like a shadow. Watch for blood-silk wire.' },
    { id: 'shortcut_wire_south', habit: 'shortcuts', type: 'tripwire', trapKind: 'slow', pos: [8, 12], label: 'Mire-Bind Trap on Arched Bridge', line: 'The arched bridge grows predictable. Let spirit mire weigh down your boots.' },
    { id: 'route_wire_dynamic', habit: 'route_repeat', type: 'tripwire', trapKind: 'damage', pos: [11, 9], label: 'Blood-Silk Trap on favorite plaza', line: 'Your footsteps leave grooves in the stone. I strung crimson wire across your crossing.' },
    { id: 'route_guard_sanctum', habit: 'route_repeat', type: 'guard_move', guardId: 'sanctum_guard', waypoints: [[10, 2], [13, 2], [13, 5], [10, 5]], label: 'Sentinel orbits the Jade Crystal', line: 'You walk the same stones twice. I shifted the watch to circle the crystal.' },
  ],
  sky_run2: [
    { id: 'sky_bridge_slow', habit: 'shortcuts', type: 'tripwire', trapKind: 'slow', pos: [11, 7], label: 'Mire-Bind Seal on Sky Bridge', line: 'The central sky-bridge grows predictable. Let cloud-mire slow your dash.' },
    { id: 'sky_pad_alarm', habit: 'vents', type: 'tripwire', trapKind: 'alarm', pos: [2, 6], label: 'Bell-Stun Seal on Jade Pads', line: 'You leap across the jade cloud pads. One chimes for the whole palace.' },
  ],
};

function seedElderMemory(realm, data) {
  const empty = () => ({
    runCount: 0,
    wins: 0,
    losses: 0,
    activeCounters: [],
    lastCounter: null,
    lastLine: '',
    lastSummary: null,
    habitTotals: { vents: 0, shortcuts: 0, wall_hugging: 0, route_repeat: 0 },
  });
  return {
    activeRealmIdx: realm === 'sky_palace' ? 1 : 0,
    elderByRealm: {
      abyss: { ...empty(), ...(data.abyss || {}) },
      sky_palace: { ...empty(), ...(data.sky_palace || {}) },
    },
  };
}

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.join(GAME_ROOT, rel);
      if (!fullPath.startsWith(path.resolve(GAME_ROOT)) || !fs.existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/play.html` });
    });
  });
}

// Install deterministic virtual clock so the game runs at exact 30fps per captured frame!
const VIRTUAL_CLOCK_INIT = () => {
  let vNow = 1000;
  const origPerfNow = performance.now.bind(performance);
  let rafId = 1;
  let rafQueue = [];

  performance.now = () => vNow;
  window.requestAnimationFrame = (cb) => {
    const id = rafId++;
    rafQueue.push({ id, cb });
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    rafQueue = rafQueue.filter((item) => item.id !== id);
  };
  // Seeded Math.random so sparks/visuals stay deterministic
  let seed = 1337;
  Math.random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  window.__stepFrame = (dtMs) => {
    vNow += dtMs;
    const batch = rafQueue;
    rafQueue = [];
    for (const item of batch) {
      item.cb(vNow);
    }
  };
  window.__origPerfNow = origPerfNow;
};

async function recordDeterministic(page, client, outMp4, durationSec, schedule) {
  const totalFrames = Math.round(durationSec * FPS);
  console.log(`RECORDING (det 30fps) ${path.basename(outMp4)} (${durationSec}s = ${totalFrames} frames)...`);

  const ff = spawn('ffmpeg', [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(FPS),
    '-i', '-',
    '-vf', 'scale=1920:1080:flags=lanczos',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', '18',
    '-preset', 'fast',
    '-movflags', '+faststart',
    outMp4,
  ], { stdio: ['pipe', 'ignore', 'pipe'] });

  let ffErr = '';
  ff.stderr.on('data', (d) => { ffErr += d.toString(); });

  const held = new Set();
  const fireKey = async (type, code) => {
    await page.evaluate((t, c) => {
      window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true, cancelable: true }));
    }, type, code);
  };

  for (let i = 0; i < totalFrames; i++) {
    const tSec = i / FPS;
    // Apply scheduled holds & one-shot key presses
    const desired = schedule.holds
      ? schedule.holds.filter(([s, e]) => tSec >= s && tSec < e).map(([, , code]) => code)
      : [];
    const desiredSet = new Set(desired);
    for (const code of [...held]) {
      if (!desiredSet.has(code)) {
        await fireKey('keyup', code);
        held.delete(code);
      }
    }
    for (const code of desiredSet) {
      if (!held.has(code)) {
        await fireKey('keydown', code);
        held.add(code);
      }
    }
    if (schedule.taps) {
      for (const [tapT, code] of schedule.taps) {
        if (Math.round(tapT * FPS) === i) {
          await fireKey('keydown', code);
          await fireKey('keyup', code);
        }
      }
    }

    // Advance game engine by EXACTLY 33.3333 ms
    await page.evaluate((dt) => window.__stepFrame(dt), DT_MS);

    // Capture crisp JPEG frame
    const { data } = await client.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 94,
      fromSurface: true,
    });
    const buf = Buffer.from(data, 'base64');
    if (!ff.stdin.write(buf)) {
      await new Promise((r) => ff.stdin.once('drain', r));
    }

    // Check if end modal appeared prematurely (log once)
    if (i % 60 === 0) {
      const st = await page.evaluate(() => ({
        run: document.getElementById('runLabel')?.textContent,
        t: document.getElementById('timeLabel')?.textContent,
        obj: document.getElementById('objectiveBadge')?.textContent,
        hp: document.getElementById('hpLabel')?.textContent,
        modal: !document.getElementById('resultOverlay')?.hidden,
      }));
      if (st.modal) {
        console.log(`  [frame ${i} / ${tSec.toFixed(1)}s] MODAL OPEN:`, st);
      } else if (i % 150 === 0) {
        console.log(`  [frame ${i} / ${tSec.toFixed(1)}s]`, st.run, st.t, 'HP:', st.hp, 'OBJ:', st.obj);
      }
    }
  }

  for (const code of [...held]) await fireKey('keyup', code);
  ff.stdin.end();
  const code = await new Promise((resolve) => ff.on('close', resolve));
  if (code !== 0) {
    console.error('FFMPEG ERROR:', ffErr.slice(-500));
    throw new Error(`ffmpeg failed with code ${code}`);
  }
  console.log(`DONE ${path.basename(outMp4)} (${fs.statSync(outMp4).size} bytes)`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { server, url } = await startServer();
  console.log('Serving game at:', url);

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu-sandbox',
      '--hide-scrollbars',
      '--window-size=1280,720',
    ],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(VIRTUAL_CLOCK_INIT);
    const client = await page.createCDPSession();

    // Helper to load page with optional save state and warm up 10 frames so fonts & sprites settle
    const loadWithSave = async (saveObj) => {
      await page.goto(url, { waitUntil: 'networkidle0' });
      await page.evaluate((s) => {
        if (s) localStorage.setItem('srh_save_v1', JSON.stringify(s));
        else localStorage.removeItem('srh_save_v1');
      }, saveObj);
      await page.goto(url, { waitUntil: 'networkidle0' });
      await page.evaluate(() => document.fonts.ready);
      for (let k = 0; k < 5; k++) await page.evaluate((dt) => window.__stepFrame(dt), DT_MS);
    };

    // CLIP 1: Clean Run 1 in Abyssal Sanctum (15s = 450 frames)
    // Player starts at (6, 17). Move up-right to arched bridge (8, 13..11), across bridge, strike guards, toward relic (11,4)!
    await loadWithSave(null);
    await recordDeterministic(page, client, path.join(OUT_DIR, 'clip_run1_heist.mp4'), 15, {
      holds: [
        [0.4, 1.3, 'KeyW'], [0.4, 1.3, 'KeyD'],   // Move up-right onto south plaza edge (x~6.5, y~13)
        [1.3, 2.2, 'KeyD'],                       // Wait/move right toward arched bridge x=8.5
        [2.2, 4.0, 'KeyW'], [2.2, 4.0, 'KeyD'],   // Cross arched bridge northward!
        [4.0, 5.2, 'KeyW'],                       // Ascend toward center plaza
        [5.2, 6.4, 'KeyD'], [5.2, 6.4, 'KeyW'],   // Push up-right toward sanctum stairs
        [6.4, 8.2, 'KeyW'], [6.4, 7.2, 'KeyA'],   // Weave past Bridge Sentinel
        [8.2, 10.6, 'KeyW'], [8.2, 10.6, 'KeyD'], // Approach Sanctum / Jade Crystal!
        [10.6, 12.2, 'KeyA'], [10.6, 12.2, 'KeyW'],
        [12.2, 14.2, 'KeyA'], [12.2, 14.2, 'KeyS'],
      ],
      taps: [
        [3.6, 'Space'], // Shadow Veil slip across bridge!
        [5.1, 'KeyF'],  // Qi Strike!
        [7.4, 'KeyF'],  // Qi Strike!
        [9.8, 'KeyF'],  // Qi Strike!
        [11.2, 'KeyE'], // Jade Thunder if relic grabbed!
        [12.8, 'KeyF'],
      ],
    });

    // CLIP 2: Run 2 Elder Counter Ambush (15s) — TRAPS 3/4 + Blood-Silk & Mire-Bind + Elder whisper!
    const save2 = seedElderMemory('abyss', {
      abyss: {
        runCount: 2,
        wins: 1,
        losses: 0,
        habitTotals: { vents: 18, shortcuts: 32, wall_hugging: 54, route_repeat: 22 },
        activeCounters: COUNTER_OBJECTS.abyss_run2,
        lastCounter: COUNTER_OBJECTS.abyss_run2[0],
        lastLine: 'You cling to the stone railings like a shadow. Watch for blood-silk wire.',
      },
    });
    await loadWithSave(save2);
    await recordDeterministic(page, client, path.join(OUT_DIR, 'clip_run2_elder_counter.mp4'), 15, {
      holds: [
        [0.8, 2.2, 'KeyW'], [0.8, 2.2, 'KeyD'],   // Straight into Blood-Silk Trap at (7, 15)!
        [2.2, 3.6, 'KeyW'], [2.2, 3.6, 'KeyD'],   // Straight into Mire-Bind Trap at (8, 12)!
        [3.6, 6.2, 'KeyW'],                       // Struggle across slowed arched bridge
        [6.2, 7.6, 'KeyA'], [6.2, 7.6, 'KeyW'],   // Flank left toward Terrace Sentinel
        [7.6, 9.6, 'KeyW'], [7.6, 9.6, 'KeyD'],
        [9.6, 12.0, 'KeyS'], [9.6, 12.0, 'KeyD'],
        [12.0, 14.2, 'KeyW'],
      ],
      taps: [
        [4.8, 'KeyF'],
        [6.9, 'KeyF'],
        [8.8, 'KeyF'],
        [10.8, 'Space'],
      ],
    });

    // CLIP 3: Run 3 Shadow Veil Bluff + Alternate Western Ledge + Jade Thunder (14s)
    const save3 = seedElderMemory('abyss', {
      abyss: {
        runCount: 3,
        wins: 1,
        losses: 1,
        habitTotals: { vents: 30, shortcuts: 48, wall_hugging: 62, route_repeat: 40 },
        activeCounters: COUNTER_OBJECTS.abyss_run3,
        lastCounter: COUNTER_OBJECTS.abyss_run3[2],
        lastLine: 'Your footsteps leave grooves in the stone. I strung crimson wire across your crossing.',
      },
    });
    await loadWithSave(save3);
    await recordDeterministic(page, client, path.join(OUT_DIR, 'clip_run3_bluff_thunder.mp4'), 14, {
      holds: [
        [0.2, 1.8, 'KeyA'], [0.2, 1.8, 'KeyW'],   // Western flank bluff!
        [1.8, 4.4, 'KeyW'], [1.8, 4.4, 'KeyD'],   // Climb west stairs
        [4.4, 7.0, 'KeyW'], [4.4, 7.0, 'KeyA'],   // Slip along cliff ledge under Shadow Veil
        [7.0, 9.8, 'KeyW'], [7.0, 9.8, 'KeyD'],   // Move east across central terrace
        [9.8, 12.6, 'KeyD'], [9.8, 12.6, 'KeyS'],
      ],
      taps: [
        [2.4, 'Space'], // Shadow Veil vanish!
        [4.2, 'KeyF'],
        [6.2, 'KeyF'],
        [8.2, 'Space'], // Second Shadow Veil!
        [9.5, 'KeyE'],  // Jade Thunder!
        [11.2, 'KeyF'],
      ],
    });

    // CLIP 4: Sky Palace Realm (12s) — Celestial Sword & Floating Jade Cloud Pads!
    const save4 = seedElderMemory('sky_palace', {
      sky_palace: {
        runCount: 2,
        wins: 1,
        losses: 0,
        habitTotals: { vents: 25, shortcuts: 40, wall_hugging: 18, route_repeat: 15 },
        activeCounters: COUNTER_OBJECTS.sky_run2,
        lastCounter: COUNTER_OBJECTS.sky_run2[0],
        lastLine: 'The central sky-bridge grows predictable. Let cloud-mire slow your dash.',
      },
    });
    await loadWithSave(save4);
    await recordDeterministic(page, client, path.join(OUT_DIR, 'clip_sky_palace.mp4'), 12, {
      holds: [
        [0.3, 2.0, 'KeyW'], [0.3, 2.0, 'KeyD'],   // Cross cloud bridge onto lower dais
        [2.0, 4.6, 'KeyD'], [2.0, 4.6, 'KeyW'],   // Sprint up sky bridges
        [4.6, 7.4, 'KeyW'], [4.6, 7.4, 'KeyD'],   // Toward Cloud Plaza Guard!
        [7.4, 10.2, 'KeyW'], [7.4, 10.2, 'KeyA'], // Flank toward Celestial Sword!
        [10.2, 11.8, 'KeyD'],
      ],
      taps: [
        [3.4, 'Space'], // Shadow Veil across sky bridge!
        [5.8, 'KeyF'],
        [7.2, 'KeyF'],
        [9.0, 'KeyE'],
      ],
    });

    await client.detach();
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
