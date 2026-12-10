// Runs inside https://vahan.parivahan.gov.in/vahan4dashboard/vahan/view/reportview.xhtml
// Set window.PULL_YEARS = [2026] (calendar years) before running. Starts a background job;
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
window.setSel=async(id,v)=>{const s=document.getElementById(id);if(s.value===String(v))return;s.value=v;$(s).trigger('change');await waitIdle(1200);};
// Filter panel ids found Dec 2026: main Refresh = j_idt67, filter Refresh = j_idt72, state = j_idt35_input. Re-check if Vahan changes the page.
window.pull=async(state,rto,year)=>{
 await setSel('j_idt35_input',state);
 if(String(rto)!=='-1'&&![...document.getElementById('selectedRto_input').options].some(o=>o.value===String(rto))) throw 'rto missing '+rto;
 await setSel('selectedRto_input',rto);
 await setSel('yaxisVar_input','Maker'); await setSel('xaxisVar_input','Month Wise');
 await setSel('selectedYearType_input','C'); await setSel('selectedYear_input',String(year));
 document.getElementById('j_idt67').click(); await waitIdle(2500);
 document.querySelectorAll('input[type=checkbox]').forEach(c=>c.checked=false);
 ['2WIC','2WN','2WT'].forEach(v=>{const c=document.querySelector('input[name=VhCatg][value="'+v+'"]');if(c)c.checked=true;});
 ['4','23'].forEach(v=>document.querySelector('input[name=fuel][value="'+v+'"]').checked=true);
 document.getElementById('j_idt72').click(); await waitIdle(2500);
 const title=document.getElementById('combTablePnl').innerText.trim().split('\n')[0];
 const f=document.getElementById('masterLayout_formlogin');const fd=new URLSearchParams(new FormData(f));fd.set('groupingTable:xls','groupingTable:xls');
 const r=await fetch(f.action,{method:'POST',body:fd,credentials:'include'});const u=new Uint8Array(await r.arrayBuffer());
 if(u[0]!==0x50) throw 'no xlsx for '+state+'/'+rto+'/'+year;
 const rows=await xlsxRows(u);
 const hdr=rows.find(r=>r&&r.includes('JAN'))||[];
 const data=rows.filter(r=>r&&r[0]&&/^\d+$/.test(r[0])).map(r=>[r[1].trim(),...r.slice(2,14).map(x=>+String(x||0).replace(/,/g,''))]);
 return {title,hdr:hdr.slice(2,14).join(','),rows:data};
};
window.REGIONS=[['ALL','-1','-1'],['WB','WB','-1'],['OR','OR','-1'],['BR','BR','-1'],['JH','JH','-1'],['K_PVD','WB','1'],['K_KASBA','WB','5'],['K_SALTLAKE','WB','7'],['K_BEHALA','WB','9'],['K_ALIPORE','WB','19'],['DURGAPUR','WB','39'],['ASANSOL','WB','37']];
window.res={};window.prog={done:0,total:0,err:[],running:true};
(async()=>{const jobs=[];for(const [k,s,r] of REGIONS)for(const y of (window.PULL_YEARS||[new Date().getFullYear()]))jobs.push({k,s,r,y});prog.total=jobs.length;
 for(const j of jobs){let ok=false;for(let a=0;a<2&&!ok;a++){try{res[j.k+'|'+j.y]=await pull(j.s,j.r,j.y);ok=true;}catch(e){if(a===1)prog.err.push(j.k+'|'+j.y+': '+e);}}prog.done++;}
 prog.running=false;})();
'started';
