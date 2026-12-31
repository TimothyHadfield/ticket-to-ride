// The phone's Back (profile kit 2.4.2): closes My stats, the rules and the leave box, never the site. Headless iPhone WebKit + laptop Chrome.
//   node tests/back-ui.mjs [shotDir]     SITE_ROOT=<other checkout> tests that one
import { mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from '../tools/back-check.mjs';
const dir = resolve(process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..')), shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const state = (p) => p.evaluate(() => { if (!window.TTRApp) return { left: location.pathname }; const g = window.TTRApp && TTRApp.S.play; return { id: g ? g.id : null, hand: g ? JSON.stringify(g.state.players[g.me].hand) : '', phase: g && g.state.phase, tab: window.TTRApp && TTRApp.S.tab, box: !!document.querySelector('.sheet.show, .pf-ask'), stats: !!document.querySelector('.pf-panel') }; });
const mine = (p) => p.waitForFunction(() => { const s = TTRApp.S.play && TTRApp.S.play.state; return s && s.phase === 'main' && s.turn === 0 && !TTRApp.Play.busy; }, null, { timeout: 15000 });
const ready = async (p) => { await p.waitForFunction(() => window.TTRApp); await p.waitForTimeout(500); const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click(); const card = p.locator('[data-st-card="usa"]'); if (await card.isVisible()) { await card.click(); await p.waitForSelector('#p-start'); } };
await check({
  dir, shots, ready, ms: 400000,
  layers: {
    'My stats': { open: (p) => p.click('#me-btn'), shown: '.pf-panel', close: '.pf-x' },
    Rules: { open: (p) => p.click('#p-rules'), shown: '.coach-rules', close: '.coach-x' },
  },
  more: async (p, ok, name, { back, see }) => {
    await p.evaluate(() => { TTRApp.S.settings.speed = 'fast'; TTRApp.save(); });
    for (const chal of [false, true]) {
      const kind = chal ? 'challenge game' : 'game', leave = () => p.evaluate(() => { TTRApp.Play.confirmNew(); }); // no return: the challenge box's promise waits for an answer
      if (chal) await p.evaluate(() => Profile.setChallenge(true));
      await p.click('#p-start'); await p.waitForSelector('.sheet [data-i]'); await p.waitForTimeout(300);
      await p.evaluate(() => { const all = () => document.querySelectorAll('.sheet [data-i]'); for (let i = 0; i < all().length; i++) if (all()[i].getAttribute('aria-pressed') !== 'true') all()[i].click(); document.querySelector('.sheet [data-ok]').click(); });
      await mine(p); for (let i = 0; i < 2; i++) { await p.evaluate(() => TTRApp.Play.act({ type: 'draw', from: 'deck' })); await p.waitForTimeout(250); } await mine(p); await p.waitForTimeout(400);
      const at = await state(p), same = (s) => s.id === at.id && s.hand === at.hand && s.phase === 'main' && s.tab === 'play' && !s.box && !s.stats;
      ok(`${kind}: moves made`, at.id && at.hand.length > 5, at);
      await leave(); await p.waitForTimeout(400); let s = await state(p); ok(`${kind}: the leave box opens`, s.box, s);
      if (shots) await p.screenshot({ path: `${shots}/leave-${chal ? 'challenge-' : ''}${name}.png` });
      await back(); s = await state(p); ok(`${kind}: Back on the leave box: the game goes on`, (await see('body')).in && same(s), s);
      if (!(await see('body')).in) return;
      if (shots) await p.screenshot({ path: `${shots}/after-back-${chal ? 'challenge-' : ''}${name}.png` });
      await p.click('#me-btn'); await p.waitForTimeout(350); await back(); s = await state(p); ok(`${kind}: Back closes My stats: still in the game`, (await see('body')).in && same(s), s);
      await leave(); await p.waitForTimeout(300); await p.click('.pf-dlg [data-a="0"], .sheet.show [data-x]'); await p.waitForTimeout(500); s = await state(p); ok(`${kind}: Keep playing keeps it`, same(s), s);
      await leave(); await p.waitForTimeout(300); await p.click('.pf-dlg [data-a="1"], .sheet.show [data-ok]'); await p.waitForTimeout(600); s = await state(p); ok(`${kind}: yes leaves it`, s.id === null && s.tab === 'play', s);
    }
    // a sheet that has to be answered has no Back step of its own
    await p.evaluate(() => Profile.setChallenge(false));
    await p.click('#p-start'); await p.waitForSelector('.sheet [data-i]'); await p.waitForTimeout(300);
    ok('the ticket choice adds no step', await p.evaluate(() => !(history.state && history.state.pfBack)));
  },
});
