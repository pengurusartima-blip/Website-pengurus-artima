/**************** APP PENGURUS RT 005/021 ****************
 * PENTING:
 * DATABASE dibuat otomatis bila Apps Script belum terhubung ke Spreadsheet.
 * Jalankan setupApp() satu kali. Fungsi ini membuat/memperbarui akun awal.
 * Ganti password contoh di USERS sebelum digunakan.
 **********************************************************/
const CONFIG = {
  SPREADSHEET_ID: '1ifKxNleHzqgkrVH-3bsfYOImpivEDSbOWdTbmHo-XDo', // Spreadsheet tujuan dan database aplikasi
  SOURCE_REPORT_ID: '1ifKxNleHzqgkrVH-3bsfYOImpivEDSbOWdTbmHo-XDo', // Spreadsheet sumber 3 jenis laporan kas
  APP_NAME: 'App Pengurus',
  SESSION_SECONDS: 21600,
  TIMEZONE: 'Asia/Jakarta'
};

// GANTI password ini sebelum dibagikan kepada pengurus.
// Setelah mengganti password, jalankan setupApp() lagi agar hash akun diperbarui.
const USERS = [
  { username: 'admin', name: 'Administrator', password: 'AdminRT2026!' },
  { username: 'bendahara', name: 'Bendahara', password: 'KasRT2026!' }
];

const SHEET_NAMES = {
  ANGGOTA: 'Anggota', KAS: 'Kas', AGENDA: 'Agenda',
  PENGUMUMAN: 'Pengumuman', USERS: 'Pengguna', LOG: 'Log Aktivitas'
};
const SCHEMAS = [
  {name:SHEET_NAMES.ANGGOTA, headers:['ID','Nama','Jabatan','NoHP','Status']},
  {name:SHEET_NAMES.KAS, headers:['ID','Tanggal','Keterangan','Jenis','Nominal','DibuatOleh','WaktuCatat']},
  {name:SHEET_NAMES.AGENDA, headers:['ID','Judul','Tanggal','Lokasi','Status']},
  {name:SHEET_NAMES.PENGUMUMAN, headers:['ID','Judul','Isi','Tanggal']},
  {name:SHEET_NAMES.USERS, headers:['Username','Nama','PasswordHash','Aktif']},
  {name:SHEET_NAMES.LOG, headers:['Waktu','Username','Nama','Aktivitas','Lokasi','Detail']}
];

function doGet() {
  setupSheets_();
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(CONFIG.APP_NAME + ' - Sistem Informasi Organisasi')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport','width=device-width, initial-scale=1');
}

function db_() {
  if (CONFIG.SPREADSHEET_ID) return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);

  // Utamakan spreadsheet yang terikat ke project Apps Script.
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  // Jika project berdiri sendiri, buat database otomatis satu kali.
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('RT_DATABASE_ID');
  if (id) return SpreadsheetApp.openById(id);

  const ss = SpreadsheetApp.create('Database App Pengurus RT 005 RW 021');
  props.setProperty('RT_DATABASE_ID', ss.getId());
  return ss;
}

function setupSheets_() {
  const ss=db_();
  SCHEMAS.forEach(s=>{
    let sh=ss.getSheetByName(s.name);
    if(!sh){ sh=ss.insertSheet(s.name); sh.getRange(1,1,1,s.headers.length).setValues([s.headers]); }
    else if(sh.getLastRow()===0){sh.getRange(1,1,1,s.headers.length).setValues([s.headers]);}
    sh.setFrozenRows(1);
    sh.getRange(1,1,1,s.headers.length).setFontWeight('bold').setBackground('#e2e8f0');
  });
}

function setupApp() {
  setupSheets_();
  const sh=db_().getSheetByName(SHEET_NAMES.USERS);
  const rows=sh.getLastRow()>1 ? sh.getRange(2,1,sh.getLastRow()-1,4).getValues() : [];
  USERS.forEach(u=>{
    if(!u.password) return;
    const i=rows.findIndex(r=>String(r[0])===u.username);
    const record=[u.username,u.name,hash_(u.password),true];
    if(i>=0) sh.getRange(i+2,1,1,4).setValues([record]);
    else sh.appendRow(record);
  });
  return 'Berhasil. Database dan akun admin/bendahara sudah disiapkan.';
}

function hash_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8)
    .map(b=>(b<0?b+256:b).toString(16).padStart(2,'0')).join('');
}

function login(username,password,location) {
  setupSheets_();
  username=String(username||'').trim();
  let sh=db_().getSheetByName(SHEET_NAMES.USERS);
  // Buat akun awal otomatis pada login pertama bila sheet Pengguna masih kosong.
  if (sh.getLastRow() < 2) {
    setupApp();
    sh = db_().getSheetByName(SHEET_NAMES.USERS);
  }
  if (sh.getLastRow() < 2) throw new Error('Akun belum berhasil dibuat. Jalankan setupApp() dari editor Apps Script.');
  const rows=sh.getRange(2,1,sh.getLastRow()-1,4).getValues();
  const user=rows.find(r=>String(r[0])===username && String(r[2])===hash_(password||'') && r[3]!==false);
  if(!user) {
    logActivity_('', '', 'LOGIN_GAGAL', location||'Tidak dibagikan', username);
    throw new Error('Nama pengguna atau password salah, atau akun tidak aktif.');
  }
  const token=Utilities.getUuid()+Utilities.getUuid();
  const session={username:String(user[0]),name:String(user[1]),created:Date.now()};
  CacheService.getScriptCache().put('sess_'+token,JSON.stringify(session),CONFIG.SESSION_SECONDS);
  logActivity_(session.username,session.name,'LOGIN',location||'Tidak dibagikan','');
  return {token:token,name:session.name,username:session.username};
}

function session_(token) {
  const raw=CacheService.getScriptCache().get('sess_'+String(token||''));
  if(!raw) throw new Error('Sesi berakhir. Silakan login kembali.');
  return JSON.parse(raw);
}
function logout(token) {
  const s=session_(token);
  CacheService.getScriptCache().remove('sess_'+token);
  logActivity_(s.username,s.name,'LOGOUT','','');
  return true;
}
function logActivity_(username,name,activity,location,detail) {
  const sh=db_().getSheetByName(SHEET_NAMES.LOG);
  sh.appendRow([new Date(),username,name,activity,location,detail]);
}

function getAllData(token) {
  session_(token); setupSheets_();
  return {
    anggota:readSheet_(SHEET_NAMES.ANGGOTA),
    kas:CONFIG.SOURCE_REPORT_ID && CONFIG.SOURCE_REPORT_ID.indexOf('ISI_ID_')!==0 ? readSourceKas_() : readSheet_(SHEET_NAMES.KAS),
    agenda:readSheet_(SHEET_NAMES.AGENDA),
    pengumuman:readSheet_(SHEET_NAMES.PENGUMUMAN)
  };
}

function readSheet_(name) {
  const sh=db_().getSheetByName(name), data=sh.getDataRange().getDisplayValues();
  if(data.length<=1)return [];
  const headers=data[0];
  return data.slice(1).filter(r=>r.some(v=>v!=='')).map(r=>{
    const o={}; headers.forEach((h,i)=>o[h]=r[i]); return o;
  }).reverse();
}

function addData(sheetName,obj,token) {
  const user=session_(token);
  const allowed=[SHEET_NAMES.ANGGOTA,SHEET_NAMES.KAS,SHEET_NAMES.AGENDA,SHEET_NAMES.PENGUMUMAN];
  if(!allowed.includes(sheetName)) throw new Error('Sheet tidak diizinkan.');
  if(!obj || typeof obj!=='object') throw new Error('Data tidak valid.');
  if(sheetName===SHEET_NAMES.KAS) {
    const amount=Number(obj.Nominal);
    if(!Number.isFinite(amount)||amount<=0) throw new Error('Nominal harus lebih dari nol.');
    if(!['Pemasukan','Pengeluaran'].includes(obj.Jenis)) throw new Error('Jenis transaksi tidak valid.');
    obj.Nominal=amount; obj.DibuatOleh=user.name; obj.WaktuCatat=new Date();
    const category=String(obj.KategoriKas||'Kas RT Semester 1');
    if(CONFIG.SOURCE_REPORT_ID && CONFIG.SOURCE_REPORT_ID.indexOf('ISI_ID_')!==0) {
      const source=appendToSourceReport_(category,obj);
      obj.Sumber=category; obj.BarisSumber=source.row;
    }
  }
  const sh=db_().getSheetByName(sheetName), headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0];
  const id='ID-'+Utilities.getUuid();
  const row=headers.map(h=>h==='ID'?id:(obj[h]!==undefined?obj[h]:''));
  sh.appendRow(row);
  logActivity_(user.username,user.name,'TAMBAH_'+sheetName,'',id);
  return {success:true,id:id};
}

function appendToSourceReport_(category,obj) {
  const ss=SpreadsheetApp.openById(CONFIG.SOURCE_REPORT_ID);
  const map={
    'Kas Kebersihan':{sheet:'Kas Kebersihan',dateCol:1,descCol:2,inCol:3,outCol:4,balanceCol:5,firstData:9},
    'Kas RT Semester 1':{sheet:'Kas RT Semester 1',dateCol:2,descCol:3,inCol:4,outCol:5,balanceCol:6,firstData:9},
    'Kas Indomaret':{sheet:'Kas Indomaret',dateCol:1,descCol:2,inCol:3,outCol:4,balanceCol:5,firstData:9}
  };
  const cfg=map[category]; if(!cfg) throw new Error('Pilih kategori kas yang tersedia.');
  const sh=ss.getSheetByName(cfg.sheet); if(!sh) throw new Error('Sheet '+cfg.sheet+' tidak ditemukan di file laporan.');
  const last=sh.getLastRow();
  const data=sh.getRange(cfg.firstData,1,Math.max(1,last-cfg.firstData+1),cfg.balanceCol).getValues();
  let lastData=cfg.firstData-1;
  data.forEach((r,i)=>{
    const desc=r[cfg.descCol-1], masuk=Number(r[cfg.inCol-1])||0, keluar=Number(r[cfg.outCol-1])||0;
    if(desc && String(desc).toLowerCase().indexOf('saldo akhir')===-1 && (masuk||keluar)) lastData=cfg.firstData+i;
  });
  const row=lastData+1, d=new Date(String(obj.Tanggal)+'T00:00:00');
  if(isNaN(d.getTime())) throw new Error('Tanggal transaksi tidak valid.');
  sh.insertRowBefore(row);
  if(row>cfg.firstData) sh.getRange(row-1,1,1,cfg.balanceCol).copyTo(sh.getRange(row,1,1,cfg.balanceCol),{formatOnly:true});
  if(cfg.sheet==='Kas RT Semester 1') {
    const month=d.toLocaleDateString('id-ID',{month:'long'});
    let prevMonth='';
    for(let rr=row-1;rr>=cfg.firstData;rr--){ const candidate=sh.getRange(rr,1).getDisplayValue(); if(candidate){prevMonth=candidate;break;} }
    sh.getRange(row,1).setValue(prevMonth.toLowerCase()===month.toLowerCase()?'':month);
    sh.getRange(row,2).setValue(d);
    sh.getRange(row,3).setValue(obj.Keterangan);
    sh.getRange(row,obj.Jenis==='Pemasukan'?4:5).setValue(Number(obj.Nominal));
    sh.getRange(row,6).setFormula('=IF(COUNTA(D'+row+':E'+row+')=0,"",N(F'+(row-1)+')+N(D'+row+')-N(E'+row+'))');
  } else {
    sh.getRange(row,1).setValue(d);
    sh.getRange(row,2).setValue(obj.Keterangan);
    sh.getRange(row,obj.Jenis==='Pemasukan'?3:4).setValue(Number(obj.Nominal));
    sh.getRange(row,5).setFormula('=IF(COUNTA(C'+row+':D'+row+')=0,"",N(E'+(row-1)+')+N(C'+row+')-N(D'+row+'))');
  }
  const nowLast=sh.getLastRow(), labels=sh.getRange(1,1,nowLast,cfg.balanceCol).getDisplayValues();
  for(let i=cfg.firstData-1;i<labels.length;i++){
    if(labels[i].some(v=>String(v).trim().toLowerCase()==='saldo akhir')){
      const summaryRow=i+1, col=String.fromCharCode(64+cfg.balanceCol);
      sh.getRange(summaryRow,cfg.balanceCol).setFormula('='+col+row);
      break;
    }
  }
  SpreadsheetApp.flush();
  return {row:row};
}

function readSourceKas_() {
  const ss=SpreadsheetApp.openById(CONFIG.SOURCE_REPORT_ID), out=[];
  const defs=[
    {name:'Kas RT Semester 1',date:2,desc:3,in:4,out:5,balance:6,start:9},
    {name:'Kas Kebersihan',date:1,desc:2,in:3,out:4,balance:5,start:9},
    {name:'Kas Indomaret',date:1,desc:2,in:3,out:4,balance:5,start:9}
  ];
  defs.forEach(d=>{
    const sh=ss.getSheetByName(d.name); if(!sh)return;
    const last=sh.getLastRow(), vals=sh.getRange(d.start,1,Math.max(1,last-d.start+1),d.balance).getValues();
    vals.forEach((r,i)=>{
      const date=r[d.date-1], desc=r[d.desc-1], masuk=Number(r[d.in-1])||0, keluar=Number(r[d.out-1])||0;
      if(!desc || String(desc).toLowerCase().includes('saldo akhir') || (!masuk&&!keluar)) return;
      out.push({ID:'SRC-'+d.name+'-'+(d.start+i),Tanggal:date instanceof Date?Utilities.formatDate(date,CONFIG.TIMEZONE,'yyyy-MM-dd'):String(date||''),Keterangan:String(desc),Jenis:masuk?'Pemasukan':'Pengeluaran',Nominal:masuk||keluar,KategoriKas:d.name});
    });
  });
  return out.reverse();
}

function deleteData(sheetName,id,token) {
  const user=session_(token);
  const allowed=[SHEET_NAMES.ANGGOTA,SHEET_NAMES.KAS,SHEET_NAMES.AGENDA,SHEET_NAMES.PENGUMUMAN];
  if(!allowed.includes(sheetName)) throw new Error('Penghapusan tidak diizinkan.');
  if(sheetName===SHEET_NAMES.KAS && String(id).indexOf('SRC-')===0) {
    const raw=String(id).slice(4), cut=raw.lastIndexOf('-'), sourceName=raw.slice(0,cut), sourceRow=Number(raw.slice(cut+1));
    if(!sourceName || !sourceRow) throw new Error('ID transaksi sumber tidak valid.');
    const source=SpreadsheetApp.openById(CONFIG.SOURCE_REPORT_ID).getSheetByName(sourceName);
    if(!source) throw new Error('Sheet sumber tidak ditemukan.');
    source.deleteRow(sourceRow);
    logActivity_(user.username,user.name,'HAPUS_KAS_SUMBER','',String(id));
    return {success:true};
  }
  const sh=db_().getSheetByName(sheetName), values=sh.getDataRange().getDisplayValues();
  for(let i=1;i<values.length;i++){
    if(String(values[i][0])===String(id)){
      sh.deleteRow(i+1);
      logActivity_(user.username,user.name,'HAPUS_'+sheetName,'',String(id));
      return {success:true};
    }
  }
  return {success:false,message:'Data tidak ditemukan.'};
}

function getReportFile(token,period,year,month,category,location) {
  const user=session_(token);
  period=String(period); year=Number(year); month=Number(month); category=String(category||'Kas RT Semester 1');
  if(!['monthly','yearly'].includes(period)) throw new Error('Pilih laporan bulanan atau tahunan.');
  if(!year || year<2000 || year>2100) throw new Error('Tahun tidak valid.');
  if(period==='monthly' && (!month || month<1 || month>12)) throw new Error('Bulan tidak valid.');
  if(!CONFIG.SOURCE_REPORT_ID || CONFIG.SOURCE_REPORT_ID.indexOf('ISI_ID_')===0) throw new Error('Hubungkan dahulu SOURCE_REPORT_ID dengan Google Spreadsheet hasil konversi file Excel.');

  const defs={
    'Kas RT Semester 1':{sheet:'Kas RT Semester 1',date:2,desc:3,in:4,out:5,balance:6,start:9,label:'Iuran Warga'},
    'Kas Indomaret':{sheet:'Kas Indomaret',date:1,desc:2,in:3,out:4,balance:5,start:9,label:'Kas Indomaret'},
    'Kas Kebersihan':{sheet:'Kas Kebersihan',date:1,desc:2,in:3,out:4,balance:5,start:9,label:'Iuran Kas Sampah'}
  };
  const d=defs[category]; if(!d) throw new Error('Jenis kas tidak dikenal.');
  const ss=SpreadsheetApp.openById(CONFIG.SOURCE_REPORT_ID), sh=ss.getSheetByName(d.sheet);
  if(!sh) throw new Error('Sheet '+d.sheet+' tidak ditemukan pada spreadsheet laporan.');
  const last=sh.getLastRow(), vals=sh.getRange(d.start,1,Math.max(1,last-d.start+1),d.balance).getValues();
  const rows=[]; let currentDate=null, masuk=0, keluar=0, priorMasuk=0, priorKeluar=0;
  vals.forEach((r,i)=>{
    let raw=r[d.date-1];
    if(raw) { const parsed=parseReportDate_(raw); if(parsed) currentDate=parsed; }
    const desc=String(r[d.desc-1]||'').trim();
    const inc=Number(r[d.in-1])||0, out=Number(r[d.out-1])||0;
    if(!desc || /saldo awal|saldo akhir/i.test(desc) || (!inc&&!out) || !currentDate) return;
    const periodStart = period==='yearly' ? new Date(year,0,1) : new Date(year,month-1,1);
    if(currentDate < periodStart) { priorMasuk+=inc; priorKeluar+=out; return; }
    if(currentDate.getFullYear()!==year) return;
    if(period==='monthly' && currentDate.getMonth()+1!==month) return;
    masuk+=inc; keluar+=out;
    rows.push({date:Utilities.formatDate(currentDate,CONFIG.TIMEZONE,'dd MMMM yyyy'),desc:desc,inc:inc,out:out});
  });
  const title=(period==='yearly'?'Laporan Tahunan ':'Laporan Bulanan ')+d.label+(period==='yearly'?' '+year:' '+monthName_(month)+' '+year);
  const opening=(Number(sh.getRange(2,9).getValue())||0)+priorMasuk-priorKeluar;
  const html=buildCategoryReportHtml_(title,d.label,rows,masuk,keluar,opening,ss);
  const pdf=Utilities.newBlob(html,'text/html',title+'.html').getAs(MimeType.PDF).setName(title.replace(/[\\/:*?"<>|]/g,'-')+'.pdf');
  logActivity_(user.username,user.name,'DOWNLOAD_'+period.toUpperCase(),location||'Tidak dibagikan',d.label+' - '+title);
  return {name:pdf.getName(),mime:'application/pdf',base64:Utilities.base64Encode(pdf.getBytes())};
}

function parseReportDate_(v) {
  if(v instanceof Date && !isNaN(v.getTime())) return v;
  const s=String(v||'').trim(); if(!s) return null;
  const m=s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/i);
  if(m){ const months={'januari':0,'februari':1,'maret':2,'april':3,'mei':4,'juni':5,'juli':6,'agustus':7,'september':8,'oktober':9,'november':10,'desember':11,'january':0,'february':1,'march':2,'may':4,'june':5,'july':6,'august':7,'october':9,'december':11}; const mo=months[m[2].toLowerCase()]; if(mo!==undefined) return new Date(Number(m[3]),mo,Number(m[1])); }
  const d=new Date(s); return isNaN(d.getTime())?null:d;
}

function buildCategoryReportHtml_(title,category,rows,masuk,keluar,opening,ss) {
  const fmt=n=>'Rp '+Number(n||0).toLocaleString('id-ID');
  const body=rows.map((r,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc_(r.date)+'</td><td>'+esc_(r.desc).replace(/\n/g,'<br>')+'</td><td class="num">'+(r.inc?fmt(r.inc):'-')+'</td><td class="num">'+(r.out?fmt(r.out):'-')+'</td></tr>').join('');
  let sign={sekretaris:'(........................)',ketua:'(Iwan Dermawan)',bendahara:'(Sufyan)'};
  try { const t=ss.getSheetByName('From TTD'); if(t){sign.sekretaris=t.getRange('B8').getDisplayValue()||sign.sekretaris;sign.ketua=t.getRange('C8').getDisplayValue()||sign.ketua;sign.bendahara=t.getRange('E8').getDisplayValue()||sign.bendahara;} } catch(e){}
  const saldo=opening+masuk-keluar;
  return '<html><head><meta charset="utf-8"><style>@page{size:A4 landscape;margin:14mm}body{font:11px Arial,sans-serif;color:#202938}h2{text-align:center;margin:0 0 5px;font-size:17px}h3{text-align:center;margin:0 0 18px;font-size:12px;font-weight:normal}table{width:100%;border-collapse:collapse}th,td{border:1px solid #64748b;padding:7px}th{background:#e8eef7;text-align:center}.num{text-align:right;white-space:nowrap}.summary{width:43%;margin:16px 0 0 auto}.summary td:first-child{font-weight:bold}.sign{width:100%;margin-top:35px;border:0}.sign td{border:0;text-align:center;width:33%;height:62px}.sign .name{padding-top:36px;font-weight:bold;text-decoration:underline}.note{text-align:center;margin-top:12px;color:#475569;font-size:9px}</style></head><body><h2>PENGURUS RT 005 / RW 021</h2><h3>BAKTI JAYA, SUKMAJAYA, KOTA DEPOK<br>'+esc_(title)+'</h3><p><b>Jenis Kas:</b> '+esc_(category)+'</p><table><thead><tr><th>No.</th><th>Tanggal</th><th>Uraian Transaksi</th><th>Pemasukan</th><th>Pengeluaran</th></tr></thead><tbody>'+(body||'<tr><td colspan="5" style="text-align:center">Tidak ada transaksi pada periode ini.</td></tr>')+'</tbody></table><table class="summary"><tr><td>Saldo Awal</td><td class="num">'+fmt(opening)+'</td></tr><tr><td>Total Pemasukan</td><td class="num">'+fmt(masuk)+'</td></tr><tr><td>Total Pengeluaran</td><td class="num">'+fmt(keluar)+'</td></tr><tr><td>Saldo Akhir Periode</td><td class="num">'+fmt(saldo)+'</td></tr></table><table class="sign"><tr><td>Sekretaris,</td><td>Ketua,</td><td>Bendahara,</td></tr><tr><td class="name">'+esc_(sign.sekretaris)+'</td><td class="name">'+esc_(sign.ketua)+'</td><td class="name">'+esc_(sign.bendahara)+'</td></tr></table><div class="note">Dokumen dibuat otomatis oleh Sistem Informasi Pengurus RT 005 / RW 021.</div></body></html>';
}
function monthName_(m){return ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'][m-1];}
function buildReportHtml_(title,rows) {
  let masuk=0,keluar=0;
  const body=rows.map(r=>{
    const n=Number(r[4])||0,jenis=String(r[3]); if(jenis==='Pemasukan')masuk+=n;else keluar+=n;
    return '<tr><td>'+esc_(r[1])+'</td><td>'+esc_(r[2])+'</td><td>'+esc_(jenis)+'</td><td class="num">'+rupiah_(n)+'</td></tr>';
  }).join('');
  return '<html><head><meta charset="utf-8"><style>body{font:12px Arial;padding:28px;color:#222}h2{text-align:center;margin:0}p{text-align:center;margin:6px 0 22px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:7px}th{background:#e8eef7}.num{text-align:right}.tot{margin-top:18px;width:48%;margin-left:auto}.tot td{font-weight:bold}</style></head><body><h2>'+esc_(title)+'</h2><p>RT.005 / 021</p><table><thead><tr><th>Tanggal</th><th>Uraian Transaksi</th><th>Jenis</th><th>Nominal</th></tr></thead><tbody>'+(body||'<tr><td colspan="4">Tidak ada transaksi pada periode ini.</td></tr>')+'</tbody></table><table class="tot"><tr><td>Total Pemasukan</td><td class="num">'+rupiah_(masuk)+'</td></tr><tr><td>Total Pengeluaran</td><td class="num">'+rupiah_(keluar)+'</td></tr><tr><td>Saldo Periode</td><td class="num">'+rupiah_(masuk-keluar)+'</td></tr></table></body></html>';
}
function esc_(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function rupiah_(n){return 'Rp '+Number(n||0).toLocaleString('id-ID');}

function getActivityLog(token) {
  const u=session_(token);
  // Hanya admin yang boleh melihat catatan akses.
  if(u.username!=='admin') throw new Error('Hanya administrator yang dapat melihat log aktivitas.');
  return readSheet_(SHEET_NAMES.LOG);
}
