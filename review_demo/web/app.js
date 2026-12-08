"use strict";
const $ = id => document.getElementById(id);
const routes = {review:"Cần review", gt_check:"Đối chiếu GT", spot:"Lấy mẫu không GT", auto:"Tự chấp nhận"};
const flags = {low_confidence:"Confidence thấp",abnormal_size:"Box nhỏ bất thường",spatial_overlap:"Box chồng lấn",rare_class:"Lớp hiếm",false_negative_risk:"Nguy cơ sót vật thể",high_risk_density:"Mật độ dự đoán"};
const errorNames = {wrong_cls:"Sai lớp",loc_err:"Lệch vị trí",fp_err:"Box thừa",fn_err:"Sót vật thể"};
const num = (n,k=0) => n.toLocaleString("vi-VN",{minimumFractionDigits:k,maximumFractionDigits:k});
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
let config, batch, rows=[], current, labels=[], layer="edit", picked=-1, drawing=false, drag, dirty=false, stats=false;
let elapsed=0, started=0, busy=false, cvatSnapshot=null, cvatLoading=false;
let operations={added:0,updated:0,deleted:0};
function pause(){if(started){elapsed+=performance.now()-started;started=0}}
function resume(){if(current && !batch?.cvat && !stats && !document.hidden && !$("dialog").open && !started)started=performance.now()}
document.addEventListener("visibilitychange",()=>document.hidden?pause():resume());
function clean(){return !dirty || confirm("Bỏ các thay đổi chưa lưu trên ảnh này?")}
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
async function api(url,opt){const res=await fetch(url,opt);if(!res.ok){let msg=res.statusText;try{msg=(await res.json()).detail||msg}catch{}throw Error(msg)}return res.json()}
function notify(msg){$("notice").textContent=msg;$("notice").hidden=!msg}
function original(r){return r.preds.filter(p=>p.conf>=.25).map(p=>({cls:p.cls,box:[...p.box]}))}
async function init(id){
 config=await api("/api/batches");
 $("batches").replaceChildren(...config.batches.map(b=>new Option(b.name,b.id)));
 $("classPicker").replaceChildren(...config.classes.map((c,i)=>new Option(c,i)));
 const choice=config.batches.find(b=>b.id===id)||config.batches.findLast(b=>b.source==="sample")||config.batches.at(-1);
 if(choice)await openBatch(choice.id);
 else showPage();

}
async function openBatch(id){
 const data=await api("/api/batches/"+id+"/tasks");
 batch=config.batches.find(b=>b.id===id);rows=data;cvatSnapshot=null;$("batches").value=id;
 if(batch.practice)cvatSnapshot=await api("/api/batches/"+id+"/cvat");
 $("routeFilter").value="all";
 select(rows.find(r=>["review","gt_check","spot"].includes(r.route)&&original(r).length<=18)||rows[0]);showPage();
 renderStats();if(batch.cvat) refreshCvat()
}
function select(r){pause();current=r;picked=-1;drag=null;elapsed=0;dirty=false;drawing=false;layer="edit";
 operations={added:0,updated:0,deleted:0};
 $("reviewer").readOnly=Boolean(batch.practice);
 $("reviewer").value=batch.practice?(r.assigned_member||""):localStorage.getItem("m29-reviewer")||"";
 labels=structuredClone(r.labels??original(r));render();resume()}
function renderList(){
 const filter=$("routeFilter").value, visible=rows.filter(r=>filter==="all"||(filter==="done"?r.labels!==null:r.route===filter));
 $("queueCount").textContent=visible.length;
 const fragment=document.createDocumentFragment();
 visible.forEach(r=>{const b=node("button",null,"row"+(r.id===current.id?" sel":"")),img=new Image();img.loading="lazy";img.src="/api/images/"+r.id;img.alt="";const t=node("span");t.append(node("b",r.name),node("small",(r.labels!==null?"✓ Đã duyệt":routes[r.route])+" · "+num(r.risk,2)));b.append(img,t);b.onclick=()=>{if(!busy && r.id!==current.id && clean())select(r)};fragment.append(b)});
 if(!visible.length)fragment.append(node("p","Chưa có ảnh trong bộ lọc này.","hint"));
 $("list").replaceChildren(fragment)
}
function render(){
 const r=current;renderList();$("localTools").hidden=!canEdit();$("localSave").hidden=!canEdit();renderCvatImage();$("imageName").textContent=r.name;$("routeBadge").textContent=routes[r.route];$("routeBadge").className="pill "+r.route;
 $("score").textContent=num(r.risk,2);$("bar").style.width=Math.min(100,r.risk/(2*config.tau)*100)+"%";$("threshold").textContent="Ngưỡng review "+num(config.tau,4);
 const realFlags=r.flags.filter(f=>f!=="high_risk_density");$("flagCount").textContent=realFlags.length+"/5";
 $("flags").replaceChildren(...realFlags.map(f=>{let row=node("div",null,"flag");row.append(node("i",null,"dot"),node("span",flags[f]||f));return row}));
 if(!realFlags.length)$("flags").append(node("p","Không có cờ nào bật.","hint"));
 $("errors").replaceChildren();
 if(r.errors){for(const [key,title] of Object.entries(errorNames)){let row=node("div",null,"errLine");row.append(node("span",title),node("b",r.errors[key]));$("errors").append(row)}}
 else $("errors").append(node("p","Ảnh này chưa có GT để đối chiếu.","hint"));
 document.querySelector('[data-layer="gt"]').disabled=r.gt===null;
 renderCanvas()
}
const ns="http://www.w3.org/2000/svg";
function canEdit(){return !batch.cvat&&(!batch.practice||Boolean(current.assigned_member))}
function svg(tag,attrs){const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el}
function renderCanvas(){
 const r=current,c=$("canvas");c.setAttribute("viewBox","0 0 "+r.w+" "+r.h);c.style.aspectRatio=r.w+"/"+r.h;
 c.replaceChildren(svg("image",{href:"/api/images/"+r.id,width:r.w,height:r.h}));
 const boxes=layer==="edit"?labels:layer==="gt"?r.gt:r.preds.filter(p=>p.conf>=.25);
 boxes.forEach((b,i)=>{const [x,y,X,Y]=b.box,active=layer==="edit"&&i===picked;
 const color=active?"#ffda66":layer==="gt"?"#7ad9ff":"#a2f0a0";
 const rect=svg("rect",{x,y,width:X-x,height:Y-y,stroke:color,fill:active?"#ffe88924":"transparent","stroke-width":active?3:1.7,"vector-effect":"non-scaling-stroke","data-i":i});c.append(rect);
 if(active || (layer!=="edit"&&boxes.length<=18)){const txt=svg("text",{x:x+2,y:y>18?y-5:y+15,fill:color,stroke:"#12211e","stroke-width":3,"paint-order":"stroke","font-size":20,"font-weight":650,"pointer-events":"none"});txt.textContent=config.classes[b.cls]+(b.conf!=null?" "+num(b.conf,2):"");c.append(txt)}
 if(active) c.append(svg("rect",{x:X-8,y:Y-8,width:16,height:16,fill:color,stroke:"#173126","data-handle":"1","data-i":i}));
 });
 document.querySelectorAll("[data-layer]").forEach(b=>b.classList.toggle("active",b.dataset.layer===layer));
 const edit=layer==="edit"&&canEdit();$("addBox").disabled=!edit;$("removeBox").disabled=!edit||picked<0;
 $("classPicker").disabled=!edit||(!drawing&&picked<0);if(picked>=0&&edit)$("classPicker").value=labels[picked].cls;
 $("addBox").textContent=drawing?"Hủy vẽ":"＋ Vẽ box";$("save").disabled=!edit||busy;
 $("hint").textContent=batch.cvat && layer==="edit"? (r.labels===null?"Chưa nhận nhãn đã duyệt. Đang hiển thị prelabel.":"Nhãn đã duyệt từ CVAT.") : drawing?"Chọn lớp rồi kéo trên ảnh để vẽ box.":edit?(labels.length+" box · Chọn box để đổi lớp, kéo để di chuyển, kéo góc vàng để chỉnh kích thước." ):layer==="raw"?"Prelabel gốc · Hiển thị các box có confidence ≥ 0,25.":"GT gốc của ảnh · Dùng để đối chiếu.";
}
function point(e){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform($("canvas").getScreenCTM().inverse());return [Math.max(0,Math.min(current.w,p.x)),Math.max(0,Math.min(current.h,p.y))]}
$("canvas").onpointerdown=e=>{
 if(layer!=="edit"||busy||!canEdit())return;const [x,y]=point(e);const idx=e.target.dataset.i,before=structuredClone(labels);
 if(drawing){labels.push({cls:Number($("classPicker").value),box:[x,y,x,y]});picked=labels.length-1;drag={type:"draw",x,y,before}}
 else if(idx!==undefined){picked=Number(idx);drag={type:e.target.dataset.handle?"resize":"move",x,y,box:[...labels[picked].box],before}}
 else{picked=-1;renderCanvas();return}
 $("canvas").setPointerCapture(e.pointerId);renderCanvas()
};
$("canvas").onpointermove=e=>{
 if(!drag)return;const [x,y]=point(e);let box;
 if(drag.type==="draw")box=[Math.min(x,drag.x),Math.min(y,drag.y),Math.max(x,drag.x),Math.max(y,drag.y)];
 else{let [a,b,A,B]=drag.box;if(drag.type==="resize")box=[a,b,Math.max(a+0.01,x),Math.max(b+0.01,y)];
 else{let dx=Math.max(-a,Math.min(current.w-A,x-drag.x)),dy=Math.max(-b,Math.min(current.h-B,y-drag.y));box=[a+dx,b+dy,A+dx,B+dy]}}
 labels[picked].box=box;renderCanvas()
};
$("canvas").onpointerup=()=>{if(!drag)return;let [a,b,A,B]=labels[picked].box;
 if(drag.type==="draw"&&(A-a<2||B-b<2)){labels=drag.before;picked=-1}
 else if(JSON.stringify(labels)!==JSON.stringify(drag.before)){
   operations[drag.type==="draw"?"added":"updated"]++;dirty=true;
 }
 drawing=false;drag=null;renderCanvas()};
$("canvas").onpointercancel=()=>{if(drag){labels=drag.before;drag=null;picked=-1;drawing=false;renderCanvas()}};
$("addBox").onclick=()=>{drawing=!drawing;picked=-1;renderCanvas()};
$("removeBox").onclick=()=>{if(picked>=0){labels.splice(picked,1);operations.deleted++;dirty=true;picked=-1;renderCanvas()}};
$("classPicker").onchange=()=>{const cls=Number($("classPicker").value);if(picked>=0&&labels[picked].cls!==cls){labels[picked].cls=cls;operations.updated++;dirty=true;renderCanvas()}};
document.querySelectorAll("[data-layer]").forEach(b=>b.onclick=()=>{layer=b.dataset.layer;picked=-1;drawing=false;renderCanvas()});
$("reviewer").value=localStorage.getItem("m29-reviewer")||"";
$("save").onclick=async()=>{
 const reviewer=$("reviewer").value.trim();if(!reviewer){notify("Nhập tên người chấm trước khi lưu.");$("reviewer").focus();return}
 if(busy || drag)return;busy=true;pause();const r=current;renderCanvas();
 try{
 await api("/api/tasks/"+r.id,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({labels,reviewer,seconds:Math.round(elapsed/1000),revision:r.revision,operations})});
 if(batch.practice)cvatSnapshot=await api("/api/batches/"+batch.id+"/cvat");
 else localStorage.setItem("m29-reviewer",reviewer);
 rows=await api("/api/batches/"+batch.id+"/tasks");select(rows.find(row=>row.id===r.id));notify("Đã lưu kết quả cho "+r.name);renderStats()
 }catch(e){notify(e.message)}finally{busy=false;renderCanvas();resume()}
};
function renderStats(){
 if(!batch)return;
 const done=rows.filter(r=>r.labels!==null);
 const metrics=[
   ["Ảnh trong lô",rows.length],
   ["Rủi ro cao",rows.filter(r=>r.route==="review").length],
   ["Đối chiếu GT",rows.filter(r=>r.route==="gt_check").length],
   ["Lấy mẫu không GT",rows.filter(r=>r.route==="spot").length],
   ["Đã duyệt",done.length]
 ];
 $("candidates").hidden=!["production","sample"].includes(batch.source);
 $("candidates").textContent=batch.source==="sample"?"ZIP fine-tune mẫu":"Ứng viên fine-tune";
 const assigned=Boolean(batch.cvat||batch.practice);
 $("cvatPanel").hidden=!assigned;
 $("cvatHeading").textContent=batch.practice?"Tiến độ chia thử":"Tiến độ CVAT";
 $("cvatSync").hidden=!batch.cvat;
 $("localLog").hidden=assigned;
 $("people").hidden=assigned;
 $("metrics").replaceChildren(...metrics.map(([t,v])=>{const d=node("div",t,"metric");d.append(node("b",v));return d}));
 if(assigned){renderCvatDashboard();return}
 const events=rows.flatMap(r=>(r.history||[]).map(h=>({...h,name:r.name,route:r.route}))).sort((a,b)=>b.saved.localeCompare(a.saved));
 const people=new Map();
 for(const e of events){
   const summary=people.get(e.reviewer)||{seconds:0,reviews:0};
   summary.seconds+=e.seconds;summary.reviews++;people.set(e.reviewer,summary);
 }
 $("people").replaceChildren(...Array.from(people,([name,s])=>node("span",name+" · "+s.reviews+" lượt · "+num(s.seconds)+" giây","pill")));
 if(done.length){
   const last=r=>r.history.at(-1).counts;
   const observed=done.reduce((sum,r)=>sum+last(r).total,0);
   const spots=done.filter(r=>r.route==="spot");
   const spotErrors=spots.reduce((sum,r)=>sum+last(r).total,0);
   $("people").append(node("p","So với nhãn người chấm mới nhất: "+observed+" lỗi trên "+done.length+" ảnh đã duyệt. Spot-check: "+spotErrors+" lỗi trên "+spots.length+" ảnh.","hint"));
 }
 $("logRows").replaceChildren(...events.map(e=>{const tr=node("tr");[e.name,e.reviewer,routes[e.route],num(e.seconds)+" giây",e.changed?"Có chỉnh sửa":"Xác nhận prelabel"].forEach(v=>tr.append(node("td",v)));return tr}));
 if(!events.length){const tr=node("tr"),td=node("td","Chưa có lượt review đã lưu.");td.colSpan=5;tr.append(td);$("logRows").append(tr)}
 $("candidates").hidden=batch.source!=="production";
}
function showPage(){$("empty").hidden=Boolean(batch);$("studio").hidden=stats||!batch;$("stats").hidden=!stats||!batch;renderDispatch();}
function switchPage(on){if(busy)return;stats=on;showPage();$("title").textContent=on?"Thống kê review":"Kiểm duyệt ảnh";$("workspace").classList.toggle("active",!on);$("dashboard").classList.toggle("active",on);if(on){pause();renderStats()}else resume()}
$("dashboard").onclick=()=>switchPage(true);$("workspace").onclick=()=>switchPage(false);
$("routeFilter").onchange=renderList;$("batches").onchange=async()=>{if(busy||!clean()){$("batches").value=batch.id;return}try{await openBatch($("batches").value);notify("")}catch(e){notify(e.message)}};
for(const kind of ["csv","json","reviewed","candidates"])$(kind).onclick=async()=>{try{
 $(kind).disabled=true;if(kind==="candidates")notify("Đang đối chiếu ảnh đã duyệt với các tập giữ riêng…");
 const r=await fetch("/api/batches/"+batch.id+"/export/"+kind);if(!r.ok)throw Error((await r.json()).detail);
 const url=URL.createObjectURL(await r.blob()),a=node("a");a.href=url;a.download=r.headers.get("Content-Disposition")?.match(/filename=([^;]+)/)?.[1]||"review-export";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify("Đã xuất tệp.")
 }catch(e){notify(e.message)}finally{$(kind).disabled=false}};
$("openImport").onclick=()=>{if(busy||!clean())return;pause();$("dialog").showModal()};$("closeDialog").onclick=()=>{if(!$("submitImport").disabled)$("dialog").close()};
$("dialog").oncancel=e=>{if($("submitImport").disabled)e.preventDefault()};$("dialog").onclose=resume;
function data64(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(",")[1]);reader.onerror=()=>reject(Error("Không đọc được ảnh"));reader.readAsDataURL(file)})}
$("importForm").onsubmit=async e=>{e.preventDefault();const btn=$("submitImport");btn.disabled=true;
 try{const fs=[...$("files").files];if(fs.length>100||fs.reduce((s,f)=>s+f.size,0)>100e6)throw Error("Chọn tối đa 100 ảnh và 100 MB mỗi lô");
 const mf=$("manifest").files[0];const data=mf?JSON.parse(await mf.text()):[];
 if(!Array.isArray(data))throw Error("Manifest phải là danh sách các bản ghi theo ảnh");
 const map=new Map(data.map(r=>[r.name,r]));if(map.size!==data.length||data.some(r=>!fs.some(f=>f.name===r.name)))throw Error("Có tên ảnh trùng hoặc không khớp trong manifest");
 $("importStatus").textContent="Đang tạo prelabel và tính điểm rủi ro…";
 const items=[];for(const f of fs)items.push({...map.get(f.name),name:f.name,data:await data64(f)});
 const res=await api("/api/batches",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:$("batchName").value,source:$("source").value,rate:+$("rate").value,items})});
 await init(res.id);switchPage(false);$("dialog").close();$("importForm").reset();$("importStatus").textContent="";notify("Đã tạo lô. Dùng nút Giao job thật trên CVAT để chia hàng đợi.")
 }catch(err){$("importStatus").textContent=err.message}finally{btn.disabled=false}};
const stateNames={new:"Chưa bắt đầu", "in progress":"Đang làm", rejected:"Cần làm lại", completed:"Hoàn tất"};
function cvatLink(url, text){
 const a=node("a",text,"cvat-link");
 a.href=url;a.target="_blank";a.rel="noopener noreferrer";
 return a;
}
function renderCvatImage(){
 const target=$("cvatImage");
 target.hidden=!(batch?.cvat||batch?.practice);
 if(target.hidden||!current)return;
 const job=cvatSnapshot?.jobs.find(j=>j.task===current.id);
 target.replaceChildren(batch.practice
   ?node("span",job?"Job mẫu "+job.job_id+" · "+job.member : "Ảnh ngoài hàng đợi review.")
   :job?.url
   ?cvatLink(job.url,"Mở job CVAT · "+(job.assignee||job.member))
   :node("span",job?"Đang chờ giao job trên CVAT.":"Ảnh ở nhánh tự động."));
}
function renderCvatDashboard(){
 const snapshot=cvatSnapshot;
 if(!snapshot){
   $("cvatStatus").textContent="Đang tải tiến độ…";
   $("cvatMembers").replaceChildren();
   $("cvatRows").replaceChildren();
   return;
 }
 const errors=snapshot.groups.map(g=>g.events_error).filter(Boolean);
 $("cvatStatus").textContent=snapshot.practice
   ?"Lô mô phỏng. Chọn một ảnh trong bảng để thao tác bằng vai người được giao."
   :snapshot.error||(!snapshot.jobs.length?"Lô này không có ảnh cần giao.":[
   snapshot.synced ? "Lần đồng bộ: "+new Date(snapshot.synced).toLocaleTimeString("vi-VN") : "Đang chuẩn bị job.",
   errors.length ? errors[0] : "Thời gian và thao tác theo sự kiện CVAT, có thể cập nhật trễ."
 ].join(" "));
 const members=snapshot.practice?snapshot.groups.map(g=>g.member):config.cvat.users;
 const people=new Map(members.map(name=>[name,{assigned:0,done:0,ms:null,edits:0,logged:false}]));
 const person=name=>{
   if(!people.has(name))people.set(name,{assigned:0,done:0,ms:null,edits:0,logged:false});
   return people.get(name);
 };
 const entries=[];
 for(const job of snapshot.jobs){
   const assigned=person(job.assignee||job.member);
   assigned.assigned++;assigned.done+=job.returned?1:0;
   const actors=Object.entries(job.activity);
   for(const [name,a] of actors){
     const p=person(name);
     if(a.milliseconds!==null)p.ms=(p.ms||0)+a.milliseconds;
     p.edits+=a.added+a.updated+a.deleted;p.logged=true;
   }
   for(const [actor,a] of actors.length?actors:[["",null]]){
     const tr=node("tr"), image=node("td");
     if(snapshot.practice){
       const button=node("button",job.name,"cvat-link job-button");
       button.onclick=()=>{if(clean()){select(rows.find(r=>r.id===job.task));switchPage(false)}};
       image.append(button);
     }else image.append(job.url?cvatLink(job.url,job.name):node("span",job.name));
     tr.append(image);
     const values=[job.assignee||job.member,stateNames[job.state]||(job.job_id?"Chờ đồng bộ":"Chờ giao"),actor||"—",
       a?.milliseconds!=null?num(a.milliseconds/1000,1)+" giây":"—",
       a?[a.added,a.updated,a.deleted].join(" / "):"—"];
     values.forEach(v=>tr.append(node("td",v)));
     entries.push(tr);
   }
 }
 $("cvatRows").replaceChildren(...entries);
 $("cvatMembers").replaceChildren(...Array.from(people,([name,p])=>{
   const card=node("article",null,"member-card");
   const progress=node("progress");progress.max=Math.max(1,p.assigned);progress.value=p.done;
   progress.setAttribute("aria-label","Tiến độ "+name);
   card.append(node("b",name),node("span",p.done+"/"+p.assigned+" ảnh đã duyệt"),progress,
     node("small",(p.ms==null?"Chưa có thời gian":num(p.ms/1000,1)+" giây")+" · "+(p.logged?p.edits+" box thao tác":"Chưa có thao tác")));
   return card;
 }));
}
async function refreshCvat(force=false){
 if(!batch?.cvat||cvatLoading)return;
 const id=batch.id;
 cvatLoading=true;
 try{
   if(force){
     await api("/api/batches/"+id+"/cvat/sync",{method:"POST"});
   }
   const snapshot=await api("/api/batches/"+id+"/cvat");
   if(batch.id!==id)return;
   const updated=JSON.stringify(snapshot)!==JSON.stringify(cvatSnapshot);
   if(!updated)return;
   const refreshed=await api("/api/batches/"+id+"/tasks");
   if(batch.id!==id)return;
   cvatSnapshot=snapshot;rows=refreshed;
   current=rows.find(r=>r.id===current.id)||rows[0];
   labels=structuredClone(current.labels??original(current));
   render();renderStats();
 }catch(e){if(batch.id===id)$("cvatStatus").textContent=e.message}
 finally{cvatLoading=false}
}
$("cvatSync").onclick=()=>refreshCvat(true);
setInterval(()=>{if(!document.hidden)refreshCvat()},5000);
const post=(url,body={})=>api(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
function renderDispatch(){
 const pending=rows.filter(r=>r.route!=="auto").length;
 const unassigned=Boolean(batch&&!batch.cvat&&!batch.practice);
 $("practiceDispatch").hidden=batch?.source!=="sample";
 $("practiceDispatch").disabled=busy||!unassigned||!pending;
 $("liveDispatch").disabled=busy||!unassigned||!pending||!config.cvat.enabled;
 $("testConnection").hidden=!config.cvat.enabled;
 $("newSample").disabled=busy;
 const connection=config.cvat.enabled
   ? "CVAT: "+config.cvat.url+(config.cvat.org?" · "+config.cvat.org:"")
   : "CVAT thật chưa cấu hình. Có thể chia thử bằng lô mẫu.";
 $("dispatchInfo").textContent=(batch?pending+" / "+rows.length+" ảnh trong hàng đợi · ":"")
   +(batch?.practice?"Đã chia thử · ":batch?.cvat?"Đã gửi yêu cầu giao · ":"")+connection;
}
async function changeAssignment(action,id){
 if(busy||!clean())return;
 busy=true;renderDispatch();
 try{
   const created=await action();
   await init(id||created.id);
   notify(id?"Đã chia hàng đợi. Xem người được giao trong bảng tiến độ.":"Đã tạo lô mẫu mới.");
 }catch(e){notify(e.message)}
 finally{busy=false;renderDispatch();if(current)renderCanvas();}
 if(id&&(batch?.practice||batch?.cvat))switchPage(true);
}
$("newSample").onclick=()=>changeAssignment(()=>post("/api/demo/sample",{rate:+$("sampleRate").value}));
$("practiceDispatch").onclick=()=>{
 const id=batch.id;
 return changeAssignment(()=>post("/api/batches/"+id+"/dispatch",{mode:"practice"}),id);
};
$("liveDispatch").onclick=()=>{
 if(dirty){notify("Lưu hoặc bỏ thay đổi trước khi giao job.");return}
 const count=rows.filter(r=>r.route!=="auto").length;
 const destination=config.cvat.org?config.cvat.url+" · "+config.cvat.org:config.cvat.url;
 if(!confirm("Gửi "+count+" ảnh và prelabel đến "+destination+" để tạo và giao job?"))return;
 const id=batch.id;
 return changeAssignment(()=>post("/api/batches/"+id+"/dispatch",{mode:"cvat"}),id);
};
$("testConnection").onclick=async()=>{
 try{
   const result=await post("/api/cvat/check");
   notify("Đã tìm thấy "+result.users.join(", ")+" trên CVAT.");
 }catch(e){notify(e.message)}
};
init().catch(e=>notify(e.message));
