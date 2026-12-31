// 해외구매대행 발주 변환 탭
// 사방넷 주문서확인처리 파일 → 국가별 변경양식(.xls) + 배대지 발주 파일에 붙일 줄
// 고객 정보(이름·주소·전화·통관번호)는 이 브라우저 안에서만 다루고 서버로 보내지 않는다.
// 설정과 분할출고 대기 목록은 이 브라우저의 localStorage 에만 저장된다.
(function (root) {
"use strict";

// ---------- 고정 형식 ----------
const T_HEAD = ["날짜", "주문번호", "주문자명", "주문자TEL", "수취인", "수취인TEL", "수취인HP", "우편번호", "주소", "나머지주소", "개인통관고유부호", "메모",
  "구입사이트", "상거래유형", "용도구분", "판매중개업체명", "판매중개업체 등록부호", "구매대행업체명", "구매대행업체 등록부호", "배송대행업체명", "배송대행업체 등록부호",
  "상품코드", "옵션", "PCS", "Unit Value (USD)", "Value (USD)", "상품별 주문번호", "상품 일련번호", "PCC일회용인증번호", "주문완료일시", "상품판매페이지URL",
  "상품 카테고리 1단계", "상품 카테고리 2단계", "판매업체명", "판매업체 등록부호", "판매업체 아이디"];
const B_HEAD = ["정산", "쇼핑몰", "주문일", "사방넷번호", "발주확인일", "주문번호", "수취인", "수취인TEL", "수취인HP", "우편번호", "주소", "나머지주소",
  "개인통관고유부호", "메모", "구입사이트", "상품코드", "옵션", "PCS", "해외출고", "국내출고", "미출고", "ACI", "CJ", "비고", "Net value"];
// 국가별 고정값 칸 (설정에서 입력)
const FIXED = [["type", "상거래유형"], ["use", "용도구분"], ["cat1", "상품 카테고리 1단계"], ["cat2", "상품 카테고리 2단계"], ["seller", "판매업체명"],
  ["sellerNo", "판매업체 등록부호"], ["sellerId", "판매업체 아이디"], ["agent", "구매대행업체명"], ["agentNo", "구매대행업체 등록부호"],
  ["fwd", "배송대행업체명"], ["fwdNo", "배송대행업체 등록부호"]];
const NEED_FIXED = ["type", "use", "cat1", "cat2", "seller"];  // 변경양식 필수인데 파일에 없는 값

const DEFAULTS = {
  countries: [{name: "영국", prefixes: "TH-"}, {name: "미국", prefixes: "MAG_, MAVI_, GUM_"}],
  // 나라별 고정값. 비어 있는 칸만 이 값으로 채운다 (설정에서 바꾼 값이 우선)
  // 판매업체명은 구매대행(B)일 때 바이크앤코가 산 해외 판매처
  fixed: {"영국": {type: "B", use: "1", cat1: "해외직구", cat2: "건강기능식품", seller: "Time Health Ltd", agent: "주식회사 바이크앤코", agentNo: "K26002395"},
          "미국": {type: "B", use: "1", cat1: "해외직구", cat2: "건강기능식품", seller: "Magceutics LLC", agent: "주식회사 바이크앤코", agentNo: "K26002395"}},
  malls: [
    {name: "스마트스토어", site: "smartstore.naver.com", url: "https://smartstore.naver.com/brainessence/products/{코드}", broker: "", brokerNo: ""},
    {name: "쿠팡", site: "www.coupang.com", url: "https://www.coupang.com/vp/products/{코드}", broker: "", brokerNo: ""},
    {name: "아임웹", site: "www.brainessence.co.kr", url: "https://brainessence.co.kr/shop_view/?idx={코드}", broker: "", brokerNo: ""},
    {name: "ESM지마켓, G마켓, 지마켓", site: "www.gmarket.co.kr", url: "https://item.gmarket.co.kr/Item?goodscode={코드}", broker: "", brokerNo: "", links: "gm"},
    {name: "ESM옥션, 옥션", site: "www.auction.co.kr", url: "https://itempage3.auction.co.kr/DetailView.aspx?itemno={코드}", broker: "", brokerNo: "", links: "au"},
    {name: "11번가", site: "www.11st.co.kr", url: "https://www.11st.co.kr/products/{코드}", broker: "", brokerNo: "", links: "st"},
    {name: "롯데온", site: "www.lotteon.com", url: "https://www.lotteon.com/p/product/{코드}", broker: "", brokerNo: "", links: "lo"}
  ],
  // 상품코드 → USD 단가 (사용자 12/30 전달 Net Value). TH-MC6은 아직 없음, SK(슬립칵테일)는 사방넷에서 낱개로 나뉘어 들어와 빼 둠
  prices: {"MAG_KIDDO": 33.77, "GUM_ADU": 53.36, "MAG_T120": 21.90, "MAG_PRO": 48.70, "MAVI_Energy": 22.99, "TH-MAG": 20.59, "TH-BBP": 19.89,
    "TH-PS": 16.17, "TH-LTAN": 17.18, "TH-APG": 20.21, "TH-GPC": 21.70, "TH-AG": 12.66, "TH-LUTEIN": 22.15, "TH-OMEGA3": 22.15, "TH-BLACKMACA": 18.64, "TH-NTC": 14.46},
  split: {maxPcs: 4, maxUsd: 150, days: 2, by: "order"},
  holidays: "2027-01-01, 2027-02-06, 2027-02-07, 2027-02-08, 2027-02-09, 2027-03-01, 2027-05-05, 2027-05-13, 2027-08-16, 2027-09-14, 2027-09-15, 2027-09-16, 2027-10-04, 2027-10-11, 2027-12-27"
};
// 몰별 상품번호 → 판매 페이지 (프로모션 대시보드 몰별 현황에서 복사, 12/30 기준). 마스터상품번호·전시상품번호 등 어느 번호로 와도 찾는다
const LINK_PRE = {gm: "https://item.gmarket.co.kr/Item?goodscode=", au: "https://itempage3.auction.co.kr/DetailView.aspx?itemno=",
  st: "https://www.11st.co.kr/products/", lo: "https://www.lotteon.com/p/product/"};
const LINKS = {"st":{"9754925939":"9754925939","9712696615":"9712696615","9512794078":"9512794078","9429516515":"9429516515","13138479":"9429516515","9429515747":"9429515747","9429514459":"9429514459","9429513046":"9429513046","9429507573":"9429507573","13138478":"9429507573","9429506863":"9429506863","9429506211":"9429506211","9429493405":"9429493405","9362748949":"9362748949","13021616":"9362748949","9362748189":"9362748189","9362747389":"9362747389","9362746016":"9362746016","9362695832":"9362695832","13021586":"9362695832","9362689515":"9362689515","9362684596":"9362684596","9362680503":"9362680503","9362625162":"9362625162"},"lo":{"LO2805154333":"LO2805154333","LO2621090629":"LO2621090629","LO2221888189":"LO2221888189","LO2221883134":"LO2221883134"},"gm":{"6669053876":"4905230591","4905230591":"4905230591","6669053014":"4905230194","4905230194":"4905230194","6669051055":"4905229549","4905229549":"4905229549","6669042452":"4905225221","4905225221":"4905225221","6638890428":"4890386393","4890386393":"4890386393","6638872398":"4890377379","4890377379":"4890377379","6540821980":"4841027850","4841027850":"4841027850","6540821033":"4841027389","4841027389":"4841027389","6540819804":"4841026700","4841026700":"4841026700","6540799518":"4841015094","4841015094":"4841015094","6540791436":"4841009982","4841009982":"4841009982","6540785997":"4841006399","4841006399":"4841006399","6540783868":"4841005268","4841005268":"4841005268","6540675837":"4840944956","4840944956":"4840944956","6540670910":"4840942623","4840942623":"4840942623","6297903386":"4723371747","4723371747":"4723371747","6297855948":"4723347644","4723347644":"4723347644","6297852879":"4723346206","4723346206":"4723346206","6230215820":"4690762028","4690762028":"4690762028","6230212950":"4690760286","4690760286":"4690760286","6230211664":"4690759566","4690759566":"4690759566","6230207620":"4690757635","4690757635":"4690757635","6214222380":"4682846181","4682846181":"4682846181","3883227714":"3645139694","3645139694":"3645139694"},"au":{"6669053876":"F713266681","F713266681":"F713266681","6669053014":"F713266106","F713266106":"F713266106","6669051055":"F713264695","F713264695":"F713264695","6669042452":"F713259639","F713259639":"F713259639","6638890428":"F698571273","F698571273":"F698571273","6638872398":"F698561904","F698561904":"F698561904","6540821980":"F648318131","F648318131":"F648318131","6540821033":"F648317870","F648317870":"F648317870","6540819804":"F648317419","F648317419":"F648317419","6540799518":"F648309850","F648309850":"F648309850","6540791436":"F648307239","F648307239":"F648307239","6540785997":"F648304416","F648304416":"F648304416","6540783868":"F648303491","F648303491":"F648303491","6540675837":"F648259516","F648259516":"F648259516","6540670910":"F648257056","F648257056":"F648257056","6297903386":"F530385439","F530385439":"F530385439","6297855948":"F530363293","F530363293":"F530363293","6297854569":"F530362634","F530362634":"F530362634","6297852879":"F530361779","F530361779":"F530361779","6297711855":"F530299012","F530299012":"F530299012","6297694608":"F530291370","F530291370":"F530291370","6230215820":"F496648354","F496648354":"F496648354","6230212950":"F496647276","F496647276":"F496647276","6230211664":"F496646619","F496646619":"F496646619","6230207620":"F496644601","F496644601":"F496644601","6214222380":"F489123138","F489123138":"F489123138"}};
const KNOWN_CODES = ["TH-MAG", "TH-BBP", "TH-LTAN", "TH-PS", "TH-APG", "TH-GPC", "TH-NMNH", "TH-RVT", "TH-LUTEIN", "TH-OMEGA3", "TH-BLACKMACA", "TH-AG", "TH-NTC", "TH-MC6", "GUM_ADU",
  "MAG_T120", "MAG_PRO", "MAG_KIDDO", "MAG_IRON", "MAVI_Energy"];

// ---------- 작은 도구 ----------
const str = v => v == null ? "" : String(v).trim();
const digits = v => str(v).replace(/\D/g, "");
const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
function mobile(v) {
  let d = digits(v);
  if (d.startsWith("82") && d.length >= 11) d = "0" + d.slice(2);
  if (!/^01[016789]\d{7,8}$/.test(d)) return "";
  return d.length === 11 ? d.slice(0, 3) + "-" + d.slice(3, 7) + "-" + d.slice(7) : d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6);
}
// 문장 안에 들어 있는 휴대폰 번호 (쿠팡 기타메세지에 들어 있음)
const mobileIn = v => (str(v).match(/01[016789][-\s]?\d{3,4}[-\s]?\d{4}/) || [""]).map(mobile)[0];
const ymd = d => d.toISOString().slice(0, 10);
function addBizDays(day, n, holidays) {
  const d = new Date(day + "T00:00:00Z");
  while (n > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6 && !holidays.has(ymd(d))) n--;
  }
  return ymd(d);
}
const md = day => Number(day.slice(5, 7)) + "/" + Number(day.slice(8, 10));
const names = v => str(v).split(/\s*,\s*/).filter(Boolean);
const findMall = (settings, name) => settings.malls.find(m => names(m.name).includes(name));
// 판매 페이지: 몰 상품 목록에 있으면 그 주소, 없으면 URL 규칙으로 만든다
function pageUrl(m, code) {
  if (!m || !code) return "";
  const hit = m.links && LINKS[m.links] && LINKS[m.links][code];
  if (hit) return LINK_PRE[m.links] + hit;
  return str(m.url) ? str(m.url).replace("{코드}", code) : "";
}
const holidaySet = s => new Set(str(s).split(/[\s,]+/).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)));

function merge(saved) {
  const s = JSON.parse(JSON.stringify(DEFAULTS));
  if (!saved) return s;
  for (const k of ["countries", "holidays"]) if (saved[k] != null) s[k] = saved[k];
  if (Array.isArray(saved.malls)) {  // 저장된 몰은 그대로, 새로 생긴 기본 몰만 덧붙인다
    const have = new Set(saved.malls.flatMap(m => names(m.name)));
    s.malls = [...saved.malls, ...s.malls.filter(m => !names(m.name).some(n => have.has(n)))];
  }
  for (const [c, v] of Object.entries(saved.fixed || {})) {
    s.fixed[c] = {...(s.fixed[c] || {})};
    for (const [k, x] of Object.entries(v || {})) if (str(x)) s.fixed[c][k] = x;
  }
  s.prices = {...s.prices, ...(saved.prices || {})};
  s.split = {...s.split, ...(saved.split || {})};
  return s;
}

// ---------- 1. 사방넷 파일 읽기 ----------
const COLS = {mall: "쇼핑몰명", code: "상품코드(쇼핑몰)", orderDate: "주문일자", sabang: "사방넷주문번호", buyer: "주문자명", orderedAt: "주문일시",
  orderNo: "주문번호(쇼핑몰)", name: "수취인명", tel1: "수취인전화번호1", tel2: "수취인전화번호2", telC: "통관용전화번호", zip: "수취인우편번호", addr: "수취인주소",
  pcc: "개인통관번호", memo: "배송메세지", etc: "기타메세지", model: "모델명", product: "상품명", option: "옵션(수집)", qty: "수량", ea: "EA(확정)",
  invoice: "송장번호", itemNo: "쇼핑몰 주문번호", pccCode: "PCC"};
function parse(aoa, settings) {
  const hi = aoa.slice(0, 10).findIndex(r => r.some(c => str(c) === "쇼핑몰명") && r.some(c => str(c) === "모델명"));
  if (hi < 0) throw new Error("사방넷 파일의 제목 줄(쇼핑몰명, 모델명)을 찾지 못했어요.");
  const head = aoa[hi].map(str), at = {};
  for (const [k, name] of Object.entries(COLS)) {
    let i = head.indexOf(name);
    if (i < 0) i = head.findIndex(h => h.startsWith(name));
    at[k] = i;
  }
  const missing = ["mall", "code", "orderNo", "name", "zip", "addr", "pcc", "model"].filter(k => at[k] < 0).map(k => COLS[k]);
  if (missing.length) throw new Error("사방넷 파일에 이 칸이 없어요: " + missing.join(", "));
  const countries = settings.countries.map(c => ({name: c.name, prefixes: str(c.prefixes).split(/[\s,]+/).filter(Boolean)}));
  const lines = [], skipped = [];
  for (const r of aoa.slice(hi + 1)) {
    const g = k => at[k] < 0 ? "" : str(r[at[k]]);
    if (!g("mall") && !g("model")) continue;
    const model = g("model"), c = countries.find(c => c.prefixes.some(p => model.startsWith(p)));
    if (!c) { skipped.push({mall: g("mall"), model, product: g("product")}); continue; }
    const ea = Number(digits(g("ea")) || 0), qty = Number(digits(g("qty")) || 0);
    const phone = mobile(g("telC")) || mobile(g("tel2")) || mobile(g("tel1")) || mobileIn(g("etc"));
    lines.push({country: c.name, mall: g("mall"), code: g("code"), orderDate: g("orderDate").slice(0, 10), sabang: g("sabang"), buyer: g("buyer"),
      orderedAt: digits(g("orderedAt")).slice(0, 14), orderNo: g("orderNo"), itemNo: g("itemNo") || g("orderNo"), name: g("name"), phone,
      zipRaw: g("zip"), zip: digits(g("zip")), addr: g("addr").replace(/\s+/g, " "), pcc: g("pcc").toUpperCase(), memo: g("memo"),
      model, option: g("option"), pcs: ea || qty, eaMissing: !ea && qty > 0, invoice: g("invoice"), pccCode: g("pccCode")});
  }
  return {lines, skipped};
}

// ---------- 2. 분할출고 나누기 ----------
// 한 박스(출고 1건)는 수량 maxPcs 개 이하, 금액 maxUsd USD 미만으로 채운다.
function pack(lines, split, prices) {
  const boxes = [];
  let box = null;
  for (const l of lines) {
    const p = Number(prices[l.model]) || 0;
    for (let u = 0; u < l.pcs; u++) {
      const fits = box && box.pcs + 1 <= split.maxPcs && (!p || box.usd + p < split.maxUsd);
      if (!fits) boxes.push(box = {pcs: 0, usd: 0, items: new Map()});
      box.pcs++; box.usd += p;
      box.items.set(l, (box.items.get(l) || 0) + 1);
    }
  }
  return boxes;
}

function convert(lines, settings, shipDate, queue) {
  const S = settings.split, prices = settings.prices, hol = holidaySet(settings.holidays);
  const issues = [], seen = new Set();
  const issue = (l, text) => { const k = (l ? l.orderNo + l.model : "") + text; if (!seen.has(k)) { seen.add(k); issues.push({line: l, text}); } };
  const mallOf = name => findMall(settings, name);
  for (const c of settings.countries) {
    const f = settings.fixed[c.name] || {}, empty = NEED_FIXED.filter(k => !str(f[k])).map(k => FIXED.find(x => x[0] === k)[1]);
    if (empty.length && lines.some(l => l.country === c.name)) issue(null, c.name + " 고정값이 비어 있어요: " + empty.join(", ") + " (설정에서 입력)");
  }
  for (const l of lines) {
    if (!l.phone) issue(l, "수취인 휴대폰 번호가 없어요");
    if (!l.pcc) issue(l, "개인통관고유부호가 없어요");
    else if (!/^[PO]\d{12}$/.test(l.pcc)) issue(l, "개인통관고유부호 형식 확인 (" + l.pcc.length + "자리)");
    if (!(Number(prices[l.model]) > 0)) issue(null, "USD 단가가 없어요: " + l.model + " (설정에서 입력, 그 전까지는 금액 기준 분할을 못 해요)");
    const m = mallOf(l.mall);
    if (!m) issue(l, "몰 설정이 없어요: " + l.mall + " (구입사이트·URL이 비어요)");
    else if (m.links && l.code && !(LINKS[m.links] || {})[l.code]) issue(l, "상품 목록에 없는 " + l.mall + " 상품번호 " + l.code + "라 URL을 규칙으로 만들었어요 (확인)");
    if (!l.pcs) issue(l, "수량이 0이에요");
    if (l.eaMissing) issue(l, "EA(확정)이 비어 수량 " + l.pcs + "개로 넣었어요");
    if (l.addr.length > 100) issue(l, "주소가 100자를 넘어요");
    if (l.zip.length !== 5) issue(l, "우편번호가 5자리가 아니에요");
  }
  // 같은 사람(통관번호)이 같은 나라로 여러 주문: 주문 기준일 때만 알림
  if (S.by !== "person") {
    const by = new Map();
    for (const l of lines) if (l.pcc) { const k = l.country + l.pcc; by.set(k, (by.get(k) || new Set()).add(l.orderNo)); }
    for (const l of lines) if (l.pcc && by.get(l.country + l.pcc).size > 1) issue(l, "같은 통관번호로 주문이 " + by.get(l.country + l.pcc).size + "건이라 변경양식에서 합배송으로 묶여요");
  }
  // 묶음: 주문 기준이면 나라+주문번호, 사람 기준이면 나라+통관번호
  const groups = new Map();
  for (const l of lines) {
    const k = l.country + "|" + (S.by === "person" ? (l.pcc || l.name + l.phone) : l.orderNo);
    groups.set(k, [...(groups.get(k) || []), l]);
  }
  const parcels = [];
  for (const g of groups.values()) {
    const boxes = pack(g, S, prices), split = boxes.length > 1, count = new Map(), shipped = new Set(), made = [];
    boxes.forEach((b, i) => {
      const release = i ? addBizDays(shipDate, S.days * i, hol) : shipDate;
      if (b.usd >= S.maxUsd) issue([...b.items.keys()][0], "1개만으로도 " + S.maxUsd + " USD 이상이에요");
      const byOrder = new Map();
      for (const [l, n] of b.items) {
        byOrder.set(l.orderNo, [...(byOrder.get(l.orderNo) || []), {...l, pcs: n, firstShip: !shipped.has(l)}]);
        shipped.add(l);  // 이 줄(사방넷번호)이 처음 나가는 출고인지 표시: 사방넷 송장 업로드에 쓴다
      }
      for (const [no, ls] of byOrder) {
        const n = count.get(no) || 0; count.set(no, n + 1);
        made.push({country: ls[0].country, base: no, part: n, release, note: split ? "분할출고" + (i + 1) + "(" + md(release) + ")" : "", lines: ls, first: n === 0});
      }
    });
    // 나뉜 주문은 주문번호에 _1, _2 … (ACI가 같은 주문번호를 받지 않음). 안 나뉜 주문은 그대로
    for (const p of made) {
      const no = count.get(p.base) > 1 ? p.base + "_" + (p.part + 1) : p.base;
      parcels.push({...p, id: p.country + "|" + no, orderNo: no});
    }
  }
  const today = parcels.filter(p => p.release <= shipDate);
  const held = parcels.filter(p => p.release > shipDate);
  const due = (queue || []).filter(q => q.release <= shipDate && (!q.releasedOn || q.releasedOn === shipDate) && !today.some(p => p.id === q.id));
  const out = [...today, ...due.map(q => ({...q, fromQueue: true}))];
  // 오늘 같은 사람에게 가는 주문이 여럿이면 합배송: 합계가 분할 기준을 넘으면 알림
  for (const ps of mates(out).values()) if (ps.length > 1) {
    const ls = ps.flatMap(p => p.lines), pcs = ls.reduce((a, l) => a + l.pcs, 0), usd = ls.reduce((a, l) => a + (Number(prices[l.model]) || 0) * l.pcs, 0);
    if (pcs > S.maxPcs || usd >= S.maxUsd) issue(ls[0], "합배송 " + ps.length + "건 합계 " + pcs + "개, " + round(usd, 2) + " USD로 분할 기준을 넘어요");
  }
  return {today: out, held, due, issues};
}

// ---------- 3. 출력 줄 만들기 ----------
// 합배송 묶음: 같은 나라·수취인·통관번호·주소
function mates(parcels) {
  const g = new Map();
  for (const p of parcels) { const l = p.lines[0], k = [p.country, l.name, l.pcc, l.addr].join("|"); g.set(k, [...(g.get(k) || []), p]); }
  return g;
}
// 변경양식: 이름순으로 정렬해 합배송 건을 위아래로 붙이고, 둘째 줄부터는 상품코드 칸부터만 채운다
function templateRows(parcels, settings) {
  const rows = [];
  const groups = [...mates(parcels).values()].sort((a, b) => a[0].lines[0].name.localeCompare(b[0].lines[0].name, "ko"));
  for (const ps of groups) ps.forEach((p, pi) => {
    const f = settings.fixed[p.country] || {};
    p.lines.forEach((l, li) => {
      const i = pi + li;  // 묶음 안 첫 줄만 앞 칸을 채움
      const m = findMall(settings, l.mall) || {}, price = Number(settings.prices[l.model]) || 0;
      const head = i ? Array(21).fill("") : [l.orderDate.replace(/-/g, ""), p.orderNo, l.buyer, "", l.name, l.phone, l.phone, l.zip, l.addr, "", l.pcc, l.memo,
        str(m.site), str(f.type), str(f.use), str(m.broker), str(m.brokerNo), str(f.agent), str(f.agentNo), str(f.fwd), str(f.fwdNo)];
      rows.push([...head, l.model, l.option, l.pcs, price || "", price ? round(price * l.pcs, 2) : "", l.itemNo, String(li + 1), l.pccCode || "", l.orderedAt,
        pageUrl(m, l.code), str(f.cat1), str(f.cat2), str(f.seller), str(f.sellerNo), str(f.sellerId)]);
    });
  });
  return rows;
}
function baedajiRows(parcels, settings, shipDate) {
  const rows = [];
  for (const p of parcels) p.lines.forEach((l, i) => {
    const m = findMall(settings, l.mall) || {};
    const who = i ? Array(9).fill("") : [p.orderNo, l.name, l.phone, l.phone, l.zipRaw, l.addr, "", l.pcc, l.memo];
    rows.push(["", l.mall, l.orderDate, l.sabang, i ? "" : shipDate, ...who, str(m.site), l.model, l.option, l.pcs, l.pcs, "", "", p.first ? l.invoice : "", "", p.note, ""]);
  });
  return rows;
}
// 사방넷 송장 업로드용: 사방넷번호 / 수취인명 / 송장번호(빈 칸). 오늘 처음 나가는 출고분만, 사방넷번호당 한 줄.
// 분할 건은 그 사방넷번호가 처음 나가는 날 한 번만 넣는다 (사방넷 송장이 덮어써지지 않게)
function invoiceRows(parcels) {
  const seen = new Set(), rows = [];
  for (const p of parcels) for (const l of p.lines)
    if (l.firstShip && l.sabang && !seen.has(l.sabang)) { seen.add(l.sabang); rows.push([l.sabang, l.name, ""]); }
  return rows;
}
const tsv = rows => rows.map(r => r.map(c => str(c).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");

const api = {T_HEAD, B_HEAD, DEFAULTS, merge, parse, convert, templateRows, baedajiRows, invoiceRows, addBizDays, mobile, holidaySet, tsv};
if (typeof module !== "undefined") module.exports = api;
if (typeof document === "undefined") return;

// ---------- 4. 화면 ----------
const SET_KEY = "order-settings", Q_KEY = "order-split-queue", TEST_KEY = "order-test";
const XLSX_SRC = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
const $ = id => document.getElementById(id);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const kst = () => new Date().toLocaleDateString("sv-SE", {timeZone: "Asia/Seoul"});
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
let settings = merge(load(SET_KEY, null)), queue = load(Q_KEY, []), parsed = null, result = null, el = null;
const saveQueue = () => localStorage.setItem(Q_KEY, JSON.stringify(queue));
// 테스트 모드: 결과는 보고 받을 수 있지만 대기 목록에는 아무것도 저장하지 않는다 (처음엔 켜져 있음)
const testing = () => localStorage.getItem(TEST_KEY) !== "off";
let xlsxP = null;
const xlsx = () => root.XLSX ? Promise.resolve(root.XLSX) : xlsxP || (xlsxP = new Promise((ok, no) => {
  const s = document.createElement("script");
  s.src = XLSX_SRC; s.onload = () => ok(root.XLSX); s.onerror = () => { xlsxP = null; no(new Error("엑셀 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.")); };
  document.head.appendChild(s);
}));

// 셀 값을 글자로: 긴 번호가 지수 표기로 바뀌지 않게 원래 값에서 직접 만든다
function sheetRows(X, ws) {
  const ref = ws["!ref"]; if (!ref) return [];
  const R = X.utils.decode_range(ref), out = [];
  for (let r = R.s.r; r <= R.e.r; r++) {
    const row = [];
    for (let c = R.s.c; c <= R.e.c; c++) {
      const cell = ws[X.utils.encode_cell({r, c})];
      if (!cell || cell.v == null) row.push("");
      else if (cell.t === "n" && cell.z && X.SSF.is_date(cell.z)) row.push(X.SSF.format("yyyy-mm-dd hh:mm:ss", cell.v));
      else if (cell.t === "n") row.push(Number.isInteger(cell.v) ? String(cell.v) : String(cell.v));
      else row.push(String(cell.v));
    }
    out.push(row);
  }
  return out;
}

const btn = (id, label, extra = "") => "<button type='button' data-act='" + esc(id) + "'" + extra + ">" + esc(label) + "</button>";
const tbl = (head, rows) => rows.length ? "<div class='wrap'><table><tr>" + head.map(h => "<th>" + esc(h) + "</th>").join("") + "</tr>" +
  rows.map(r => "<tr>" + r.map(c => "<td>" + (c?.html ?? esc(c)) + "</td>").join("") + "</tr>").join("") + "</table></div>" : "<p class='sub'>해당 없음</p>";

function render() {
  if (!el) return;
  el.innerHTML = "<h3>해외구매대행 발주 변환</h3><p class='sub'>사방넷 주문서확인처리 파일을 넣으면 국가별 변경양식(.xls)과 배대지 발주 파일에 붙일 줄이 나와요. " +
    "고객 정보는 이 브라우저 안에서만 변환하고 어디에도 올리지 않아요.</p>" +
    "<p class='ordbar'><label>출고일 <input type='date' id='ordDate' value='" + esc(($("ordDate") || {}).value || kst()) + "'></label> " +
    "<label class='filebtn'>사방넷 파일 선택<input type='file' id='ordFile' accept='.xlsx,.xls'></label> " +
    "<label><input type='checkbox' id='ordTest'" + (testing() ? " checked" : "") + "> 테스트 (대기 목록에 저장 안 함)</label> " +
    btn("reset", "테스트 데이터 초기화") + " <span id='ordMsg' class='sub'></span></p>" +
    (testing() ? "<div class='err'>테스트 중이에요. 받은 파일 이름 앞에 '테스트_'가 붙고, 분할 대기 건은 저장되지 않아요. 실제로 쓸 때 체크를 끄세요.</div>" : "") +
    "<div id='ordResult'></div><h3 id='order-queue'>분할출고 대기 목록</h3><div id='ordQueue'></div>" +
    "<details id='ordSet'><summary><b>설정</b> <span class='sub'>USD 단가 · 국가별 고정값 · 몰별 구입사이트와 URL · 분할 기준</span></summary><div id='ordSetBody'></div></details>";
  renderResult(); renderQueue(); renderSettings();
}

function run() {
  if (!parsed) { result = null; return; }
  const day = $("ordDate").value || kst();
  result = convert(parsed.lines, settings, day, queue);
  result.day = day;
}

function renderResult() {
  const box = $("ordResult");
  if (!result) { box.innerHTML = ""; return; }
  const day = result.day.replace(/-/g, "");
  let h = "";
  const by = settings.countries.map(c => ({name: c.name, ps: result.today.filter(p => p.country === c.name)})).filter(x => x.ps.length);
  h += "<div class='tiles'>" + by.map(x => "<div class='tile'><b>" + x.ps.length + "</b>" + esc(x.name) + " 오늘 출고 (" +
    x.ps.reduce((a, p) => a + p.lines.reduce((b, l) => b + l.pcs, 0), 0) + "개)</div>").join("") +
    "<div class='tile" + (result.held.length ? " hot" : "") + "'><b>" + result.held.length + "</b>대기로 넘김</div>" +
    "<div class='tile'><b>" + result.due.length + "</b>대기에서 오늘 출고</div>" +
    "<div class='tile" + (result.issues.length ? " hot" : "") + "'><b>" + result.issues.length + "</b>확인 필요</div></div>";
  h += "<p class='ordbar'>" + by.map(x => btn("dl-t-" + x.name, x.name + " 변경양식 받기") + " " + btn("cp-b-" + x.name, x.name + " 배대지 줄 복사")).join(" ") +
    " " + btn("dl-b", "배대지 붙여넣기 파일 받기") + " " + btn("dl-inv", "사방넷 송장 업로드 양식 받기") + " <span id='ordDone' class='sub'></span></p>" +
    "<p class='sub'>" + (testing() ? "테스트 중이라 파일을 받아도 대기 목록은 바뀌지 않아요." :
    "파일을 받으면 오늘 대기로 넘긴 건이 아래 대기 목록에 저장되고, 대기에서 나간 건은 출고됨으로 바뀌어요. 같은 날 다시 변환해도 겹치지 않아요.") + "</p>";
  if (result.issues.length) h += "<h3>확인 필요 · " + result.issues.length + "건</h3>" +
    tbl(["몰", "주문번호", "수취인", "상품코드", "내용"], result.issues.map(i => [i.line?.mall || "-", i.line?.orderNo || "-", i.line?.name || "-", i.line?.model || "-", i.text]));
  for (const x of by) h += "<h3>" + esc(x.name) + " · 오늘 출고 " + x.ps.length + "건</h3>" +
    tbl(["주문번호", "몰", "수취인", "휴대폰", "상품코드", "PCS", "Value (USD)", "비고"], x.ps.flatMap(p => p.lines.map((l, i) => {
      const pr = Number(settings.prices[l.model]) || 0;
      return [i ? "" : p.orderNo, l.mall, i ? "" : l.name, i ? "" : l.phone || {html: "<span class='tag bad'>없음</span>"}, l.model, l.pcs, pr ? round(pr * l.pcs, 2) : "-",
        p.fromQueue ? "대기에서 · " + p.note : p.note];
    })));
  if (result.held.length) h += "<h3>오늘 대기로 넘기는 분할 건 · " + result.held.length + "건</h3>" +
    tbl(["주문번호", "나라", "수취인", "상품", "출고 예정일"], result.held.map(p => [p.orderNo, p.country, p.lines[0].name, p.lines.map(l => l.model + " ×" + l.pcs).join(", "), p.release]));
  if (parsed.skipped.length) {
    const c = {};
    for (const s of parsed.skipped) c[s.mall + " · " + (s.model || s.product)] = (c[s.mall + " · " + (s.model || s.product)] || 0) + 1;
    h += "<p class='sub'>해외 출고가 아니라 뺀 줄 " + parsed.skipped.length + "개: " + esc(Object.entries(c).map(([k, n]) => k + " " + n).join(", ")) + "</p>";
  }
  box.innerHTML = h;
}

function renderQueue() {
  const box = $("ordQueue"), day = ($("ordDate") || {}).value || kst();
  const cutoff = addBizDays(day, 0, new Set()); // 오늘
  queue = queue.filter(q => !q.releasedOn || (new Date(cutoff) - new Date(q.releasedOn)) / 864e5 <= 30);
  const rows = [...queue].sort((a, b) => a.release.localeCompare(b.release)).map(q => [q.country, q.orderNo, q.lines[0].name, q.lines.map(l => l.model + " ×" + l.pcs).join(", "),
    q.release, q.releasedOn ? {html: "<span class='tag ok'>" + esc(md(q.releasedOn)) + " 출고</span>"} : q.release <= day ? {html: "<span class='tag warn'>오늘 출고 대상</span>"} : {html: "<span class='tag info'>대기</span>"},
    {html: btn("del-" + q.id, "삭제")}]);
  box.innerHTML = "<p class='sub'>이 브라우저에만 저장돼요. 다른 컴퓨터에서 쓰려면 내보낸 파일을 불러오세요. 출고된 건은 30일 뒤 목록에서 지워져요.</p>" +
    tbl(["나라", "주문번호", "수취인", "상품", "출고 예정일", "상태", ""], rows) +
    "<p class='ordbar'>" + btn("q-export", "대기 목록 내보내기") + " <label class='filebtn'>대기 목록 불러오기<input type='file' id='ordQIn' accept='.json'></label></p>";
}

function renderSettings() {
  const s = settings, cs = s.countries.map(c => c.name);
  const inp = (path, v, w) => "<input data-set='" + esc(path) + "' value='" + esc(v ?? "") + "'" + (w ? " style='width:" + w + "'" : "") + ">";
  const codes = [...new Set([...KNOWN_CODES, ...Object.keys(s.prices), ...(parsed ? parsed.lines.map(l => l.model) : [])])].sort();
  let h = "<p class='sub'>설정은 이 브라우저에 저장돼요. 저장하면 열려 있는 파일을 다시 변환해요.</p>";
  h += "<h3>분할 기준</h3><p>한 번에 보낼 수량 최대 " + inp("split.maxPcs", s.split.maxPcs, "5em") + "개 · 금액 " + inp("split.maxUsd", s.split.maxUsd, "6em") +
    " USD 미만 · 남은 건은 영업일 " + inp("split.days", s.split.days, "4em") + "일 뒤 · 기준 <select data-set='split.by'><option value='order'" + (s.split.by !== "person" ? " selected" : "") +
    ">주문번호별</option><option value='person'" + (s.split.by === "person" ? " selected" : "") + ">같은 수취인(통관번호)별</option></select></p>" +
    "<p class='sub'>공휴일 (영업일 계산에서 빼는 날, 쉼표로 구분)</p><p><textarea data-set='holidays' rows='2' style='width:100%'>" + esc(s.holidays) + "</textarea></p>";
  h += "<h3>USD 단가</h3><p class='sub'>상품코드별 1개 단가예요. 엑셀에서 '상품코드, 단가' 두 칸을 복사해 아래 칸에 붙여넣어도 돼요.</p>" +
    "<div class='wrap'><table><tr><th>상품코드</th><th>USD 단가</th></tr>" + codes.map(c => "<tr><td>" + esc(c) + "</td><td>" + inp("price." + c, s.prices[c], "7em") + "</td></tr>").join("") +
    "</table></div><p><textarea id='ordPaste' rows='3' style='width:100%' placeholder='TH-MAG	25.5'></textarea></p>";
  h += "<h3>나라별 고정값</h3><div class='wrap'><table><tr><th>칸</th>" + cs.map(c => "<th>" + esc(c) + "</th>").join("") + "</tr>" +
    "<tr><td>상품코드 시작</td>" + s.countries.map((c, i) => "<td>" + inp("country." + i, c.prefixes) + "</td>").join("") + "</tr>" +
    FIXED.map(([k, label]) => "<tr><td>" + esc(label) + (NEED_FIXED.includes(k) ? " *" : "") + "</td>" + cs.map(c => "<td>" + inp("fixed." + c + "." + k, (s.fixed[c] || {})[k]) + "</td>").join("") + "</tr>").join("") +
    "</table></div><p class='sub'>* 변경양식 필수 칸이에요. 상거래유형은 A·B·C 중 하나예요.</p>";
  h += "<h3>몰별 구입사이트·판매페이지</h3><p class='sub'>쇼핑몰명은 사방넷에 나오는 이름이고, 쉼표로 여러 이름을 적을 수 있어요. URL의 {코드} 자리에 사방넷의 상품코드(쇼핑몰)가 들어가요. G마켓·옥션·11번가·롯데온은 프로모션 대시보드의 상품 목록에 있는 번호면 그 상품 페이지를 그대로 써요.</p>" +
    "<div class='wrap'><table><tr><th>사방넷 쇼핑몰명</th><th>구입사이트</th><th>판매페이지 URL</th><th>판매중개업체명</th><th>등록부호</th></tr>" +
    s.malls.map((m, i) => "<tr>" + ["name", "site", "url", "broker", "brokerNo"].map(k => "<td>" + inp("mall." + i + "." + k, m[k], k === "url" ? "26em" : "") + "</td>").join("") + "</tr>").join("") +
    "</table></div><p class='ordbar'>" + btn("mall-add", "몰 추가") + "</p>";
  h += "<p class='ordbar'>" + btn("set-save", "설정 저장", " class='main'") + " " + btn("set-export", "설정 내보내기") +
    " <label class='filebtn'>설정 불러오기<input type='file' id='ordSIn' accept='.json'></label> <span id='ordSaved' class='sub'></span></p>";
  $("ordSetBody").innerHTML = h;
}

function readSettings() {
  const s = JSON.parse(JSON.stringify(settings));
  for (const i of el.querySelectorAll("[data-set]")) {
    const [k, a, b] = i.dataset.set.split("."), v = i.value.trim();
    if (k === "split") s.split[a] = a === "by" ? v : Number(v) || 0;
    else if (k === "holidays") s.holidays = v;
    else if (k === "price") { if (v) s.prices[a] = Number(v); else delete s.prices[a]; }
    else if (k === "country") s.countries[a].prefixes = v;
    else if (k === "fixed") (s.fixed[a] ||= {})[b] = v;
    else if (k === "mall") s.malls[a][b] = v;
  }
  for (const line of ($("ordPaste").value || "").split(/\n/)) {
    const m = line.trim().match(/^(\S+)[\s,]+\$?([\d.]+)/);
    if (m) s.prices[m[1]] = Number(m[2]);
  }
  s.malls = s.malls.filter(m => str(m.name));
  if (!(s.split.maxPcs >= 1)) s.split.maxPcs = 1;
  return s;
}

function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// 파일을 받은 순간 대기 목록에 반영 (같은 날 다시 해도 같은 건은 덮어씀)
function commit() {
  if (testing()) return;
  const day = result.day;
  for (const p of result.held) { const q = {...p}; delete q.fromQueue; queue = queue.filter(x => x.id !== q.id); queue.push(q); }
  for (const d of result.due) { const q = queue.find(x => x.id === d.id); if (q) q.releasedOn = day; }
  saveQueue(); renderQueue();
}

async function act(a) {
  const done = t => { const s = $("ordDone"); if (s) s.textContent = t; };
  if (a === "dl-inv") {
    const X = await xlsx(), wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["사방넷번호", "수취인명", "송장번호"], ...invoiceRows(result.today)]), "송장");
    X.writeFile(wb, (testing() ? "테스트_" : "") + "사방넷_송장업로드_" + result.day.replace(/-/g, "") + ".xlsx");
    done("받았어요. 분할 건은 처음 나가는 날에만 들어 있어요.");
  } else if (a.startsWith("dl-t-") || a === "dl-b") {
    const X = await xlsx(), day = result.day.replace(/-/g, "");
    const sheet = rows => X.utils.aoa_to_sheet(rows.map(r => r.map(c => c === "" ? null : c)));  // 빈 칸은 셀을 만들지 않음
    if (a === "dl-b") {
      const wb = X.utils.book_new();
      for (const c of settings.countries) {
        const ps = result.today.filter(p => p.country === c.name);
        if (ps.length) X.utils.book_append_sheet(wb, sheet([B_HEAD, ...baedajiRows(ps, settings, result.day)]), c.name);
      }
      X.writeFile(wb, (testing() ? "테스트_" : "") + "배대지_붙여넣기_" + day + ".xlsx");
    } else {
      const c = a.slice(5), wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, sheet([T_HEAD, ...templateRows(result.today.filter(p => p.country === c), settings)]), "2");
      X.writeFile(wb, (testing() ? "테스트_" : "") + "변경양식_" + c + "_" + day + ".xls", {bookType: "xls"});
    }
    commit(); done("받았어요.");
  } else if (a.startsWith("cp-b-")) {
    const c = a.slice(5);
    await navigator.clipboard.writeText(tsv(baedajiRows(result.today.filter(p => p.country === c), settings, result.day)));
    commit(); done(c + " 줄을 복사했어요." + (testing() ? " (테스트)" : " 배대지 파일 " + c + " 시트 '정산' 칸에 붙여넣으세요."));
  } else if (a.startsWith("del-")) {
    const id = a.slice(4), q = queue.find(x => x.id === id);
    if (q && confirm(q.orderNo + " 대기 건을 목록에서 지울까요?")) { queue = queue.filter(x => x.id !== id); saveQueue(); run(); renderResult(); renderQueue(); }
  } else if (a === "reset") {
    if (!confirm("분할출고 대기 목록과 지금 올린 파일 결과를 모두 지울까요? 설정(단가·고정값)은 그대로 남아요.")) return;
    localStorage.removeItem(Q_KEY); queue = []; parsed = result = null; render();
    $("ordMsg").textContent = "테스트 데이터를 지웠어요.";
  } else if (a === "q-export") {
    download("분할출고_대기목록_" + kst().replace(/-/g, "") + ".json", new Blob([JSON.stringify(queue)], {type: "application/json"}));
  } else if (a === "set-export") {
    download("발주변환_설정.json", new Blob([JSON.stringify(readSettings(), null, 1)], {type: "application/json"}));
  } else if (a === "mall-add") {
    settings = readSettings(); settings.malls.push({name: "", site: "", url: "", broker: "", brokerNo: ""});
    renderSettings(); $("ordSet").open = true;
  } else if (a === "set-save") {
    settings = readSettings(); localStorage.setItem(SET_KEY, JSON.stringify(settings));
    run(); renderResult(); renderSettings(); $("ordSet").open = true; $("ordSaved").textContent = "저장했어요.";
  }
}

async function readFile(input, what) {
  const f = input.files[0]; input.value = "";
  if (!f) return;
  const msg = $("ordMsg");
  try {
    if (what === "order") {
      msg.textContent = "읽는 중…";
      const X = await xlsx(), wb = X.read(await f.arrayBuffer(), {type: "array", cellNF: true});
      parsed = parse(sheetRows(X, wb.Sheets[wb.SheetNames[0]]), settings);
      run(); renderResult(); renderSettings();
      msg.textContent = f.name + " · 해외 출고 " + parsed.lines.length + "줄";
    } else {
      const data = JSON.parse(await f.text());
      if (what === "queue") {
        if (!Array.isArray(data)) throw new Error("대기 목록 파일이 아니에요.");
        for (const q of data) { queue = queue.filter(x => x.id !== q.id); queue.push(q); }
        saveQueue(); run(); renderResult(); renderQueue();
      } else {
        settings = merge(data); localStorage.setItem(SET_KEY, JSON.stringify(settings));
        run(); renderResult(); renderSettings(); $("ordSet").open = true;
      }
    }
  } catch (e) { msg.textContent = "처리하지 못했어요: " + e.message; }
}

root.orderTab = {
  init(section) {
    el = section; settings = merge(load(SET_KEY, null)); queue = load(Q_KEY, []); render();
    if (el.dataset.bound) return;
    el.dataset.bound = 1;
    el.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b) act(b.dataset.act).catch(err => { const s = $("ordDone") || $("ordMsg"); s.textContent = "하지 못했어요: " + err.message; }); });
    el.addEventListener("change", e => {
      if (e.target.id === "ordFile") readFile(e.target, "order");
      else if (e.target.id === "ordQIn") readFile(e.target, "queue");
      else if (e.target.id === "ordSIn") readFile(e.target, "settings");
      else if (e.target.id === "ordDate") { run(); renderResult(); renderQueue(); }
      else if (e.target.id === "ordTest") { localStorage.setItem(TEST_KEY, e.target.checked ? "on" : "off"); const d = $("ordDate").value; render(); $("ordDate").value = d; renderResult(); }
    });
  },
  clear() { parsed = result = null; if (el) el.innerHTML = ""; },
  dueCount() { const d = kst(); return load(Q_KEY, []).filter(q => !q.releasedOn && q.release <= d).length; }
};
})(typeof window !== "undefined" ? window : globalThis);
