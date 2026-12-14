// Challenge games + game log, headless: node tests/challenge-ui.mjs <url> [shotDir]
import { check } from '../../_profile/tools/challenge-check.mjs';
const keep = (p) => p.waitForFunction(() => { const k = document.querySelector('.sheet [data-i]'); if (!k) return false; if (!document.querySelector('.sheet [data-i][aria-pressed="true"]')) document.querySelectorAll('.sheet [data-i]').forEach((_, i) => document.querySelectorAll('.sheet [data-i]')[i].click()); document.querySelector('.sheet [data-ok]').click(); return true; }, null, { timeout: 8000 });
const mine = (p) => p.waitForFunction(() => { const s = TTRApp.S.play && TTRApp.S.play.state; return s && s.phase === 'main' && s.turn === 0 && !TTRApp.Play.busy; }, null, { timeout: 15000 });
await check({
  game: 'ticket-to-ride', url: process.argv[2], out: process.argv[3],
  init: () => { try { if (!localStorage.getItem('ttr:v1')) localStorage.setItem('ttr:v1', JSON.stringify({ settings: { speed: 'fast' } })); } catch (e) {} },
  ready: async (p) => { await p.waitForFunction(() => window.TTRApp && (document.querySelector('#p-start') || (TTRApp.S.play && document.querySelector('#v-play .supply #p-deck')))); await p.waitForTimeout(700); const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click(); },
  setup: (p) => p.click('[data-lv="0"][data-l="easy"]'),
  start: async (p) => { await p.click('#p-start'); await p.waitForTimeout(400); await keep(p); await p.waitForTimeout(500); },
  off: (p) => p.evaluate(() => !document.querySelector('#p-hint, #p-undo, [data-best]') && ![...document.querySelectorAll('.tk-ch')].some((e) => /%/.test(e.textContent))),
  move: async (p) => { await mine(p); for (let i = 0; i < 2; i++) { await p.evaluate(() => TTRApp.Play.act({ type: 'draw', from: 'deck' })); await p.waitForTimeout(200); } await mine(p); }, resume: () => {},
  leave: async (p) => { const n = p.locator('#p-notes'); if (await n.isVisible().catch(() => false)) { await n.click(); await p.waitForTimeout(300); await p.locator('.sheet #p-new').click(); } else await p.locator('#p-new').first().click(); },
  lost: () => { const s = JSON.parse(localStorage['ttr:v1']); s.play = null; localStorage['ttr:v1'] = JSON.stringify(s); },
  finish: async (p) => { for (let i = 0; i < 2500; i++) { if (await p.evaluate(() => { const A = TTRApp, q = A.S.play; if (!q || q.state.phase === 'over') return 1; const s = q.state; const no = document.querySelector('.sheet [data-no]'); if (no) { no.click(); return 0; } if (s.phase === 'main' && s.turn === 0 && !A.Play.busy && !s.players[0].pending) { const a = TTRAI.choose(TTR.view(s, 0), 0, 'easy'); A.Play.act(a); } else if (s.players[0].pending && document.querySelector('.sheet [data-i]')) { if (!document.querySelector('.sheet [data-i][aria-pressed="true"]')) document.querySelector('.sheet [data-i]').click(); document.querySelector('.sheet [data-ok]').click(); } return 0; })) return; await p.waitForTimeout(60); } },
  finishMs: 6000, need: ['n', 'f', 'k', 'l', 'v', 'o', 'sc', 'os'], x: ['done', 'tp', 'rp', 'left'],
});