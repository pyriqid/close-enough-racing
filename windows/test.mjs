import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import path from 'node:path';
const origin = 'http://127.0.0.1:43865';
const exe = path.resolve('Windows Test', 'Crumbdown', 'Crumbdown.exe');
const app = spawn(exe, ['--serve-only'], {stdio:'inherit'});
let browser;
try {
  for(let i = 0; i < 40; i++) {
    if (app.exitCode !== null) throw Error('Launcher exited: '+ app.exitCode);
    try { if((await fetch(origin+'/race.html')).ok) break; } catch {}
    await wait(250);
  }
  const video = await fetch(origin+'/StreamingAssets/CloseEnough/Intro.mp4',{ headers:{Range:'bytes=0-127'} });
  assert.equal(video.status,206);
  assert.equal((await video.arrayBuffer()).byteLength,128);
  for (const file of ['Credits.txt','legal.html','privacy.html','terms.html','legal.css','StreamingAssets/CloseEnough/SugarRun/landscape.sgs']) {
    assert.ok((await fetch(origin+'/'+file,{method:'HEAD'})).ok, file);
  }
  assert.equal((await fetch(origin+'/Crumbdown.exe')).status,404);
  assert.equal((await fetch(origin+'/race.html',{method:'POST'})).status,405);
  browser = await chromium.launch({ channel:'msedge', args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({viewport:{width:960,height:600}});
  const errors=[], files=new Set();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{ if(r.ok()) files.add(new URL(r.url()).pathname); });
  page.on('console',m=>{if(m.type()==='error'||/Coast|Unity WebGL|SUGAR RUN|Engine version/i.test(m.text()))console.log(m.type(),m.text().slice(0,260));});
  await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
  await page.goto(origin+'/race.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!document.querySelector('#race-error').hidden || typeof document.querySelector('#unity-fullscreen-button').onclick === 'function',null,{timeout:150000});
  assert.ok(await page.locator('#race-error').isHidden(),await page.locator('#error-detail').innerText());
  assert.ok(await page.locator('#unity-loading-container').isHidden());
  for(const f of ['Browser.wasm.unityweb','Browser.data.unityweb','Browser.framework.js.unityweb','Browser.loader.js'])assert.ok(files.has('/Build/'+f),f);
  const canvas=page.locator('#unity-canvas');
  await canvas.click({position:{x:400,y:280}});
  await page.keyboard.press('Enter');
  const frame=await canvas.screenshot({type:'png',timeout:60000});
  console.log('Offline Unity initialization and input on Windows passed. Rendered canvas bytes:',frame.length);
  assert.ok(frame.length>7500,'Unexpected blank canvas');
  assert.deepEqual(errors,[]);
} finally {
  if(browser) await browser.close();
  app.kill();
}
