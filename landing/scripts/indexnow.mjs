// Tells IndexNow engines (Bing, Yandex, Seznam, Naver and others) that the Lumi Verify landing page
// changed after a deploy. The key is public by design: engines verify it by fetching keyLocation from this site.
import { readdirSync, readFileSync } from 'node:fs';

const publicDir = new URL('../public/', import.meta.url);
const keyFile = readdirSync(publicDir).find((f) => /^[a-f0-9]{32}\.txt$/.test(f));
if (!keyFile) throw new Error('indexnow: no <32-hex>.txt key file in landing/public');
const key = readFileSync(new URL(keyFile, publicDir), 'utf8').trim();
if (key !== keyFile.slice(0, -4)) throw new Error('indexnow: key file must contain its own name');

const urlList = ['https://runlumi.app/verify/'];

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: 'runlumi.app', key, keyLocation: `https://runlumi.app/verify/${keyFile}`, urlList }),
});
// 200 and 202 mean accepted; anything else is reported but must not fail a deploy that already succeeded.
console.log(`indexnow: ${res.status} for ${urlList.length} URLs`);
if (![200, 202].includes(res.status)) console.log(`::warning::IndexNow returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
