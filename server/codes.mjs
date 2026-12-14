// Command-line tool for redeem codes.
//   node server/codes.mjs new 100 [备注]   生成 100 个新兑换码，存成一个 txt 文件（每行一个），导入店铺做自动发货
//   node server/codes.mjs stats            看看一共多少个、用掉多少
//   node server/codes.mjs check XMAS-....  查一个码的使用情况
//   node server/codes.mjs revoke XMAS-.... 作废一个码（比如退款以后）
import fs from 'node:fs';
import path from 'node:path';
import { withDb, normalize, pretty, looksValid, hashCode, randomCode, DATA_DIR } from './store.mjs';

const [cmd, arg, ...rest] = process.argv.slice(2);

if (cmd === 'new') {
  const n = Math.max(1, Math.min(10000, parseInt(arg, 10) || 0));
  if (!parseInt(arg, 10)) { console.log('用法：node server/codes.mjs new 100 [备注]'); process.exit(1); }
  const batch = rest.join(' ') || new Date().toISOString().slice(0, 10);
  const made = [];
  withDb((db) => {
    while (made.length < n) {
      const c = randomCode();
      const h = hashCode(c);
      if (db.codes[h]) continue;
      db.codes[h] = { batch, created: new Date().toISOString(), devices: [] };
      made.push(pretty(c));
    }
  });
  const file = path.join(DATA_DIR, `codes-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.txt`);
  fs.writeFileSync(file, made.join('\n') + '\n', { mode: 0o600 });
  console.log(`已生成 ${n} 个兑换码（批次：${batch}），保存在：\n${file}\n这个文件里是明文兑换码，导入店铺后建议删掉或妥善保管。`);
} else if (cmd === 'stats') {
  withDb((db) => {
    const all = Object.values(db.codes);
    const used = all.filter((r) => r.devices && r.devices.length).length;
    const revoked = all.filter((r) => r.revoked).length;
    console.log(`一共 ${all.length} 个兑换码：已使用 ${used} 个，未使用 ${all.length - used - revoked} 个，已作废 ${revoked} 个。`);
    const byBatch = {};
    for (const r of all) { const b = (byBatch[r.batch] ||= { total: 0, used: 0 }); b.total++; if (r.devices && r.devices.length) b.used++; }
    for (const [b, v] of Object.entries(byBatch)) console.log(`  批次 ${b}：${v.used} / ${v.total} 已使用`);
  });
} else if (cmd === 'check' || cmd === 'revoke') {
  const c = normalize(arg);
  if (!looksValid(c)) { console.log('兑换码格式不对，应该像 XMAS-K7P3-Q9MD'); process.exit(1); }
  withDb((db) => {
    const rec = db.codes[hashCode(c)];
    if (!rec) { console.log('没有这个兑换码'); return; }
    if (cmd === 'revoke') { rec.revoked = new Date().toISOString(); console.log(`已作废 ${pretty(c)}`); return; }
    console.log(`${pretty(c)}：批次 ${rec.batch}，${rec.revoked ? '已作废' : rec.devices.length ? `已在 ${rec.devices.length} 台电脑上使用，最近一次 ${rec.lastUsed}` : '还没用过'}`);
  });
} else {
  console.log(`用法：
  node server/codes.mjs new 100 [备注]    生成兑换码
  node server/codes.mjs stats             使用情况
  node server/codes.mjs check XMAS-....   查一个码
  node server/codes.mjs revoke XMAS-....  作废一个码`);
}
