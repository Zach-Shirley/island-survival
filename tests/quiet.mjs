// The test browser, kept at the lowest priority so checks never slow down whoever is using the computer. Chrome raises its own processes, so they are lowered again every two seconds.
import os from 'node:os'; import { chromium as real } from 'playwright';
export const chromium = { launch: async (o = {}) => {
  try { os.setPriority(19); } catch { }
  const b = await real.launch({ ...o, timeout: 0, args: [...(o.args || []), '--disable-renderer-priority-management'] }), cdp = await b.newBrowserCDPSession();
  const low = async () => { const { processInfo } = await cdp.send('SystemInfo.getProcessInfo'); for (const p of processInfo) try { os.setPriority(p.id, 19); } catch { /* it has ended */ } };
  await low().catch(() => {}); const t = setInterval(() => low().catch(() => clearInterval(t)), 2000); t.unref(); b.on('disconnected', () => clearInterval(t)); return b;
} };
