const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const name = 'portfolio-loading-screen-web-45fps.mp4';
assert.deepEqual(fs.readFileSync('dist/' + name), fs.readFileSync('assets/branding/' + name));
const src = fs.readFileSync('src/interaction.js', 'utf8');
const movie = src.slice(src.indexOf('let stopFilm,'), src.indexOf('let entranceFinished'));
for (const mode of ['playing', 'error', 'blocked', 'timeout', 'stall']) {
  const listeners = {}, timers = new Map(), classes = new Set();
  let removed = false, plays = 0;
  const video = {
    addEventListener(type, fn) { listeners[type] = fn },
    play() { plays++; return { catch(fn) { if (mode === 'blocked') fn() } } },
    pause() {}, replaceChildren() {}, removeAttribute() {}, load() {},
    remove() { removed = true }
  };
  const layer = {
    classList: { add: x => classes.add(x), contains: x => classes.has(x) },
    querySelector: () => ({content:{firstElementChild:{cloneNode:()=>video}}}),
    append: el => assert.equal(el, video)
  };
  const context = {
    document: {querySelector: () => layer},
    setTimeout(fn, ms) { timers.set(ms, fn); return ms },
    clearTimeout(ms) { timers.delete(ms) }
  };
  vm.runInNewContext(movie + '\nstartFilm(); startFilm();', context);
  assert.equal(plays, 1);
  assert.equal(video.muted, true);
  if (mode === 'playing') {
    listeners.playing();
    assert(classes.has('playing'));
    assert(!timers.has(800));
    assert(vm.runInNewContext('filmPending', context));
    video.currentTime = 9.9;
    listeners.timeupdate();
    assert(vm.runInNewContext('filmPending', context));
    listeners.ended();
    assert(!vm.runInNewContext('filmPending', context));
    vm.runInNewContext('exitFilm()', context);
    assert(classes.has('exiting'));
    timers.get(340)();
  } else if (mode === 'stall') { listeners.playing(); timers.get(2500)(); }
  else if (mode === 'error') listeners.error();
  else if (mode === 'timeout') timers.get(800)();
  assert(!vm.runInNewContext('filmPending', context));
  assert(removed && layer.hidden);
}
console.log('Loader video, fallback, cleanup and asset checks passed');

