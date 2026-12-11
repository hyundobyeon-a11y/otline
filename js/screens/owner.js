// 사장님(수선집) 화면 (12/11). 교수님 코멘트 "1인 영세 수선집이 실측 입력, 7단계 변경, 채팅 응대까지 할 수 있나"에 답하는 화면
// - 사장님이 누르는 버튼은 3개뿐: 요청 받기, 수선 시작, 수선 완료 (수거, 배송은 옷라인 기사, 수령은 손님, 매장 수령 대기는 자동)
// - 치수는 손님이 요청서에 적은 숫자를 그대로 보여줌. 사장님이 앱에 실측을 넣지 않음
// - 고객 문의는 옷라인 상담원이 먼저 받음. 앱이 어려우면 문자 답장(1, 2)으로도 받음
// 이 브라우저 사용자의 주문(래미안옷수선 s1) + 다른 손님 예시 주문 2건(state.ownerDemo)을 같이 보여줌
import { screen, refresh } from '../router.js';
import { ic, esc, toast, appbar, fmtShort, fmtDate } from '../ui.js';
import { state, save, advance, orderSteps, changes, schedule, quote } from '../store.js';
import { shopOf, catOf, itemOf, FIELDS, won, cm } from '../data.js';

const SHOP_ID = 's1';
const iso = d => d.toISOString();
const dayAt = (n, h) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return iso(d); };
const gTitle = g => g.name || g.sub || catOf(g.cat).name;

// 다른 손님 예시 주문. 처음 열 때 한 번 만들어 저장 (데모 처음부터 누르면 다시 만들어짐)
// 사진: 위키미디어 공용. 착용 = sergejf (CC BY 2.0, 일부 잘라냄), 전체 = Juanmak (퍼블릭 도메인). mark = 착용 사진 위 줄일 선(%)
const DEMO_V = 2;
function demoOrders() {
  if (state.ownerDemo && state.ownerDemoV === DEMO_V) return state.ownerDemo;
  state.ownerDemoV = DEMO_V;
  state.ownerDemo = [
    { id: 'd1', demo: true, who: '김○○ 손님', no: 'OT-DEMO-0101', shopId: SHOP_ID, createdAt: dayAt(0, 9), status: 0,
      garments: [{ id: 'dg1', cat: 'pants', sub: '청바지', name: '연청 청바지', items: ['hem'],
        m: { len: 104, waistH: 40, hipH: 49, thighH: 30, rise: 28, hemH: 20 }, after: { len: 98, waistH: 40, hipH: 49, thighH: 30, rise: 28, hemH: 20 },
        options: { hemFinish: 'original' }, note: '워싱 밑단 살려주세요', photos: ['img/jeans-worn.jpg', 'img/jeans-flat.jpg'],
        mark: { top: 70.5, left: 44, width: 30, hem: 77 }, credit: '사진: 위키미디어 공용 (sergejf, CC BY 2.0 / Juanmak, 퍼블릭 도메인)', damage: { zones: [], types: [] } }],
      booking: { dropoff: 'visit', date: dayAt(1, 11), slot: '11-13', receive: 'store', ship: 'normal' }, history: [dayAt(0, 9)] },
    { id: 'd2', demo: true, who: '이○○ 손님', no: 'OT-DEMO-0102', shopId: SHOP_ID, createdAt: dayAt(-1, 18), status: 2,
      garments: [{ id: 'dg2', cat: 'pants', sub: '면바지', name: '베이지 면바지', items: ['hem', 'hemW'],
        m: { len: 108, waistH: 42, hipH: 51, thighH: 31, rise: 29, hemH: 21 }, after: { len: 103, waistH: 42, hipH: 51, thighH: 31, rise: 29, hemH: 19 },
        options: {}, note: '', photos: [], damage: { zones: [], types: [] } }],
      booking: { dropoff: 'pickup', date: dayAt(0, 10), slot: '10-12', receive: 'delivery', ship: 'normal' }, history: [dayAt(-1, 18), dayAt(-1, 19), dayAt(0, 11)] },
  ];
  save();
  return state.ownerDemo;
}
const allOrders = () => [...demoOrders(), ...state.orders.filter(o => o.shopId === SHOP_ID && !o.canceled)];
const findOrder = id => allOrders().find(o => o.id === id);

// 한 단계 넘김. 사용자 주문은 store.advance (손님 쪽 알림, 채팅이 같이 생김), 예시 주문은 상태만
function step(o) {
  if (o.demo) { if (o.status < 6) { o.status++; o.history[o.status] = new Date().toISOString(); } save(); }
  else advance(o);
}
// 수선 완료 뒤 '수령 대기'처럼 자동으로 바뀌는 단계는 같이 넘김
function stepAuto(o) { while (o.status < 6 && orderSteps(o)[o.status + 1]?.by === '자동') step(o); }

// 지금 사장님이 할 일. btn 이 있으면 큰 버튼, 없으면 기다리는 줄
function actionOf(o) {
  const sch = schedule(o.booking, shopOf(SHOP_ID)), when = `${fmtShort(sch.start)} ${o.booking.slot.replace('-', '~')}시`;
  const visit = o.booking.dropoff !== 'pickup';
  switch (o.status) {
    case 0: return { kind: 'accept', btn: '요청 받기', icon: 'check', n: 1, toast: '요청을 받았어요. 손님에게 예약 확정 알림이 갔어요', decline: true };
    case 1: return visit ? { kind: 'start', btn: '옷 받고 수선 시작', icon: 'scissors', n: 2, toast: '수선을 시작했어요', pre: `손님이 ${when}에 맡기러 와요` }
      : { wait: `옷라인 기사가 ${when}에 옷을 수거해 와요` };
    case 2: return { kind: 'start', btn: '수선 시작', icon: 'scissors', n: 1, toast: '수선을 시작했어요' };
    case 3: return { kind: 'finish', btn: '요청서대로 수선 완료', icon: 'check-check', n: 1, auto: true, toast: '수선 완료를 손님에게 알렸어요' };
    case 4: return o.booking.receive === 'delivery' && o.booking.ship === 'self' ? { kind: 'finish', btn: '직접 배달 출발', icon: 'bike', n: 1, toast: '배달 출발을 알렸어요' }
      : { wait: '옷라인 기사가 옷을 가지러 와요' };
    case 5: return { wait: o.booking.receive === 'delivery' ? '손님에게 가는 중이에요. 손님이 받으면 정산돼요' : '손님이 찾으러 와요. 찾아가면 정산돼요' };
    default: return null;
  }
}

// 손님 문의 (12/11 팀원 전달: 교수님이 "고연령 사장님이 실시간 채팅을 할 수 있나" 의문).
// 손님 채팅은 옷라인 상담원이 먼저 받아 한 문장으로 정리해 보내고, 사장님은 글자 대신 버튼 하나로 답하거나 안심번호로 전화함
const ASK = { who: '이○○ 손님', item: '베이지 면바지', q: '밑단 통도 같이 줄이면 내일 오후까지 받을 수 있을까요?',
  replies: ['네, 내일 오후까지 돼요', '하루 더 걸려요', '전화로 설명할게요'] };
function askHtml() {
  const a = state.ownerAsk;
  return `<section class="card sec o-askcard"><div class="sec-h"><h3>손님 문의 ${a == null ? 1 : 0}건</h3><span class="tag">상담원이 정리</span></div>
    <div class="o-q"><span>${esc(ASK.who)}, ${esc(ASK.item)}</span><p>"${esc(ASK.q)}"</p><small>${ic('headphones', 'ic-16')}손님 채팅을 옷라인 상담원이 한 문장으로 정리했어요</small></div>
    ${a == null ? `<div class="o-replies">${ASK.replies.map((r, i) => `<button class="o-reply ${i === 2 ? 'call' : ''}" data-reply="${i}">${i === 2 ? ic('phone') : ''}${esc(r)}</button>`).join('')}</div>`
      : `<div class="o-ans">${ic(a === 2 ? 'phone' : 'check-circle-2')}<span>${a === 2 ? '안심번호로 손님과 전화를 연결했어요' : `"${esc(ASK.replies[a])}"라고 손님에게 전달했어요`}</span></div>`}
    <p class="o-note">${ic('hand', 'ic-16')}글자를 칠 필요 없이 버튼 하나로 답해요. 길게 설명할 땐 전화로 바로 연결돼요.</p></section>`;
}

// 사장님이 누르는 3단계 (요청 받기, 수선 시작, 수선 완료) 진행 점
const SHOP_STEPS = [['요청 받기', 1], ['수선 시작', 3], ['수선 완료', 4]];
const dots = o => `<div class="o-steps">${SHOP_STEPS.map(([t, k]) => `<span class="${o.status >= k ? 'on' : ''}"><i>${o.status >= k ? ic('check') : ''}</i>${t}</span>`).join('')}</div>`;

function measureRows(g) {
  const ch = changes(g);
  if (!ch.length) return '';
  return `<div class="o-measure">${ch.map(c => `<div><span>${esc(FIELDS[c.f].label)}</span><b>${cm(c.from)} → ${cm(c.to)}</b><em>${Math.abs(c.d) >= 0.25 ? `${cm(Math.abs(c.d))} ${c.d < 0 ? '줄임' : '늘림'}` : ''}</em></div>`).join('')}</div>`;
}

function photosHtml(g) {
  const ph = (g.photos || []).filter(Boolean).slice(0, 2);
  if (!ph.length) return '';
  const ch = changes(g)[0], k = g.mark;
  const cut = k && ch ? `<span class="hem" style="top:${k.hem}%;left:${k.left}%;width:${k.width}%"></span><span class="cut" style="top:${k.top}%;left:${k.left}%;width:${k.width}%"><em>여기까지 ${cm(Math.abs(ch.d))} 줄임</em></span>` : '';
  return `<div class="o-photos n${ph.length}">${ph.map((src, i) => `<figure><img src="${esc(src)}" alt="손님이 보낸 사진 ${i + 1}">${i === 0 ? cut : ''}<figcaption>${i === 0 ? '착용 사진' : '전체 사진'}</figcaption></figure>`).join('')}</div>
    ${g.credit ? `<p class="o-credit">${esc(g.credit)}</p>` : ''}`;
}

function card(o) {
  const g = o.garments[0], a = actionOf(o);
  const its = g.items.map(id => itemOf(g.cat, id)).filter(Boolean).map(x => x.name).join(', ');
  const drop = o.booking.dropoff === 'pickup' ? `${ic('truck', 'ic-16')}옷라인 기사 수거` : `${ic('store', 'ic-16')}손님 방문`;
  const total = (o.quote || quote(o.garments, shopOf(SHOP_ID), o.booking)).work;
  return `<article class="o-card ${a && a.btn ? 'todo' : ''}">
    <div class="o-top"><span>${esc(o.demo ? o.who : '옷라인 회원 손님')}</span><span class="tag">${drop}</span></div>
    <div class="o-req">
      <div class="o-req-h"><span class="w">OTLINE 수선 요청서</span><span>${esc(o.no)}</span></div>
      ${photosHtml(g)}
      <div class="o-req-b">
        <h3>${esc(gTitle(g))} <small>${esc(its)}</small></h3>
        ${measureRows(g)}
        ${g.note ? `<p class="o-ask">${ic('message-square', 'ic-16')}<span><b>손님 요청</b> ${esc(g.note)}</span></p>` : ''}
        <p class="o-note">${ic('ruler', 'ic-16')}손님이 요청서에 적은 치수예요. 따로 재서 넣을 필요 없어요.</p>
      </div>
    </div>
    ${dots(o)}
    ${a && a.pre ? `<p class="o-wait">${ic('clock', 'ic-16')}${esc(a.pre)}</p>` : ''}
    ${a && a.btn ? `<button class="o-btn" data-act="${o.id}">${ic(a.icon)}${esc(a.btn)}</button>${a.decline ? `<button class="link o-decline" data-decline="${o.id}">이 요청은 어려워요</button>` : ''}`
      : a ? `<div class="o-wait row"><span class="grow">${ic('hourglass', 'ic-16')}${esc(a.wait)}</span><button class="btn xs" data-demo="${o.id}">데모: 다음 단계</button></div>` : ''}
    <div class="o-foot"><span>${fmtShort(new Date(o.createdAt))} 요청</span><span>수선비 ${won(total)}</span></div>
  </article>`;
}

screen('owner', {
  render() {
    const shop = shopOf(SHOP_ID), list = allOrders();
    const active = list.filter(o => o.status < 6), done = list.filter(o => o.status >= 6);
    const todo = active.filter(o => actionOf(o)?.btn);
    const rest = active.filter(o => !actionOf(o)?.btn);
    const paid = done.reduce((s, o) => s + (o.quote || quote(o.garments, shop, o.booking)).work, 0);
    const cnt = k => active.filter(o => actionOf(o)?.kind === k).length;
    const nNew = cnt('accept'), nStart = cnt('start'), nFin = cnt('finish');
    const first = list.find(o => o.status === 0) || list[0], fg = first.garments[0], fc = changes(fg)[0];
    const fsch = schedule(first.booking, shop);
    return `${appbar('사장님 화면')}
    <main class="content owner">
      <section class="status-card"><span class="k">${fmtDate(new Date())}, ${esc(shop.name)} 사장님</span>
        <h2>${nNew ? `새 요청이 ${nNew}건 왔어요` : todo.length ? `처리할 옷이 ${todo.length}벌 있어요` : '지금은 할 일이 없어요'}</h2>
        <div class="o-count">
          <span><b>${nNew}</b>받을 요청</span><span><b>${nStart}</b>시작할 수선</span><span><b>${nFin}</b>끝낼 수선</span>
        </div></section>
      <div class="notice">${ic('hand')}<span>사장님이 누르는 버튼은 <b>요청 받기, 수선 시작, 수선 완료</b> 3개예요. 수거와 배송은 옷라인 기사가, 손님 문의는 옷라인 상담원이 먼저 받아요.</span></div>
      ${todo.length ? `<section class="sec"><div class="group-h">지금 할 일</div>${todo.map(card).join('')}</section>` : ''}
      ${askHtml()}
      ${rest.length ? `<section class="sec"><div class="group-h">기다리는 중</div>${rest.map(card).join('')}</section>` : ''}
      <section class="card sec"><div class="sec-h"><h3>앱이 어려우면 문자로</h3><span class="tag">전화, 문자 대행</span></div>
        <p class="small sub">새 요청이 오면 옷라인이 문자로 보내드려요. 숫자 하나만 답장하면 앱 버튼을 누른 것과 같아요.</p>
        <div class="sms">
          <div class="in">[옷라인] 새 수선 요청<br>${esc(gTitle(fg))} ${fc ? `${esc(FIELDS[fc.f].label)} ${cm(fc.from)} → ${cm(fc.to)}` : ''}<br>${fmtShort(fsch.start)} ${esc(first.booking.slot.replace('-', '~'))}시 ${first.booking.dropoff === 'pickup' ? '옷라인 기사 수거' : '손님 방문'}<br>받으시면 1, 어려우면 2 를 답장해 주세요</div>
          <div class="out">1</div>
          <div class="in">[옷라인] 예약이 확정됐어요. 수선 시작은 3, 완료는 4 를 답장해 주세요</div>
        </div></section>
      <section class="card sec"><div class="sec-h"><h3>옷라인이 대신 해드리는 일</h3></div>
        <div class="o-help">
          <span>${ic('message-circle')}<b>손님 문의</b>옷라인 상담원이 먼저 받아 정리하고, 사장님은 버튼이나 전화로 답해요</span>
          <span>${ic('clipboard-list')}<b>가게 정보 등록</b>가격표, 작업 사진은 옷라인 직원이 방문해서 올려드려요</span>
          <span>${ic('truck')}<b>수거, 배송</b>옷라인 기사가 가게로 가지러 오고 가져다드려요</span>
        </div></section>
      <section class="card sec"><div class="sec-h"><h3>정산</h3><span class="tag ok">${ic('shield-check', 'ic-16')}안심결제</span></div>
        <div class="bill"><div class="l"><span>끝난 수선 ${done.length}건</span><span>${won(paid)}</span></div><div class="l"><span>진행 중 ${active.length}건</span><span>손님이 받으면 정산</span></div></div></section>
    </main>`;
  },
  mount(el) {
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.reply != null) {
        state.ownerAsk = +b.dataset.reply; save();
        toast(state.ownerAsk === 2 ? '안심번호로 손님에게 전화를 연결해요' : '답을 손님 채팅에 전달했어요', state.ownerAsk === 2 ? 'phone' : 'message-circle'); refresh(); return;
      }
      const o = findOrder(b.dataset.act || b.dataset.demo || b.dataset.decline); if (!o) return;
      if (b.dataset.act) {
        const a = actionOf(o);
        for (let i = 0; i < a.n; i++) step(o);
        if (a.auto) stepAuto(o);
        toast(a.toast, 'bell'); refresh();
      } else if (b.dataset.demo) { step(o); stepAuto(o); refresh(); }
      else if (b.dataset.decline) toast('옷라인 상담원이 손님에게 다른 수선집을 안내해요', 'phone');
    });
  },
});
