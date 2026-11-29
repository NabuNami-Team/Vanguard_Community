// ===== Battle (QR): สร้าง QR -> อีกฝ่ายสแกน -> สู้ -> ทั้งสองกดผู้ชนะ =====
// ต้องรัน battle.sql ใน Supabase ก่อน (ใช้ rpc, toast, errText, ERR, esc, num, TAB, go, refreshMe จาก shell.js)
Object.assign(ERR, {
  'admin cannot battle': 'Admin ไม่เข้าร่วม Battle',
  'battle not found': 'ไม่พบรหัส Battle นี้ หรือหมดอายุแล้ว',
  'already in battle': 'คุณมี Battle ที่ยังไม่จบอยู่',
  'already reported': 'คุณกดผลไปแล้ว'
});

let BT = null, BT_KEY = '', BT_T = 0, STREAM = null;
const stopCam = () => { if (STREAM) STREAM.getTracks().forEach(t => t.stop()); STREAM = null; };
const loadBt = async () => { try { BT = await rpc('my_battle'); } catch (e) { BT = null; } };

function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 1},${r + 1}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 2} ${n + 2}" shape-rendering="crispEdges" style="width:220px;height:220px;background:#fff"><path d="${d}"/></svg>`;
}

function btHtml() {
  const b = BT;
  let h = '<h4>Battle</h4>';
  if (!b || b.status === 'done' || b.status === 'void') {
    if (b) {
      const opp = b.i_creator ? b.opponent : b.creator;
      const t = b.result === 'win' ? 'ชนะ ' + esc(opp || '')
        : b.result === 'lose' ? 'แพ้ ' + esc(opp || '') + ' · เสีย ' + num(b.lost) + ' พ้อยท์'
        : 'ผลที่สองฝ่ายกดไม่ตรงกัน ยกเลิกการต่อสู้ ไม่มีใครได้หรือเสียพ้อยท์';
      h += `<div class="c"><b>${t}</b></div>`;
    }
    return h + `<div class="c"><b>เริ่มต่อสู้</b>
      <button class="bt b" data-bt="new">สร้าง QR (เป็นฝ่ายเชิญ)</button>
      <button class="bt" data-bt="scan">สแกน QR (เข้าร่วม)</button>
      <div class="row"><input id="bt-c" placeholder="หรือกรอกรหัส 8 ตัว"><button class="bt" data-bt="join">เข้าร่วม</button></div></div>
      <div id="bt-cam"></div><span class="mut">ถ้าแพ้ จะเสียพ้อยท์ตามเกรดของคุณ (ดูที่บันไดเกรด) ผลต้องตรงกันทั้งสองฝ่าย</span>`;
  }
  if (b.status === 'wait') {
    return h + `<div class="c" style="justify-items:center">${qrSvg(BATTLE.qrPrefix + b.code)}<b>${b.code}</b>
      <span class="mut">ให้คู่ต่อสู้สแกน QR นี้ (หรือกรอกรหัสนี้) รอคู่ต่อสู้...</span></div>
      <button class="bt" data-bt="cancel">ยกเลิก</button>`;
  }
  const me = b.i_creator ? b.creator : b.opponent, opp = b.i_creator ? b.opponent : b.creator;
  h += `<div class="c row"><b>${esc(me)}</b><span class="mut">VS</span><b>${esc(opp)}</b></div>`;
  if (b.my_pick) return h + `<div class="c mut">คุณเลือกให้ ${esc(b.my_pick === 'me' ? me : opp)} ชนะ · รอคู่ต่อสู้กดผล</div>`;
  return h + `<div class="c mut">กำลังต่อสู้ เมื่อสู้เสร็จให้ทั้งสองฝ่ายกดผู้ชนะ (ผลไม่ตรงกัน = ยกเลิก)</div>
    <div class="row"><button class="bt b" style="flex:1" data-bt="win">${esc(me)} ชนะ</button>
    <button class="bt" style="flex:1" data-bt="lose">${esc(opp)} ชนะ</button></div>`;
}

VIEWS.battle = async () => { await loadBt(); BT_KEY = JSON.stringify(BT); poll(); return btHtml(); };

// เช็กสถานะทุก BATTLE.pollMs เพื่อให้เห็นตอนอีกฝ่ายสแกน/กดผล
function poll() {
  clearInterval(BT_T);
  BT_T = setInterval(async () => {
    if (TAB !== 'battle') { clearInterval(BT_T); stopCam(); return; }
    if (STREAM) return;
    await loadBt();
    const k = JSON.stringify(BT);
    if (k !== BT_KEY) { BT_KEY = k; $('#view').innerHTML = btHtml(); if (BT && BT.status === 'done') refreshMe(); }
  }, BATTLE.pollMs);
}

async function scan() {
  try { STREAM = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
  catch (e) { return toast('เปิดกล้องไม่ได้ กรุณาอนุญาตกล้อง หรือกรอกรหัสแทน'); }
  $('#bt-cam').innerHTML = '<video id="bt-v" playsinline muted style="width:100%;border:3px solid #000"></video><button class="bt" data-bt="stop">ปิดกล้อง</button>';
  const v = $('#bt-v'); v.srcObject = STREAM; await v.play();
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const tick = async () => {
    if (!STREAM) return;
    if (v.videoWidth) {
      cv.width = v.videoWidth; cv.height = v.videoHeight; cx.drawImage(v, 0, 0);
      const r = jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
      if (r && r.data.startsWith(BATTLE.qrPrefix)) {
        stopCam();
        try { await rpc('join_battle', { c: r.data.slice(BATTLE.qrPrefix.length) }); } catch (err) { toast(errText(err)); }
        return go('battle');
      }
    }
    requestAnimationFrame(tick);
  };
  tick();
}

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-bt]'); if (!b) return;
  const k = b.dataset.bt;
  try {
    if (k === 'new') await rpc('create_battle');
    else if (k === 'cancel') await rpc('cancel_battle');
    else if (k === 'join') await rpc('join_battle', { c: $('#bt-c').value });
    else if (k === 'win' || k === 'lose') { await rpc('report_battle', { i_won: k === 'win' }); await refreshMe(); }
    else if (k === 'scan') return scan();
    else if (k === 'stop') stopCam();
  } catch (err) { return toast(errText(err)); }
  go('battle');
});
