import './style.css';
import { randomIndex } from './random.js';

const MAX = 20;
const PER_ROW = 10;
const STORE = 'sticks';

const $ = (id) => document.getElementById(id);
const input = $('option');
const note = $('note');
const clear = $('clear');
const motion = $('motion');
const tube = $('tube');
const list = $('sticks');
const shake = $('shake');
const label = $('label');
const result = $('result');
const fate = $('fate');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const sticks = []; // { text, el }
let spilled = []; // 刚倒掉的选项，还能捡回来
let busy = false;
let drawn = null;
let keep = true;
let canShakePhone = false;
let needsPermission = false;

/* ---------- 签 ---------- */

// 字占几格：汉字一格，横躺的字母数字约半格
const measure = (text) => [...text].reduce((sum, ch) => sum + (ch < '\u2e80' ? 0.58 : 1), 0);
const isShortCode = (text) => /^[\x21-\x7e]{1,4}$/.test(text);

function write(el, text) {
  const upright = isShortCode(text);
  el.textContent = text;
  el.classList.toggle('upright', upright);
  return upright ? text.length : Math.max(measure(text), 1);
}

function makeStick(text) {
  const el = document.createElement('li');
  const word = document.createElement('span');
  const pull = document.createElement('button');
  const stick = { text, el };
  el.style.setProperty('--len', write(word, text));
  el.style.setProperty('--sink', Math.round(Math.random() * 16));
  pull.type = 'button';
  pull.setAttribute('aria-label', `拿掉 ${text}`);
  pull.addEventListener('click', (event) => {
    if (busy) return;
    if (event.detail === 0) (el.nextElementSibling?.querySelector('button') ?? input).focus();
    remove([stick]);
  });
  el.append(word, pull);
  return stick;
}

// 放进签筒，返回放不下的那些
function add(texts) {
  const fresh = texts.slice(0, MAX - sticks.length).map(makeStick);
  const rest = texts.slice(fresh.length);
  spilled = [];
  sticks.push(...fresh);
  list.append(...fresh.map((stick) => stick.el));
  refresh();
  fresh.forEach((stick, i) => dropIn(stick.el, i * 70));
  if (rest.length) note.textContent = `签筒满了，最多 ${MAX} 支`;
  return rest;
}

function remove(gone) {
  for (const stick of gone) sticks.splice(sticks.indexOf(stick), 1);
  refresh();
  gone.forEach(({ el }, i) => flyOut(el, i * 30));
}

function refresh() {
  const n = sticks.length;
  const back = n > PER_ROW ? Math.ceil(n / 2) : 0; // 放不下就分前后两排
  list.classList.toggle('crowd', back > 0);
  list.style.setProperty('--cols', back || Math.max(n, 1));
  sticks.forEach(({ el }, i) => {
    el.classList.toggle('back', i < back);
    el.style.setProperty('--col', i < back ? i : i - back + (back ? back - n / 2 : 0));
  });

  const ready = n >= 2;
  label.textContent = ready ? '摇' : `还差${n ? '一' : '两'}支`;
  label.classList.toggle('wait', !ready);
  shake.setAttribute('aria-disabled', String(!ready));
  if (!ready) note.textContent = '多个选项用逗号隔开，可以一次放进去';
  else note.textContent = canShakePhone ? '点签筒，或者摇手机' : '点签筒就开摇';
  motion.hidden = !(ready && needsPermission);
  clear.hidden = n === 0 && spilled.length === 0;
  clear.textContent = spilled.length ? '捡回来' : '倒空签筒';

  try {
    localStorage.setItem(STORE, JSON.stringify(sticks.map((stick) => stick.text)));
  } catch {
    // 隐私模式下存不了，不影响使用
  }
}

/* ---------- 动作 ---------- */

function dropIn(el, delay = 0) {
  if (calm.matches) return;
  el.animate(
    [
      { translate: '0 -110svh', easing: 'cubic-bezier(.5, 0, .9, .6)' },
      { translate: '0 22px', offset: 0.6, easing: 'ease-out' },
      { translate: '0 -12px', offset: 0.8, easing: 'ease-in' },
      { translate: '0 0' },
    ],
    { duration: 460, delay, fill: 'backwards' },
  );
}

async function flyOut(el, delay = 0) {
  el.inert = true;
  if (!calm.matches) {
    await el.animate(
      { translate: ['0 0', '0 -120svh'] },
      { duration: 280, delay, easing: 'cubic-bezier(.6, 0, .9, .5)', fill: 'forwards' },
    ).finished;
  }
  el.remove();
}

async function rattle(winner) {
  const beats = 14;
  const duration = 1800;
  const swing = Array.from({ length: beats + 1 }, (_, k) => (k % 2 ? 1 : -1) * Math.sin((Math.PI * k) / beats) ** 0.5);
  tube.animate(
    swing.map((s) => ({ rotate: `${s * 3.5}deg`, translate: `${s * 8}px`, easing: 'ease-in-out' })),
    { duration },
  );

  // 两支陪跑的签和抽中的那支一起往上冒，最后才见分晓
  const climbers = new Set([winner]);
  while (climbers.size < Math.min(3, sticks.length)) climbers.add(sticks[randomIndex(sticks.length)]);
  const reach = tube.clientHeight * 0.17;
  const jumps = sticks.map((stick) => {
    const top = climbers.has(stick) ? reach * (0.8 + Math.random() * 0.4) : 0;
    const frames = [];
    for (let k = 0; k < beats; k++) {
      const base = top * (k / beats) ** 1.5;
      frames.push({ translate: `0 ${-base}px`, easing: 'ease-out' });
      frames.push({ translate: `0 ${-base - 6 - Math.random() * 22}px`, easing: 'ease-in' });
    }
    frames.push({ translate: `0 ${-top}px` });
    return stick.el.animate(frames, { duration, fill: 'forwards' });
  });
  await Promise.all(jumps.map((jump) => jump.finished));

  await Promise.all(
    sticks.map(({ el }) =>
      el === winner.el
        ? el.animate({ translate: '0 -130svh' }, { duration: 280, delay: 160, easing: 'cubic-bezier(.6, 0, .9, .5)', fill: 'forwards' }).finished
        : el.animate({ translate: '0 0' }, { duration: 160, delay: 60, easing: 'ease-in', fill: 'forwards' }).finished,
    ),
  );
  winner.el.style.visibility = 'hidden';
  for (const { el } of sticks) el.getAnimations().forEach((animation) => animation.cancel());
}

/* ---------- 抽签 ---------- */

async function draw() {
  if (busy) return;
  if (sticks.length < 2) {
    if (!calm.matches) tube.animate({ rotate: ['0deg', '1.4deg', '-1.4deg', '0deg'] }, 260);
    input.focus();
    return;
  }
  busy = true;
  input.blur();
  drawn = sticks[randomIndex(sticks.length)];
  if (!calm.matches) await rattle(drawn);
  reveal(drawn.text);
}

function reveal(text) {
  const length = write($('fate-text'), text);
  fate.style.setProperty('--per', Math.min(length, 8));
  fate.style.setProperty('--cols', Math.ceil(length / 8));
  result.setAttribute('aria-label', `抽中：${text}`);
  keep = true;
  result.showModal();
  if (calm.matches) return;
  result.animate({ opacity: [0, 1] }, 140);
  fate.animate(
    [
      { translate: '0 -120svh', rotate: '-8deg', easing: 'cubic-bezier(.5, 0, .9, .6)' },
      { translate: '0 0', rotate: '2.5deg', offset: 0.5, easing: 'ease-out' },
      { translate: '0 -3svh', rotate: '-1deg', offset: 0.74, easing: 'ease-in' },
      { translate: '0 0', rotate: '0deg' },
    ],
    { duration: 640 },
  );
  $('choices').animate({ opacity: [0, 1] }, { duration: 160, delay: 520, fill: 'backwards' });
}

async function dismiss(putBack) {
  if (!result.open || fate.classList.contains('leaving')) return;
  keep = putBack;
  if (!calm.matches) {
    fate.classList.add('leaving');
    await fate.animate(
      putBack ? { translate: '0 -120svh' } : { translate: '110vw -30svh', rotate: '28deg' },
      { duration: 280, easing: 'cubic-bezier(.6, 0, .9, .5)', fill: 'forwards' },
    ).finished.catch(() => {}); // 连按两次 Esc 时浏览器会抢先关掉
  }
  result.close();
}

result.addEventListener('close', () => {
  fate.classList.remove('leaving');
  fate.getAnimations().forEach((animation) => animation.cancel());
  drawn.el.style.visibility = '';
  if (keep) {
    dropIn(drawn.el);
  } else {
    sticks.splice(sticks.indexOf(drawn), 1);
    drawn.el.remove();
    refresh();
  }
  busy = false;
  shake.focus({ preventScroll: true });
});

result.addEventListener('cancel', (event) => {
  event.preventDefault();
  dismiss(true);
});
$('put-back').addEventListener('click', () => dismiss(true));
$('take-out').addEventListener('click', () => dismiss(false));
shake.addEventListener('click', draw);

/* ---------- 写签 ---------- */

const split = (value) => value.split(/[\n,，、;；]+/).map((text) => text.trim()).filter(Boolean);

$('write').addEventListener('submit', (event) => {
  event.preventDefault();
  if (busy) return;
  const texts = split(input.value);
  if (!texts.length && sticks.length >= 2) return shake.focus(); // 写完了再按一次回车，就轮到签筒
  input.value = add(texts).join('、');
  input.focus();
});

// 从备忘录、表格里贴来的多行清单：单行输入框会吞掉换行，先换成顿号
input.addEventListener('paste', (event) => {
  const text = event.clipboardData.getData('text').trim();
  if (!text.includes('\n')) return;
  event.preventDefault();
  input.setRangeText(split(text).join('、'), input.selectionStart, input.selectionEnd, 'end');
});

clear.addEventListener('click', () => {
  if (busy) return;
  if (spilled.length) return add(spilled);
  spilled = sticks.map((stick) => stick.text);
  remove([...sticks]);
});

/* ---------- 摇手机 ---------- */

let lastJolt = 0;
let jolts = 0;

function feelMotion({ acceleration: a }) {
  if (!a || a.x === null) return;
  if (!canShakePhone) {
    // 真的收到数据，才说明这台手机能摇
    canShakePhone = true;
    needsPermission = false;
    refresh();
  }
  if (Math.hypot(a.x, a.y, a.z) < 14) return;
  const now = performance.now();
  if (now - lastJolt < 120) return; // 还是同一下
  jolts = now - lastJolt < 700 ? jolts + 1 : 1;
  lastJolt = now;
  if (jolts < 3 || sticks.length < 2) return;
  jolts = 0;
  draw();
}

if (window.DeviceMotionEvent && matchMedia('(pointer: coarse)').matches) {
  // iPhone 要用户点一下才肯给传感器权限
  needsPermission = typeof DeviceMotionEvent.requestPermission === 'function';
  addEventListener('devicemotion', feelMotion);
}

motion.addEventListener('click', async () => {
  const answer = await DeviceMotionEvent.requestPermission().catch(() => 'denied');
  needsPermission = false;
  refresh();
  if (answer === 'granted') {
    removeEventListener('devicemotion', feelMotion);
    addEventListener('devicemotion', feelMotion);
  } else {
    note.textContent = '没拿到权限，点签筒一样能摇';
  }
});

/* ---------- 开场 ---------- */

import('@fontsource/wdxl-lubrifont-sc'); // 完整字体的清单不小，别挡着首屏

let saved;
try {
  saved = JSON.parse(localStorage.getItem(STORE));
} catch {
  // 存坏了就当没存过
}
add(Array.isArray(saved) ? saved.map(String) : []);
if (matchMedia('(hover: hover) and (pointer: fine)').matches && sticks.length < 2) input.focus();
