import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';

export async function setup() {
  const browser = await chromium.launch({ channel:'chrome', args:['--use-mock-keychain'] });
  const srv = await serve(), errors = [];
  async function player(name, hash = '') {
    const page = await (await browser.newContext()).newPage();
    await page.addInitScript(() => {
      window.rtc = [];
      const Native = RTCPeerConnection;
      window.RTCPeerConnection = class extends Native {
        constructor(...a) { super(...a); this.kinds = []; this.addEventListener('icecandidate', e => { if (e.candidate?.type) this.kinds.push(e.candidate.type + '/' + e.candidate.protocol); }); rtc.push(this); }
      };
    });
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    await page.goto(`${srv.url}p2p/?test&net=1${hash}`);
    await page.getByText('Samen spelen').click();
    await page.getByLabel('Naam').fill(name);
    await page.getByText('Verbinden',{exact:true}).click();
    await page.waitForFunction(() => lab.ctx.net.id !== 'ik');
    return page;
  }
  return { player, errors, async close() { await browser.close(); srv.close(); } };
}

export async function mesh(pages) {
  try {
    await Promise.all(pages.map(p => p.waitForFunction(n => lab.ctx.peers.size === n-1, pages.length, {timeout:110000})));
  } catch (e) {
    for (const p of pages) console.error(await p.evaluate(() => [document.querySelector('[role=status]').textContent,
      Object.keys(lab.net.session.room.getPeers()).length, lab.ctx.peers.size]));
    throw e;
  }
}

export async function bytes(page) {
  return page.evaluate(async () => {
    let sent = 0, received = 0;
    for (const {connection} of Object.values(lab.net.session.room.getPeers())) {
      (await connection.getStats()).forEach(s => {
        if (s.type === 'data-channel') { sent += s.bytesSent; received += s.bytesReceived; }
      });
    }
    return { sent, received, t:performance.now() };
  });
}
