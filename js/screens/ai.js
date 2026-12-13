// AI 수선 상담 (STEP 1, #req-ai) 과 AI 맞춤 FIT 추천 (STEP 3 req-fit 위 카드)
// 12/13 팀 개선방안 3번: 대화로 수선 항목을 정하고, 말로 원하는 핏을 받아 기장을 추천함
import { screen, back } from '../router.js';
import { ic, esc, toast, appbar } from '../ui.js';
import { state, save, curG, garmentLines } from '../store.js';
import { ITEMS, PANTS_PRESETS, SUB_PRESET, catOf, itemOf, won, cm, pantsLenAtFloor, shopOf } from '../data.js';

const gTitle = g => g.name || g.sub || (g.cat ? catOf(g.cat).name : '옷');
const presetOf = id => PANTS_PRESETS.find(p => p.id === id) || PANTS_PRESETS[2];
const has = (g, id) => (ITEMS[g.cat] || []).some(i => i.id === id);
const AV = () => `<span class="ai-av">${ic('sparkles')}</span>`;
const fin = w => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c < 11172 ? c % 28 : 0; }; // 받침 번호 (0 = 없음, 8 = ㄹ)
const eul = w => w + (fin(w) ? '을' : '를');
const ro = w => w + (fin(w) && fin(w) !== 8 ? '으로' : '로');
const short = (g, id) => (itemOf(g.cat, id)?.name || '').replace(/\s*\(.*\)\s*/, '');

// ───────── 말에서 수선 항목 찾기 ─────────
const RULES = [
  ['sleeve', /소매|손등|팔이 길|팔 길/],
  ['strap', /끈/],
  ['shoulder', /어깨/],
  ['waistOut', /허리.{0,6}(작|끼|껴|조이|안 ?잠)/],
  ['waistIn', /허리.{0,6}(커|크|헐|남|돌아)/],
  ['hemFix', /밑단.{0,6}(뜯|터|풀)/],
  ['hemW', /(밑단|발목).{0,6}(넓|펄럭|퍼|통)|부츠컷/],
  ['taper', /통|펑퍼짐|펄럭|허벅지|와이드|넓/],
  ['sideIn', /옆선|통|넓|퍼져/],
  ['chestIn', /품|가슴|헐렁|펄럭|박시|넓|커/],
  ['zipper', /지퍼/], ['hole', /찢|구멍|해졌/], ['button', /단추/],
  ['hem', /길|기장|끌|쌓|밟|총장/],
];
const ORDER = ['hem', 'sleeve', 'taper', 'hemW', 'waistIn', 'waistOut', 'chestIn', 'shoulder', 'sideIn', 'strap', 'zipper', 'hole', 'button', 'hemFix'];
const isDenim = g => g.sub === '청바지' || (g.info && g.info.traits && g.info.traits.mat === '데님');
function detect(g, text) {
  const t = text.replace(/\s+/g, ' ');
  let found = RULES.filter(([id, re]) => has(g, id) && re.test(t)).map(([id]) => id);
  const drop = id => { found = found.filter(x => x !== id); };
  if ((found.includes('sleeve') || found.includes('strap')) && !/총장|기장|옷 ?길이|(옷|바지|치마|원피스|코트|셔츠)(이|가) 길/.test(t)) drop('hem');
  if (found.includes('shoulder') && !/품|가슴/.test(t)) drop('chestIn');
  if (found.includes('hemW') && !/허벅지|전체|펑퍼짐/.test(t)) drop('taper');
  if (found.includes('waistIn') || found.includes('waistOut')) { if (!/품|가슴/.test(t)) drop('chestIn'); if (!/통|허벅지|펑퍼짐/.test(t)) drop('taper'); }
  if (found.includes('hemFix')) drop('hemW');
  return found.sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y));
}

// 항목별 상태 문장 [이어지는 말, 끝맺는 말]
function say(g, id) {
  const top = ['tee', 'shirt', 'jacket'].includes(g.cat);
  const S = {
    hem: g.cat === 'pants' ? ['바지가 길어서 밑단이 신발 위에 쌓이고', '바지가 길어서 밑단이 신발 위에 쌓여요'] : top ? ['옷 길이가 길고', '옷 길이가 길어요'] : ['기장이 길고', '기장이 길어요'],
    taper: ['허벅지부터 통이 넓게 떨어지고', '허벅지부터 통이 넓게 떨어져요'],
    hemW: ['발목 쪽 통이 넓고', '발목 쪽 통이 넓어요'],
    waistIn: ['허리가 남고', '허리가 남아요'], waistOut: ['허리가 끼고', '허리가 껴요'],
    sleeve: ['소매가 손등을 덮고', '소매가 손등을 덮어요'], chestIn: ['품이 남고', '품이 남아요'],
    shoulder: ['어깨선이 내려오고', '어깨선이 내려와요'], sideIn: ['옆선이 넓고', '옆선이 넓어요'], strap: ['어깨끈이 길고', '어깨끈이 길어요'],
    zipper: ['지퍼가 고장 났고', '지퍼가 고장 났어요'], hole: ['찢어지거나 구멍 난 곳이 있고', '찢어지거나 구멍 난 곳이 있어요'],
    button: ['단추가 떨어졌고', '단추가 떨어졌어요'], hemFix: ['밑단이 뜯어졌고', '밑단이 뜯어졌어요'],
  };
  return S[id] || [`${itemOf(g.cat, id)?.name || ''}이 필요하고`, `${itemOf(g.cat, id)?.name || ''}이 필요해요`];
}
const summarize = (g, ids) => ids.map((id, i) => say(g, id)[i === ids.length - 1 ? 1 : 0]).join(' ');

const START = {
  pants: ['길이가 너무 길어요', '통이 넓어서 펑퍼짐해요', '허리가 커요', '뭐가 문제인지 잘 모르겠어요'],
  skirt: ['길이가 길어요', '허리가 커요', '옆선이 넓어요', '잘 모르겠어요'],
  tee: ['총장이 길어요', '소매가 길어요', '품이 커요', '잘 모르겠어요'],
  shirt: ['소매가 길어요', '품이 커요', '어깨가 커요', '잘 모르겠어요'],
  dress: ['기장이 길어요', '품이 커요', '어깨끈이 길어요', '잘 모르겠어요'],
  jacket: ['소매가 길어요', '총장이 길어요', '어깨가 커요', '잘 모르겠어요'],
};
const CLARIFY = {
  pants: [['hem', '밑단이 신발 위에 쌓여요'], ['taper', '허벅지부터 펑퍼짐해요'], ['hemW', '발목 쪽만 넓어요'], ['waistIn', '허리가 남아요']],
  skirt: [['hem', '기장이 길어요'], ['waistIn', '허리가 남아요'], ['sideIn', '옆선이 넓어요']],
  tee: [['hem', '옷 길이가 길어요'], ['sleeve', '소매가 길어요'], ['chestIn', '품이 남아요']],
  shirt: [['sleeve', '소매가 손등을 덮어요'], ['chestIn', '품이 남아요'], ['shoulder', '어깨선이 내려와요'], ['hem', '옷 길이가 길어요']],
  dress: [['hem', '기장이 길어요'], ['waistIn', '품이 남아요'], ['strap', '어깨끈이 길어요']],
  jacket: [['sleeve', '소매가 손등을 덮어요'], ['hem', '총장이 길어요'], ['shoulder', '어깨선이 내려와요'], ['chestIn', '품이 남아요']],
};
const SHOES = [['sneakers', '운동화'], ['dress', '구두, 로퍼'], ['boots', '부츠'], ['mixed', '골고루 신어요']];
const SHOE_OBJ = { sneakers: '운동화를', dress: '구두나 로퍼를', boots: '부츠를', mixed: '여러 신발을' };
const SHOE_TOP = { sneakers: '운동화', dress: '구두, 로퍼', boots: '부츠', mixed: '여러 신발' };
const TAPER = [['taper', '발목까지 점점 좁게'], ['straight', '위아래 같은 폭으로 일자로'], ['hemW', '밑단 쪽만 살짝']];
const SLEEVE = [['wristbone', '손목뼈에 딱'], ['below', '손목 아래 1cm'], ['hand', '손등 살짝 덮게']];
const shoesOf = t => /운동화|스니커|컨버스|러닝/.test(t) ? 'sneakers' : /구두|로퍼|더비|힐|정장화/.test(t) ? 'dress' : /부츠|워커/.test(t) ? 'boots' : /골고루|다 신|여러/.test(t) ? 'mixed' : null;
// 신발, 핏 목적 → 바지 기장 프리셋
function recPreset(g, purpose, shoes) {
  const T = {
    formal: { dress: 'heel', sneakers: 'mid', boots: 'heel', mixed: 'heel' },
    crop: { dress: 'above', sneakers: 'above', boots: 'mid', mixed: 'above' },
    relaxed: { dress: 'heel', sneakers: 'floor', boots: 'floor', mixed: 'floor' },
    daily: { dress: 'heel', sneakers: 'mid', boots: 'floor', mixed: SUB_PRESET[g.sub] || 'mid' },
  };
  return (T[purpose] || T.daily)[shoes || 'mixed'];
}

// ───────── STEP 1. AI 수선 상담 ─────────
function newConsult(g) {
  return { gid: g.id, step: 'ask', items: [], tries: 0, shoes: null, taper: null, sleeve: null, photo: false, applied: false, asked: [],
    msgs: [{ from: 'ai', text: `안녕하세요, 옷라인 AI 수선 상담이에요. ${gTitle(g)} 입었을 때 어떤 점이 불편하세요? 편하게 적어 주시면 맞는 수선을 골라 드릴게요.` }] };
}
function nextQuestion(g, c) {
  const need = [];
  if (g.cat === 'pants' && c.items.includes('taper') && !c.asked.includes('taper')) need.push('taper');
  if (g.cat === 'pants' && c.items.includes('hem') && !c.asked.includes('shoes')) need.push('shoes');
  if (c.items.includes('sleeve') && !c.asked.includes('sleeve')) need.push('sleeve');
  if (g.cat === 'pants' && isDenim(g) && !c.asked.includes('photo')) need.push('photo');
  return need[0] || 'done';
}
const Q = {
  taper: '통은 어떻게 줄이고 싶으세요?',
  shoes: '주로 어떤 신발이랑 입으세요? 신발에 따라 잘 맞는 기장이 달라요.',
  sleeve: '소매 끝이 어디쯤 오면 좋겠어요?',
  photo: '옷 사진이 있으면 보내 주세요. 소재와 밑단 마감을 보고 같이 챙길 게 있는지 알려드릴게요.',
};
function quickFor(g, c) {
  if (c.step === 'ask') return START[g.cat] || START.pants;
  if (c.step === 'clarify') return (CLARIFY[g.cat] || CLARIFY.pants).map(x => x[1]);
  if (c.step === 'stuck') return ['수선사에게 직접 물어보기', '다시 고를게요'];
  if (c.step === 'taper') return TAPER.map(x => x[1]);
  if (c.step === 'shoes') return SHOES.map(x => x[1]);
  if (c.step === 'sleeve') return SLEEVE.map(x => x[1]);
  if (c.step === 'photo') return ['사진 보내기', '사진 없이 진행할게요'];
  return [];
}
function reasons(g, c) {
  const out = [];
  if (g.cat === 'pants' && c.items.includes('hem')) {
    const p = presetOf(recPreset(g, 'daily', c.shoes));
    out.push(`${SHOE_OBJ[c.shoes || 'mixed']} 주로 신으면 ${p.name} 기장이 잘 맞아요. 정확한 길이는 STEP 3에서 3D로 맞춰 봐요`);
  }
  if (c.items.includes('taper')) out.push(c.taper === 'straight' ? '허벅지부터 밑단까지 같은 폭으로 줄여서 일자로 떨어지게 해요' : '허벅지부터 발목까지 점점 좁게 줄여요');
  if (c.items.includes('hemW')) out.push('허벅지는 그대로 두고 발목 쪽 통만 줄여요');
  if (c.items.includes('waistIn')) out.push('허리 줄임은 뒤 중심선에서 줄여서 앞모양이 그대로예요');
  if (c.items.includes('sleeve')) out.push({ wristbone: '소매 끝을 손목뼈에 맞춰요', hand: '소매 끝이 손등을 살짝 덮게 맞춰요' }[c.sleeve] || '소매 끝을 손목 아래 1cm에 맞춰요');
  if (c.items.includes('chestIn')) out.push('옆선을 따라 품을 줄여서 겨드랑이 아래가 뜨지 않게 해요');
  if (c.items.includes('shoulder')) out.push('어깨선을 어깨 끝에 맞추면 소매 길이도 같이 짧아져요');
  if (c.photo) out.push('사진을 보니 워싱 밑단이라 원래 밑단 살리기를 같이 넣었어요');
  return out;
}
function cardHtml(g, c) {
  const tmp = { ...g, items: c.items, options: c.photo ? { ...g.options, hemFinish: 'original' } : g.options };
  const lines = garmentLines(tmp), sum = lines.reduce((a, l) => a + l.std, 0);
  return `<div class="ai-card">
    <h4>${ic('clipboard-check', 'ic-16')}AI 상담 결과</h4>
    <div class="rows">${lines.map(l => `<div><span>${esc(l.t)}</span><span>${won(l.std)}</span></div>`).join('')}<div class="sum"><span>표준가 합계</span><span>${won(sum)}</span></div></div>
    <ul class="why">${reasons(g, c).map(r => `<li>${ic('check')}<span>${esc(r)}</span></li>`).join('')}</ul>
    ${c.applied ? `<div class="tag ok" style="align-self:flex-start">${ic('check')}수선 항목에 담았어요</div>` : `<button class="btn primary" data-ai-apply>이 항목으로 요청서 만들기</button>`}
    <button class="btn line" data-ai-human>${ic('message-circle', 'ic-16')}수선사에게 직접 물어보기</button></div>`;
}
function msgHtml(g, c) {
  let prev = null;
  return c.msgs.map(m => {
    const lab = m.from === 'ai' && prev !== 'ai' ? `<div class="ai-who">${AV()}옷라인 AI</div>` : m.from === 'shop' && prev !== 'shop' ? `<div class="ai-who"><span class="ai-av shop">${ic('scissors')}</span>${esc(m.name)}</div>` : '';
    prev = m.from;
    if (m.card) return lab + cardHtml(g, c);
    if (m.from === 'sys') return `<div class="msg sys">${esc(m.text)}</div>`;
    if (m.img) return `<div class="msg me photo"><img src="${m.img}" alt="보낸 옷 사진"></div>`;
    return `${lab}<div class="msg ${m.from === 'me' ? 'me' : m.from === 'shop' ? 'them' : 'ai'}">${esc(m.text)}</div>`;
  }).join('');
}

screen('req-ai', {
  render() {
    const g = curG(); if (!g || !g.cat) return appbar('AI 수선 상담');
    if (!g.consult || g.consult.gid !== g.id) { g.consult = newConsult(g); save(); }
    const c = g.consult;
    return `${appbar('AI 수선 상담', { right: `<button class="ib" data-ai-reset aria-label="처음부터">${ic('rotate-ccw', 'ic-24')}</button>` })}
      <div class="ai-head"><span class="gi">${ic('sparkles')}</span><span><b>${esc(catOf(g.cat).name)} / ${esc(g.sub || '')}</b> 상담 중<br><span class="xs muted">수선사가 검토한 수선 지식으로 답해요</span></span></div>
      <div class="chat" id="aichat">${msgHtml(g, c)}</div>
      <div class="quick-replies" id="aiq">${quickFor(g, c).map(t => `<button class="chip sm" data-qr="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <form class="composer" id="aif"><input id="aii" placeholder="불편한 점을 적어 주세요" autocomplete="off" aria-label="메시지"><button class="send" aria-label="보내기">${ic('arrow-up')}</button></form>`;
  },
  mount(el) {
    const g = curG(); if (!g || !g.consult) return;
    const c = g.consult, box = el.querySelector('#aichat'), qr = el.querySelector('#aiq'), inp = el.querySelector('#aii');
    const timers = [];
    const draw = (extra = '') => { box.innerHTML = msgHtml(g, c) + extra; qr.innerHTML = quickFor(g, c).map(t => `<button class="chip sm" data-qr="${esc(t)}">${esc(t)}</button>`).join(''); box.scrollTop = box.scrollHeight; };
    const later = (ms, fn, think) => { qr.innerHTML = ''; draw(think ? `<div class="ai-think">${ic('loader-circle')}${esc(think)}</div>` : '<div class="typing"><i></i><i></i><i></i></div>'); timers.push(setTimeout(() => { fn(); save(); draw(); }, ms)); };
    const ai = text => c.msgs.push({ from: 'ai', text });
    const ask = step => { c.step = step; if (step === 'done') { c.msgs.push({ from: 'ai', text: '이렇게 맡기시면 돼요. 치수는 다음 단계에서 넣으면 수선 후 모습을 바로 보여드려요.' }); c.msgs.push({ from: 'ai', card: true }); } else { c.asked.push(step); ai(Q[step]); } };
    box.scrollTop = box.scrollHeight;

    function reply(text) {
      text = text.trim(); if (!text) return;
      c.msgs.push({ from: 'me', text }); save(); draw();
      const step = c.step;
      if (step === 'stuck') {
        if (/수선사/.test(text)) return human();
        c.step = 'clarify'; return later(700, () => ai('그럼 거울 앞에서 입었을 때 제일 신경 쓰이는 곳을 하나 골라 주세요.'));
      }
      if (step === 'ask' || step === 'clarify') {
        const cl = (CLARIFY[g.cat] || []).find(x => x[1] === text);
        const ids = cl ? [cl[0]] : detect(g, text);
        if (!ids.length) {
          c.tries++;
          if (c.tries >= 2) return later(900, () => { c.step = 'stuck'; ai('말씀만으로는 정하기 어려워요. 사진을 보고 수선사가 직접 알려드리는 게 정확해요.'); });
          return later(900, () => { c.step = 'clarify'; ai('어느 부분이 가장 불편한지 조금만 더 알려주세요. 거울 앞에서 입었을 때 제일 신경 쓰이는 곳을 골라 주셔도 돼요.'); });
        }
        c.items = [...new Set([...c.items, ...ids])].sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y));
        return later(1000, () => { ai(`정리하면 ${summarize(g, c.items)}. ${eul(c.items.map(id => short(g, id)).join(', '))}${c.items.length > 1 ? ' 같이 하면' : ' 하면'} 돼요.`); ask(nextQuestion(g, c)); });
      }
      if (step === 'taper') {
        c.taper = /밑단|살짝|발목 쪽/.test(text) ? 'hemW' : /일자|같은 폭|스트레이트/.test(text) ? 'straight' : 'taper';
        if (c.taper === 'hemW') c.items = c.items.map(x => x === 'taper' ? 'hemW' : x);
        return later(800, () => ask(nextQuestion(g, c)));
      }
      if (step === 'shoes') {
        c.shoes = shoesOf(text) || 'mixed';
        return later(800, () => { ai(`${SHOE_TOP[c.shoes]} 기준이면 ${presetOf(recPreset(g, 'daily', c.shoes)).name} 기장을 추천해요.`); ask(nextQuestion(g, c)); });
      }
      if (step === 'sleeve') {
        c.sleeve = /손목뼈|딱/.test(text) ? 'wristbone' : /덮/.test(text) ? 'hand' : 'below';
        return later(800, () => ask(nextQuestion(g, c)));
      }
      if (step === 'photo') {
        if (/없이|안 |나중|건너/.test(text)) return later(800, () => ask('done'));
        c.msgs.push({ from: 'me', img: 'img/jeans-flat.jpg' }); c.photo = true; save(); draw();
        return later(1800, () => { ai('데님 소재에 밑단이 워싱 마감이에요. 기장을 줄일 때 원래 밑단 살리기를 하면 지금 밑단 모양을 그대로 남길 수 있어요 (+2,000원).'); ask('done'); }, '사진을 보는 중이에요');
      }
      if (step === 'done') return later(900, () => ai('결과 카드에서 바로 요청서로 넘어가거나, 수선사에게 직접 물어볼 수 있어요.'));
    }
    function human() {
      if (c.msgs.some(m => m.from === 'shop')) { toast('이미 수선사에게 물어봤어요', 'message-circle'); return; }
      c.msgs.push({ from: 'me', text: '수선사에게 직접 물어볼게요' });
      c.msgs.push({ from: 'sys', text: '주변 수선집에 상담을 요청했어요. 답이 오면 알림으로 알려드려요.' }); save(); draw();
      const shop = shopOf('s1'), names = c.items.map(id => short(g, id));
      later(1800, () => c.msgs.push({ from: 'shop', name: shop.name, text: names.length
        ? `안녕하세요, ${shop.name}입니다. 말씀하신 내용이면 ${ro(names.join(', '))} 맡기시면 돼요. 요청서에 치수만 넣어 주시면 그대로 작업할게요!`
        : `안녕하세요, ${shop.name}입니다. 옷 사진을 한 장 보내 주시면 어떤 수선이 맞는지 알려드릴게요!` }));
    }
    function apply() {
      g.items = [...c.items]; g.after = {};
      if (g.cat === 'pants' && c.items.includes('hem')) g.preset = recPreset(g, 'daily', c.shoes);
      if (c.photo && c.items.includes('hem')) g.options = { ...g.options, hemFinish: 'original' };
      if (c.sleeve) g.fitPreset = { ...g.fitPreset, sleeve: c.sleeve };
      g.aiConsult = { shoes: c.shoes, taper: c.taper };
      c.applied = true; save();
      toast('AI 상담 결과로 수선 항목을 골랐어요', 'sparkles');
      setTimeout(() => back('req-items'), 250);
    }
    el.addEventListener('submit', e => { e.preventDefault(); reply(inp.value); inp.value = ''; });
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.qr) reply(b.dataset.qr);
      else if (b.hasAttribute('data-ai-apply')) apply();
      else if (b.hasAttribute('data-ai-human')) human();
      else if (b.hasAttribute('data-ai-reset')) { timers.forEach(clearTimeout); g.consult = newConsult(g); Object.assign(c, g.consult); g.consult = c; save(); draw(); }
    });
    return () => timers.forEach(clearTimeout);
  },
});

// 수선 항목 화면 위 상담 입구
export function consultEntry(g) {
  const done = g.consult && g.consult.applied && g.consult.gid === g.id;
  return `<button class="ai-entry" data-go="req-ai">${AV()}<span class="grow">${done
    ? `<b>AI 상담 결과로 골랐어요</b><br><span class="small sub">상담 내용 다시 보기</span>`
    : `<b>어떻게 수선해야 할지 모르겠어요</b><br><span class="small sub">불편한 점을 말하면 AI가 수선 항목을 골라 드려요</span>`}</span>${ic('chevron-right', 'ic-16')}</button>`;
}

// ───────── STEP 3. AI 맞춤 FIT 추천 (바지 기장) ─────────
const purposeOf = t => /크롭|발목.{0,4}보|짧게|복숭아뼈.{0,4}보|시원/.test(t) ? 'crop'
  : /출근|정장|오피스|면접|격식|하객|단정|깔끔|포멀/.test(t) ? 'formal'
  : /편하게|여유|길게|쌓이게|루즈|와이드/.test(t) ? 'relaxed' : 'daily';
const FIT_DESC = { floor: '밑단이 신발 위에 살짝 접히는', heel: '발뒤꿈치에 닿는 정장 기본', mid: '복숭아뼈 중간까지 오는', above: '복숭아뼈가 다 보이는' };
const PURPOSE_TXT = { formal: '출근용', crop: '발목이 보이는 핏', relaxed: '여유 있는 핏', daily: '데일리' };
const lenFor = (g, id) => Math.min(g.m.len, pantsLenAtFloor(state.body, g.m, presetOf(id).floor));
function pastOrder(g) {
  const list = state.orders.flatMap(o => o.garments.map(x => ({ o, x }))).filter(({ x }) => x.cat === 'pants' && x.preset && x.after && x.after.len);
  return list.find(({ x }) => x.sub === g.sub) || list[0];
}
function fitReasons(g, a, id) {
  const b = state.body, p = presetOf(id), len = lenFor(g, id);
  const out = [[ 'ruler', `키 ${b.height}cm, 다리 안쪽 ${b.inseam}cm면 총장 ${cm(len)}에서 밑단이 바닥 위 ${p.floor}cm에 와요` ]];
  const mat = g.info && g.info.applied && g.info.traits && g.info.traits.mat;
  out.push(['shirt', `${PURPOSE_TXT[a.purpose]}${a.shoes ? `에 ${SHOE_OBJ[a.shoes]} 주로 신으면` : '이면'} ${FIT_DESC[id]} 길이가 잘 어울려요${mat && mat !== '기타' ? `. ${mat} 소재라 밑단이 너무 쌓이지 않게 잡았어요` : ''}`]);
  const past = pastOrder(g);
  if (past) out.push(['archive', `내 옷장: 지난번 ${past.x.name}${past.x.preset === id ? '도' : '는'} ${presetOf(past.x.preset).name}(총장 ${cm(past.x.after.len)})로 맡기셨어요`]);
  return out;
}
const ALT_ORDER = ['floor', 'heel', 'mid', 'above'];
const ALT_DESC = { floor: '신발 위에 접힘', heel: '정장 기본', mid: '캐주얼 기본', above: '발목이 보임' };
function altsOf(rec) { const i = ALT_ORDER.indexOf(rec); return [ALT_ORDER[i - 1], ALT_ORDER[i + 1]].filter(Boolean).concat(i === 0 ? [ALT_ORDER[2]] : i === 3 ? [ALT_ORDER[1]] : []).slice(0, 2); }

function fromConsult(g) {
  if (!g.aiFit && g.aiConsult && g.aiConsult.shoes) g.aiFit = { stage: 'done', from: 'consult', text: '', purpose: 'daily', shoes: g.aiConsult.shoes, rec: g.preset || recPreset(g, 'daily', g.aiConsult.shoes) };
}
export function aiFitHtml(g) {
  fromConsult(g);
  const a = g.aiFit || { stage: 'idle' };
  const head = `<div class="aifit-h">${AV()}<b>AI 맞춤 FIT 추천</b></div>`;
  const input = (ph) => `<form class="aifit-in" data-ai-form><input id="aifq" placeholder="${ph}" autocomplete="off" aria-label="원하는 핏"><button class="send" aria-label="보내기">${ic('arrow-up')}</button></form>`;
  if (a.stage === 'idle') return `<section class="aifit" id="aifit">${head}
    <p class="small sub">어떤 핏을 원하는지 말해 주세요. 체형, 옷, 착용 목적과 지난 수선 기록을 같이 보고 기장을 추천해요.</p>
    ${input('예: 출근용으로 단정하게, 구두 신을 때')}
    <div class="chips wrap">${['출근용으로 단정하게', '운동화에 발목 보이게', '편하게 여유 있게'].map(t => `<button class="chip sm" data-ai-ex="${t}">${t}</button>`).join('')}</div></section>`;
  const me = a.text ? `<div class="bub me">${esc(a.text)}</div>` : '';
  if (a.stage === 'thinking') return `<section class="aifit" id="aifit">${head}<div class="thread">${me}<div class="typing"><i></i><i></i><i></i></div></div></section>`;
  if (a.stage === 'ask') return `<section class="aifit" id="aifit">${head}<div class="thread">${me}<div class="bub ai">${a.purpose === 'formal' ? '출근할 때는 어떤 신발을 신으세요? 신발에 따라 잘 맞는 기장이 달라요.' : '주로 어떤 신발이랑 입으세요? 신발에 따라 잘 맞는 기장이 달라요.'}</div></div>
    <div class="chips wrap">${SHOES.map(([k, t]) => `<button class="chip sm" data-ai-shoe="${k}">${t}</button>`).join('')}</div></section>`;
  const id = a.chosen || a.rec, p = presetOf(a.rec), len = lenFor(g, id), cut = g.m.len - len;
  const lead = a.from === 'consult' && !a.text ? `상담에서 ${SHOE_OBJ[a.shoes]} 주로 신는다고 하셔서 ${p.name} 기장을 추천해요.` : `말씀하신 대로라면 ${p.name} 기장이 잘 맞아요. 3D에 바로 입혀 봤어요.`;
  return `<section class="aifit" id="aifit">${head}<div class="thread">${me}<div class="bub ai">${esc(lead)}</div></div>
    <div class="aifit-rec">
      <div class="top"><span class="xs muted">${a.chosen && a.chosen !== a.rec ? '고른 기장' : 'AI 추천 기장'}</span><b>${presetOf(id).name}</b><span class="len">총장 ${cm(len)}${cut > 0 ? ` <small>${cm(cut)} 줄임</small>` : ''}</span></div>
      <ul class="why">${fitReasons(g, a, id).map(([i, t]) => `<li>${ic(i)}<span>${esc(t)}</span></li>`).join('')}</ul>
      <div class="alts-h xs muted">다른 기장과 비교</div>
      <div class="alts">${[a.rec, ...altsOf(a.rec)].slice(0, 3).map(k => `<button data-ai-alt="${k}" aria-pressed="${k === id}">${presetOf(k).name}<small>${k === a.rec ? 'AI 추천' : ALT_DESC[k]}</small></button>`).join('')}</div>
    </div>
    ${input('다른 핏을 원하면 말해 주세요')}</section>`;
}

// 핏 화면에서 AI 카드 동작. applyPreset(id) 는 기존 프리셋 버튼을 눌러 3D 와 요청서 숫자를 같이 바꿈
export function wireAiFit(el, g, onNote) {
  const host = () => el.querySelector('#aifit'); if (!host()) return () => {};
  const timers = [];
  const draw = () => { const h = host(); if (h) h.outerHTML = aiFitHtml(g); onNote && onNote(); };
  const applyPreset = id => { const b = el.querySelector(`[data-preset="${id}"]`); if (b) b.click(); };
  const finish = () => { const a = g.aiFit; a.rec = recPreset(g, a.purpose, a.shoes); a.chosen = null; a.stage = 'thinking'; draw();
    timers.push(setTimeout(() => { a.stage = 'done'; save(); applyPreset(a.rec); draw(); }, 1100)); };
  const ask = text => {
    text = (text || '').trim(); if (!text) return;
    const prev = g.aiFit || {}, purpose = purposeOf(text);
    let carry = prev.shoes || (g.aiConsult && g.aiConsult.shoes) || null;
    if (purpose === 'formal' && carry === 'sneakers') carry = null; // 출근용이면 신발을 다시 물음
    g.aiFit = { stage: 'thinking', text, purpose, shoes: shoesOf(text) || carry };
    if (g.aiFit.shoes) return finish();
    draw(); timers.push(setTimeout(() => { g.aiFit.stage = 'ask'; save(); draw(); }, 900));
  };
  el.addEventListener('submit', e => { if (!e.target.closest('[data-ai-form]')) return; e.preventDefault(); const i = el.querySelector('#aifq'); ask(i && i.value); });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.aiEx) ask(b.dataset.aiEx);
    else if (b.dataset.aiShoe) { g.aiFit.shoes = b.dataset.aiShoe; finish(); }
    else if (b.dataset.aiAlt) { g.aiFit.chosen = b.dataset.aiAlt === g.aiFit.rec ? null : b.dataset.aiAlt; save(); applyPreset(b.dataset.aiAlt); draw(); }
    else if (b.dataset.preset && g.aiFit && g.aiFit.stage === 'done') { g.aiFit.chosen = b.dataset.preset === g.aiFit.rec ? null : b.dataset.preset; save(); setTimeout(draw, 0); }
  });
  return () => timers.forEach(clearTimeout);
}

// 기장 칸 위 계산 문장 (AI 추천이 있으면 그 기장으로)
export function hemNote(g) {
  fromConsult(g);
  const b = state.body, a = g.aiFit && g.aiFit.stage === 'done' ? g.aiFit : null;
  const recId = a ? (a.chosen || a.rec) : (SUB_PRESET[g.sub] || 'mid');
  const recP = presetOf(recId), recLen = pantsLenAtFloor(b, g.m, recP.floor), nowFloor = b.inseam - (g.m.len - g.m.rise);
  const who = a ? (a.chosen && a.chosen !== a.rec ? '고른 기장' : 'AI 추천 기장') : `${esc(g.sub || '바지')} 추천 기장`;
  return recLen < g.m.len
    ? `${ic('sparkles')}<span>지금은 밑단이 ${nowFloor <= 0 ? `바닥에 ${cm(-nowFloor || 0)} 쌓여요` : `바닥 위 ${cm(nowFloor)}에 와요`}. 키 ${b.height}cm, 다리 안쪽 ${b.inseam}cm 기준 ${who}: <b>${recP.name}</b> (총장 ${cm(recLen)}, ${cm(g.m.len - recLen)} 줄임)</span>`
    : `${ic('sparkles')}<span>지금 밑단이 바닥 위 ${cm(nowFloor)}라 ${who}(<b>${recP.name}</b>)보다 이미 짧아요. 더 짧게 원할 때만 줄이세요</span>`;
}
