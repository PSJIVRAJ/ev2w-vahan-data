// Runs inside https://vahan.parivahan.gov.in/vahan4dashboard/vahan/view/reportview.xhtml
// Set window.PULL_YEARS = [2026] (calendar years) and window.PULL_SEGS = ['EV','ALL'] before running.
// EV = electric 2W (fuel Electric BOV / Pure EV); ALL = every 2W fuel. Starts a background job;
// poll window.prog until prog.running === false, then read window.res.
window.sleep=ms=>new Promise(r=>setTimeout(r,ms));
window.waitIdle=async(min=800)=>{await sleep(min);for(let i=0;i<120;i++){if(!$.active&&!(PrimeFaces.ajax.Queue.requests&&PrimeFaces.ajax.Queue.requests.length))return true;await sleep(500);}return false;};
window.unzip=async(u)=>{const dv=new DataView(u.buffer,u.byteOffset,u.byteLength);let eocd=-1;for(let i=u.length-22;i>=0;i--){if(dv.getUint32(i,true)===0x06054b50){eocd=i;break;}}
const n=dv.getUint16(eocd+10,true);let off=dv.getUint32(eocd+16,true);const files={};
for(let k=0;k<n;k++){const method=dv.getUint16(off+10,true);const csize=dv.getUint32(off+20,true);const fnl=dv.getUint16(off+28,true),exl=dv.getUint16(off+30,true),cml=dv.getUint16(off+32,true);const lho=dv.getUint32(off+42,true);const name=new TextDecoder().decode(u.slice(off+46,off+46+fnl));
const lfnl=dv.getUint16(lho+26,true),lexl=dv.getUint16(lho+28,true);const data=u.slice(lho+30+lfnl+lexl,lho+30+lfnl+lexl+csize);
let txt;if(method===0)txt=new TextDecoder().decode(data);else{const ds=new DecompressionStream('deflate-raw');const s=new Blob([data]).stream().pipeThrough(ds);txt=await new Response(s).text();}
files[name]=txt;off+=46+fnl+exl+cml;}return files;};
window.xlsxRows=async(u)=>{const f=await unzip(u);const P=new DOMParser();let ss=[];if(f['xl/sharedStrings.xml']){const d=P.parseFromString(f['xl/sharedStrings.xml'],'application/xml');ss=[...d.getElementsByTagName('si')].map(si=>si.textContent);}
const sheetName=Object.keys(f).find(k=>/^xl\/worksheets\/sheet\d*\.xml$/.test(k));const d=P.parseFromString(f[sheetName],'application/xml');
const colIdx=ref=>{const m=ref.match(/^[A-Z]+/)[0];let n=0;for(const ch of m)n=n*26+ch.charCodeAt(0)-64;return n-1;};
return [...d.getElementsByTagName('row')].map(r=>{const out=[];for(const c of r.getElementsByTagName('c')){const t=c.getAttribute('t');let v;const ve=c.getElementsByTagName('v')[0];if(t==='s')v=ss[+ve.textContent];else if(t==='inlineStr')v=c.textContent;else v=ve?ve.textContent:'';out[colIdx(c.getAttribute('r'))]=v;}return out;});};
// Vahan's JSF element ids (j_idtNN) differ between servers/sessions, so find each control by its contents.
window.findIds=()=>{
 const sels=[...document.querySelectorAll('select')];const has=(s,...v)=>v.every(x=>[...s.options].some(o=>o.value===x));
 const byId=id=>document.getElementById(id)?id:null;
 const pick=(pref,test)=>byId(pref)||((sels.find(test)||{}).id)||null;
 const btns=[...document.querySelectorAll('button')];const oc=b=>b.getAttribute('onclick')||'';
 const ids={
  state:(sels.find(s=>has(s,'WB','OR','-1'))||{}).id||null,
  rto:pick('selectedRto_input',s=>/Rto/i.test(s.id)),
  yaxis:pick('yaxisVar_input',s=>has(s,'Maker','Fuel','State')),
  xaxis:pick('xaxisVar_input',s=>has(s,'Month Wise','Calendar Year')),
  ytype:pick('selectedYearType_input',s=>has(s,'F','C')&&s.options.length<=4),
  year:pick('selectedYear_input',s=>has(s,'A','2023')),
  main:(btns.find(b=>/VhCatg/.test(oc(b))&&/combTablePnl/.test(oc(b)))||{}).id||null,
  filt:(btns.find(b=>/u:"combTablePnl"/.test(oc(b)))||{}).id||null,
 };
 const st=ids.state&&document.getElementById(ids.state);ids.form=st&&st.form?st.form.id:null;
 ids.missing=Object.entries(ids).filter(([k,v])=>!v).map(([k])=>k);
 return ids;};
window.setSel=async(id,v)=>{const s=document.getElementById(id);if(s.value===String(v))return;s.value=v;$(s).trigger('change');await waitIdle(1200);};
window.pull=async(state,rto,year,seg)=>{
 const I=findIds();if(I.missing.length)throw 'controls not found: '+I.missing.join(',');
 await setSel(I.state,state);
 const I2=findIds();
 if(String(rto)!=='-1'&&![...document.getElementById(I2.rto).options].some(o=>o.value===String(rto))) throw 'rto missing '+rto;
 await setSel(I2.rto,rto);
 await setSel(I2.yaxis,'Maker'); await setSel(I2.xaxis,'Month Wise');
 await setSel(I2.ytype,'C'); await setSel(findIds().year,String(year));
 document.getElementById(findIds().main).click(); await waitIdle(2500);
 document.querySelectorAll('input[type=checkbox]').forEach(c=>c.checked=false);
 ['2WIC','2WN','2WT'].forEach(v=>{const c=document.querySelector('input[name=VhCatg][value="'+v+'"]');if(c)c.checked=true;});
 if(seg!=='ALL')['4','23'].forEach(v=>{const c=document.querySelector('input[name=fuel][value="'+v+'"]');if(!c)throw 'fuel checkbox '+v+' missing';c.checked=true;});
 document.getElementById(findIds().filt).click(); await waitIdle(2500);
 const title=document.getElementById('combTablePnl').innerText.trim().split('\n')[0];
 const f=document.getElementById(findIds().form);const fd=new URLSearchParams(new FormData(f));fd.set('groupingTable:xls','groupingTable:xls');
 const r=await fetch(f.action,{method:'POST',body:fd,credentials:'include'});const u=new Uint8Array(await r.arrayBuffer());
 if(u[0]!==0x50) throw 'no xlsx for '+state+'/'+rto+'/'+year;
 const rows=await xlsxRows(u);
 const hdr=rows.find(r=>r&&r.includes('JAN'))||[];
 const data=rows.filter(r=>r&&r[0]&&/^\d+$/.test(r[0])).map(r=>[r[1].trim(),...r.slice(2,14).map(x=>+String(x||0).replace(/,/g,''))]);
 return {title,hdr:hdr.slice(2,14).join(','),rows:data};
};
window.REGIONS=[['ALL','-1','-1'],['WB','WB','-1'],['OR','OR','-1'],['BR','BR','-1'],['JH','JH','-1'],['K_PVD','WB','1'],['K_KASBA','WB','5'],['K_SALTLAKE','WB','7'],['K_BEHALA','WB','9'],['K_ALIPORE','WB','19'],['DURGAPUR','WB','39'],['ASANSOL','WB','37']];
window.res={};window.prog={done:0,total:0,err:[],running:true};
(async()=>{const jobs=[];for(const g of (window.PULL_SEGS||['EV']))for(const [k,s,r] of REGIONS)for(const y of (window.PULL_YEARS||[new Date().getFullYear()]))jobs.push({g,k,s,r,y});prog.total=jobs.length;
 for(const j of jobs){let ok=false;for(let a=0;a<2&&!ok;a++){try{res[j.g+':'+j.k+'|'+j.y]=await pull(j.s,j.r,j.y,j.g);ok=true;}catch(e){if(a===1)prog.err.push(j.g+':'+j.k+'|'+j.y+': '+e);}}prog.done++;}
 prog.running=false;})();
'started';
