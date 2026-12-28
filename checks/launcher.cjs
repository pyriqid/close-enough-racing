// Run with Node against the published launcher or the local distribution.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const root = process.argv[2] || __dirname + '/CloseEnough/dist';
const read = file => fs.readFileSync(root + '/' + file, 'utf8');
const html = read('index.html');
const mac = html.match(/id="mac-download" href="([^"]+)"/)[1];
const other = html.match(/id="mac-alternate" href="([^"]+)"/)[1];
assert.equal(new URL(mac).origin, 'https://pyriqid.github.io');
assert.equal(new URL(other).origin, 'https://github.com');
assert.ok([mac,other].every(url=>url.endsWith('/Close-Enough-Mac.zip')));
const guide = html.match(/<dialog id="instructions"[\s\S]*?<\/dialog>/)[0].replace(/<[^>]*>/g, '');
assert.match(guide, /two checkpoints.*automatically.*8 seconds/i);
assert.match(guide, /Hold Space or Boost/i);
assert.match(guide, /Three pickups fill the nitro bar.*9 seconds.*release/i);
assert.doesNotMatch(html, /Risk It|260 m|<kbd>U<\/kbd>|Puzzles are optional|Gates 6–10/i);
const byId = {};
for (const [,id] of html.matchAll(/ id="([^"]+)"/g)) {
  assert(!byId[id]);
  byId[id] = { id, hidden:false, textContent:'', focus(){}, showModal(){this.open=true},
                addEventListener(name,fn){this['on'+name]=fn;} };
}
const pages = [...html.matchAll(/<button type="button" aria-controls="([^"]+)"/g)].map(([,id])=>({
  getAttribute(){return id},setAttribute(name,value){this[name]=value}
}));
byId.instructions.querySelectorAll = () => pages;
let quality = 'fast', config, delay;
const ctx = {
  console, clearTimeout(){}, setTimeout(fn){delay=fn;},
  window:{devicePixelRatio:2,WebAssembly,WebGL2RenderingContext:{},async createUnityInstance(el,options){config=options}},
  document:{getElementById:id=>byId[id],addEventListener(){},createElement(){return {}},
    head:{append(s){assert(fs.existsSync(root+'/'+s.src.split('?')[0]));s.onload()}}},
  location:{protocol:'https:',hash:''},
  localStorage:{getItem(){return quality;},setItem(key,value){quality=value;}}
};
byId.player.hidden = true;
const run = file=>vm.runInNewContext(read(file),ctx);
run('site.js');
assert.equal(byId.graphics.value,'fast');
byId.graphics.value='balanced';byId.graphics.onchange();
assert.equal(quality,'balanced');
for(const id of ['mac-download','mac-alternate']){
  // Both are plain links. The handler must leave default navigation enabled.
  byId[id].onclick({currentTarget:byId[id]});
  assert(byId['mac-status'].textContent.includes('Close-Enough-Mac.zip'));
  if(id==='mac-download')assert.equal(byId['mac-title'].textContent,'Download requested');
  delay();
  assert.equal(byId['mac-title'].textContent,'Download for Mac');
}
byId.guide.onclick();assert(byId.instructions.open && byId.checkpoints.hidden);
pages[1].onclick();assert(!byId.checkpoints.hidden && byId.driving.hidden);
byId.guide.onclick();assert(!byId.driving.hidden && byId.checkpoints.hidden);
(async()=>{
  for(const [mode,w,expected] of [['fast',1440,.75],['balanced',1440,1],['sharp',1440,1.5],['fast',2560,.5],['balanced',2560,.625]]){
    byId.player.hidden=true;
    byId['unity-canvas'].clientWidth=w;
    byId.graphics.value=mode;
    run('player.js');
    await byId.play.onclick();
    assert.equal(config.devicePixelRatio,expected);
    assert(byId.loading.hidden);
    for (const key of ['frameworkUrl','codeUrl','dataUrl'])assert(fs.existsSync(root+'/'+config[key].split('?')[0]));
  }
  console.log('Passed both download paths, status feedback, graphics settings, startup configuration, and gate guide.');
})().catch(e=>{console.error(e);process.exitCode=1;});
