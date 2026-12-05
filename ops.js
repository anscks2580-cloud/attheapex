/* ===================================================================
   에이펙스영어학원 운영 기능 (2026-12)
   1) 수납 · 미납   2) 지출 · 월 결산   3) 급여 · 직원 출퇴근
   4) 시간표 · 휴원일 · 보강   5) 결제내역 올리기 · 원장 알림
   6) 자료 이전 · 백업
   수납 · 지출 · 급여 화면은 원장 계정에서만 보이고, 서버 규칙으로도 막혀 있어요.
   =================================================================== */
const OP={pay:[],fees:{},exp:[],staff:[],slist:[],satt:[],payroll:[],roster:[],leaves:[],bills:{},fset:{},noti:[],tt:[],hol:[],mk:[],
  m:TODAY.slice(0,7),y:TODAY.slice(0,4),q:'',kind:'',trash:false,etrash:false,sf:'',wk:'',rwk:'',ttAll:false};
const isDir=()=>!!(ME&&ME.dir);
const won=n=>(Math.round(Number(n)||0)).toLocaleString('ko-KR')+'원';
const manwon=n=>{n=Math.round(Number(n)||0);const a=Math.abs(n);return (n<0?'-':'')+(a%10000===0&&a>0?(a/10000)+'만원':a.toLocaleString('ko-KR')+'원')};
const onum=v=>{const x=Number(String(v==null?'':v).replace(/[^0-9.\-]/g,''));return Number.isFinite(x)?x:0};
const mLabel=m=>`${m.slice(0,4)}년 ${+m.slice(5,7)}월`;
const mAdd=(m,k)=>{const d=new Date(+m.slice(0,4),+m.slice(5,7)-1+k,1);return `${d.getFullYear()}-${pad(d.getMonth()+1)}`};
const mEnd=m=>{const d=new Date(+m.slice(0,4),+m.slice(5,7),0);return ymd(d)};
const monday=s=>{const [y,m,d]=s.split('-').map(Number);const x=new Date(y,m-1,d);x.setDate(x.getDate()-((x.getDay()+6)%7));return ymd(x)};
const dAdd=(s,k)=>{const [y,m,d]=s.split('-').map(Number);const x=new Date(y,m-1,d+k);return ymd(x)};
const hm2m=t=>{const m=String(t||'').match(/(\d{1,2}):(\d{2})/);return m?+m[1]*60+ +m[2]:null};
const hrs=n=>(Math.round(n*100)/100).toLocaleString('ko-KR');
const digits=v=>String(v||'').replace(/[^0-9]/g,'');
const opPut=(c,id,o)=>DB.collection(c).doc(id).set(clean(o)).catch(e=>{console.error(c,id,e);toast('저장하지 못했어요 · 권한을 확인해 주세요')});
const opDel=(c,id)=>DB.collection(c).doc(id).delete().catch(e=>{console.error(c,id,e);toast('지우지 못했어요')});
async function opBatch(c,docs){for(let i=0;i<docs.length;i+=400){const b=DB.batch();docs.slice(i,i+400).forEach(d=>b.set(DB.collection(c).doc(d.id),clean(d)));await b.commit()}}
const OK_KIND=['수강료','교재비'],METHODS=['카드','계좌이체','현금'],ECATS=['인건비','월세','관리비','임차료','물품비용','기타'];
const DOW='월화수목금토일'.split('');

/* ---------- 학생 · 수강료 계산 ---------- */
const stuSort=(a,b)=>String(a.name).localeCompare(String(b.name),'ko');
function joinedOf(s){return s.joined||(s.ts?ymd(new Date(s.ts)):'2000-01-01')}
function enrolledIn(s,m){if(joinedOf(s).slice(0,7)>m)return false;if(s.active)return true;return !!(s.leftAt&&s.leftAt.slice(0,7)>m)}
function feeAt(sid,m){const h=(OP.fees[sid]&&OP.fees[sid].hist)||{};let v=0;Object.keys(h).sort().forEach(k=>{if(k<=m)v=+h[k]||0});return v}
const livePay=()=>OP.pay.filter(p=>!p.deleted);
function paidOf(sid,m){return livePay().filter(p=>p.sid===sid&&p.month===m&&p.kind!=='교재비').reduce((a,p)=>a+(+p.amount||0),0)}
function unpaidList(m){return st.students.filter(s=>enrolledIn(s,m)).map(s=>{const fee=feeAt(s.id,m),paid=paidOf(s.id,m);return {s,fee,paid,due:Math.max(0,fee-paid)}}).filter(x=>x.fee>0&&x.due>0).sort((a,b)=>stuSort(a.s,b.s))}
function monthSum(m){const ps=livePay().filter(p=>p.month===m);const inc=ps.filter(p=>p.kind!=='교재비').reduce((a,p)=>a+(+p.amount||0),0);const book=ps.filter(p=>p.kind==='교재비').reduce((a,p)=>a+(+p.amount||0),0);
  const ex=OP.exp.filter(e=>!e.deleted&&e.month===m).reduce((a,e)=>a+(+e.amount||0),0);return {inc,book,ex,net:inc-ex,cnt:st.students.filter(s=>enrolledIn(s,m)).length}}
function stuOpts(sel,all){const a=st.students.filter(s=>s.active).sort(stuSort),b=all?st.students.filter(s=>!s.active).sort(stuSort):[];
  const o=s=>`<option value="${s.id}" ${s.id===sel?'selected':''}>${esc(s.name)} (${esc(s.school||'')} ${esc(s.grade||'')})${s.active?'':' · 퇴원'}</option>`;return a.map(o).join('')+(b.length?`<optgroup label="퇴원">${b.map(o).join('')}</optgroup>`:'')}
function dupOf(p){return livePay().find(x=>x.id!==p.id&&!(p.group&&x.group===p.group)&&((p.approval&&x.approval===p.approval&&Math.sign(x.amount)===Math.sign(p.amount))||(p.sid&&x.sid===p.sid&&x.date===p.date&&+x.amount===+p.amount)))}
function splitBySib(total,sids,m){const fs=sids.map(id=>feeAt(id,m)),sum=fs.reduce((a,b)=>a+b,0);
  let out=sids.map((id,i)=>Math.floor((sum?total*fs[i]/sum:total/sids.length)/10)*10);out[0]+=total-out.reduce((a,b)=>a+b,0);return out}
function matchByPhone(ph){const d=digits(ph).slice(-8);if(d.length<7)return [];const hit=s=>[s.phone,s.pphone].some(x=>digits(x).slice(-8)===d);
  let r=st.students.filter(s=>s.active&&hit(s));if(!r.length)r=st.students.filter(hit);return r}
function matchByName(n){n=String(n||'').replace(/\s+/g,'').replace(/(학생|학부모|어머님|아버님|님)$/,'');if(!n)return [];let r=st.students.filter(s=>s.active&&s.name===n);if(!r.length)r=st.students.filter(s=>s.name===n);return r}

/* ---------- 엑셀 · 파일 ---------- */
async function readBook(file){await loadXLSX();const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});const o={};wb.SheetNames.forEach(n=>o[n]=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''}));return o}
function findHead(aoa,keys){for(let i=0;i<Math.min(15,aoa.length);i++){const r=aoa[i].map(x=>String(x).replace(/\s+/g,''));if(keys.filter(k=>r.some(c=>k.test(c))).length>=2)return i}return 0}
function colOf(head,re,skip){const h=head.map(x=>String(x).replace(/\s+/g,''));for(let i=0;i<h.length;i++)if(re.test(h[i])&&!(skip&&skip.test(h[i])))return i;return -1}
function toDT(v){if(v===''||v==null)return {date:'',time:''};
  if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Math.round((v-25569)*86400000));return {date:`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`,time:(v%1)?`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`:''}}
  const s=String(v).trim();let m=s.match(/(\d{4})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/)||s.match(/^(\d{4})(\d{2})(\d{2})/);
  const t=s.match(/(\d{1,2}):(\d{2})/);return {date:m?`${m[1]}-${pad(+m[2])}-${pad(+m[3])}`:'',time:t?`${pad(+t[1])}:${t[2]}`:''}}
function toTime(v){if(typeof v==='number'&&v<1){const mm=Math.round(v*1440);return `${pad(Math.floor(mm/60))}:${pad(mm%60)}`}const t=String(v||'').match(/(\d{1,2})\s*[:시]\s*(\d{2})?/);return t?`${pad(+t[1])}:${t[2]||'00'}`:''}
async function saveBook(name,sheets){await loadXLSX();const wb=XLSX.utils.book_new();Object.entries(sheets).forEach(([n,aoa])=>{const ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=(aoa[0]||[]).map(()=>({wch:16}));XLSX.utils.book_append_sheet(wb,ws,n.slice(0,31))});XLSX.writeFile(wb,name)}
function saveCsv(name,aoa){const t='﻿'+aoa.map(r=>r.map(c=>{c=String(c==null?'':c);return /[",\n]/.test(c)?'"'+c.replace(/"/g,'""')+'"':c}).join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/csv;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
function pickFile(accept,cb){const i=document.createElement('input');i.type='file';i.accept=accept;i.onchange=()=>{const f=i.files&&i.files[0];if(f)cb(f)};i.click()}
const fnCall=(n,d)=>firebase.app().functions('asia-northeast3').httpsCallable(n,{timeout:120000})(d||{}).then(r=>r.data);
async function sha(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('')}

/* ---------- 불러오기 ---------- */
function opSubs(){
  Object.assign(OP,{pay:[],fees:{},exp:[],staff:[],slist:[],satt:[],payroll:[],roster:[],leaves:[],bills:{},fset:{},noti:[],tt:[],hol:[],mk:[]});
  if(!ME)return;
  const on=(q,f)=>UNSUB.push(q.onSnapshot(s=>{f(s.docs.map(d=>({...d.data(),id:d.id})));later()},e=>console.warn('ops',e.code)));
  const r=ME.role;
  on(DB.collection('holidays'),a=>OP.hol=a.sort((x,y)=>x.id.localeCompare(y.id)));
  if(r==='admin'||r==='teacher'){
    on(DB.collection('timetable'),a=>OP.tt=a);
    on(DB.collection('makeups'),a=>OP.mk=a.sort((x,y)=>String(y.date).localeCompare(String(x.date))));
    on(DB.collection('staffList'),a=>OP.slist=a.sort(stuSort));
    on(DB.collection('staffAtt').where('date','>=',dAdd(TODAY,-120)),a=>OP.satt=a);
    on(DB.collection('roster'),a=>OP.roster=a);
    on(DB.collection('leaves'),a=>OP.leaves=a.sort((x,y)=>String(y.date).localeCompare(String(x.date))));
  }
  if(r==='student'||r==='parent')on(DB.collection('timetable').where('status','==','published'),a=>OP.tt=a);
  if(isDir()){
    on(DB.collection('payments'),a=>OP.pay=a.sort((x,y)=>String(y.date+y.time).localeCompare(String(x.date+x.time))||(y.ts||0)-(x.ts||0)));
    on(DB.collection('fees'),a=>{OP.fees={};a.forEach(x=>OP.fees[x.id]=x)});
    on(DB.collection('expenses'),a=>OP.exp=a.sort((x,y)=>String(y.date).localeCompare(String(x.date))));
    on(DB.collection('staff'),a=>OP.staff=a.sort(stuSort));
    on(DB.collection('payroll'),a=>OP.payroll=a);
    on(DB.collection('bills'),a=>{OP.bills={};a.forEach(x=>OP.bills[x.id]=x)});
    on(DB.collection('finSettings'),a=>{OP.fset=a.find(x=>x.id==='main')||{}});
    on(DB.collection('notiLog').orderBy('ts','desc').limit(200),a=>OP.noti=a);
    if(!window.__secInit){window.__secInit=1;fnCall('apexSecurityInit').catch(e=>console.warn('secinit',e))}
  }
}
{const _ss=startSubs;startSubs=function(){_ss();opSubs()}}

/* ---------- 메뉴 ---------- */
const OPM={
  admin:[{id:'atime',n:'주간 시간표',t:1,g:'시간표 · 근무'},{id:'aholiday',n:'휴원일 · 보강 수업',t:1,g:'시간표 · 근무'},{id:'akiosk',n:'직원 출퇴근 (학원 기기)',t:1,g:'시간표 · 근무'}],
  dir:[{id:'dsum',n:'월 결산',t:1,g:'원장 · 재무'},{id:'dpay',n:'수납 관리',t:1,g:'원장 · 재무'},{id:'dunpaid',n:'미납 현황',t:1,g:'원장 · 재무'},{id:'dfee',n:'학생별 수강료',t:1,g:'원장 · 재무'},{id:'dimport',n:'결제내역 올리기',t:1,g:'원장 · 재무'},{id:'dexp',n:'지출 관리',t:1,g:'원장 · 재무'},
    {id:'dpayroll',n:'급여 계산 · 명세서',t:1,g:'원장 · 급여'},{id:'dsatt',n:'직원 출퇴근 기록',t:1,g:'원장 · 급여'},{id:'dstaff',n:'직원 · 급여 기준',t:1,g:'원장 · 급여'},{id:'droster',n:'근무표 · 휴가',t:1,g:'원장 · 급여'},
    {id:'dnoti',n:'원장 알림 설정',t:1,g:'원장 · 설정'},{id:'dmigrate',n:'자료 이전 · 백업',t:1,g:'원장 · 설정'}],
  teacher:[{id:'ttime',n:'시간표',t:1,g:'근무'},{id:'tclock',n:'내 출퇴근 · 근무표',t:1,g:'근무'}],
  student:[{id:'stime',n:'시간표',t:1,g:'학습'}],
  parent:[{id:'ptime',n:'시간표',t:1,g:'우리 아이'}],
};
function opMenus(){
  for(const k of ['admin','teacher','student','parent'])MENUS[k]=MENUS[k].filter(m=>!m.op);
  ['teacher','student','parent'].forEach(k=>MENUS[k].push(...OPM[k].map(m=>({...m,op:1}))));
  MENUS.admin.push(...OPM.admin.map(m=>({...m,op:1})));
  if(isDir())MENUS.admin.push(...OPM.dir.map(m=>({...m,op:1})));
}
{const _r=render;render=function(){opMenus();_r()}}
const finGuard=f=>()=>isDir()?f():`<div class="lock"><div class="ic">🔒</div><h2>원장 전용 화면</h2><p class="desc">수납 · 지출 · 급여는 원장 계정으로 로그인했을 때만 보여요.</p></div>`;

/* =================================================================
   1. 수납 관리
   ================================================================= */
const kindPill=k=>k==='교재비'?'<span class="pill">교재비</span>':'<span class="pill blue">수강료</span>';
function vDpay(){
  let ps=OP.pay.filter(p=>!!p.deleted===OP.trash&&(OP.trash||p.month===OP.m));
  if(OP.kind)ps=ps.filter(p=>p.kind===OP.kind);
  if(OP.q){const q=OP.q.replace(/\s/g,'');ps=ps.filter(p=>String(p.name||stu(p.sid).name).includes(q)||String(p.approval||'').includes(q)||String(p.memo||'').includes(q))}
  const ms=monthSum(OP.m),un=livePay().filter(p=>!p.sid);
  return `<h2>수납 관리</h2><p class="desc">결제한 날짜의 달이 그달 수강료로 들어가요 · 교재비는 수강료 수입에서 빠져요 · 취소 · 환불은 취소한 달에 마이너스로 기록돼요</p>
  ${un.length?`<div class="card" style="border:2px solid #e0a020"><h3>학생 연결이 필요한 결제 <span class="pill warn">${un.length}건</span></h3><p class="muted" style="margin:0 0 8px">카드 단말기 매출처럼 이름이 없는 결제예요 · 학생을 고르면 바로 연결돼요</p><div class="tw"><table><tr><th>날짜</th><th>금액</th><th>방법</th><th>승인번호</th><th>메모</th><th>학생 연결</th></tr>${un.slice(0,60).map(p=>`<tr><td>${esc(p.date)} ${esc(p.time||'')}</td><td><b>${won(p.amount)}</b></td><td>${esc(p.method||'')}</td><td>${esc(p.approval||'')}</td><td class="muted">${esc(p.memo||'')}</td><td><select data-och="paylink" data-id="${p.id}" style="min-width:160px"><option value="">학생 고르기</option>${stuOpts('',true)}</select></td></tr>`).join('')}</table></div></div>`:''}
  <div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
    <div class="row" style="gap:6px;flex-wrap:wrap">${OP.trash?'<b>🗑 휴지통</b>':`<button class="btn sm line" data-act="opm" data-v="-1">◀</button><input type="month" value="${OP.m}" data-och="opm" style="max-width:160px"><button class="btn sm line" data-act="opm" data-v="1">▶</button>`}
      <select data-och="opkind" style="max-width:120px"><option value="">전체</option>${OK_KIND.map(k=>`<option ${OP.kind===k?'selected':''}>${k}</option>`).join('')}</select>
      <input placeholder="이름 · 승인번호 검색" value="${esc(OP.q)}" data-och="opq" style="max-width:180px"></div>
    <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn" data-act="paynew">+ 수납 입력</button><button class="btn line" data-act="payxlup">엑셀 올리기</button><button class="btn line" data-act="payxl">엑셀 내려받기</button><button class="btn line" data-act="paygs">구글 시트용 내려받기</button><button class="btn line" data-act="optrash">${OP.trash?'← 돌아가기':'휴지통'}</button></div></div></div>
  ${OP.trash?'':`<div class="grid g4" style="margin-bottom:16px">${stat(mLabel(OP.m)+' 수강료 수입',won(ms.inc))}${stat('교재비 (수입 제외)',won(ms.book))}${stat('수납 건수',livePay().filter(p=>p.month===OP.m).length+'건')}${stat('미납',unpaidList(OP.m).length+'명')}</div>`}
  <div class="card tw"><table><tr><th>날짜</th><th>학생</th><th>구분</th><th>금액</th><th>방법</th><th>승인번호</th><th>메모</th><th>들어온 곳</th><th></th></tr>
  ${ps.slice(0,500).map(p=>`<tr style="${p.amount<0?'color:var(--bad)':''}"><td style="white-space:nowrap">${esc(p.date)} <span class="muted">${esc(p.time||'')}</span></td><td><b>${esc(p.sid?stu(p.sid).name:'(미연결)')}</b>${p.group&&OP.pay.filter(x=>x.group===p.group).length>1?' <span class="pill">형제</span>':''}</td><td>${kindPill(p.kind)}</td><td><b>${won(p.amount)}</b>${p.cancelOf?' <span class="pill bad">취소</span>':''}</td><td>${esc(p.method||'')}</td><td>${esc(p.approval||'')}</td><td class="muted">${esc(p.memo||'')}</td><td class="muted">${esc(p.src||'직접')}</td>
   <td style="white-space:nowrap">${OP.trash?`<button class="btn sm" data-act="payrest" data-v="${p.id}">되살리기</button> <button class="btn sm bad" data-act="paykill" data-v="${p.id}">완전 삭제</button>`:`<button class="btn sm line" data-act="payedit" data-v="${p.id}">수정</button> ${p.amount>0?`<button class="btn sm line" data-act="paycancel" data-v="${p.id}">취소 · 환불</button> `:''}<button class="btn sm line" data-act="paydel" data-v="${p.id}">삭제</button>`}</td></tr>`).join('')||`<tr><td colspan="9" class="empty">${OP.trash?'휴지통이 비어 있어요':'이 달 수납 내역이 없어요'}</td></tr>`}</table></div>`;
}
function payModal(p){
  const e=!!(p&&p.id);p=p||{date:TODAY,time:now(),method:'카드',kind:'수강료'};
  const row=(i,sid,amt)=>`<div class="row" style="gap:6px;margin-bottom:6px" data-sibrow><select name="sid${i}" style="flex:1" ${i===0?'required':''}><option value="">학생 고르기</option>${stuOpts(sid,true)}</select><input name="amt${i}" inputmode="numeric" placeholder="금액" value="${amt||''}" style="width:130px" ${i===0?'required':''}></div>`;
  modal(`<h3>${e?'수납 수정':'수납 입력'}</h3><form data-form="paysave"><input type="hidden" name="id" value="${e?p.id:''}">
  <div class="grid g2"><div class="f"><label>결제 날짜</label><input type="date" name="date" required value="${esc(p.date)}"></div><div class="f"><label>시각</label><input type="time" name="time" value="${esc(p.time||'')}"></div></div>
  <div class="f"><label>학생 · 금액 ${e?'':'<span class="muted">(형제가 한 번에 결제했으면 「형제 추가」)</span>'}</label><div id="sibrows">${row(0,p.sid,p.amount)}</div>${e?'':'<button type="button" class="btn sm line" data-act="paysib">+ 형제 추가</button> <button type="button" class="btn sm line" data-act="paysplit">총액을 수강료 비율로 나누기</button> <input id="sibtotal" inputmode="numeric" placeholder="총 결제 금액" style="width:140px">'}</div>
  <div class="grid g3"><div class="f"><label>결제 방법</label><select name="method">${METHODS.map(x=>`<option ${p.method===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="f"><label>구분</label><select name="kind">${OK_KIND.map(x=>`<option ${p.kind===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="f"><label>카드 승인번호</label><input name="approval" value="${esc(p.approval||'')}"></div></div>
  <div class="f"><label>메모</label><input name="memo" value="${esc(p.memo||'')}"></div>
  <p class="muted" style="margin:0 0 10px;font-size:12.5px">청구월은 결제 날짜의 달로 정해져요 (예: 12월 3일 결제 → 12월 수강료)</p>
  <button class="btn" style="width:100%">저장</button></form>`);
}
function sibRows(){return [...document.querySelectorAll('#sibrows [data-sibrow]')]}
Object.assign(ACT,{
  opm(v){OP.m=mAdd(OP.m,+v);render()},
  optrash(){OP.trash=!OP.trash;render()},
  paynew(){payModal()},
  payedit(v){const p=OP.pay.find(x=>x.id===v);if(p)payModal(p)},
  paysib(){const box=$('#sibrows'),i=sibRows().length;const d=document.createElement('div');d.innerHTML=`<div class="row" style="gap:6px;margin-bottom:6px" data-sibrow><select name="sid${i}" style="flex:1"><option value="">학생 고르기</option>${stuOpts('',true)}</select><input name="amt${i}" inputmode="numeric" placeholder="금액" style="width:130px"></div>`;box.appendChild(d.firstChild)},
  paysplit(){const t=onum(($('#sibtotal')||{}).value);if(!t){toast('총 결제 금액을 넣어 주세요');return}const rs=sibRows().filter(r=>r.querySelector('select').value);if(!rs.length){toast('학생을 먼저 골라 주세요');return}
    const f=rs[0].closest('form');const m=(f.date.value||TODAY).slice(0,7);const parts=splitBySib(t,rs.map(r=>r.querySelector('select').value),m);rs.forEach((r,i)=>r.querySelector('input').value=parts[i]);toast('수강료 비율로 나눴어요 · 필요하면 고쳐 주세요')},
  paycancel(v){const p=OP.pay.find(x=>x.id===v);if(!p)return;modal(`<h3>취소 · 환불</h3><p class="muted">${esc(stu(p.sid).name)} · ${esc(p.date)} · ${won(p.amount)}<br>취소한 날짜의 달에 마이너스 금액으로 기록돼요.</p><form data-form="paycancel"><input type="hidden" name="id" value="${p.id}"><div class="grid g2"><div class="f"><label>취소 날짜</label><input type="date" name="date" value="${TODAY}" required></div><div class="f"><label>취소 금액</label><input name="amount" inputmode="numeric" value="${p.amount}" required></div></div><div class="f"><label>메모</label><input name="memo" placeholder="예) 부분 환불 · 퇴원"></div><button class="btn bad" style="width:100%">취소로 기록</button></form>`)},
  paydel(v){const p=OP.pay.find(x=>x.id===v);if(!p)return;p.deleted=true;p.delAt=Date.now();opPut('payments',p.id,p);render();toast('휴지통으로 옮겼어요 · 휴지통에서 되살릴 수 있어요')},
  payrest(v){const p=OP.pay.find(x=>x.id===v);if(!p)return;delete p.deleted;delete p.delAt;opPut('payments',p.id,p);render();toast('되살렸어요')},
  paykill(v){if(!confirm('완전히 지울까요? 되돌릴 수 없어요.'))return;opDel('payments',v);toast('완전히 지웠어요')},
  async payxl(){const ps=livePay().filter(p=>p.month===OP.m);await saveBook(`에이펙스_수납_${OP.m}.xlsx`,{['수납 '+OP.m]:[['날짜','시간','학생','학교','학년','구분','금액','결제 방법','승인번호','청구월','메모','들어온 곳'],...ps.map(p=>{const s=stu(p.sid);return [p.date,p.time||'',p.sid?s.name:'(미연결)',s.school||'',s.grade||'',p.kind,+p.amount,p.method||'',p.approval||'',p.month,p.memo||'',p.src||'직접']})]})},
  paygs(){const ps=livePay().filter(p=>p.month===OP.m);saveCsv(`에이펙스_수입_${OP.m}.csv`,[['날짜','시간','학생','구분','금액','결제 방법','승인번호','청구월','메모'],...ps.map(p=>[p.date,p.time||'',p.sid?stu(p.sid).name:'(미연결)',p.kind,p.amount,p.method||'',p.approval||'',p.month,p.memo||''])]);toast('내려받은 파일을 구글 드라이브에 올리면 구글 시트로 열려요')},
  payxlup(){pickFile('.xlsx,.xls,.csv',f=>runImport('pay',f))},
});
Object.assign(SUB,{
  async paysave(f,fd){
    const date=fd.date,month=date.slice(0,7),rows=[];
    for(let i=0;i<20;i++){if(!(('sid'+i) in fd))break;const sid=fd['sid'+i],amt=onum(fd['amt'+i]);if(!sid&&!amt)continue;if(!sid||!amt){toast('학생과 금액을 모두 넣어 주세요');return}rows.push({sid,amt})}
    if(!rows.length){toast('학생과 금액을 넣어 주세요');return}
    const base={date,time:fd.time||'',month,method:fd.method,kind:fd.kind,approval:String(fd.approval||'').trim(),memo:String(fd.memo||'').trim()};
    if(fd.id){const p=OP.pay.find(x=>x.id===fd.id);if(!p)return;Object.assign(p,base,{sid:rows[0].sid,name:stu(rows[0].sid).name,amount:rows[0].amt,edited:Date.now()});await opPut('payments',p.id,p);closeModal();toast('고쳤어요 · '+mLabel(month)+' 합계가 다시 계산됐어요');return}
    const group=rows.length>1?nid('g'):'';
    const docs=rows.map(r=>({id:nid('p'),...base,sid:r.sid,name:stu(r.sid).name,amount:r.amt,group,src:'직접',ts:Date.now(),by:ME.name||'',notify:date>=addDays(-1)}));
    const d=docs.map(dupOf).find(Boolean);
    if(d&&!confirm(`이미 같은 결제가 있어요\n${d.date} · ${stu(d.sid).name} · ${won(d.amount)}${d.approval?' · 승인번호 '+d.approval:''}\n그래도 넣을까요?`))return;
    await opBatch('payments',docs);closeModal();toast(`${docs.length>1?'형제 '+docs.length+'명 ':''}수납을 기록했어요`);
    const nids=docs.filter(x=>x.notify).map(x=>x.id);if(nids.length)fnCall('apexNotifyPay',{ids:nids}).catch(e=>console.warn('notify',e));},
  async paycancel(f,fd){const p=OP.pay.find(x=>x.id===fd.id);if(!p)return;const amt=Math.abs(onum(fd.amount));if(!amt){toast('금액을 넣어 주세요');return}
    const c={id:nid('p'),date:fd.date,time:now(),month:fd.date.slice(0,7),sid:p.sid,name:p.name||stu(p.sid).name,amount:-amt,method:p.method,kind:p.kind,approval:p.approval||'',memo:('취소 · '+(fd.memo||'')).trim(),cancelOf:p.id,group:'',src:'직접',ts:Date.now(),by:ME.name||''};
    await opPut('payments',c.id,c);closeModal();toast(mLabel(c.month)+'에 '+won(-amt)+'으로 기록했어요')},
});

/* ----- 미납 현황 ----- */
function vDunpaid(){
  const L=unpaidList(OP.m),sum=L.reduce((a,x)=>a+x.due,0),b=OP.bills[OP.m];
  const act0=st.students.filter(s=>s.active&&feeAt(s.id,OP.m)>0);
  const miss=b?act0.filter(s=>!(b.sids||[]).includes(s.id)):[];
  return `<h2>미납 현황</h2><p class="desc">학생별 월 수강료에서 그달 낸 수강료를 뺀 금액이에요 · 매월 10 · 20 · 30일 오전 11시 30분에 원장님께 알림이 가요</p>
  <div class="card"><div class="row" style="gap:6px"><button class="btn sm line" data-act="opm" data-v="-1">◀</button><input type="month" value="${OP.m}" data-och="opm" style="max-width:160px"><button class="btn sm line" data-act="opm" data-v="1">▶</button><button class="btn sm line" data-act="unpxl" style="margin-left:auto">엑셀 내려받기</button></div></div>
  <div class="grid g3" style="margin-bottom:16px">${stat('미납 인원',L.length+'명')}${stat('미납 합계',won(sum))}${stat('수강료 대상',st.students.filter(s=>enrolledIn(s,OP.m)&&feeAt(s.id,OP.m)>0).length+'명')}</div>
  <div class="card tw"><table><tr><th>학생</th><th>학교 · 학년</th><th>반</th><th>월 수강료</th><th>낸 금액</th><th>미납</th><th>보호자 연락처</th><th></th></tr>${L.map(x=>`<tr><td><b>${esc(x.s.name)}</b>${x.s.active?'':' <span class="pill">퇴원</span>'}</td><td>${esc(x.s.school||'')} ${esc(x.s.grade||'')}</td><td>${esc(cls(x.s.cid).name)}</td><td>${won(x.fee)}</td><td>${won(x.paid)}</td><td><b style="color:var(--bad)">${won(x.due)}</b></td><td>${esc(x.s.pphone||x.s.phone||'')}</td><td><button class="btn sm" data-act="paynewfor" data-v="${x.s.id}">수납 입력</button></td></tr>`).join('')||'<tr><td colspan="8" class="empty">미납 학생이 없어요</td></tr>'}</table></div>
  <div class="card"><h3>결제선생 예약 청구서 누락</h3>${b?`<p class="muted" style="margin:0 0 8px">${esc(b.file||'')} · ${new Date(b.uploadedAt||0).toLocaleString('ko-KR')} 올림 · 청구서 ${(b.sids||[]).length}명</p>${miss.length?`<div class="warnbox">예약 청구서에 없는 재원생 ${miss.length}명: ${miss.map(s=>esc(s.name)).join(', ')}</div>`:'<span class="pill ok">모든 재원생이 청구서에 있어요</span>'}`:`<p class="muted" style="margin:0">${mLabel(OP.m)} 예약 청구서 명단이 아직 없어요 · 「결제내역 올리기」에서 올려 주세요</p>`}</div>`;
}
Object.assign(ACT,{
  paynewfor(v){payModal({date:TODAY,time:now(),method:'카드',kind:'수강료',sid:v,amount:Math.max(0,feeAt(v,OP.m)-paidOf(v,OP.m))})},
  async unpxl(){const L=unpaidList(OP.m);await saveBook(`에이펙스_미납_${OP.m}.xlsx`,{['미납 '+OP.m]:[['학생','학교','학년','반','월 수강료','낸 금액','미납','보호자 연락처'],...L.map(x=>[x.s.name,x.s.school||'',x.s.grade||'',cls(x.s.cid).name,x.fee,x.paid,x.due,x.s.pphone||''])]})},
});

/* ----- 학생별 수강료 ----- */
function vDfee(){
  const ss=st.students.filter(s=>st.showLeft||s.active).sort(stuSort);
  return `<h2>학생별 수강료</h2><p class="desc">금액을 바꾸면 고른 달부터 적용되고, 바꾼 이력이 달별로 남아요</p>
  <div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><label class="muted">적용 시작 달</label><input type="month" value="${OP.m}" data-och="opm" style="max-width:160px"><label class="row muted" style="margin-left:8px"><input type="checkbox" data-chg="showleft" ${st.showLeft?'checked':''}> 퇴원생도 보기</label>
  <span style="margin-left:auto" class="row"><button class="btn sm line" data-act="feexl">엑셀 내려받기</button><button class="btn sm line" data-act="feexlup">엑셀로 한꺼번에 바꾸기</button></span></div></div>
  <div class="card tw"><table><tr><th>학생</th><th>학교 · 학년</th><th>반</th><th>${mLabel(OP.m)} 수강료</th><th>바꾼 이력</th></tr>${ss.map(s=>{const h=(OP.fees[s.id]&&OP.fees[s.id].hist)||{};const ks=Object.keys(h).sort();
    return `<tr style="${s.active?'':'opacity:.55'}"><td><b>${esc(s.name)}</b></td><td>${esc(s.school||'')} ${esc(s.grade||'')}</td><td>${esc(cls(s.cid).name)}</td><td><input data-och="fee" data-id="${s.id}" inputmode="numeric" value="${feeAt(s.id,OP.m)||''}" placeholder="0" style="width:120px"> <span class="muted">원</span></td><td class="muted" style="font-size:12.5px">${ks.map(k=>`${+k.slice(5)}월~ ${won(h[k])}`).join(' → ')||'-'}</td></tr>`}).join('')||'<tr><td colspan="5" class="empty">학생이 없어요</td></tr>'}</table></div>`;
}
function setFee(sid,m,v){const f=OP.fees[sid]||{id:sid,sid,hist:{}};f.hist=f.hist||{};f.hist[m]=v;f.updated=Date.now();OP.fees[sid]=f;return opPut('fees',sid,f)}
Object.assign(ACT,{
  async feexl(){await saveBook('에이펙스_학생별_수강료.xlsx',{'수강료':[['이름','학교','학년','반','월 수강료'],...st.students.filter(s=>s.active).sort(stuSort).map(s=>[s.name,s.school||'',s.grade||'',cls(s.cid).name,feeAt(s.id,OP.m)])]})},
  feexlup(){pickFile('.xlsx,.xls,.csv',async f=>{const bk=await readBook(f),aoa=Object.values(bk)[0]||[];const h=findHead(aoa,[/이름/,/수강료/]),hd=aoa[h]||[];const cN=colOf(hd,/이름|학생/),cS=colOf(hd,/학교/),cF=colOf(hd,/수강료|금액/);if(cN<0||cF<0){toast('「이름」과 「월 수강료」 칸이 있어야 해요');return}
    let n=0,miss=[];for(const r of aoa.slice(h+1)){const nm=String(r[cN]||'').trim();if(!nm)continue;let c=matchByName(nm);if(c.length>1&&cS>=0)c=c.filter(s=>(s.school||'')===String(r[cS]).trim());if(c.length!==1){miss.push(nm);continue}const v=onum(r[cF]);if(v!==feeAt(c[0].id,OP.m)){await setFee(c[0].id,OP.m,v);n++}}
    render();toast(`${mLabel(OP.m)}부터 ${n}명 수강료를 바꿨어요${miss.length?' · 못 찾은 학생: '+miss.slice(0,8).join(', '):''}`)})},
});

/* =================================================================
   2. 지출 · 월 결산
   ================================================================= */
function vDexp(){
  const es=OP.exp.filter(e=>!!e.deleted===OP.etrash&&(OP.etrash||e.month===OP.m));
  const by={};es.forEach(e=>by[e.cat]=(by[e.cat]||0)+(+e.amount||0));
  return `<h2>지출 관리</h2><p class="desc">지난 달 내역을 고쳐도 그달 결산이 자동으로 다시 계산돼요 · 지운 내역은 휴지통에서 되살릴 수 있어요</p>
  <div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><div class="row" style="gap:6px">${OP.etrash?'<b>🗑 휴지통</b>':`<button class="btn sm line" data-act="opm" data-v="-1">◀</button><input type="month" value="${OP.m}" data-och="opm" style="max-width:160px"><button class="btn sm line" data-act="opm" data-v="1">▶</button>`}</div>
  <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn" data-act="expnew">+ 지출 입력</button><button class="btn line" data-act="expxlup">엑셀 올리기</button><button class="btn line" data-act="monthxl">이 달 수입 · 지출 내려받기</button><button class="btn line" data-act="etrash">${OP.etrash?'← 돌아가기':'휴지통'}</button></div></div></div>
  ${OP.etrash?'':`<div class="grid g3" style="margin-bottom:16px">${ECATS.map(c=>stat(c,won(by[c]||0))).join('')}</div>`}
  <div class="card tw"><table><tr><th>날짜</th><th>분류</th><th>내용</th><th>지급 대상</th><th>결제 방법</th><th>금액</th><th></th></tr>${es.map(e=>`<tr><td>${esc(e.date)}</td><td><span class="pill">${esc(e.cat)}</span></td><td>${esc(e.text||'')}${e.payrollId?' <span class="pill blue">급여 확정</span>':''}</td><td>${esc(e.payee||'')}</td><td>${esc(e.method||'')}</td><td><b>${won(e.amount)}</b></td>
    <td style="white-space:nowrap">${OP.etrash?`<button class="btn sm" data-act="exprest" data-v="${e.id}">되살리기</button> <button class="btn sm bad" data-act="expkill" data-v="${e.id}">완전 삭제</button>`:`<button class="btn sm line" data-act="expedit" data-v="${e.id}">수정</button> <button class="btn sm line" data-act="expdel" data-v="${e.id}">삭제</button>`}</td></tr>`).join('')||`<tr><td colspan="7" class="empty">${OP.etrash?'휴지통이 비어 있어요':'이 달 지출이 없어요'}</td></tr>`}</table></div>`;
}
function expModal(e){const ed=!!e;e=e||{date:TODAY,cat:'기타',method:'계좌이체'};
  modal(`<h3>${ed?'지출 수정':'지출 입력'}</h3><form data-form="expsave"><input type="hidden" name="id" value="${ed?e.id:''}">
  <div class="grid g2"><div class="f"><label>날짜</label><input type="date" name="date" required value="${esc(e.date)}"></div><div class="f"><label>분류</label><select name="cat">${ECATS.map(c=>`<option ${e.cat===c?'selected':''}>${c}</option>`).join('')}</select></div>
  <div class="f"><label>금액</label><input name="amount" inputmode="numeric" required value="${e.amount||''}"></div><div class="f"><label>결제 방법</label><select name="method">${['계좌이체','카드','현금','자동이체'].map(c=>`<option ${e.method===c?'selected':''}>${c}</option>`).join('')}</select></div></div>
  <div class="f"><label>내용</label><input name="text" value="${esc(e.text||'')}" placeholder="예) 12월 월세"></div><div class="f"><label>지급 대상</label><input name="payee" value="${esc(e.payee||'')}" placeholder="예) 건물주 · 홍길동T"></div>
  ${e.payrollId?'<div class="warnbox">확정한 급여에서 자동으로 들어온 인건비예요</div>':''}<button class="btn" style="width:100%">저장</button></form>`)}
Object.assign(ACT,{
  etrash(){OP.etrash=!OP.etrash;render()},
  expnew(){expModal()},expedit(v){const e=OP.exp.find(x=>x.id===v);if(e)expModal(e)},
  expdel(v){const e=OP.exp.find(x=>x.id===v);if(!e)return;e.deleted=true;e.delAt=Date.now();opPut('expenses',e.id,e);render();toast('휴지통으로 옮겼어요')},
  exprest(v){const e=OP.exp.find(x=>x.id===v);if(!e)return;delete e.deleted;delete e.delAt;opPut('expenses',e.id,e);render();toast('되살렸어요')},
  expkill(v){if(!confirm('완전히 지울까요? 되돌릴 수 없어요.'))return;opDel('expenses',v)},
  expxlup(){pickFile('.xlsx,.xls,.csv',f=>runImport('exp',f))},
  async monthxl(){const m=OP.m,ps=livePay().filter(p=>p.month===m),es=OP.exp.filter(e=>!e.deleted&&e.month===m),s=monthSum(m);
    await saveBook(`에이펙스_결산_${m}.xlsx`,{'요약':[['항목','금액'],['수강료 수입',s.inc],['교재비 (수입 제외)',s.book],['지출 합계',s.ex],['순이익',s.net],['재원생 수',s.cnt]],
      '수입':[['날짜','학생','구분','금액','결제 방법','승인번호','메모'],...ps.map(p=>[p.date,p.sid?stu(p.sid).name:'(미연결)',p.kind,+p.amount,p.method||'',p.approval||'',p.memo||''])],
      '지출':[['날짜','분류','내용','지급 대상','결제 방법','금액'],...es.map(e=>[e.date,e.cat,e.text||'',e.payee||'',e.method||'',+e.amount])]})},
});
Object.assign(SUB,{async expsave(f,fd){const amt=onum(fd.amount);if(!amt){toast('금액을 넣어 주세요');return}
  const e=fd.id?OP.exp.find(x=>x.id===fd.id):{id:nid('x'),ts:Date.now(),by:ME.name||''};Object.assign(e,{date:fd.date,month:fd.date.slice(0,7),cat:fd.cat,amount:amt,method:fd.method,text:String(fd.text||'').trim(),payee:String(fd.payee||'').trim(),edited:fd.id?Date.now():undefined});
  await opPut('expenses',e.id,e);closeModal();toast(fd.id?'고쳤어요 · 결산이 다시 계산됐어요':'지출을 기록했어요')}});

/* ----- 월 결산 ----- */
function vDsum(){
  const ms=[...Array(12)].map((_,i)=>`${OP.y}-${pad(i+1)}`),rows=ms.map(m=>({m,...monthSum(m)}));
  const cur=monthSum(OP.m),T=rows.reduce((a,r)=>({inc:a.inc+r.inc,book:a.book+r.book,ex:a.ex+r.ex,net:a.net+r.net}),{inc:0,book:0,ex:0,net:0});
  const by={};OP.exp.filter(e=>!e.deleted&&e.month===OP.m).forEach(e=>by[e.cat]=(by[e.cat]||0)+(+e.amount||0));const mx=Math.max(1,...rows.map(r=>Math.max(r.inc,r.ex)));
  return `<h2>월 결산</h2><p class="desc">달마다 수강료 수입과 지출을 모아 순이익을 보여 줘요 · 지난 달 내역을 고치면 바로 다시 계산돼요</p>
  <div class="card"><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm line" data-act="opm" data-v="-1">◀</button><input type="month" value="${OP.m}" data-och="opm" style="max-width:160px"><button class="btn sm line" data-act="opm" data-v="1">▶</button><button class="btn sm line" data-act="monthxl" style="margin-left:auto">이 달 수입 · 지출 내려받기</button></div></div>
  <div class="grid g4" style="margin-bottom:16px">${stat(mLabel(OP.m)+' 수강료 수입',won(cur.inc))}${stat('지출 합계',won(cur.ex))}${stat('순이익',won(cur.net))}${stat('재원생',cur.cnt+'명')}</div>
  <div class="grid g2"><div class="card"><h3>${mLabel(OP.m)} 지출 분류</h3>${ECATS.map(c=>`<div class="li"><span>${c}</span><b>${won(by[c]||0)}</b></div>`).join('')}<div class="li"><span class="muted">교재비 결제 (수입에서 제외)</span><span>${won(cur.book)}</span></div></div>
  <div class="card"><h3>${OP.y}년 흐름</h3><div style="display:flex;gap:6px;align-items:flex-end;height:150px;padding-top:10px">${rows.map(r=>`<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px" title="${mLabel(r.m)} 수입 ${won(r.inc)} · 지출 ${won(r.ex)}"><div style="display:flex;gap:2px;align-items:flex-end;height:120px"><i style="display:block;width:8px;height:${r.inc/mx*120}px;background:var(--gold,#6fd3a8);border-radius:2px"></i><i style="display:block;width:8px;height:${r.ex/mx*120}px;background:#c9c4b8;border-radius:2px"></i></div><span class="muted" style="font-size:11px">${+r.m.slice(5)}월</span></div>`).join('')}</div><p class="muted" style="margin:6px 0 0;font-size:12px">초록 수입 · 회색 지출</p></div></div>
  <div class="card tw"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h3 style="margin:0">${OP.y}년 달별 요약</h3><span class="row"><button class="btn sm line" data-act="opy" data-v="-1">◀ 작년</button><button class="btn sm line" data-act="opy" data-v="1">내년 ▶</button><button class="btn sm line" data-act="yearxl">엑셀 내려받기</button></span></div>
  <table><tr><th>달</th><th>수강료 수입</th><th>교재비</th><th>지출</th><th>순이익</th><th>재원생</th></tr>${rows.map(r=>`<tr style="${r.m===OP.m?'background:var(--acc-soft)':''}"><td><button class="linkbtn" data-act="opgo" data-v="${r.m}"><b>${+r.m.slice(5)}월</b></button></td><td>${won(r.inc)}</td><td class="muted">${won(r.book)}</td><td>${won(r.ex)}</td><td><b style="color:${r.net<0?'var(--bad)':'inherit'}">${won(r.net)}</b></td><td>${r.cnt}명</td></tr>`).join('')}
  <tr style="font-weight:800"><td>합계</td><td>${won(T.inc)}</td><td>${won(T.book)}</td><td>${won(T.ex)}</td><td>${won(T.net)}</td><td></td></tr></table></div>
  ${sheetCard()}`;
}
Object.assign(ACT,{opy(v){OP.y=String(+OP.y+ +v);render()},opgo(v){OP.m=v;render()},
  async yearxl(){const ms=[...Array(12)].map((_,i)=>`${OP.y}-${pad(i+1)}`);await saveBook(`에이펙스_결산_${OP.y}.xlsx`,{[OP.y+'년']:[['달','수강료 수입','교재비','지출','순이익','재원생'],...ms.map(m=>{const s=monthSum(m);return [m,s.inc,s.book,s.ex,s.net,s.cnt]})]})}});

/* =================================================================
   3. 급여 · 직원 출퇴근
   ================================================================= */
const sOf=id=>OP.staff.find(x=>x.id===id)||OP.slist.find(x=>x.id===id)||{id,name:'(직원 정보 없음)'};
function attMin(a){const i=hm2m(a.in),o=hm2m(a.out);return i!=null&&o!=null&&o>i?o-i:0}
function vDstaff(){
  const tus=(st.users||[]).filter(u=>u.role==='teacher'||u.role==='admin');
  return `<h2>직원 · 급여 기준</h2><p class="desc">강사 · 조교마다 급여 방식과 단가, 공제 방식을 정해요 · 출퇴근 번호(4자리)는 학원 기기에서 출근 · 퇴근을 찍을 때 써요</p>
  <div class="card"><button class="btn" data-act="stfnew">+ 직원 추가</button></div>
  <div class="card tw"><table><tr><th>이름</th><th>구분</th><th>급여 방식</th><th>단가</th><th>추가 수업 시급</th><th>주 계약 시간</th><th>공제</th><th>연결 계정</th><th>상태</th><th></th></tr>${OP.staff.map(s=>`<tr style="${s.active===false?'opacity:.5':''}"><td><b>${esc(s.name)}</b></td><td>${esc(s.role||'')}</td><td>${esc(s.type||'')}</td><td>${won(s.rate)}${s.type==='시급제'?'/시간':'/월'}</td><td>${s.extraRate?won(s.extraRate):'-'}</td><td>${s.weekHours||0}시간</td><td>${esc(s.deduct||'')}</td><td>${s.uid?esc(((st.users||[]).find(u=>u.id===s.uid)||{}).loginId||'연결됨'):'-'}</td><td>${s.active===false?'<span class="pill">그만둠</span>':'<span class="pill ok">근무 중</span>'}</td><td><button class="btn sm line" data-act="stfedit" data-v="${s.id}">수정</button></td></tr>`).join('')||'<tr><td colspan="10" class="empty">등록된 직원이 없어요</td></tr>'}</table></div>`;
}
function stfModal(s){const ed=!!s;s=s||{role:'강사',type:'시급제',deduct:'3.3%',weekHours:0,active:true,jh:true};const tus=(st.users||[]).filter(u=>u.role==='teacher'||u.role==='admin');
  modal(`<h3>${ed?'직원 정보 수정':'직원 추가'}</h3><form data-form="stfsave"><input type="hidden" name="id" value="${ed?s.id:''}">
  <div class="grid g2"><div class="f"><label>이름</label><input name="name" required value="${esc(s.name||'')}"></div><div class="f"><label>구분</label><select name="role">${['강사','조교','관리부'].map(x=>`<option ${s.role===x?'selected':''}>${x}</option>`).join('')}</select></div>
  <div class="f"><label>급여 방식</label><select name="type">${['시급제','월급제'].map(x=>`<option ${s.type===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="f"><label>단가 (시급 또는 월급)</label><input name="rate" inputmode="numeric" required value="${s.rate||''}"></div>
  <div class="f"><label>추가 수업 시급 (비우면 시급과 같음)</label><input name="extraRate" inputmode="numeric" value="${s.extraRate||''}"></div><div class="f"><label>주 계약 시간</label><input name="weekHours" inputmode="decimal" value="${s.weekHours||''}"></div>
  <div class="f"><label>공제 방식</label><select name="deduct">${['3.3%','4대보험 (금액 직접 입력)','없음'].map(x=>`<option ${s.deduct===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="f"><label>출퇴근 번호 (숫자 4자리)</label><input name="pin" inputmode="numeric" maxlength="4" placeholder="${ed&&s.pinSet?'바꿀 때만 입력':'예) 1234'}"></div>
  <div class="f"><label>연결할 로그인 계정 (선택)</label><select name="uid"><option value="">없음 (조교 등)</option>${tus.map(u=>`<option value="${u.id}" ${s.uid===u.id?'selected':''}>${esc(u.name)} · ${esc(u.loginId||'')}</option>`).join('')}</select></div><div class="f"><label>상태</label><select name="active"><option value="1">근무 중</option><option value="0" ${s.active===false?'selected':''}>그만둠</option></select></div></div>
  <label class="row" style="gap:6px;color:var(--txt);margin:2px 0 12px"><input type="checkbox" name="jh" ${s.jh!==false?'checked':''}> 시급제 주휴수당 자동 계산 (주 계약 15시간 이상일 때)</label>
  <button class="btn" style="width:100%">저장</button></form>`)}
Object.assign(ACT,{stfnew(){stfModal()},stfedit(v){const s=OP.staff.find(x=>x.id===v);if(s)stfModal(s)}});
Object.assign(SUB,{async stfsave(f,fd){const pin=digits(fd.pin);if(fd.pin&&pin.length!==4){toast('출퇴근 번호는 숫자 4자리예요');return}
  const s=fd.id?OP.staff.find(x=>x.id===fd.id):{id:nid('w'),ts:Date.now()};
  Object.assign(s,{name:fd.name.trim(),role:fd.role,type:fd.type,rate:onum(fd.rate),extraRate:onum(fd.extraRate),weekHours:onum(fd.weekHours),deduct:fd.deduct,uid:fd.uid||'',active:fd.active!=='0',jh:!!fd.jh});
  const pub={id:s.id,name:s.name,role:s.role,uid:s.uid,active:s.active};const old=OP.slist.find(x=>x.id===s.id);
  if(pin){pub.pinH=await sha('apex|'+pin);s.pinSet=true}else if(old&&old.pinH)pub.pinH=old.pinH;
  if(pin&&OP.slist.some(x=>x.id!==s.id&&x.pinH===pub.pinH)){toast('다른 직원과 같은 번호예요 · 다른 번호로 정해 주세요');return}
  await opPut('staff',s.id,s);await opPut('staffList',s.id,pub);closeModal();toast('저장했어요')}});

/* ----- 직원 출퇴근 기록 (원장) ----- */
function vDsatt(){
  const ss=OP.slist.filter(s=>!OP.sf||s.id===OP.sf);const rs=OP.satt.filter(a=>a.date.slice(0,7)===OP.m&&ss.some(s=>s.id===a.staffId)).sort((a,b)=>b.date.localeCompare(a.date)||String(sOf(a.staffId).name).localeCompare(String(sOf(b.staffId).name)));
  const tot={};rs.forEach(a=>tot[a.staffId]=(tot[a.staffId]||0)+attMin(a));
  return `<h2>직원 출퇴근 기록</h2><p class="desc">학원 기기에서 찍은 출근 · 퇴근이 모여요 · 빠진 기록은 사유와 함께 고칠 수 있어요</p>
  <div class="card"><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm line" data-act="opm" data-v="-1">◀</button><input type="month" value="${OP.m}" data-och="opm" style="max-width:160px"><button class="btn sm line" data-act="opm" data-v="1">▶</button>
  <select data-och="opsf" style="max-width:160px"><option value="">직원 전체</option>${OP.slist.map(s=>`<option value="${s.id}" ${OP.sf===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select><button class="btn sm" data-act="sattnew" style="margin-left:auto">+ 기록 추가</button></div></div>
  <div class="grid g4" style="margin-bottom:16px">${ss.filter(s=>tot[s.id]).map(s=>stat(s.name,hrs(tot[s.id]/60)+'시간')).join('')||stat('이 달 기록','없음')}</div>
  <div class="card tw"><table><tr><th>날짜</th><th>직원</th><th>출근</th><th>퇴근</th><th>근무 시간</th><th>고친 내역</th><th></th></tr>${rs.map(a=>`<tr><td>${md(a.date)}</td><td><b>${esc(sOf(a.staffId).name)}</b></td><td>${esc(a.in||'-')}</td><td>${a.out?esc(a.out):'<span class="pill warn">퇴근 기록 없음</span>'}</td><td>${hrs(attMin(a)/60)}시간</td><td class="muted" style="font-size:12px">${(a.fixes||[]).map(x=>`${esc(x.at)} ${esc(x.by)}: ${esc(x.reason)}`).join('<br>')}</td><td><button class="btn sm line" data-act="sattfix" data-v="${a.id}">고치기</button></td></tr>`).join('')||'<tr><td colspan="7" class="empty">기록이 없어요</td></tr>'}</table></div>`;
}
function sattModal(a){const ed=!!a;a=a||{date:TODAY};
  modal(`<h3>${ed?'출퇴근 기록 고치기':'출퇴근 기록 추가'}</h3><form data-form="sattsave"><input type="hidden" name="id" value="${ed?a.id:''}">
  <div class="grid g2"><div class="f"><label>직원</label><select name="staffId" ${ed?'disabled':''}>${OP.slist.map(s=>`<option value="${s.id}" ${a.staffId===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></div><div class="f"><label>날짜</label><input type="date" name="date" value="${a.date}" ${ed?'disabled':''} required></div>
  <div class="f"><label>출근</label><input type="time" name="in" value="${esc(a.in||'')}"></div><div class="f"><label>퇴근</label><input type="time" name="out" value="${esc(a.out||'')}"></div></div>
  <div class="f"><label>고치는 사유 (꼭 입력)</label><input name="reason" required placeholder="예) 퇴근 찍는 것을 잊음"></div>
  <div class="row" style="gap:8px"><button class="btn" style="flex:1">저장</button>${ed?`<button type="button" class="btn bad" data-act="sattdel" data-v="${a.id}">기록 삭제</button>`:''}</div></form>`)}
Object.assign(ACT,{sattnew(){if(!OP.slist.length){toast('직원 · 급여 기준에서 직원을 먼저 등록해 주세요');return}sattModal()},sattfix(v){const a=OP.satt.find(x=>x.id===v);if(a)sattModal(a)},
  sattdel(v){if(!confirm('이 기록을 지울까요?'))return;opDel('staffAtt',v);closeModal()}});
Object.assign(SUB,{async sattsave(f,fd){const old=fd.id?OP.satt.find(x=>x.id===fd.id):null;const staffId=old?old.staffId:fd.staffId,date=old?old.date:fd.date;
  if(!old&&OP.satt.some(x=>x.id===date+'_'+staffId)){toast('그날 기록이 이미 있어요 · 목록에서 고쳐 주세요');return}
  const a=old||{id:date+'_'+staffId,staffId,date,fixes:[]};a.fixes=[...(a.fixes||[]),{at:stamp(),by:ME.name||'원장',reason:fd.reason,from:`${a.in||'-'}~${a.out||'-'}`,to:`${fd.in||'-'}~${fd.out||'-'}`}];a.in=fd.in||'';a.out=fd.out||'';
  await opPut('staffAtt',a.id,a);closeModal();toast('고쳤어요')}});

/* ----- 학원 기기 출퇴근 (관리부 화면) ----- */
function vAkiosk(){
  const ss=OP.slist.filter(s=>s.active!==false);
  return `<h2>직원 출퇴근</h2><p class="desc">학원에 둔 기기에서 이름을 누르고 출퇴근 번호 4자리를 넣으면 출근 · 퇴근이 찍혀요 · ${md(TODAY)} ${now()}</p>
  <div class="grid g4">${ss.map(s=>{const a=OP.satt.find(x=>x.id===TODAY+'_'+s.id)||{};const t=a.in&&!a.out?'퇴근':a.out?'완료':'출근';
    return `<button class="card" style="text-align:center;cursor:pointer;padding:22px 10px" data-act="kiosk" data-v="${s.id}"><div style="font-size:19px;font-weight:800">${esc(s.name)}</div><div class="muted" style="margin:4px 0 10px">${esc(s.role||'')}</div>${a.in?`<span class="pill ok">출근 ${esc(a.in)}</span>`:'<span class="pill">출근 전</span>'}${a.out?` <span class="pill blue">퇴근 ${esc(a.out)}</span>`:''}<div style="margin-top:10px"><span class="btn sm ${t==='완료'?'line':''}">${t==='완료'?'오늘 근무 끝':t+' 찍기'}</span></div></button>`}).join('')||'<div class="card empty">등록된 직원이 없어요 · 원장님이 「직원 · 급여 기준」에서 등록해요</div>'}</div>`;
}
Object.assign(ACT,{kiosk(v){const s=OP.slist.find(x=>x.id===v);if(!s)return;const a=OP.satt.find(x=>x.id===TODAY+'_'+v)||{};if(a.out){toast(`${s.name} 오늘은 이미 퇴근했어요 · 고칠 일이 있으면 원장님께 말해 주세요`);return}
  if(!s.pinH){toast('출퇴근 번호가 아직 없어요 · 원장님께 문의해 주세요');return}
  modal(`<div style="max-width:320px;margin:0 auto;text-align:center"><h3>${esc(s.name)} · ${a.in?'퇴근':'출근'}</h3><form data-form="kiosk"><input type="hidden" name="id" value="${s.id}"><input name="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" required placeholder="● ● ● ●" style="font-size:30px;text-align:center;letter-spacing:12px;margin:10px 0"><button class="btn ${a.in?'':'ok'}" style="width:100%;padding:13px">${a.in?'퇴근':'출근'} 찍기</button></form></div>`);
  setTimeout(()=>{const i=$('#modal input[name=pin]');if(i)i.focus()},60)}});
async function clockIO(staffId,by){const id=TODAY+'_'+staffId,a=OP.satt.find(x=>x.id===id),t=now();
  if(!a){await DB.collection('staffAtt').doc(id).set({id,staffId,date:TODAY,in:t,out:'',by,fixes:[]});return '출근 '+t}
  if(!a.out){await DB.collection('staffAtt').doc(id).update({out:t,outBy:by});return '퇴근 '+t}return ''}
Object.assign(SUB,{async kiosk(f,fd){const s=OP.slist.find(x=>x.id===fd.id);if(!s)return;if(await sha('apex|'+digits(fd.pin))!==s.pinH){toast('번호가 맞지 않아요');f.pin.value='';return}
  try{const r=await clockIO(s.id,'학원 기기');closeModal();toast(`${s.name} ${r} 기록했어요`)}catch(e){console.error(e);toast('기록하지 못했어요')}}});

/* ----- 선생님: 내 출퇴근 · 근무표 ----- */
const mySt=()=>OP.slist.find(s=>s.uid&&ME&&s.uid===ME.uid);
function vTclock(){const s=mySt();
  if(!s)return `<h2>내 출퇴근 · 근무표</h2><div class="card empty">원장님이 「직원 · 급여 기준」에서 내 계정을 연결하면 여기서 출퇴근을 찍을 수 있어요</div>`;
  const a=OP.satt.find(x=>x.id===TODAY+'_'+s.id)||{},mine=OP.satt.filter(x=>x.staffId===s.id&&x.date.slice(0,7)===OP.m).sort((x,y)=>y.date.localeCompare(x.date));
  const wk=monday(TODAY),R=OP.roster.find(r=>r.id===wk),rr=R?(R.rows||[]).filter(x=>x.staffId===s.id):[],cf=R&&R.confirms&&R.confirms[s.id];
  return `<h2>내 출퇴근 · 근무표</h2><p class="desc">${esc(s.name)} · ${md(TODAY)}</p>
  <div class="grid g2"><div class="card" style="text-align:center"><h3>오늘</h3><div class="row" style="justify-content:center;gap:8px;margin:8px 0 14px">${a.in?`<span class="pill ok">출근 ${esc(a.in)}</span>`:'<span class="pill">출근 전</span>'}${a.out?`<span class="pill blue">퇴근 ${esc(a.out)}</span>`:''}</div>${a.out?'<span class="muted">오늘 근무 끝</span>':`<button class="btn ${a.in?'':'ok'}" style="padding:12px 30px" data-act="myclock">${a.in?'퇴근 찍기':'출근 찍기'}</button>`}</div>
  <div class="card"><h3>이번 주 근무표 <span class="muted" style="font-weight:400">${md(wk)} ~</span></h3>${rr.map(x=>`<div class="li"><span>${esc(x.day)}요일</span><b>${esc(x.start)} ~ ${esc(x.end)}</b></div>`).join('')||'<div class="empty">올라온 근무표가 없어요</div>'}${rr.length?(cf?`<span class="pill ok" style="margin-top:8px;display:inline-block">✓ ${new Date(cf).toLocaleString('ko-KR')} 확인함</span>`:`<button class="btn sm" style="margin-top:10px" data-act="rconfirm" data-v="${wk}">근무표 확인했어요</button>`):''}</div></div>
  <div class="card tw"><div class="row" style="gap:6px;margin-bottom:8px"><h3 style="margin:0">${mLabel(OP.m)} 기록</h3><button class="btn sm line" data-act="opm" data-v="-1" style="margin-left:auto">◀</button><button class="btn sm line" data-act="opm" data-v="1">▶</button></div><table><tr><th>날짜</th><th>출근</th><th>퇴근</th><th>근무 시간</th></tr>${mine.map(x=>`<tr><td>${md(x.date)}</td><td>${esc(x.in||'-')}</td><td>${esc(x.out||'-')}</td><td>${hrs(attMin(x)/60)}시간</td></tr>`).join('')||'<tr><td colspan="4" class="empty">기록이 없어요</td></tr>'}
  <tr style="font-weight:800"><td>합계</td><td></td><td></td><td>${hrs(mine.reduce((t,x)=>t+attMin(x),0)/60)}시간</td></tr></table><p class="muted" style="font-size:12.5px;margin:8px 0 0">빠진 기록은 원장님께 말하면 사유와 함께 고쳐 드려요</p></div>
  <div class="card"><h3>휴가 기록</h3>${OP.leaves.filter(l=>l.staffId===s.id).slice(0,20).map(l=>`<div class="li"><span>${esc(l.date)} · ${esc(l.kind)}</span><span class="muted">${esc(l.memo||'')}</span></div>`).join('')||'<div class="empty">휴가 기록이 없어요</div>'}</div>`;
}
Object.assign(ACT,{async myclock(){const s=mySt();if(!s)return;try{const r=await clockIO(s.id,'본인');toast(r+' 기록했어요')}catch(e){console.error(e);toast('기록하지 못했어요')}},
  async rconfirm(v){const s=mySt();if(!s)return;try{await DB.collection('roster').doc(v).update({['confirms.'+s.id]:Date.now()});toast('확인했어요')}catch(e){toast('저장하지 못했어요')}}});

/* ----- 급여 계산 · 명세서 ----- */
function payCalc(s,m){
  const prid=m+'_'+s.id,saved=OP.payroll.find(p=>p.id===prid);if(saved&&saved.final)return saved;
  const dr=saved||{};const att=OP.satt.filter(a=>a.staffId===s.id&&a.date.slice(0,7)===m);
  const workH=att.reduce((t,a)=>t+attMin(a),0)/60;
  const mk=OP.mk.filter(x=>x.staffId===s.id&&String(x.date).slice(0,7)===m);const mkH=mk.reduce((t,x)=>t+Math.max(0,(hm2m(x.end)-hm2m(x.start))||0),0)/60;
  const adjH=+dr.adjH||0,extraPay=+dr.extraPay||0,rate=+s.rate||0,xr=+s.extraRate||rate;
  let base=0,jh=0;
  if(s.type==='월급제')base=rate;
  else{base=Math.round((workH+adjH)*rate);
    if(s.jh!==false&&(+s.weekHours||0)>=15){const wks=new Set(att.map(a=>monday(a.date)).filter(w=>w.slice(0,7)===m));wks.forEach(w=>{const wh=OP.satt.filter(a=>a.staffId===s.id&&a.date>=w&&a.date<=dAdd(w,6)).reduce((t,a)=>t+attMin(a),0)/60;if(wh>=15)jh+=Math.round(Math.min(+s.weekHours,40)/40*8*rate)})}}
  const mkPay=Math.round(mkH*xr),gross=base+jh+mkPay+extraPay;
  const ded=s.deduct==='3.3%'?Math.floor(gross*0.03/10)*10+Math.floor(gross*0.003/10)*10:s.deduct==='없음'?0:Math.round(+dr.dedAmt||0);
  return {id:prid,month:m,staffId:s.id,name:s.name,role:s.role||'',type:s.type,rate,workH:Math.round(workH*100)/100,adjH,adjMemo:dr.adjMemo||'',mkH:Math.round(mkH*100)/100,mkPay,jh,base,extraPay,extraMemo:dr.extraMemo||'',deduct:s.deduct,dedAmt:ded,gross,net:gross-ded,final:false}
}
function vDpayroll(){
  const ss=OP.staff.filter(s=>s.active!==false||OP.payroll.some(p=>p.staffId===s.id&&p.month===OP.m));const rows=ss.map(s=>payCalc(s,OP.m));
  const T=rows.reduce((a,r)=>({g:a.g+r.gross,n:a.n+r.net}),{g:0,n:0});
  return `<h2>급여 계산 · 명세서</h2><p class="desc">그달 출퇴근 기록으로 근무 시간을 계산하고, 시간 조정 · 추가 수업(보강)을 반영해요 · 확정한 명세서는 바뀌지 않고, 그달 인건비 지출로 자동으로 들어가요</p>
  <div class="card"><div class="row" style="gap:6px"><button class="btn sm line" data-act="opm" data-v="-1">◀</button><input type="month" value="${OP.m}" data-och="opm" style="max-width:160px"><button class="btn sm line" data-act="opm" data-v="1">▶</button><button class="btn sm line" data-act="prxl" style="margin-left:auto">엑셀 내려받기</button></div></div>
  <div class="grid g3" style="margin-bottom:16px">${stat('지급 총액',won(T.g))}${stat('실수령 합계',won(T.n))}${stat('확정',rows.filter(r=>r.final).length+' / '+rows.length+'명')}</div>
  <div class="card tw"><table><tr><th>직원</th><th>방식</th><th>근무</th><th>시간 조정</th><th>추가 수업</th><th>주휴</th><th>추가 지급</th><th>지급액</th><th>공제</th><th>실수령</th><th></th></tr>${rows.map(r=>`<tr><td><b>${esc(r.name)}</b> <span class="muted">${esc(r.role)}</span></td><td>${esc(r.type)}<div class="muted" style="font-size:12px">${won(r.rate)}</div></td><td>${hrs(r.workH)}시간</td>
    <td>${r.final?hrs(r.adjH)+'시간':`<input data-och="pradj" data-id="${r.staffId}" value="${r.adjH||''}" placeholder="0" style="width:64px" inputmode="decimal">`}</td><td>${hrs(r.mkH)}시간<div class="muted" style="font-size:12px">${won(r.mkPay)}</div></td><td>${won(r.jh)}</td>
    <td>${r.final?won(r.extraPay):`<input data-och="prext" data-id="${r.staffId}" value="${r.extraPay||''}" placeholder="0" style="width:90px" inputmode="numeric">`}</td><td><b>${won(r.gross)}</b></td>
    <td>${r.deduct==='4대보험 (금액 직접 입력)'&&!r.final?`<input data-och="prded" data-id="${r.staffId}" value="${r.dedAmt||''}" placeholder="0" style="width:90px" inputmode="numeric">`:won(r.dedAmt)}<div class="muted" style="font-size:11px">${esc(r.deduct)}</div></td><td><b>${won(r.net)}</b></td>
    <td style="white-space:nowrap"><button class="btn sm line" data-act="prview" data-v="${r.staffId}">명세서</button> ${r.final?'<span class="pill ok">확정</span>':`<button class="btn sm" data-act="prfinal" data-v="${r.staffId}">확정</button>`}</td></tr>`).join('')||'<tr><td colspan="11" class="empty">「직원 · 급여 기준」에서 직원을 먼저 등록해 주세요</td></tr>'}</table></div>
  <p class="muted" style="font-size:12.5px">3.3%는 소득세 3%와 지방소득세 0.3%를 10원 아래 버림으로 계산해요 · 주휴수당은 주 계약 15시간 이상인 시급제 직원에게, 그 주에 15시간 이상 일했을 때 넣어요</p>`;
}
async function prDraft(sid,patch){const s=OP.staff.find(x=>x.id===sid);if(!s)return;const id=OP.m+'_'+sid,cur=OP.payroll.find(p=>p.id===id);if(cur&&cur.final)return;const d={...(cur||{id,month:OP.m,staffId:sid,final:false}),...patch};const i=OP.payroll.findIndex(p=>p.id===id);if(i>=0)OP.payroll[i]=d;else OP.payroll.push(d);await opPut('payroll',id,d);render()}
function slipHtml(r){return `<div style="font-family:inherit;max-width:520px;margin:0 auto"><h2 style="text-align:center;margin:0 0 4px">급여명세서</h2><p style="text-align:center;margin:0 0 14px;color:#666">에이펙스영어학원 · ${mLabel(r.month)}</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">${[['이름',r.name+(r.role?' ('+r.role+')':'')],['급여 방식',r.type+' · '+won(r.rate)],['근무 시간',hrs(r.workH)+'시간'],['시간 조정',hrs(r.adjH)+'시간'+(r.adjMemo?' · '+r.adjMemo:'')],['기본급',won(r.base)],['주휴수당',won(r.jh)],['추가 수업',hrs(r.mkH)+'시간 · '+won(r.mkPay)],['추가 지급',won(r.extraPay)+(r.extraMemo?' · '+r.extraMemo:'')],['지급액 합계',won(r.gross)],['공제 ('+r.deduct+')',won(r.dedAmt)],['실수령액',won(r.net)]].map(([a,b],i)=>`<tr style="${i>=8?'font-weight:800':''}"><td style="border:1px solid #ccc;padding:8px;background:#f6f6f4;width:38%">${esc(a)}</td><td style="border:1px solid #ccc;padding:8px">${esc(b)}</td></tr>`).join('')}</table>
  <p style="color:#666;font-size:12px;margin-top:10px">${r.final?'확정 '+new Date(r.finalAt||0).toLocaleString('ko-KR'):'확정 전 미리보기'}</p></div>`}
Object.assign(ACT,{
  prview(v){const s=OP.staff.find(x=>x.id===v);if(!s)return;const r=payCalc(s,OP.m);window.__slip=r;modal(slipHtml(r)+`<div class="row" style="justify-content:center;gap:8px;margin-top:14px"><button class="btn" data-act="prprint">인쇄 · PDF 저장</button><button class="btn line" data-act="mclose">닫기</button></div>`,true)},
  prprint(){const w=window.open('','_blank');if(!w){toast('팝업이 막혀 있어요');return}w.document.write(`<!doctype html><meta charset="utf-8"><title>급여명세서</title><body style="font-family:sans-serif;padding:30px">${slipHtml(window.__slip)}<script>setTimeout(()=>print(),300)<\/script>`);w.document.close()},
  async prfinal(v){const s=OP.staff.find(x=>x.id===v);if(!s)return;const r=payCalc(s,OP.m);if(!confirm(`${s.name} ${mLabel(OP.m)} 급여를 확정할까요?\n지급액 ${won(r.gross)} · 실수령 ${won(r.net)}\n확정하면 바꿀 수 없고, ${mLabel(OP.m)} 인건비 지출로 들어가요.`))return;
    const d={...r,final:true,finalAt:Date.now(),by:ME.name||''};const eid='pr_'+r.id;
    const b=DB.batch();b.set(DB.collection('payroll').doc(r.id),clean(d));b.set(DB.collection('expenses').doc(eid),clean({id:eid,date:mEnd(OP.m),month:OP.m,cat:'인건비',amount:r.gross,method:'계좌이체',text:`${mLabel(OP.m)} 급여 · 실수령 ${won(r.net)} · 공제 ${won(r.dedAmt)}`,payee:s.name,payrollId:r.id,ts:Date.now(),by:ME.name||''}));
    try{await b.commit();toast(`${s.name} 급여를 확정했어요 · 인건비 지출로 들어갔어요`)}catch(e){console.error(e);toast('확정하지 못했어요')}},
  async prxl(){const rows=OP.staff.filter(s=>s.active!==false).map(s=>payCalc(s,OP.m));await saveBook(`에이펙스_급여_${OP.m}.xlsx`,{['급여 '+OP.m]:[['이름','구분','방식','단가','근무 시간','시간 조정','추가 수업 시간','추가 수업 수당','주휴','추가 지급','지급액','공제 방식','공제','실수령','확정'],...rows.map(r=>[r.name,r.role,r.type,r.rate,r.workH,r.adjH,r.mkH,r.mkPay,r.jh,r.extraPay,r.gross,r.deduct,r.dedAmt,r.net,r.final?'확정':''])]})},
});

/* ----- 근무표 · 휴가 ----- */
function vDroster(){
  const wk=OP.rwk||monday(TODAY),R=OP.roster.find(r=>r.id===wk)||{rows:[],confirms:{}};
  return `<h2>근무표 · 휴가</h2><p class="desc">주간 근무표를 올리면 직원이 「내 출퇴근 · 근무표」에서 보고 확인을 눌러요</p>
  <div class="card"><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm line" data-act="rwk" data-v="-7">◀</button><b>${md(wk)} 주</b><button class="btn sm line" data-act="rwk" data-v="7">▶</button>
  <span style="margin-left:auto" class="row"><button class="btn sm" data-act="rrow">+ 근무 추가</button><button class="btn sm line" data-act="rcopy">지난 주 복사</button><button class="btn sm line" data-act="rxl">엑셀로 올리기</button></span></div></div>
  <div class="card tw"><table><tr><th>직원</th><th>요일</th><th>시작</th><th>종료</th><th></th></tr>${(R.rows||[]).map((x,i)=>`<tr><td><b>${esc(sOf(x.staffId).name)}</b></td><td>${esc(x.day)}</td><td>${esc(x.start)}</td><td>${esc(x.end)}</td><td><button class="btn sm line" data-act="rdel" data-v="${i}">삭제</button></td></tr>`).join('')||'<tr><td colspan="5" class="empty">이 주 근무표가 없어요</td></tr>'}</table>
  ${(R.rows||[]).length?`<div style="margin-top:10px">${[...new Set(R.rows.map(x=>x.staffId))].map(id=>`<span class="pill ${R.confirms&&R.confirms[id]?'ok':'warn'}" style="margin:2px">${esc(sOf(id).name)} ${R.confirms&&R.confirms[id]?'확인':'확인 전'}</span>`).join('')}</div>`:''}</div>
  <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">휴가 기록</h3><button class="btn sm" data-act="lvnew">+ 휴가 기록</button></div>${OP.leaves.slice(0,60).map(l=>`<div class="li"><span><b>${esc(sOf(l.staffId).name)}</b> · ${esc(l.date)} · ${esc(l.kind)} <span class="muted">${esc(l.memo||'')}</span></span><button class="btn sm line" data-act="lvdel" data-v="${l.id}">삭제</button></div>`).join('')||'<div class="empty">휴가 기록이 없어요</div>'}</div>`;
}
const curRoster=()=>{const wk=OP.rwk||monday(TODAY);return OP.roster.find(r=>r.id===wk)||{id:wk,week:wk,rows:[],confirms:{}}};
async function saveRoster(R,reset){if(reset)R.confirms={};await opPut('roster',R.id,R)}
Object.assign(ACT,{
  rwk(v){OP.rwk=dAdd(OP.rwk||monday(TODAY),+v);render()},
  rrow(){if(!OP.slist.length){toast('직원을 먼저 등록해 주세요');return}modal(`<h3>근무 추가</h3><form data-form="rrow"><div class="grid g2"><div class="f"><label>직원</label><select name="staffId">${OP.slist.filter(s=>s.active!==false).map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div><div class="f"><label>요일</label><select name="day">${DOW.map(d=>`<option>${d}</option>`).join('')}</select></div><div class="f"><label>시작</label><input type="time" name="start" required value="15:00"></div><div class="f"><label>종료</label><input type="time" name="end" required value="22:00"></div></div><button class="btn" style="width:100%">추가</button></form>`)},
  rdel(v){const R=curRoster();R.rows.splice(+v,1);saveRoster(R,true)},
  rcopy(){const wk=OP.rwk||monday(TODAY),p=OP.roster.find(r=>r.id===dAdd(wk,-7));if(!p||!(p.rows||[]).length){toast('지난 주 근무표가 없어요');return}const R=curRoster();R.rows=p.rows.map(x=>({...x}));saveRoster(R,true);toast('지난 주 근무표를 복사했어요')},
  rxl(){pickFile('.xlsx,.xls,.csv',async f=>{const aoa=Object.values(await readBook(f))[0]||[];const h=findHead(aoa,[/이름|직원/,/요일/,/시작/]),hd=aoa[h]||[];const cN=colOf(hd,/이름|직원/),cD=colOf(hd,/요일/),cS=colOf(hd,/시작|출근/),cE=colOf(hd,/종료|퇴근|끝/);
    if([cN,cD,cS,cE].some(x=>x<0)){toast('첫 줄에 이름 · 요일 · 시작 · 종료가 있어야 해요');return}const R=curRoster();const miss=new Set();R.rows=[];
    aoa.slice(h+1).forEach(r=>{const n=String(r[cN]||'').trim();if(!n)return;const s=OP.slist.find(x=>x.name===n);if(!s){miss.add(n);return}R.rows.push({staffId:s.id,day:String(r[cD]).trim().slice(0,1),start:toTime(r[cS]),end:toTime(r[cE])})});
    await saveRoster(R,true);toast(`${R.rows.length}줄 올렸어요${miss.size?' · 못 찾은 직원: '+[...miss].join(', '):''}`)})},
  lvnew(){modal(`<h3>휴가 기록</h3><form data-form="lvsave"><div class="grid g2"><div class="f"><label>직원</label><select name="staffId">${OP.slist.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div><div class="f"><label>날짜</label><input type="date" name="date" value="${TODAY}" required></div><div class="f"><label>종류</label><select name="kind">${['연차','반차','병가','경조사','무급 휴가','기타'].map(k=>`<option>${k}</option>`).join('')}</select></div><div class="f"><label>메모</label><input name="memo"></div></div><button class="btn" style="width:100%">저장</button></form>`)},
  lvdel(v){if(confirm('지울까요?'))opDel('leaves',v)},
});
Object.assign(SUB,{async rrow(f,fd){const R=curRoster();R.rows.push({staffId:fd.staffId,day:fd.day,start:fd.start,end:fd.end});R.rows.sort((a,b)=>DOW.indexOf(a.day)-DOW.indexOf(b.day)||a.start.localeCompare(b.start));await saveRoster(R,true);closeModal()},
  async lvsave(f,fd){const id=nid('l');await opPut('leaves',id,{id,staffId:fd.staffId,date:fd.date,kind:fd.kind,memo:fd.memo||'',ts:Date.now()});closeModal();toast('기록했어요')}});

/* =================================================================
   4. 시간표 · 휴원일 · 보강
   ================================================================= */
const ttOf=wk=>OP.tt.find(t=>t.id===wk);
function ttEffective(wk){return OP.tt.filter(t=>t.status==='published'&&t.id<=wk).sort((a,b)=>b.id.localeCompare(a.id))[0]}
const holOf=d=>OP.hol.find(h=>h.id===d);
function ttGrid(t,wk,filter){
  const rows=((t&&t.rows)||[]).filter(filter||(()=>true));if(!rows.length)return '<div class="empty">시간표가 없어요</div>';
  const days=DOW.filter(d=>rows.some(r=>r.day===d)||DOW.indexOf(d)<5);
  return `<div class="tw"><table style="min-width:${days.length*120}px;table-layout:fixed"><tr>${days.map((d,i)=>{const dt=dAdd(wk,DOW.indexOf(d)),h=holOf(dt);return `<th style="${dt===TODAY?'background:var(--acc-soft)':''}">${d} <span class="muted" style="font-weight:400">${+dt.slice(5,7)}/${+dt.slice(8)}</span>${h?`<div><span class="pill bad">휴원 · ${esc(h.name)}</span></div>`:''}</th>`}).join('')}</tr>
  <tr>${days.map(d=>{const dt=dAdd(wk,DOW.indexOf(d)),h=holOf(dt);const rs=rows.filter(r=>r.day===d).sort((a,b)=>String(a.start).localeCompare(String(b.start)));const mk=OP.mk.filter(x=>x.date===dt&&(!filter||filter({cls:x.cls,tname:x.tname})));
    return `<td style="vertical-align:top;${h?'opacity:.45':''}">${rs.map(r=>`<div style="border:1px solid var(--line);border-left:4px solid var(--gold,#6fd3a8);border-radius:8px;padding:6px 8px;margin-bottom:6px"><b style="font-size:13px">${esc(r.start)}~${esc(r.end)}</b><div>${esc(r.cls)}</div><div class="muted" style="font-size:12px">${esc(r.tname||'')}${r.room?' · '+esc(r.room):''}</div></div>`).join('')}${mk.map(x=>`<div style="border:1px dashed #e0a020;border-radius:8px;padding:6px 8px;margin-bottom:6px"><b style="font-size:13px">${esc(x.start)}~${esc(x.end)}</b> <span class="pill warn">보강</span><div>${esc(x.cls)}</div><div class="muted" style="font-size:12px">${esc(x.tname||'')}</div></div>`).join('')}</td>`}).join('')}</tr></table></div>`;
}
function vAtime(){
  const wk=OP.wk||monday(TODAY),t=ttOf(wk),eff=ttEffective(wk);
  return `<h2>주간 시간표</h2><p class="desc">주마다 따로 저장돼요 · 초안으로 만들어 두었다가 게시하면 그 주부터 강사 · 학생 화면에 보여요 · 워드 문서나 구글 시트로 만든 시간표를 올려 반영할 수 있어요</p>
  <div class="card"><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm line" data-act="ttwk" data-v="-7">◀</button><b>${md(wk)} ~ ${md(dAdd(wk,6))}</b><button class="btn sm line" data-act="ttwk" data-v="7">▶</button>
  ${t?(t.status==='published'?'<span class="pill ok">게시됨</span>':'<span class="pill warn">초안</span>'):'<span class="pill">이 주 시간표 없음</span>'}
  <span class="row" style="margin-left:auto;gap:6px;flex-wrap:wrap">${t?`<button class="btn sm" data-act="ttrow">+ 수업 추가</button>${t.status==='published'?'<button class="btn sm line" data-act="ttpub" data-v="draft">초안으로 되돌리기</button>':'<button class="btn sm acc" data-act="ttpub" data-v="published">게시하기</button>'}<button class="btn sm line" data-act="ttdelwk">이 주 시간표 삭제</button>`:`<button class="btn sm" data-act="ttmake">${eff?'게시된 시간표 복사해서 초안 만들기':'빈 초안 만들기'}</button>`}<button class="btn sm line" data-act="ttup">문서 · 엑셀로 올리기</button><button class="btn sm line" data-act="ttgs">구글 시트 주소로 올리기</button></span></div></div>
  ${t?`<div class="card">${ttGrid(t,wk)}</div><div class="card tw"><h3>수업 목록</h3><table><tr><th>요일</th><th>시작</th><th>종료</th><th>반</th><th>담당 강사</th><th>강의실 · 메모</th><th></th></tr>${(t.rows||[]).map((r,i)=>`<tr><td>${esc(r.day)}</td><td>${esc(r.start)}</td><td>${esc(r.end)}</td><td><b>${esc(r.cls)}</b></td><td>${esc(r.tname||'')}</td><td class="muted">${esc(r.room||'')}</td><td><button class="btn sm line" data-act="ttedit" data-v="${i}">수정</button> <button class="btn sm line" data-act="ttdel" data-v="${i}">삭제</button></td></tr>`).join('')||'<tr><td colspan="7" class="empty">수업이 없어요</td></tr>'}</table></div>`
  :eff?`<div class="card"><p class="muted" style="margin:0 0 8px">이 주는 ${md(eff.id)} 주에 게시한 시간표가 그대로 적용되고 있어요</p>${ttGrid(eff,wk)}</div>`:'<div class="card empty">아직 게시한 시간표가 없어요</div>'}
  <p class="muted" style="font-size:12.5px">올리는 표 모양: ① 「요일 · 시작 · 종료 · 반 · 강사」 칸이 있는 목록, 또는 ② 첫 줄에 월~일, 첫 칸에 시간(예: 16:00~18:00), 칸 안에 「반 / 강사」를 적은 표</p>`;
}
const ttCur=()=>{const wk=OP.wk||monday(TODAY);return ttOf(wk)};
const tname=id=>{const s=OP.slist.find(x=>x.id===id)||st.teachers.find(x=>x.id===id);return s?s.name:''};
async function ttSave(t){t.updated=Date.now();await opPut('timetable',t.id,t)}
function ttRowModal(i){const t=ttCur(),r=i!=null?t.rows[i]:{day:'월',start:'16:00',end:'18:00'};const people=[...OP.slist.map(s=>({id:s.id,name:s.name})),...st.teachers.filter(x=>!OP.slist.some(s=>s.uid===x.id)).map(x=>({id:x.id,name:x.name}))];
  modal(`<h3>${i!=null?'수업 수정':'수업 추가'}</h3><form data-form="ttrow"><input type="hidden" name="i" value="${i!=null?i:''}"><div class="grid g3"><div class="f"><label>요일</label><select name="day">${DOW.map(d=>`<option ${r.day===d?'selected':''}>${d}</option>`).join('')}</select></div><div class="f"><label>시작</label><input type="time" name="start" value="${esc(r.start)}" required></div><div class="f"><label>종료</label><input type="time" name="end" value="${esc(r.end)}" required></div></div>
  <div class="grid g2"><div class="f"><label>반</label><input name="cls" list="clsl" required value="${esc(r.cls||'')}"><datalist id="clsl">${st.classes.map(c=>`<option value="${esc(c.name)}">`).join('')}</datalist></div><div class="f"><label>담당 강사</label><select name="tid"><option value="">직접 입력</option>${people.map(p=>`<option value="${p.id}" ${r.tid===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div>
  <div class="f"><label>강사 이름 (목록에 없을 때)</label><input name="tname2" value="${esc(r.tid?'':r.tname||'')}"></div><div class="f"><label>강의실 · 메모</label><input name="room" value="${esc(r.room||'')}"></div></div><button class="btn" style="width:100%">저장</button></form>`)}
function parseTT(aoa){const out=[];const h=findHead(aoa,[/요일/,/시작|시간/,/반|수업/,/강사|선생/]);const hd=(aoa[h]||[]).map(x=>String(x).replace(/\s+/g,''));
  const cD=colOf(hd,/요일/),cS=colOf(hd,/시작/),cE=colOf(hd,/종료|끝/),cT=colOf(hd,/^시간$|수업시간/),cC=colOf(hd,/반|수업명|수업/,/시간/),cK=colOf(hd,/강사|선생|담당/),cR=colOf(hd,/강의실|교실|메모/);
  if(cD>=0&&cC>=0){aoa.slice(h+1).forEach(r=>{const d=String(r[cD]||'').trim().slice(0,1);if(!DOW.includes(d)||!String(r[cC]).trim())return;let s=cS>=0?toTime(r[cS]):'',e=cE>=0?toTime(r[cE]):'';if((!s||!e)&&cT>=0){const m=String(r[cT]).match(/(\d{1,2}:\d{2})\s*[~\-–]\s*(\d{1,2}:\d{2})/);if(m){s=toTime(m[1]);e=toTime(m[2])}}
      out.push({day:d,start:s,end:e,cls:String(r[cC]).trim(),tname:cK>=0?String(r[cK]).trim():'',room:cR>=0?String(r[cR]).trim():''})});return out}
  // 격자 모양: 첫 줄 요일, 첫 칸 시간
  let gh=-1;for(let i=0;i<Math.min(15,aoa.length);i++){if(aoa[i].filter(c=>DOW.includes(String(c).trim().slice(0,1))&&String(c).trim().length<=4).length>=3){gh=i;break}}
  if(gh<0)return out;const dc=aoa[gh].map(c=>{const d=String(c).trim().slice(0,1);return DOW.includes(d)&&String(c).trim().length<=4?d:''});
  aoa.slice(gh+1).forEach(r=>{const m=String(r[0]||'').match(/(\d{1,2}(?::\d{2})?)\s*[~\-–]\s*(\d{1,2}(?::\d{2})?)/);if(!m)return;const s=toTime(m[1].includes(':')?m[1]:m[1]+':00'),e=toTime(m[2].includes(':')?m[2]:m[2]+':00');
    r.forEach((c,j)=>{if(!dc[j]||!String(c).trim())return;String(c).split(/\n|,|·/).map(x=>x.trim()).filter(Boolean).forEach(x=>{const [cl,tn]=x.split(/\s*[\/(]\s*/);out.push({day:dc[j],start:s,end:e,cls:cl.trim(),tname:(tn||'').replace(/\)$/,'').trim(),room:''})})})});return out}
async function docxRows(file){await new Promise((ok,no)=>{if(window.mammoth)return ok();const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)});
  const r=await mammoth.convertToHtml({arrayBuffer:await file.arrayBuffer()});const dom=new DOMParser().parseFromString(r.value,'text/html');const tb=dom.querySelector('table');if(!tb)return [];
  return [...tb.querySelectorAll('tr')].map(tr=>[...tr.children].map(td=>[...td.querySelectorAll('p')].map(p=>p.textContent.trim()).filter(Boolean).join('\n')||td.textContent.trim()))}
async function ttImport(aoa,src){const rows=parseTT(aoa);if(!rows.length){toast('시간표를 읽지 못했어요 · 표 모양을 확인해 주세요');return}
  rows.forEach(r=>{const p=OP.slist.find(s=>s.name===r.tname)||st.teachers.find(x=>x.name===r.tname);if(p)r.tid=p.id});
  const wk=OP.wk||monday(TODAY),t=ttOf(wk);if(t&&(t.rows||[]).length&&!confirm(`이 주 시간표 ${t.rows.length}개를 올린 ${rows.length}개로 바꿀까요? (초안으로 저장돼요)`))return;
  await ttSave({id:wk,week:wk,rows,status:'draft',src});toast(`${rows.length}개 수업을 초안으로 올렸어요 · 확인 후 「게시하기」를 눌러 주세요`)}
Object.assign(ACT,{
  ttwk(v){OP.wk=dAdd(OP.wk||monday(TODAY),+v);render()},
  async ttmake(){const wk=OP.wk||monday(TODAY),eff=ttEffective(wk);await ttSave({id:wk,week:wk,rows:eff?eff.rows.map(r=>({...r})):[],status:'draft'});toast('초안을 만들었어요')},
  ttrow(){ttRowModal(null)},ttedit(v){ttRowModal(+v)},
  async ttdel(v){const t=ttCur();t.rows.splice(+v,1);await ttSave(t)},
  async ttpub(v){const t=ttCur();if(!t)return;t.status=v;if(v==='published')t.pubAt=Date.now();await ttSave(t);toast(v==='published'?'게시했어요 · 이 주부터 강사 · 학생 화면에 보여요':'초안으로 되돌렸어요')},
  async ttdelwk(){const t=ttCur();if(!t||!confirm('이 주 시간표를 지울까요?'))return;await opDel('timetable',t.id)},
  ttup(){pickFile('.docx,.xlsx,.xls,.csv',async f=>{try{const aoa=/\.docx$/i.test(f.name)?await docxRows(f):Object.values(await readBook(f))[0]||[];await ttImport(aoa,f.name)}catch(e){console.error(e);toast('파일을 읽지 못했어요')}})},
  ttgs(){modal(`<h3>구글 시트 주소로 올리기</h3><p class="muted">구글 시트에서 「파일 › 공유 › 웹에 게시」를 누른 뒤 나온 주소, 또는 「링크가 있는 모든 사용자」로 공유한 시트 주소를 붙여 넣어 주세요</p><form data-form="ttgs"><div class="f"><input name="url" required placeholder="https://docs.google.com/spreadsheets/d/..."></div><button class="btn" style="width:100%">불러오기</button></form>`)},
});
Object.assign(SUB,{
  async ttrow(f,fd){const t=ttCur();if(!t)return;const r={day:fd.day,start:fd.start,end:fd.end,cls:fd.cls.trim(),tid:fd.tid||'',tname:fd.tid?tname(fd.tid):String(fd.tname2||'').trim(),room:String(fd.room||'').trim()};
    if(fd.i!=='')t.rows[+fd.i]=r;else t.rows.push(r);t.rows.sort((a,b)=>DOW.indexOf(a.day)-DOW.indexOf(b.day)||a.start.localeCompare(b.start));await ttSave(t);closeModal()},
  async ttgs(f,fd){const m=String(fd.url).match(/spreadsheets\/d\/(e\/)?([\w-]+)/);if(!m){toast('구글 시트 주소가 아니에요');return}const gid=(String(fd.url).match(/gid=(\d+)/)||[])[1];
    const u=m[1]?`https://docs.google.com/spreadsheets/d/e/${m[2]}/pub?output=csv${gid?'&gid='+gid:''}`:`https://docs.google.com/spreadsheets/d/${m[2]}/export?format=csv${gid?'&gid='+gid:''}`;
    try{const t=await (await fetch(u)).text();if(/<html/i.test(t.slice(0,200)))throw 0;await loadXLSX();const wb=XLSX.read(t,{type:'string'});closeModal();await ttImport(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''}),'구글 시트')}
    catch(e){toast('시트를 불러오지 못했어요 · 「웹에 게시」를 했는지 확인하거나, 엑셀로 내려받아 올려 주세요')}},
});
function vTtime(){const wk=OP.wk||monday(TODAY),t=ttEffective(wk);const my=ME?ME.name:'';const mine=r=>OP.ttAll||!my||r.tid===myTid()||(mySt()&&r.tid===mySt().id)||String(r.tname||'')===my||String(r.tname||'').replace(/T$/,'')===String(my).replace(/T$/,'');
  return `<h2>시간표</h2><p class="desc">${md(wk)} ~ ${md(dAdd(wk,6))} · ${OP.ttAll?'전체 수업':'내 수업'}</p><div class="card"><div class="row" style="gap:6px"><button class="btn sm line" data-act="ttwk" data-v="-7">◀</button><button class="btn sm line" data-act="ttwk" data-v="7">▶</button><label class="row muted" style="margin-left:auto"><input type="checkbox" data-och="ttall" ${OP.ttAll?'checked':''}> 전체 보기</label></div></div><div class="card">${t?ttGrid(t,wk,mine):'<div class="empty">게시된 시간표가 없어요</div>'}</div>`}
function vStime(){const role=ME&&ME.role==='parent'?'parent':'student',s=selStu(role),c=cls(s.cid),wk=OP.wk||monday(TODAY),t=ttEffective(wk);const mine=r=>OP.ttAll||r.cls===c.name;
  return `<h2>시간표</h2><p class="desc">${esc(s.name)} · ${esc(c.name)} · ${md(wk)} ~ ${md(dAdd(wk,6))}</p><div class="card"><div class="row" style="gap:6px"><button class="btn sm line" data-act="ttwk" data-v="-7">◀</button><button class="btn sm line" data-act="ttwk" data-v="7">▶</button><label class="row muted" style="margin-left:auto"><input type="checkbox" data-och="ttall" ${OP.ttAll?'checked':''}> 전체 보기</label></div></div>
  <div class="card">${t?ttGrid(t,wk,mine):'<div class="empty">게시된 시간표가 없어요</div>'}</div>${OP.hol.filter(h=>h.id>=TODAY).slice(0,6).length?`<div class="card"><h3>다가오는 휴원일</h3>${OP.hol.filter(h=>h.id>=TODAY).slice(0,6).map(h=>`<div class="li"><span>${md(h.id)}</span><b>${esc(h.name)}</b></div>`).join('')}</div>`:''}`}

/* ----- 휴원일 · 보강 ----- */
function vAholiday(){
  return `<h2>휴원일 · 보강 수업</h2><p class="desc">휴원일은 시간표와 출결 화면에 표시되고, 보강 수업은 시간표에 함께 보이며 급여 계산의 추가 수업 시간에 들어가요</p>
  <div class="grid g2"><div class="card"><h3>휴원일 · 공휴일</h3><form data-form="holadd" class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px"><input type="date" name="date" required style="max-width:170px"><input name="name" required placeholder="예) 성탄절 · 학원 휴원" style="flex:1;min-width:140px"><button class="btn sm">추가</button></form>
  ${OP.hol.filter(h=>h.id>=dAdd(TODAY,-60)).map(h=>`<div class="li"><span>${md(h.id)} <b>${esc(h.name)}</b></span><button class="btn sm line" data-act="holdel" data-v="${h.id}">삭제</button></div>`).join('')||'<div class="empty">등록된 휴원일이 없어요</div>'}</div>
  <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">보강 · 추가 수업</h3><button class="btn sm" data-act="mknew">+ 보강 기록</button></div>${OP.mk.slice(0,60).map(x=>`<div class="li"><span>${md(x.date)} ${esc(x.start)}~${esc(x.end)} · <b>${esc(x.cls)}</b> · ${esc(x.tname||'')} <span class="muted">${esc(x.memo||'')}</span></span><button class="btn sm line" data-act="mkdel" data-v="${x.id}">삭제</button></div>`).join('')||'<div class="empty">보강 기록이 없어요</div>'}</div></div>`;
}
Object.assign(ACT,{holdel(v){opDel('holidays',v)},mkdel(v){if(confirm('지울까요?'))opDel('makeups',v)},
  mknew(){modal(`<h3>보강 · 추가 수업</h3><form data-form="mksave"><div class="grid g3"><div class="f"><label>날짜</label><input type="date" name="date" value="${TODAY}" required></div><div class="f"><label>시작</label><input type="time" name="start" required value="19:00"></div><div class="f"><label>종료</label><input type="time" name="end" required value="21:00"></div></div>
  <div class="grid g2"><div class="f"><label>반</label><input name="cls" list="clsl2" required><datalist id="clsl2">${st.classes.map(c=>`<option value="${esc(c.name)}">`).join('')}</datalist></div><div class="f"><label>담당 직원 (급여 계산)</label><select name="staffId"><option value="">선택</option>${OP.slist.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div></div>
  <div class="f"><label>메모</label><input name="memo" placeholder="예) 결석생 보충"></div><button class="btn" style="width:100%">저장</button></form>`)}});
Object.assign(SUB,{async holadd(f,fd){await opPut('holidays',fd.date,{id:fd.date,name:fd.name.trim()});f.reset()},
  async mksave(f,fd){const id=nid('k');await opPut('makeups',id,{id,date:fd.date,start:fd.start,end:fd.end,cls:fd.cls.trim(),staffId:fd.staffId||'',tname:fd.staffId?tname(fd.staffId):'',memo:fd.memo||'',ts:Date.now()});closeModal();toast('보강 수업을 기록했어요')}});
/* 출결 화면에 휴원일 표시 */
{const _a=VIEWS.aattend;VIEWS.aattend=()=>{const h=holOf(TODAY);return (h?`<div class="warnbox" style="margin-bottom:12px">오늘은 휴원일이에요 · ${esc(h.name)}</div>`:'')+_a()}}

/* =================================================================
   5. 결제내역 올리기 (결제선생 · 카드 단말기 · 예약 청구서)
   ================================================================= */
function vDimport(){
  const cnt=s=>livePay().filter(p=>p.src===s).length;
  return `<h2>결제내역 올리기</h2><p class="desc">엑셀을 올리면 수납으로 들어가요 · 전화번호로 학생을 찾고, 형제 결제는 수강료 비율로 나누고, 취소는 마이너스로, 교재비는 따로, 이미 있는 결제는 건너뛰어요</p>
  <div class="grid g3">
  <div class="card"><h3>결제선생 결제내역</h3><p class="muted" style="font-size:13px">결제선생 관리자 화면 › 결제내역에서 내려받은 엑셀 · 지금까지 ${cnt('결제선생')}건</p><button class="btn" data-act="impgo" data-v="kpay">엑셀 올리기</button><p class="muted" style="font-size:12px;margin:10px 0 0">어제 · 오늘 결제는 올리는 즉시 원장님께 결제 알림이 가요</p></div>
  <div class="card"><h3>카드 단말기 매출 (머니온)</h3><p class="muted" style="font-size:13px">KPN 머니온 › 승인내역 조회에서 내려받은 엑셀 · 지금까지 ${cnt('머니온')}건</p><button class="btn" data-act="impgo" data-v="mon">엑셀 올리기</button><p class="muted" style="font-size:12px;margin:10px 0 0">단말기 매출은 이름이 없어 「수납 관리」 맨 위에서 학생을 골라 연결해요 · 승인번호가 같은 결제는 한 번만 들어가요</p></div>
  <div class="card"><h3>결제선생 예약 청구서 명단</h3><p class="muted" style="font-size:13px">이번 달 예약 청구서 목록 엑셀 · 매월 10 · 20 · 30일에 청구서에 없는 재원생을 원장님께 알려요</p><button class="btn" data-act="impgo" data-v="bill">엑셀 올리기</button>${OP.bills[TODAY.slice(0,7)]?`<p class="muted" style="font-size:12px;margin:10px 0 0">이번 달 명단 ${(OP.bills[TODAY.slice(0,7)].sids||[]).length}명 올라와 있어요</p>`:''}</div></div>
  <div class="card"><h3>자동 연동 안내</h3><p class="muted" style="margin:0;font-size:13.5px;line-height:1.7">결제선생과 엑셀 없이 바로 연결하려면 결제선생에서 결제 알림(웹훅) 기능을 열어 줘야 해요. 열리면 결제가 들어오는 즉시 수납에 기록되고 원장님께 알림이 가도록 바로 연결해 드려요. 그전까지는 위 엑셀 올리기로 같은 처리가 돼요.</p></div>`;
}
Object.assign(ACT,{impgo(v){pickFile('.xlsx,.xls,.csv',f=>({kpay:impKpay,mon:impMoneyon,bill:impBill})[v](f))}});
let IMP=null;
function impPreview(title,items,info){IMP=items;const n=k=>items.filter(x=>x.st===k).length;
  modal(`<h3>${title}</h3>${info?`<p class="muted" style="margin-top:-4px">${info}</p>`:''}<div class="grid g4" style="margin-bottom:12px">${stat('새로 넣을 결제',n('new')+'건')}${stat('이미 있음 (건너뜀)',n('dup')+'건')}${stat('학생 못 찾음',items.filter(x=>x.st==='new'&&!x.rows[0].sid).length+'건')}${stat('취소 · 환불',items.filter(x=>x.st==='new'&&x.rows[0].amount<0).length+'건')}</div>
  <div class="tw" style="max-height:46vh;overflow:auto"><table><tr><th></th><th>날짜</th><th>이름 · 연락처</th><th>연결 학생</th><th>구분</th><th>금액</th><th>승인번호</th></tr>${items.map(x=>{const r=x.rows[0];return `<tr style="${x.st==='dup'?'opacity:.45':''}"><td>${x.st==='dup'?'<span class="pill">있음</span>':'<span class="pill ok">새로</span>'}</td><td style="white-space:nowrap">${esc(r.date)} ${esc(r.time||'')}</td><td>${esc(x.raw||'')}</td><td>${x.rows.map(y=>y.sid?`<b>${esc(stu(y.sid).name)}</b>${x.rows.length>1?' '+won(y.amount):''}`:'<span class="pill warn">미연결</span>').join('<br>')}${x.rows.length>1?' <span class="pill">형제</span>':''}</td><td>${kindPill(r.kind)}</td><td style="${r.amount<0?'color:var(--bad)':''}"><b>${won(x.rows.reduce((a,y)=>a+y.amount,0))}</b></td><td>${esc(r.approval||'')}</td></tr>`}).join('')}</table></div>
  <button class="btn" style="width:100%;margin-top:12px" data-act="impsave">${n('new')}건 수납으로 넣기</button>`,true)}
Object.assign(ACT,{async impsave(){if(!IMP)return;const docs=[];IMP.filter(x=>x.st==='new').forEach(x=>{const g=x.rows.length>1?nid('g'):'';x.rows.forEach(r=>docs.push({...r,id:nid('p'),group:g,ts:Date.now(),by:ME.name||''}))});
  if(!docs.length){closeModal();return}try{await opBatch('payments',docs);closeModal();toast(`${docs.length}건을 수납으로 넣었어요`);const ids=docs.filter(d=>d.notify).map(d=>d.id);if(ids.length)fnCall('apexNotifyPay',{ids}).catch(e=>console.warn(e))}catch(e){console.error(e);toast('넣지 못했어요')}IMP=null}});
const recent=d=>d>=addDays(-1);
async function impKpay(file){try{
  const aoa=Object.values(await readBook(file))[0]||[];const h=findHead(aoa,[/결제일|승인일|일시|거래일/,/금액/,/전화|연락처|휴대폰/,/이름|학생|고객/]),hd=aoa[h]||[];
  const c={dt:colOf(hd,/결제일시|결제일|승인일시|승인일|거래일시|거래일|일시/,/취소/),tm:colOf(hd,/결제시간|승인시간|시간/,/일시/),nm:colOf(hd,/학생명|학생|이름|고객명|수신자|청구대상/,/학부모/),ph:colOf(hd,/휴대폰|핸드폰|전화|연락처/),amt:colOf(hd,/결제금액|승인금액|금액/,/취소|할인|미납/),cam:colOf(hd,/취소금액/),
    me:colOf(hd,/결제수단|결제방법|수단/),ap:colOf(hd,/승인번호/),stt:colOf(hd,/상태|결제상태|구분/),ti:colOf(hd,/청구명|상품명|청구내용|항목|내용|품목/),cd:colOf(hd,/취소일/)};
  if(c.dt<0||c.amt<0){toast('결제 날짜와 금액 칸을 찾지 못했어요 · 결제선생에서 내려받은 엑셀이 맞는지 확인해 주세요');return}
  const items=[];
  aoa.slice(h+1).forEach(r=>{let {date,time}=toDT(r[c.dt]);if(!date)return;if(!time&&c.tm>=0)time=toTime(r[c.tm]);let amt=onum(r[c.amt]);if(!amt)return;
    const stt=c.stt>=0?String(r[c.stt]):'';if(/실패|대기|미결제|미납|예약/.test(stt)&&!/완료|취소/.test(stt))return;
    const isCancel=/취소|환불/.test(stt);const title=c.ti>=0?String(r[c.ti]):'';const kind=/교재/.test(title)?'교재비':'수강료';
    const method=(()=>{const m=c.me>=0?String(r[c.me]):'';return /계좌|이체|가상/.test(m)?'계좌이체':/현금/.test(m)?'현금':'카드'})();const ap=c.ap>=0?String(r[c.ap]).trim():'';
    const ph=c.ph>=0?r[c.ph]:'',nm=c.nm>=0?String(r[c.nm]).trim():'';let ss=matchByPhone(ph);if(!ss.length)ss=matchByName(nm);if(ss.length>1&&nm){const k=ss.filter(s=>nm.includes(s.name));if(k.length)ss=k}
    const mk=(d,t,a,extra)=>{const m=d.slice(0,7);const sids=ss.length?ss.map(s=>s.id):[''];const parts=sids.length>1?splitBySib(Math.abs(a),sids,m).map(x=>x*Math.sign(a)):[a];
      return sids.map((sid,i)=>({date:d,time:t,month:m,sid,name:sid?stu(sid).name:nm,amount:parts[i],method,kind,approval:ap,memo:[title,extra].filter(Boolean).join(' · '),src:'결제선생',notify:a>0&&recent(d)}))};
    const push=rows=>{const it={rows,raw:[nm,ph].filter(Boolean).join(' · ')};it.st=(ap&&livePay().some(x=>x.approval===ap&&Math.sign(x.amount)===Math.sign(rows[0].amount)))||(!ap&&rows[0].sid&&livePay().some(x=>x.sid===rows[0].sid&&x.date===rows[0].date&&+x.amount===rows[0].amount))||items.some(y=>y.rows[0].approval&&y.rows[0].approval===ap&&Math.sign(y.rows[0].amount)===Math.sign(rows[0].amount))?'dup':'new';items.push(it)};
    if(isCancel){const cd=c.cd>=0?toDT(r[c.cd]):{date:'',time:''};const ca=c.cam>=0&&onum(r[c.cam])?onum(r[c.cam]):Math.abs(amt);
      if(!livePay().some(x=>x.approval&&x.approval===ap&&x.amount>0)&&!items.some(y=>y.rows[0].approval===ap&&y.rows[0].amount>0))push(mk(date,time,Math.abs(amt)));
      push(mk(cd.date||date,cd.time||time,-Math.abs(ca),'취소'))}
    else push(mk(date,time,Math.abs(amt)))});
  if(!items.length){toast('올릴 결제가 없어요');return}impPreview('결제선생 결제내역 확인',items,file.name)}catch(e){console.error(e);toast('엑셀을 읽지 못했어요')}}
async function impMoneyon(file){try{
  const aoa=Object.values(await readBook(file))[0]||[];const h=findHead(aoa,[/승인일|거래일|일자/,/승인번호/,/금액/]),hd=aoa[h]||[];
  const c={dt:colOf(hd,/승인일시|거래일시|승인일자|거래일자|승인일|거래일|일자/),tm:colOf(hd,/승인시간|거래시간|시간/,/일시/),ap:colOf(hd,/승인번호/),amt:colOf(hd,/승인금액|거래금액|결제금액|금액/,/취소|공급|부가|봉사/),stt:colOf(hd,/구분|상태|거래구분|승인구분/),card:colOf(hd,/카드사|발급사|매입사/)};
  if(c.dt<0||c.amt<0){toast('승인 날짜와 금액 칸을 찾지 못했어요');return}
  const items=[];aoa.slice(h+1).forEach(r=>{let {date,time}=toDT(r[c.dt]);if(!date)return;if(!time&&c.tm>=0)time=toTime(r[c.tm]);let amt=onum(r[c.amt]);if(!amt)return;const stt=c.stt>=0?String(r[c.stt]):'';if(/취소/.test(stt))amt=-Math.abs(amt);
    const ap=c.ap>=0?String(r[c.ap]).trim():'';const row={date,time,month:date.slice(0,7),sid:'',name:'',amount:amt,method:'카드',kind:'수강료',approval:ap,memo:c.card>=0?String(r[c.card]):'',src:'머니온',notify:amt>0&&recent(date)};
    const dup=(ap&&livePay().some(x=>x.approval===ap&&Math.sign(x.amount)===Math.sign(amt)))||items.some(y=>ap&&y.rows[0].approval===ap&&Math.sign(y.rows[0].amount)===Math.sign(amt));
    if(amt<0&&ap){const o=livePay().find(x=>x.approval===ap&&x.amount>0);if(o){row.sid=o.sid;row.name=o.name;row.kind=o.kind}}
    items.push({rows:[row],raw:'카드 '+row.memo,st:dup?'dup':'new'})});
  if(!items.length){toast('올릴 결제가 없어요');return}impPreview('카드 단말기 승인내역 확인',items,file.name)}catch(e){console.error(e);toast('엑셀을 읽지 못했어요')}}
async function impBill(file){try{
  const aoa=Object.values(await readBook(file))[0]||[];const h=findHead(aoa,[/이름|학생|고객|수신자/,/전화|연락처|휴대폰/,/금액|청구/]),hd=aoa[h]||[];const cN=colOf(hd,/학생명|학생|이름|고객명|수신자|청구대상/,/학부모/),cP=colOf(hd,/휴대폰|핸드폰|전화|연락처/);
  if(cN<0&&cP<0){toast('이름이나 전화번호 칸을 찾지 못했어요');return}
  const sids=new Set(),miss=[];aoa.slice(h+1).forEach(r=>{const nm=cN>=0?String(r[cN]).trim():'';let ss=cP>=0?matchByPhone(r[cP]):[];if(!ss.length)ss=matchByName(nm);if(ss.length>1&&nm){const k=ss.filter(s=>nm.includes(s.name));if(k.length)ss=k}if(ss.length)ss.forEach(s=>sids.add(s.id));else if(nm)miss.push(nm)});
  const m=prompt('몇 월 청구서인가요? (예: 2026-12)',TODAY.slice(0,7));if(!m||!/^\d{4}-\d{2}$/.test(m))return;
  await opPut('bills',m,{id:m,month:m,sids:[...sids],unknown:miss,file:file.name,uploadedAt:Date.now()});OP.m=m;st.menu.admin='dunpaid';render();toast(`${mLabel(m)} 청구서 ${sids.size}명을 올렸어요${miss.length?' · 학생을 못 찾은 이름: '+miss.slice(0,6).join(', '):''}`)}catch(e){console.error(e);toast('엑셀을 읽지 못했어요')}}

/* ----- 원장 알림 설정 ----- */
function vDnoti(){const s=OP.fset||{},mm=TODAY.slice(0,7),sent=OP.noti.filter(n=>n.ts&&ymd(new Date(n.ts)).slice(0,7)===mm&&n.status==='보냄');
  return `<h2>원장 알림 설정</h2><p class="desc">결제가 확인되면 「12월 4일 10:23에 OOO 35만원 결제했습니다」 형식으로, 매월 10 · 20 · 30일 오전 11시 30분에는 미납 현황과 청구서 누락 명단을 원장님 휴대폰으로 보내요 (카카오 알림톡, 안 되면 문자)</p>
  <form class="card" data-form="fset" style="max-width:640px"><div class="f"><label>받을 휴대폰 번호 (원장님 한 명)</label><input name="phone" value="${esc(s.phone||'')}" placeholder="010-0000-0000"></div>
  ${[['pay','새 결제 알림'],['unpaid','미납 현황 알림 (10 · 20 · 30일)'],['bill','예약 청구서 누락 알림 (10 · 20 · 30일)']].map(([k,n])=>`<label class="row" style="gap:6px;color:var(--txt);margin-bottom:8px"><input type="checkbox" name="${k}" ${s[k]!==false?'checked':''}> ${n}</label>`).join('')}
  <div class="row" style="gap:8px"><button class="btn">저장</button><button type="button" class="btn line" data-act="notitest">시험 발송</button></div></form>
  <div class="card tw"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h3 style="margin:0">발송 기록</h3><span class="muted">이번 달 보낸 알림 ${sent.length}건</span></div><table><tr><th>시각</th><th>종류</th><th>내용</th><th>결과</th></tr>${OP.noti.slice(0,100).map(n=>`<tr><td style="white-space:nowrap">${new Date(n.ts).toLocaleString('ko-KR')}</td><td>${esc(n.kind||'')}</td><td style="white-space:pre-line">${esc(n.text||'')}</td><td>${n.status==='보냄'?`<span class="pill ok">보냄 · ${esc(n.via||'')}</span>`:`<span class="pill warn">${esc(n.status||'')}</span>`}</td></tr>`).join('')||'<tr><td colspan="4" class="empty">기록이 없어요</td></tr>'}</table></div>`}
Object.assign(SUB,{async fset(f,fd){await opPut('finSettings','main',{...OP.fset,id:'main',phone:normPhone(fd.phone),pay:!!fd.pay,unpaid:!!fd.unpaid,bill:!!fd.bill,updated:Date.now()});toast('저장했어요')}});
Object.assign(ACT,{async notitest(){try{const r=await fnCall('apexNotifyTest');toast(r&&r.status==='보냄'?'시험 알림을 보냈어요':'발송 설정이 아직 끝나지 않았어요 · 기록을 확인해 주세요')}catch(e){toast(koErr(e))}}});

/* =================================================================
   6. 자료 이전 · 백업
   ================================================================= */
const MIG=[
  {k:'stu',n:'학생',cols:['이름','학년','학교','반','월 수강료','학생 연락처','보호자 연락처','상태','등록일','퇴원일'],ex:['홍길동','중2','평촌중','중2 문법반','350000','01012345678','01098765432','재원','2025-03-02','']},
  {k:'pay',n:'수납',cols:['날짜','시간','학생','학교','금액','결제 방법','승인번호','구분','메모'],ex:['2026-12-04','10:23','홍길동','평촌중','350000','카드','12345678','수강료','']},
  {k:'exp',n:'지출',cols:['날짜','분류','내용','결제 방법','금액','지급 대상'],ex:['2026-12-01','월세','12월 월세','계좌이체','2000000','건물주']},
  {k:'tt',n:'시간표',cols:['주 시작일','요일','시작','종료','반','강사','강의실'],ex:['2026-12-07','월','16:00','18:00','중2 문법반','김강사','1관']},
  {k:'hw',n:'숙제',cols:['날짜','반','숙제 내용','선생님','학생','제출','피드백'],ex:['2026-12-04','중2 문법반','워크북 28~31쪽','김강사','홍길동','제출','잘함']},
  {k:'att',n:'출결',cols:['날짜','학생','상태','등원','하원','사유'],ex:['2026-12-04','홍길동','출석','16:02','18:05','']},
  {k:'con',n:'상담 신청',cols:['접수일','학생','학년','연락처','문의 내용','처리'],ex:['2026-11-20','김민지','중1','01011112222','겨울방학 특강 문의','완료']},
  {k:'stf',n:'교직원',cols:['이름','구분','급여 방식','단가','주 계약 시간','공제'],ex:['김강사','강사','시급제','25000','20','3.3%']},
  {k:'satt',n:'교직원 출퇴근',cols:['날짜','이름','출근','퇴근'],ex:['2026-12-04','김강사','15:00','22:00']},
  {k:'slip',n:'급여명세',cols:['월','이름','근무 시간','지급액','공제','실수령'],ex:['2026-11','김강사','80','2000000','66000','1934000']},
];
function vDmigrate(){
  return `<h2>자료 이전 · 백업</h2><p class="desc">지금 쓰는 프로그램의 자료를 엑셀로 옮겨 와요 · 양식을 내려받아 채운 뒤 올리면 돼요 · 한 파일에 여러 시트로 올려도 시트 이름(학생 · 수납 …)을 보고 알아서 나눠 넣어요</p>
  <div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" data-act="migtpl">전체 양식 한 파일로 내려받기</button><button class="btn line" data-act="migall">채운 파일 올리기 (여러 시트)</button></div></div>
  <div class="grid g3">${MIG.map(s=>`<div class="card"><h3>${s.n}</h3><p class="muted" style="font-size:12.5px;margin:0 0 10px">${s.cols.join(' · ')}</p><div class="row" style="gap:6px"><button class="btn sm line" data-act="migone" data-v="${s.k}">양식</button><button class="btn sm" data-act="migup" data-v="${s.k}">올리기</button></div></div>`).join('')}</div>
  ${sheetCard()}
  <div class="card"><h3>백업 · 자료 돌려받기</h3><p class="muted" style="margin:0 0 10px;font-size:13.5px;line-height:1.7">모든 자료는 매일 새벽 3시에 서버에 자동으로 백업되고 35일 동안 보관돼요. 아래 버튼을 누르면 학생 · 수납 · 지출 · 급여 · 시간표 등 모든 자료를 엑셀 한 파일로 바로 받을 수 있어요.</p><button class="btn" data-act="exportall">전체 자료 엑셀로 내려받기</button></div>`;
}
Object.assign(ACT,{
  async migtpl(){const o={};MIG.forEach(s=>o[s.n]=[s.cols,s.ex]);await saveBook('에이펙스_자료이전_양식.xlsx',o)},
  async migone(v){const s=MIG.find(x=>x.k===v);await saveBook(`에이펙스_${s.n}_양식.xlsx`,{[s.n]:[s.cols,s.ex]})},
  migup(v){pickFile('.xlsx,.xls,.csv',f=>runImport(v,f))},
  migall(){pickFile('.xlsx,.xls',async f=>{const bk=await readBook(f);let done=[];for(const [n,aoa] of Object.entries(bk)){const s=MIG.find(x=>n.replace(/\s/g,'').includes(x.n.replace(/\s/g,'')));if(!s)continue;const r=await migRun(s.k,aoa);if(r)done.push(`${s.n} ${r}`)}
    modal(`<h3>자료 이전 결과</h3>${done.map(x=>`<div class="li">${esc(x)}</div>`).join('')||'<p class="muted">시트 이름이 양식과 달라 넣은 자료가 없어요</p>'}<button class="btn" style="margin-top:12px" data-act="mclose">확인</button>`)})},
  async exportall(){toast('자료를 모으는 중이에요…');const cs=['students','classes','teachers','users','payments','fees','expenses','staff','staffAtt','payroll','timetable','holidays','makeups','roster','leaves','attendance','homework','reports','absences','consults','notices','bills'];const o={};
    for(const c of cs){try{const s=await DB.collection(c).get();const rows=s.docs.map(d=>({id:d.id,...d.data()}));const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];o[c]=[keys,...rows.map(r=>keys.map(k=>{const v=r[k];return v==null?'':typeof v==='object'?JSON.stringify(v):v}))]}catch(e){console.warn(c,e)}}
    await saveBook(`에이펙스_전체자료_${TODAY}.xlsx`,o);toast('내려받았어요')},
});
async function runImport(k,file){try{const aoa=Object.values(await readBook(file))[0]||[];const r=await migRun(k,aoa);if(r)toast(r)}catch(e){console.error(e);toast('엑셀을 읽지 못했어요')}}
function stuFind(name,school,phone){let c=phone?matchByPhone(phone):[];if(c.length===1)return c[0];c=matchByName(name);if(c.length>1&&school){const k=c.filter(s=>(s.school||'')===school);if(k.length)c=k}return c[0]||null}
async function migRun(k,aoa){
  const s=MIG.find(x=>x.k===k);const h=findHead(aoa,s.cols.slice(0,4).map(c=>new RegExp(c.replace(/\s/g,''))));const hd=(aoa[h]||[]).map(x=>String(x).replace(/\s+/g,''));
  const ix={};s.cols.forEach(c=>ix[c]=hd.indexOf(c.replace(/\s/g,'')));const g=(r,c)=>ix[c]>=0?r[ix[c]]:'';const gs=(r,c)=>String(g(r,c)==null?'':g(r,c)).trim();
  const rows=aoa.slice(h+1).filter(r=>r.some(x=>String(x).trim()));if(!rows.length){toast(s.n+': 넣을 줄이 없어요');return ''}
  if(!confirm(`${s.n} ${rows.length}줄을 넣을까요?`))return '';
  let n=0,skip=0,miss=[];const out=[];
  if(k==='stu'){const mkAcc=confirm('재원생은 학생 로그인 계정도 함께 만들까요?\n(취소를 누르면 명단만 넣고, 계정은 나중에 학생 관리에서 만들 수 있어요)');const made=[];
    for(const r of rows){const name=gs(r,'이름');if(!name)continue;const school=gs(r,'학교');const ex=st.students.find(x=>x.name===name&&(x.school||'')===school);
      if(ex){const jd0=toDT(g(r,'등록일')).date,fee0=onum(g(r,'월 수강료'));if(jd0)ex.joined=jd0;if(fee0&&!feeAt(ex.id,'2999-12'))await setFee(ex.id,jd0?jd0.slice(0,7):'2000-01',fee0);skip++;continue}
      const cn=gs(r,'반');let c=st.classes.find(x=>x.name===cn);if(!c&&cn){c={id:nid('c'),name:cn,branch:'본관',days:'-',tid:''};st.classes.push(c)}
      const left=/퇴원|휴원|그만/.test(gs(r,'상태'));const jd=toDT(g(r,'등록일')).date,ld=toDT(g(r,'퇴원일')).date;
      const x={id:nid('s'),name,grade:gs(r,'학년'),school,cid:c?c.id:'',phone:normPhone(g(r,'학생 연락처')),pphone:normPhone(g(r,'보호자 연락처')),parentApp:false,kakao:true,code:newCode(),active:!left,ts:Date.now(),joined:jd||'2000-01-01'};if(left)x.leftAt=ld||TODAY;
      st.students.push(x);const fee=onum(g(r,'월 수강료'));if(fee)await setFee(x.id,jd?jd.slice(0,7):'2000-01',fee);n++;
      if(mkAcc&&!left)made.push(x)}
    save();
    if(made.length){const res=[];for(const x of made){try{res.push(await makeStudentAccount(x))}catch(e){console.error(e)}}if(typeof showTempPw==='function')showTempPw(res)}
    render();return `${n}명 넣음${skip?` · ${skip}명은 이미 있어 수강료 · 등록일만 반영`:''}`}
  if(k==='pay'){for(const r of rows){const {date,time}=toDT(g(r,'날짜'));const amt=onum(g(r,'금액'));if(!date||!amt)continue;const x=stuFind(gs(r,'학생'),gs(r,'학교'));if(!x)miss.push(gs(r,'학생'));
      const kind=/교재/.test(gs(r,'구분'))?'교재비':'수강료',ap=gs(r,'승인번호');const p={id:nid('p'),date,time:time||toTime(g(r,'시간')),month:date.slice(0,7),sid:x?x.id:'',name:x?x.name:gs(r,'학생'),amount:amt,method:METHODS.find(m=>gs(r,'결제 방법').includes(m.slice(0,2)))||'카드',kind,approval:ap,memo:gs(r,'메모'),group:'',src:'이전',ts:Date.now()};
      if(dupOf(p)||out.some(y=>(ap&&y.approval===ap&&Math.sign(y.amount)===Math.sign(amt))||(p.sid&&y.sid===p.sid&&y.date===date&&y.amount===amt))){skip++;continue}out.push(p)}
    await opBatch('payments',out);return `수납 ${out.length}건 넣음${skip?` · ${skip}건 이미 있음`:''}${miss.length?` · 학생 못 찾음 ${miss.length}건 (수납 관리에서 연결)`:''}`}
  if(k==='exp'){for(const r of rows){const {date}=toDT(g(r,'날짜'));const amt=onum(g(r,'금액'));if(!date||!amt)continue;const cat=ECATS.find(c=>gs(r,'분류').includes(c))||'기타';
      if(OP.exp.some(e=>!e.deleted&&e.date===date&&+e.amount===amt&&e.text===gs(r,'내용'))){skip++;continue}out.push({id:nid('x'),date,month:date.slice(0,7),cat,text:gs(r,'내용'),method:gs(r,'결제 방법'),amount:amt,payee:gs(r,'지급 대상'),ts:Date.now(),src:'이전'})}
    await opBatch('expenses',out);return `지출 ${out.length}건 넣음${skip?` · ${skip}건 이미 있음`:''}`}
  if(k==='tt'){const by={};rows.forEach(r=>{const w=toDT(g(r,'주 시작일')).date;if(!w)return;const wk=monday(w);(by[wk]=by[wk]||[]).push({day:gs(r,'요일').slice(0,1),start:toTime(g(r,'시작')),end:toTime(g(r,'종료')),cls:gs(r,'반'),tname:gs(r,'강사'),room:gs(r,'강의실')})});
    for(const [wk,rs] of Object.entries(by)){rs.forEach(x=>{const p=OP.slist.find(s=>s.name===x.tname)||st.teachers.find(t=>t.name===x.tname);if(p)x.tid=p.id});await opPut('timetable',wk,{id:wk,week:wk,rows:rs,status:'published',pubAt:Date.now(),src:'이전'})}return `시간표 ${Object.keys(by).length}개 주 넣음`}
  if(k==='hw'){for(const r of rows){const {date}=toDT(g(r,'날짜'));if(!date)continue;const c=st.classes.find(x=>x.name===gs(r,'반'));const x=gs(r,'학생')?stuFind(gs(r,'학생')):null;
      st.homework.push({id:nid('h'),date,cid:c?c.id:'',cname:gs(r,'반'),text:gs(r,'숙제 내용'),by:gs(r,'선생님'),sid:x?x.id:'',sname:gs(r,'학생'),submit:gs(r,'제출'),feedback:gs(r,'피드백'),src:'이전'});n++}save();return `숙제 ${n}건 넣음`}
  if(k==='att'){for(const r of rows){const {date}=toDT(g(r,'날짜'));const x=stuFind(gs(r,'학생'));if(!date||!x){if(!x)miss.push(gs(r,'학생'));continue}const stt=['출석','지각','결석'].find(v=>gs(r,'상태').includes(v))||'출석';
      st.attendance[date]=st.attendance[date]||{};st.attendance[date][x.id]={st:stt,in:toTime(g(r,'등원')),out:toTime(g(r,'하원')),reason:gs(r,'사유')};n++}save();return `출결 ${n}건 넣음${miss.length?` · 학생 못 찾음 ${miss.length}건`:''}`}
  if(k==='con'){for(const r of rows){const nm=gs(r,'학생');if(!nm)continue;const {date}=toDT(g(r,'접수일'));const id=nid('q');out.push({id,name:nm,grade:gs(r,'학년'),phone:normPhone(g(r,'연락처')),msg:gs(r,'문의 내용')||'-',time:date?md(date):'',ts:date?new Date(date).getTime():Date.now(),done:/완료|처리/.test(gs(r,'처리')),src:'이전'})}
    await opBatch('consults',out);return `상담 신청 ${out.length}건 넣음`}
  if(k==='stf'){for(const r of rows){const nm=gs(r,'이름');if(!nm||OP.staff.some(x=>x.name===nm)){skip++;continue}const id=nid('w');const x={id,name:nm,role:gs(r,'구분')||'강사',type:/월/.test(gs(r,'급여 방식'))?'월급제':'시급제',rate:onum(g(r,'단가')),weekHours:onum(g(r,'주 계약 시간')),deduct:/4대/.test(gs(r,'공제'))?'4대보험 (금액 직접 입력)':/없/.test(gs(r,'공제'))?'없음':'3.3%',active:true,jh:true,ts:Date.now()};
      await opPut('staff',id,x);await opPut('staffList',id,{id,name:nm,role:x.role,uid:'',active:true});OP.staff.push(x);OP.slist.push({id,name:nm});n++}return `교직원 ${n}명 넣음${skip?` · ${skip}명은 이미 있음`:''} · 출퇴근 번호는 「직원 · 급여 기준」에서 정해 주세요`}
  if(k==='satt'){for(const r of rows){const {date}=toDT(g(r,'날짜'));const x=OP.slist.find(s=>s.name===gs(r,'이름'));if(!date||!x){if(!x)miss.push(gs(r,'이름'));continue}out.push({id:date+'_'+x.id,staffId:x.id,date,in:toTime(g(r,'출근')),out:toTime(g(r,'퇴근')),by:'이전',fixes:[]})}
    await opBatch('staffAtt',out);return `출퇴근 ${out.length}건 넣음${miss.length?' · 교직원을 먼저 넣어 주세요 ('+[...new Set(miss)].slice(0,5).join(', ')+')':''}`}
  if(k==='slip'){for(const r of rows){const m=(toDT(gs(r,'월')+'-01').date||'').slice(0,7)||gs(r,'월').slice(0,7);const x=OP.staff.find(s=>s.name===gs(r,'이름'));if(!/^\d{4}-\d{2}$/.test(m)||!x){if(!x)miss.push(gs(r,'이름'));continue}
      const id=m+'_'+x.id;if(OP.payroll.some(p=>p.id===id&&p.final)){skip++;continue}const gross=onum(g(r,'지급액')),ded=onum(g(r,'공제'));out.push({id,month:m,staffId:x.id,name:x.name,role:x.role||'',type:x.type,rate:x.rate,workH:onum(g(r,'근무 시간')),adjH:0,mkH:0,mkPay:0,jh:0,base:gross,extraPay:0,deduct:x.deduct,dedAmt:ded,gross,net:onum(g(r,'실수령'))||gross-ded,final:true,finalAt:Date.now(),imported:true})}
    await opBatch('payroll',out);return `급여명세 ${out.length}건 넣음${skip?` · ${skip}건 이미 확정됨`:''}${miss.length?' · 교직원을 먼저 넣어 주세요':''}`}
  return '';
}

/* ----- 구글 시트 내보내기 ----- */
const SHEET_DEFAULT='1Vi45O1emHYrwEwdiwISjzmKPaujdVi1JYVYFNloikWA';
function sheetCard(){const s=OP.fset||{},id=s.sheetId||SHEET_DEFAULT,r=s.sheetRows||{};
  return `<div class="card"><h3>구글 시트 자동 내보내기</h3><p class="muted" style="margin:0 0 10px;font-size:13.5px;line-height:1.7">수입 · 지출 · 월 결산이 매시간 구글 시트에 자동으로 다시 쓰여요 (시트의 「수입」 「지출」 「월 결산」 탭). 시트에서 직접 고친 내용은 다음 내보내기 때 덮어써지니, 고칠 것은 홈페이지에서 고쳐 주세요.</p>
  <div class="li"><span>연결된 시트</span><a href="https://docs.google.com/spreadsheets/d/${esc(id)}/edit" target="_blank" rel="noopener"><b>시트 열기 →</b></a></div>
  <div class="li"><span>마지막 내보내기</span>${s.sheetAt?`<span>${new Date(s.sheetAt).toLocaleString('ko-KR')} · 수입 ${r['수입']||0}건 · 지출 ${r['지출']||0}건</span>`:'<span class="muted">아직 없음</span>'}</div>
  ${s.sheetErr&&(s.sheetErrAt||0)>(s.sheetAt||0)?`<div class="warnbox">${esc(s.sheetErr)}</div>`:''}
  <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn" data-act="sheetsync">지금 구글 시트로 보내기</button><button class="btn line" data-act="sheetset">다른 시트로 바꾸기</button></div></div>`}
Object.assign(ACT,{
  async sheetsync(v,el){el.disabled=true;el.textContent='보내는 중… (처음엔 1분쯤 걸릴 수 있어요)';try{const r=await fnCall('apexSheetSync');toast(`구글 시트로 보냈어요 · 수입 ${r.sheetRows['수입']}건 · 지출 ${r.sheetRows['지출']}건`)}catch(e){toast(koErr(e))}finally{el.disabled=false;el.textContent='지금 구글 시트로 보내기'}},
  sheetset(){modal(`<h3>내보낼 구글 시트 바꾸기</h3><p class="muted">새 시트의 공유에 <b>4641516947-compute@developer.gserviceaccount.com</b> 을 편집자로 먼저 넣어 주세요</p><form data-form="sheetset"><div class="f"><input name="url" required placeholder="https://docs.google.com/spreadsheets/d/..."></div><button class="btn" style="width:100%">저장</button></form>`)},
});
Object.assign(SUB,{async sheetset(f,fd){const m=String(fd.url).match(/spreadsheets\/d\/([\w-]{20,})/);if(!m){toast('구글 시트 주소가 아니에요');return}await DB.collection('finSettings').doc('main').set({id:'main',sheetId:m[1]},{merge:true});closeModal();toast('바꿨어요 · 「지금 구글 시트로 보내기」로 확인해 보세요')}});

/* ---------- 입력 칸 바뀜 ---------- */
document.addEventListener('change',e=>{const el=e.target,k=el.dataset&&el.dataset.och;if(!k)return;
  if(k==='opm'){if(/^\d{4}-\d{2}$/.test(el.value)){OP.m=el.value;OP.y=el.value.slice(0,4)}render()}
  else if(k==='opkind'){OP.kind=el.value;render()}
  else if(k==='opq'){OP.q=el.value.trim();render()}
  else if(k==='opsf'){OP.sf=el.value;render()}
  else if(k==='ttall'){OP.ttAll=el.checked;render()}
  else if(k==='paylink'){const p=OP.pay.find(x=>x.id===el.dataset.id);if(!p||!el.value)return;p.sid=el.value;p.name=stu(el.value).name;opPut('payments',p.id,p);toast(`${p.name} 학생과 연결했어요`)}
  else if(k==='fee'){const v=onum(el.value),sid=el.dataset.id;if(v===feeAt(sid,OP.m))return;setFee(sid,OP.m,v).then(()=>toast(`${stu(sid).name} ${mLabel(OP.m)}부터 ${won(v)}`))}
  else if(k==='pradj')prDraft(el.dataset.id,{adjH:+String(el.value).replace(/[^0-9.\-]/g,'')||0});
  else if(k==='prext')prDraft(el.dataset.id,{extraPay:onum(el.value)});
  else if(k==='prded')prDraft(el.dataset.id,{dedAmt:onum(el.value)});
});

/* ---------- 화면 연결 ---------- */
Object.assign(VIEWS,{dpay:finGuard(vDpay),dunpaid:finGuard(vDunpaid),dfee:finGuard(vDfee),dexp:finGuard(vDexp),dsum:finGuard(vDsum),dimport:finGuard(vDimport),
  dstaff:finGuard(vDstaff),dsatt:finGuard(vDsatt),dpayroll:finGuard(vDpayroll),droster:finGuard(vDroster),dnoti:finGuard(vDnoti),dmigrate:finGuard(vDmigrate),
  atime:vAtime,aholiday:vAholiday,akiosk:vAkiosk,ttime:vTtime,tclock:vTclock,stime:vStime,ptime:vStime});
/* 퇴원 처리할 때 날짜를 남겨 달별 재원생 수 · 미납 계산에 씀 */
{const _lv=ACT.leave;ACT.leave=v=>{const s=stu(v);if(s.active)s.leftAt=TODAY;else delete s.leftAt;_lv(v)}}
render();
