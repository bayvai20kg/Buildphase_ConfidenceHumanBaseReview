"use strict";
const $ = id => document.getElementById(id);
const routes = {review:"Cần review", gt_check:"Đối chiếu GT", spot:"Lấy mẫu không GT", auto:"Tự chấp nhận"};
const flags = {low_confidence:"Confidence thấp",abnormal_size:"Box nhỏ bất thường",spatial_overlap:"Box chồng lấn",rare_class:"Lớp hiếm",false_negative_risk:"Nguy cơ sót vật thể",high_risk_density:"Mật độ dự đoán"};
const errorNames = {wrong_cls:"Sai lớp",loc_err:"Lệch vị trí",fp_err:"Box thừa",fn_err:"Sót vật thể"};
const num = (n,k=0) => n.toLocaleString("vi-VN",{minimumFractionDigits:k,maximumFractionDigits:k});
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
let config, batch, rows=[], current, labels=[], layer="edit", picked=-1, drawing=false, drag, dirty=false, stats=false;
let elapsed=0, started=0, busy=false, cvatSnapshot=null, cvatLoading=false;
let gtCrossSnapshot=null, gtCrossLoading=false;
let timingSnapshot=null, timingLoading=false;
let cvatReviewers=null;
const selectedReviewers=new Set();
let operations={added:0,updated:0,deleted:0};
let undoStack=[], lastSaved=null;
/* One colour per class, cycled, chosen to stay readable on the dark stage and distinct from each other. */
const CLASS_COLORS=["#5ee6a0","#ff9f5a","#7cc7ff","#ff7eb6","#c9a2ff","#ffe066","#66e0e0","#ff7a6b","#b5e86b","#8fa8ff"];
const classColor=cls=>CLASS_COLORS[((cls%CLASS_COLORS.length)+CLASS_COLORS.length)%CLASS_COLORS.length];
const riskPct=risk=>Math.min(100,risk/(2*config.tau)*100);
function visibleRows(){
 const filter=$("routeFilter").value;
 const list=rows.filter(r=>filter==="all"||(filter==="done"?r.labels!==null:r.route===filter));
 return $("queueSort").value==="risk"?list.slice().sort((a,b)=>b.risk-a.risk):list;
}
function pushUndo(){undoStack.push({labels:structuredClone(labels),ops:{...operations}});if(undoStack.length>100)undoStack.shift()}
function undo(){
 if(!undoStack.length||drag)return;
 const last=undoStack.pop();labels=last.labels;operations=last.ops;dirty=undoStack.length>0;picked=-1;drawing=false;renderCanvas();
}
function pause(){if(started){elapsed+=performance.now()-started;started=0}}
function resume(){if(current && !batch?.cvat && !batch?.gt_cross && !batch?.timing && !stats && !document.hidden && !document.querySelector("dialog[open]") && !started)started=performance.now()}
document.addEventListener("visibilitychange",()=>document.hidden?pause():resume());
function clean(){return !dirty || confirm("Bỏ các thay đổi chưa lưu trên ảnh này?")}
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
async function api(url,opt){const res=await fetch(url,opt);if(!res.ok){let msg=res.statusText;try{msg=(await res.json()).detail||msg}catch{}throw Error(msg)}return res.json()}
function notify(msg,kind){const el=$("notice");el.textContent=msg;el.hidden=!msg;const tone=kind||(msg?.startsWith("Đã ")?"ok":msg?.startsWith("Đang ")?"info":"warn");el.className=msg?"notice-"+tone:""}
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
 batch=config.batches.find(b=>b.id===id);rows=data;cvatSnapshot=null;gtCrossSnapshot=null;timingSnapshot=null;lastSaved=null;$("batches").value=id;
 if(batch.practice)cvatSnapshot=await api("/api/batches/"+id+"/cvat");
 $("routeFilter").value="all";
 select(rows.find(r=>["review","gt_check","spot"].includes(r.route)&&original(r).length<=18)||rows[0]);showPage();
 renderStats();if(batch.cvat)refreshCvat();if(batch.gt_cross)refreshGtCross();if(batch.timing)refreshTiming()
}
function select(r){pause();current=r;picked=-1;drag=null;elapsed=0;dirty=false;drawing=false;layer="edit";
 operations={added:0,updated:0,deleted:0};undoStack=[];
 $("reviewer").readOnly=Boolean(batch.practice);
 $("reviewer").value=batch.practice?(r.assigned_member||""):localStorage.getItem("m29-reviewer")||"";
 labels=structuredClone(r.labels??original(r));render();resume()}
function renderList(){
 const visible=visibleRows();
 $("queueCount").textContent=visible.length;
 const reviewed=rows.filter(r=>r.labels!==null).length,over=rows.filter(r=>r.risk>=config.tau).length;
 $("queueProgressBar").style.width=(rows.length?reviewed/rows.length*100:0)+"%";
 $("queueProgressText").textContent=reviewed+" / "+rows.length+" đã duyệt · "+over+" vượt ngưỡng";
 const fragment=document.createDocumentFragment();
 visible.forEach(r=>{
  const isOver=r.risk>=config.tau;
  const b=node("button",null,"row route-"+r.route+(r.labels!==null?" is-done":"")+(isOver?" over":"")+(r.id===current.id?" sel":"")),img=new Image();
  img.loading="lazy";img.src="/api/images/"+r.id;img.alt="";
  const t=node("span"),meta=node("small"),strip=node("span",null,"risk-strip"),fill=node("i");
  meta.append(node("span",r.labels!==null?"✓ Đã duyệt":routes[r.route]),node("data",num(r.risk,2),"rv"));
  meta.lastChild.value=r.risk;
  fill.style.setProperty("--r",riskPct(r.risk)+"%");strip.append(fill);
  strip.title=(isOver?"Vượt":"Dưới")+" ngưỡng review "+num(config.tau,2);
  t.append(node("b",r.name),meta,strip);b.append(img,t);
  b.onclick=()=>{if(!busy && r.id!==current.id && clean())select(r)};fragment.append(b)});
 if(!visible.length)fragment.append(node("p","Chưa có ảnh trong bộ lọc này.","hint"));
 $("list").replaceChildren(fragment)
}
function render(){
 const r=current;renderList();$("localTools").hidden=!canEdit();$("localSave").hidden=!canEdit();renderCvatImage();$("imageName").textContent=r.name;$("routeBadge").textContent=routes[r.route];$("routeBadge").className="pill "+r.route;
 const over=r.risk>=config.tau;
 $("score").textContent=num(r.risk,2);$("score").classList.toggle("over-threshold",over);
 $("bar").style.width=riskPct(r.risk)+"%";$("bar").classList.toggle("over-threshold",over);
 $("threshold").textContent="Ngưỡng review "+num(config.tau,2)+" · "+(over?"vượt ":"còn cách ")+num(Math.abs(r.risk-config.tau),2);
 const realFlags=r.flags.filter(f=>f!=="high_risk_density");$("flagCount").textContent=realFlags.length+"/5";
 $("flags").replaceChildren(...realFlags.map(f=>{let row=node("div",null,"flag");row.append(node("i",null,"dot"),node("span",flags[f]||f));return row}));
 if(!realFlags.length)$("flags").append(node("p","Không có cờ nào bật.","hint"));
 $("errors").replaceChildren();
 if(r.errors){for(const [key,title] of Object.entries(errorNames)){let row=node("div",null,"errLine"+(r.errors[key]>0?" has-err":""));row.append(node("span",title),node("b",r.errors[key]));$("errors").append(row)}}
 else $("errors").append(node("p","Ảnh này chưa có GT để đối chiếu.","hint"));
 document.querySelector('[data-layer="gt"]').disabled=r.gt===null;document.querySelector('[data-layer="compare"]').disabled=r.gt===null;
 renderCanvas()
}
const ns="http://www.w3.org/2000/svg";
function canEdit(){return !batch.cvat&&!batch.gt_cross&&!batch.timing&&(!batch.practice||Boolean(current.assigned_member))}
function svg(tag,attrs){const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el}
function renderCanvas(){
 const r=current,c=$("canvas");c.setAttribute("viewBox","0 0 "+r.w+" "+r.h);c.style.aspectRatio=r.w+"/"+r.h;
 c.replaceChildren(svg("image",{href:"/api/images/"+r.id,width:r.w,height:r.h}));
 const boxes=layer==="edit"||layer==="compare"?labels:layer==="gt"?r.gt:r.preds.filter(p=>p.conf>=.25);
 if(layer==="compare")(r.gt||[]).forEach(g=>{const [x,y,X,Y]=g.box,el=svg("rect",{x,y,width:X-x,height:Y-y,stroke:"#ffffff",fill:"none","stroke-width":1.6,"stroke-dasharray":"3 3","stroke-opacity":.9,"vector-effect":"non-scaling-stroke","pointer-events":"none"});el.append(svg("title",{}));el.lastChild.textContent="GT · "+config.classes[g.cls];c.append(el)});
 const fs=Math.round(Math.max(10,Math.min(28,Math.min(r.w,r.h)/30))),showLabels=boxes.length<=30;
 const dash=layer==="raw"?"6 4":layer==="gt"?"2 3":null;
 const counts=new Map(),placed=[];
 boxes.forEach((b,i)=>{const [x,y,X,Y]=b.box,active=layer==="edit"&&i===picked,color=classColor(b.cls);
 counts.set(b.cls,(counts.get(b.cls)||0)+1);
 if(active)c.append(svg("rect",{x,y,width:X-x,height:Y-y,stroke:"#0a1411",fill:"none","stroke-width":6,"vector-effect":"non-scaling-stroke","pointer-events":"none"}));
 const attrs={x,y,width:X-x,height:Y-y,stroke:color,fill:active?color+"33":"transparent","stroke-width":active?3:1.8,"vector-effect":"non-scaling-stroke","data-i":i};
 if(dash)attrs["stroke-dasharray"]=dash;
 c.append(svg("rect",attrs));
 const lw=(config.classes[b.cls].length+(b.conf!=null?5:0))*fs*0.56,ly=y>fs+2?y-4:Y+fs,lbox=[x,ly-fs,x+lw,ly+2];
 const fits=active||((X-x)>=fs*1.2&&(Y-y)>=fs*0.8&&!placed.some(p=>lbox[0]<p[2]&&lbox[2]>p[0]&&lbox[1]<p[3]&&lbox[3]>p[1]));
 c.lastChild.append(svg("title",{}));c.lastChild.lastChild.textContent=config.classes[b.cls]+(b.conf!=null?" · "+num(b.conf,2):"");
 if(fits&&(active||showLabels)){placed.push(lbox);const txt=svg("text",{x:x+1,y:ly,fill:color,stroke:"#0a1411","stroke-width":3,"paint-order":"stroke","font-size":active?fs+2:fs,"font-weight":650,"pointer-events":"none"});txt.textContent=config.classes[b.cls]+(b.conf!=null?" "+num(b.conf,2):"");c.append(txt)}
 if(active) c.append(svg("rect",{x:X-7,y:Y-7,width:14,height:14,rx:2,fill:"#ffffff",stroke:color,"stroke-width":2,"vector-effect":"non-scaling-stroke","data-handle":"1","data-i":i}));
 });
 const activeCls=layer==="edit"&&picked>=0?labels[picked]?.cls:null;
 $("classLegend").replaceChildren(...[...counts].sort((a,b)=>a[0]-b[0]).map(([cls,n])=>{const item=node("span");item.style.setProperty("--c",classColor(cls));if(cls===activeCls)item.dataset.active="";item.append(node("i"),document.createTextNode(config.classes[cls]+" "+n));return item}));
 if(!counts.size)$("classLegend").append(node("span","Không có box ở lớp này"));
 if(layer==="compare"&&r.gt){const g=node("span",null,"legend-gt");g.style.setProperty("--c","#ffffff");g.append(node("i"),document.createTextNode("GT gốc "+r.gt.length));$("classLegend").prepend(g)}
 document.querySelectorAll("[data-layer]").forEach(b=>b.classList.toggle("active",b.dataset.layer===layer));
 const edit=layer==="edit"&&canEdit();$("addBox").disabled=!edit;$("removeBox").disabled=!edit||picked<0;
 $("classPicker").disabled=!edit||(!drawing&&picked<0);if(picked>=0&&edit)$("classPicker").value=labels[picked].cls;
 $("classPicker").style.setProperty("--cls",$("classPicker").disabled?"transparent":classColor(Number($("classPicker").value)));
 const state=$("saveState");state.classList.toggle("is-dirty",dirty);
 state.textContent=dirty?"Có thay đổi chưa lưu":lastSaved?"Đã lưu "+lastSaved.name+" lúc "+lastSaved.time:"";
 $("addBox").textContent=drawing?"Hủy vẽ":"＋ Vẽ box";$("addBox").classList.toggle("is-drawing",drawing);$("save").disabled=!edit||busy;
 $("hint").textContent=batch.cvat && layer==="edit"? (r.labels===null?"Chưa nhận nhãn đã duyệt. Đang hiển thị prelabel.":"Nhãn đã duyệt từ CVAT.") : drawing?"Chọn lớp rồi kéo trên ảnh để vẽ box.":edit?(labels.length+" box · Chọn box để đổi lớp, kéo để di chuyển, kéo ô vuông ở góc để chỉnh kích thước." ):layer==="raw"?"Prelabel gốc · Hiển thị các box có confidence ≥ 0,25.":layer==="compare"?"So sánh · Nét liền là bản review, nét đứt trắng là GT gốc.":"GT gốc của ảnh · Dùng để đối chiếu.";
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
   undoStack.push({labels:drag.before,ops:{...operations}});
   operations[drag.type==="draw"?"added":"updated"]++;dirty=true;
 }
 drawing=false;drag=null;renderCanvas()};
$("canvas").onpointercancel=()=>{if(drag){labels=drag.before;drag=null;picked=-1;drawing=false;renderCanvas()}};
$("addBox").onclick=()=>{drawing=!drawing;picked=-1;renderCanvas()};
$("removeBox").onclick=()=>{if(picked>=0){pushUndo();labels.splice(picked,1);operations.deleted++;dirty=true;picked=-1;renderCanvas()}};
$("classPicker").onchange=()=>{const cls=Number($("classPicker").value);if(picked>=0&&labels[picked].cls!==cls){pushUndo();labels[picked].cls=cls;operations.updated++;dirty=true;renderCanvas()}else renderCanvas()};
document.querySelectorAll("[data-layer]").forEach(b=>b.onclick=()=>{layer=b.dataset.layer;picked=-1;drawing=false;renderCanvas()});
$("reviewer").value=localStorage.getItem("m29-reviewer")||"";
$("save").onclick=async()=>{
 const reviewer=$("reviewer").value.trim();if(!reviewer){notify("Nhập tên người chấm trước khi lưu.");$("reviewer").focus();return}
 if(busy || drag)return;busy=true;pause();const r=current;renderCanvas();
 try{
 await api("/api/tasks/"+r.id,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({labels,reviewer,seconds:Math.round(elapsed/1000),revision:r.revision,operations})});
 if(batch.practice)cvatSnapshot=await api("/api/batches/"+batch.id+"/cvat");
 else localStorage.setItem("m29-reviewer",reviewer);
 rows=await api("/api/batches/"+batch.id+"/tasks");
 lastSaved={name:r.name,time:new Date().toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit"})};
 notify("");
 const order=visibleRows(),at=order.findIndex(row=>row.id===r.id),filter=$("routeFilter").value;
 const todo=row=>row.labels===null&&(filter==="auto"||row.route!=="auto")&&(!batch.practice||Boolean(row.assigned_member));
 const next=$("autoNext").checked?[...order.slice(at+1),...order.slice(0,Math.max(at,0))].find(todo):null;
 select(next||rows.find(row=>row.id===r.id));
 if($("autoNext").checked&&!next)notify("Đã duyệt hết ảnh cần review trong bộ lọc này. Xem kết quả ở tab Thống kê.","ok");
 document.querySelector(".row.sel")?.scrollIntoView({block:"nearest"});renderStats()
 }catch(e){notify(e.message)}finally{busy=false;renderCanvas();resume()}
};
function renderStats(){
 if(!batch)return;
 const done=rows.filter(r=>r.labels!==null);
 const metrics=[
   ["Ảnh trong lô",rows.length],
   ["Cần review",rows.filter(r=>r.route==="review").length],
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
 const separateReport=Boolean(batch.gt_cross||batch.timing);
 $("localLog").hidden=assigned||separateReport;
 $("people").hidden=assigned||separateReport;
 $("gtCrossPanel").hidden=!batch.gt_cross;
 $("timingPanel").hidden=!batch.timing;
 $("metrics").hidden=separateReport;$("riskPanel").hidden=separateReport;
 for(const kind of ["csv","json","reviewed"])$(kind).hidden=separateReport;
 if(separateReport){
   $("candidates").hidden=true;
   if(batch.timing)renderTiming();else renderGtCross();
   return;
 }
 $("metrics").replaceChildren(...metrics.map(([t,v])=>{const d=node("div",t,"metric");d.append(node("b",v));return d}));
 renderRiskPanel();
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
 $("logRows").replaceChildren(...events.map(e=>{const tr=node("tr");
   tr.append(node("td",e.name),node("td",e.reviewer));
   const routeTd=node("td");routeTd.append(node("span",routes[e.route],"pill "+e.route));
   const resTd=node("td");resTd.append(node("span",e.changed?"Có chỉnh sửa":"Xác nhận prelabel","status-badge "+(e.changed?"st-warn":"st-ok")));
   tr.append(routeTd,node("td",num(e.seconds)+" giây"),resTd);
   return tr}));
 if(!events.length){const tr=node("tr"),td=node("td","Chưa có lượt review đã lưu.");td.colSpan=5;tr.append(td);$("logRows").append(tr)}
 $("candidates").hidden=batch.source!=="production";
}
/* Stats: risk histogram stacked by route, threshold tau marked. Stack order chosen so adjacent hues pass the CVD check. */
const CHART_ROUTES=["review","gt_check","auto","spot"];
const cssVar=name=>getComputedStyle(document.body).getPropertyValue(name).trim();
const routeColor=rt=>cssVar({review:"--route-review-accent",gt_check:"--route-gt-accent",spot:"--route-spot-accent",auto:"--route-auto-accent"}[rt]);
function niceStep(span,target){const raw=span/target,p=10**Math.floor(Math.log10(raw)),m=raw/p;return (m<=1?1:m<=2?2:m<=5?5:10)*p}
function renderRiskChart(){
 if(!batch||$("riskPanel").hidden)return;
 const el=$("riskChart"),W=Math.max(320,el.parentElement.clientWidth),H=232,m={l:34,r:14,t:22,b:30},pw=W-m.l-m.r,ph=H-m.t-m.b;
 el.setAttribute("viewBox","0 0 "+W+" "+H);el.setAttribute("width",W);el.setAttribute("height",H);
 const maxRisk=rows.reduce((a,r)=>Math.max(a,r.risk),0),xStep=niceStep(Math.max(2*config.tau,maxRisk*1.05),5),xmax=Math.ceil(Math.max(2*config.tau,maxRisk*1.05)/xStep)*xStep;
 const NB=24,bw=xmax/NB,bins=Array.from({length:NB},(_,i)=>({lo:i*bw,hi:(i+1)*bw,by:{},total:0}));
 rows.forEach(r=>{const b=bins[Math.min(NB-1,Math.floor(r.risk/bw))];b.by[r.route]=(b.by[r.route]||0)+1;b.total++});
 const yTop=Math.max(1,...bins.map(b=>b.total)),yStep=Math.max(1,niceStep(yTop,4)),ymax=Math.ceil(yTop/yStep)*yStep;
 const X=v=>m.l+v/xmax*pw,Y=v=>m.t+ph-v/ymax*ph,ink=cssVar("--text-muted"),grid=cssVar("--border-subtle"),surface=cssVar("--surface");
 const parts=[];
 parts.push(svg("rect",{x:X(config.tau),y:m.t,width:m.l+pw-X(config.tau),height:ph,fill:cssVar("--route-review-bg"),opacity:.55}));
 for(let v=0;v<=ymax;v+=yStep){parts.push(svg("line",{x1:m.l,x2:m.l+pw,y1:Y(v),y2:Y(v),stroke:grid,"stroke-width":1}));const t=svg("text",{x:m.l-8,y:Y(v)+4,"text-anchor":"end",fill:ink,"font-size":11});t.textContent=num(v);parts.push(t)}
 for(let v=0;v<=xmax+1e-9;v+=xStep){const t=svg("text",{x:X(v),y:H-10,"text-anchor":v===0?"start":v+xStep>xmax+1e-9?"end":"middle",fill:ink,"font-size":11});t.textContent=num(v,xStep<1?1:0);parts.push(t)}
 const slot=pw/NB,barW=Math.min(24,slot-2),labelCaps=bins.filter(b=>b.total).length<=8;
 bins.forEach((b,i)=>{
  if(!b.total)return;
  const x=m.l+i*slot+(slot-barW)/2;let acc=0;const segs=CHART_ROUTES.filter(rt=>b.by[rt]);
  segs.forEach((rt,j)=>{const n=b.by[rt],y0=Y(acc),y1=Y(acc+n),top=j===segs.length-1,h=Math.max(1,y0-y1-(j?2:0)),y=y0-(j?2:0)-h,rr=top?Math.min(4,h,barW/2):0;
   parts.push(svg("path",{d:"M"+x+","+(y+h)+"V"+(y+rr)+"Q"+x+","+y+" "+(x+rr)+","+y+"H"+(x+barW-rr)+"Q"+(x+barW)+","+y+" "+(x+barW)+","+(y+rr)+"V"+(y+h)+"Z",fill:routeColor(rt)}));acc+=n});
  if(labelCaps){const t=svg("text",{x:x+barW/2,y:Y(b.total)-6,"text-anchor":"middle",fill:cssVar("--text-primary"),"font-size":12,"font-weight":650});t.textContent=num(b.total);parts.push(t)}
  const hit=svg("rect",{x:m.l+i*slot,y:m.t,width:slot,height:ph,fill:"transparent",tabindex:0,class:"chart-hit","aria-label":"Điểm "+num(b.lo,2)+" đến "+num(b.hi,2)+": "+b.total+" ảnh"});
  const show=()=>{const tip=$("chartTip");tip.replaceChildren(node("b","Điểm "+num(b.lo,2)+" – "+num(b.hi,2)),node("span",b.total+" ảnh"));
   segs.forEach(rt=>{const row=node("span",null,"tip-row");row.style.setProperty("--c",routeColor(rt));row.append(node("i"),document.createTextNode(routes[rt]+": "+b.by[rt]));tip.append(row)});
   tip.hidden=false;const left=Math.min(W-170,Math.max(0,x+barW+8));tip.style.left=left+"px";tip.style.top=Math.max(0,Y(b.total)-10)+"px"};
  const hide=()=>{$("chartTip").hidden=true};
  hit.addEventListener("mouseenter",show);hit.addEventListener("focus",show);hit.addEventListener("mouseleave",hide);hit.addEventListener("blur",hide);parts.push(hit)});
 parts.push(svg("line",{x1:m.l,x2:m.l+pw,y1:Y(0),y2:Y(0),stroke:cssVar("--border-default"),"stroke-width":1}));
 const tx=X(config.tau);parts.push(svg("line",{x1:tx,x2:tx,y1:m.t-6,y2:m.t+ph,stroke:cssVar("--text-primary"),"stroke-width":1.5}));
 const tl=svg("text",{x:tx+6,y:m.t+6,fill:cssVar("--text-primary"),"font-size":12,"font-weight":650});tl.textContent="Ngưỡng τ "+num(config.tau,2);parts.push(tl);
 el.replaceChildren(...parts);
}
function renderRiskPanel(){
 const over=rows.filter(r=>r.risk>=config.tau).length,sorted=rows.map(r=>r.risk).sort((a,b)=>a-b),median=sorted.length?sorted[Math.floor((sorted.length-1)/2)]:0;
 $("riskSummary").textContent=rows.length+" ảnh · "+over+" ảnh vượt ngưỡng · trung vị "+num(median,2)+". Vùng tô màu là phần cần người review.";
 $("riskLegend").replaceChildren(...CHART_ROUTES.map(rt=>{const s=node("span");s.style.setProperty("--c",routeColor(rt));s.append(node("i"),document.createTextNode(routes[rt]));return s}));
 $("routeRows").replaceChildren(...CHART_ROUTES.map(rt=>{
  const list=rows.filter(r=>r.route===rt),done=list.filter(r=>r.labels!==null).length,tr=node("tr"),name=node("td"),prog=node("td"),bar=node("span",null,"route-bar"),fill=node("i");
  name.append(node("span",routes[rt],"pill "+rt));fill.style.width=(list.length?done/list.length*100:0)+"%";bar.append(fill);
  prog.append(node("span",done+" / "+list.length),bar);tr.append(name,node("td",num(list.length)),prog);return tr}));
 renderRiskChart();
}
if(window.ResizeObserver)new ResizeObserver(()=>{if(stats)renderRiskChart()}).observe($("riskChart").parentElement);
function showPage(){document.body.dataset.view=stats||!batch?"stats":"review";$("dispatchPanel").open=stats||!batch;$("empty").hidden=Boolean(batch);$("studio").hidden=stats||!batch;$("stats").hidden=!stats||!batch;renderDispatch();}
function switchPage(on){if(busy)return;stats=on;showPage();$("title").textContent=on?"Thống kê review":"Kiểm duyệt ảnh";$("workspace").classList.toggle("active",!on);$("dashboard").classList.toggle("active",on);if(on){pause();renderStats();requestAnimationFrame(renderRiskChart)}else resume()}
$("dashboard").onclick=()=>switchPage(true);$("workspace").onclick=()=>switchPage(false);
$("routeFilter").onchange=renderList;
try{$("queueSort").value=localStorage.getItem("m29-queue-sort")||"batch";$("autoNext").checked=localStorage.getItem("m29-auto-next")!=="0"}catch{}
$("queueSort").onchange=()=>{try{localStorage.setItem("m29-queue-sort",$("queueSort").value)}catch{}renderList();document.querySelector(".row.sel")?.scrollIntoView({block:"nearest"})};
$("autoNext").onchange=()=>{try{localStorage.setItem("m29-auto-next",$("autoNext").checked?"1":"0")}catch{}};$("batches").onchange=async()=>{if(busy||!clean()){$("batches").value=batch.id;return}try{await openBatch($("batches").value);notify("")}catch(e){notify(e.message)}};
for(const kind of ["csv","json","reviewed","candidates"])$(kind).onclick=async()=>{try{
 $(kind).disabled=true;if(kind==="candidates")notify("Đang đối chiếu ảnh đã duyệt với các tập giữ riêng…");
 const r=await fetch("/api/batches/"+batch.id+"/export/"+kind);if(!r.ok)throw Error((await r.json()).detail);
 const url=URL.createObjectURL(await r.blob()),a=node("a");a.href=url;a.download=r.headers.get("Content-Disposition")?.match(/filename=([^;]+)/)?.[1]||"review-export";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify("Đã xuất tệp.")
 }catch(e){notify(e.message)}finally{$(kind).disabled=false}};
$("openImport").onclick=()=>{if(busy||!clean())return;pause();$("dialog").showModal()};$("closeDialog").onclick=()=>{if(!$("submitImport").disabled)$("dialog").close()};
$("dialog").oncancel=e=>{if($("submitImport").disabled)e.preventDefault()};$("dialog").onclose=resume;
function data64(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(",")[1]);reader.onerror=()=>reject(Error("Không đọc được ảnh"));reader.readAsDataURL(file)})}
async function updateImportSummary(){
 const out=$("importSummary"),fs=[...$("files").files],mf=$("manifest").files[0];
 out.className="import-summary";
 if(!fs.length&&!mf){out.textContent="";return}
 const mb=fs.reduce((s,f)=>s+f.size,0)/1e6,maxImages=config?.max_batch_images??100;
 const parts=[fs.length+" ảnh · "+num(mb,1)+" MB"];let warn=fs.length>maxImages||mb>100;
 if(warn)parts.push("vượt giới hạn "+maxImages+" ảnh / 100 MB");
 if(mf){try{const data=JSON.parse(await mf.text());if(!Array.isArray(data))throw Error("không phải danh sách");
   const names=new Set(fs.map(f=>f.name)),hit=data.filter(r=>names.has(r.name)).length,miss=data.length-hit;
   parts.push("manifest khớp "+hit+" / "+fs.length+" ảnh"+(miss?" · "+miss+" bản ghi không có ảnh tương ứng":""));if(miss)warn=true}
  catch(err){parts.push("manifest không đọc được ("+err.message+")");warn=true}}
 else if(fs.length)parts.push("không có manifest, prelabel sẽ do checkpoint YOLO tạo");
 out.textContent=parts.join(" · ");out.classList.toggle("is-warn",warn);
}
$("files").onchange=updateImportSummary;$("manifest").onchange=updateImportSummary;
$("importForm").addEventListener("reset",()=>setTimeout(updateImportSummary));
for(const ev of ["dragenter","dragover"])$("files").addEventListener(ev,()=>$("files").closest("label").classList.add("is-over"));
for(const ev of ["dragleave","drop"])$("files").addEventListener(ev,()=>$("files").closest("label").classList.remove("is-over"));
$("importForm").onsubmit=async e=>{e.preventDefault();const btn=$("submitImport");btn.disabled=true;
 try{const fs=[...$("files").files];const maxImages=config.max_batch_images??100;
 if(fs.length>maxImages||fs.reduce((s,f)=>s+f.size,0)>100e6)throw Error("Chọn tối đa "+maxImages+" ảnh và 100 MB mỗi lô");
 const mf=$("manifest").files[0];const data=mf?JSON.parse(await mf.text()):[];
 if(!Array.isArray(data))throw Error("Manifest phải là danh sách các bản ghi theo ảnh");
 const map=new Map(data.map(r=>[r.name,r]));if(map.size!==data.length||data.some(r=>!fs.some(f=>f.name===r.name)))throw Error("Có tên ảnh trùng hoặc không khớp trong manifest");
 $("importStatus").classList.add("is-loading");$("importStatus").textContent="Đang tạo prelabel và tính điểm rủi ro…";
 const items=[];for(const f of fs)items.push({...map.get(f.name),name:f.name,data:await data64(f)});
 const res=await api("/api/batches",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:$("batchName").value,source:$("source").value,rate:+$("rate").value,items})});
 await init(res.id);switchPage(false);$("dialog").close();$("importForm").reset();$("importStatus").classList.remove("is-loading");$("importStatus").textContent="";notify("Đã tạo lô. Dùng nút Giao job trên CVAT để chia hàng đợi.")
 }catch(err){$("importStatus").classList.remove("is-loading");$("importStatus").textContent=err.message}finally{btn.disabled=false}};
const stateNames={new:"Chưa bắt đầu", "in progress":"Đang làm", rejected:"Cần làm lại", completed:"Hoàn tất"};
const stageNames={annotation:"Gán nhãn", validation:"Kiểm tra", acceptance:"Nghiệm thu"};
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
   :node("span",job?"Đang chờ giao trên CVAT.":"Ảnh ở nhánh tự động."));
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
 $("cvatWorkColumn").textContent=snapshot.task_mode?"Job / số ảnh":"Ảnh / Job";
 for(const head of $("cvatPanel").querySelectorAll("[data-analytics]"))head.hidden=snapshot.lite;
 $("cvatStatus").textContent=snapshot.practice
   ?"Lô mô phỏng. Chọn một ảnh trong bảng để thao tác bằng vai người được giao."
   :snapshot.error||(!snapshot.jobs.length?"Lô này không có ảnh cần giao.":[
   snapshot.synced ? "Lần đồng bộ: "+new Date(snapshot.synced).toLocaleTimeString("vi-VN") : "Đang chuẩn bị job.",
   snapshot.lite ? "Thời lượng và số thao tác cần CVAT Analytics."
     : errors[0]||(snapshot.task_mode?"Thời gian và thao tác được tổng hợp cho cả job.":"Thời gian và thao tác theo sự kiện CVAT, có thể cập nhật trễ.")
 ].join(" "));
 const people=new Map(snapshot.groups.map(g=>[g.member,{assigned:0,done:0,working:0,ms:null,edits:0,logged:false}]));
 const person=name=>{
   if(!people.has(name))people.set(name,{assigned:0,done:0,working:0,ms:null,edits:0,logged:false});
   return people.get(name);
 };
 const entries=[];
 const work=snapshot.task_mode?snapshot.groups.map(group=>{
   const images=snapshot.jobs.filter(job=>job.member===group.member);
   const first=images[0];
   return {...first,
     name:(first.job_id?"Job #"+first.job_id:"Chờ tạo job")+" · "+images.length+" ảnh",
     imageCount:images.length,
     returnedCount:images.filter(job=>job.returned).length,
     activity:images.find(job=>Object.keys(job.activity).length)?.activity||{}};
 }):snapshot.jobs;
 for(const job of work){
   const assignee=job.assignee||(job.updated?null:job.member);
   if(assignee){
     const assigned=person(assignee);
     assigned.assigned+=job.imageCount??1;
     assigned.done+=job.returnedCount??(job.returned?1:0);
     assigned.working+=job.state==="in progress"?1:0;
   }
   const actors=snapshot.lite?[]:Object.entries(job.activity);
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
     const state=stateNames[job.state]||(job.job_id?"Chờ đồng bộ":"Chờ giao");
     const stateCls=job.state==="completed"?"st-ok":job.state==="in progress"?"st-info":job.state==="rejected"?"st-err":"st-muted";
     const updated=job.updated?new Date(job.updated).toLocaleString("vi-VN"):"—";
     tr.append(node("td",assignee||"Chưa gán"));
     const progTd=node("td");progTd.append(node("span",[stageNames[job.stage],state].filter(Boolean).join(" · "),"status-badge "+stateCls));
     tr.append(progTd,node("td",updated));
     const extra=[];
     if(!snapshot.lite)extra.push(actor||"—",
       a?.milliseconds!=null?num(a.milliseconds/1000,1)+" giây":"—",
       a?[a.added,a.updated,a.deleted].join(" / "):"—");
     extra.forEach(v=>tr.append(node("td",v)));
     entries.push(tr);
   }
 }
 $("cvatRows").replaceChildren(...entries);
 $("cvatMembers").replaceChildren(...Array.from(people,([name,p])=>{
   const card=node("article",null,"member-card");
   const progress=node("progress");progress.max=Math.max(1,p.assigned);progress.value=p.done;
   progress.setAttribute("aria-label","Tiến độ "+name);
   card.append(node("b",name),node("span",p.done+"/"+p.assigned+" ảnh đã nhận nhãn"),progress);
   card.append(snapshot.lite?node("small",p.working+" job đang làm"):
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
const post=(url,body={})=>api(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
function renderGtCross(){
 $("gtCrossReport").href="/api/batches/"+batch.id+"/gt-cross/export";
 const snapshot=gtCrossSnapshot;
 $("gtAdjudicate").hidden=!snapshot||Boolean(snapshot.adjudicator)||!snapshot.counts.disagree;
 $("gtAdjudicate").disabled=busy||Boolean(snapshot?.counts.pending);
 if(!snapshot){
   $("gtCrossSummary").textContent="Đang tải kết quả A/B…";
   $("gtCrossReviewers").replaceChildren();
   $("gtCrossRows").replaceChildren();
   return;
 }
 const {agree,disagree,pending}=snapshot.counts;
 $("gtCrossSummary").textContent=agree+" ảnh đồng thuận · "+disagree+" ảnh cần phân xử · "+pending+
   " ảnh chờ đủ hai lượt. Ngưỡng IoU "+num(snapshot.iou,2)+".";
 const participants=[...snapshot.reviewers];
 if(snapshot.adjudicator)participants.push(snapshot.adjudicator);
 $("gtCrossReviewers").replaceChildren(...participants.map(r=>{
   const card=node("article",null,"member-card");
   const title=(r.side==="C"?"Phân xử":"Lượt "+r.side)+" · "+r.reviewer;
   card.append(r.job_url?cvatLink(r.job_url,title):node("b",title),
     node("span",r.returned+"/"+r.images+" ảnh đã nhận nhãn"),
     node("small",r.error||stateNames[r.state]||"Chờ giao"));
   return card;
 }));
 const states={pending:"Chờ đủ A và B",agree:"Đồng thuận",disagree:"Cần phân xử"};
 const adjudicationStates={pending:"Đã giao phân xử",completed:"Đã phân xử",review_changed:"A/B đã đổi sau khi giao"};
 const stateCls={pending:"st-muted",agree:"st-ok",disagree:"st-warn"};
 $("gtCrossRows").replaceChildren(...snapshot.images.map(image=>{
   const tr=node("tr");
   tr.append(node("td",image.name),node("td",image.boxes_a??"—"),node("td",image.boxes_b??"—"));
   const stTd=node("td");stTd.append(node("span",states[image.status],"status-badge "+(stateCls[image.status]||"st-muted")));
   tr.append(stTd,node("td",adjudicationStates[image.adjudication]||"—"));
   return tr;
 }));
}
async function refreshGtCross(force=false){
 if(!batch?.gt_cross||gtCrossLoading)return;
 const id=batch.id;
 const endpoint="/api/batches/"+id+"/gt-cross";
 gtCrossLoading=true;
 try{
   if(force)await post(endpoint+"/sync");
   const snapshot=await api(endpoint);
   if(batch.id!==id)return;
   gtCrossSnapshot=snapshot;
   renderGtCross();
 }catch(e){if(batch.id===id)$("gtCrossSummary").textContent=e.message}
 finally{gtCrossLoading=false}
}
$("gtCrossSync").onclick=()=>refreshGtCross(true);
const timingNames={manual:"Gán nhãn từ đầu",review:"Review prelabel"};
function renderTiming(){
 $("timingReport").href="/api/batches/"+batch.id+"/timing/export";
 if(!timingSnapshot){
   $("timingSummary").textContent="Đang tải các job đo thời gian…";
   $("timingTotals").replaceChildren();$("timingRows").replaceChildren();
   return;
 }
 const snapshot=timingSnapshot;
 const rate=snapshot.time_saved_pct;
 $("timingSummary").textContent=rate==null
   ?"Thời gian lấy từ CVAT Analytics. Chờ đủ "+snapshot.sessions.length+" job hoàn tất và có số liệu để so sánh."
   :rate>=0?"Review giảm "+num(rate,1)+"% thời gian so với gán nhãn từ đầu."
   :"Review tốn thêm "+num(-rate,1)+"% thời gian so với gán nhãn từ đầu.";
 $("timingTotals").replaceChildren(...Object.entries(snapshot.totals).map(([method,total])=>{
   const card=node("article",null,"member-card");
   card.append(node("b",timingNames[method]),node("span",total.completed+"/"+total.images+" ảnh hoàn tất"),
     node("small",total.seconds_per_image==null?"Chờ số liệu":num(total.seconds_per_image,2)+" giây / ảnh"));
   return card;
 }));
 $("timingRows").replaceChildren(...snapshot.sessions.map(s=>{
   const tr=node("tr"), work=node("td");
   work.append(s.job_url?cvatLink(s.job_url,timingNames[s.method]):node("span",timingNames[s.method]));
   if(s.error)work.append(node("p",s.error,"err"));
   tr.append(work);
   [s.reviewer,s.subset,s.completed+"/"+s.images,
    s.seconds==null?"—":num(s.seconds,1)+" giây",
    s.seconds_per_image==null?"—":num(s.seconds_per_image,2)]
     .forEach(value=>tr.append(node("td",value)));
   return tr;
 }));
}
async function refreshTiming(force=false){
 if(!batch?.timing||timingLoading)return;
 const id=batch.id, endpoint="/api/batches/"+id+"/timing";
 timingLoading=true;
 try{
   if(force)await post(endpoint+"/sync");
   const snapshot=await api(endpoint);
   if(batch.id!==id)return;
   timingSnapshot=snapshot;renderTiming();
 }catch(e){if(batch.id===id)$("timingSummary").textContent=e.message}
 finally{timingLoading=false}
}
$("timingSync").onclick=()=>refreshTiming(true);
$("gtAdjudicate").onclick=async()=>{
 const snapshot=gtCrossSnapshot;
 if(busy||!snapshot||snapshot.adjudicator||snapshot.counts.pending)return;
 busy=true;renderGtCross();
 try{
   const {reviewers}=await api("/api/cvat/gt-reviewers");
   const assigned=new Set(snapshot.reviewers.map(side=>side.reviewer));
   const eligible=reviewers.filter(name=>!assigned.has(name));
   if(!eligible.length)throw Error("Cần một Worker khác với người chấm A và B.");
   $("gtAdjudicator").replaceChildren(new Option("Chọn người phân xử",""),...eligible.map(name=>new Option(name,name)));
   $("gtAdjudicateCount").textContent="Giao "+snapshot.counts.disagree+" ảnh bất đồng vào một job riêng.";
   $("gtAdjudicateStatus").textContent="";
   $("gtAdjudicateDialog").showModal();
 }catch(e){notify(e.message)}
 finally{busy=false;renderGtCross()}
};
$("gtAdjudicateForm").onsubmit=async e=>{
 e.preventDefault();
 if(busy)return;
 const id=batch.id;
 busy=true;$("gtAdjudicateSubmit").disabled=true;
 try{
   await post("/api/batches/"+id+"/gt-cross/adjudicate",{reviewer:$("gtAdjudicator").value});
   $("gtAdjudicateDialog").close();
   notify("Đã xếp hàng tạo job phân xử.");
   await refreshGtCross();
 }catch(e){$("gtAdjudicateStatus").textContent=e.message}
 finally{busy=false;$("gtAdjudicateSubmit").disabled=false;renderGtCross()}
};
setInterval(()=>{if(!document.hidden){refreshCvat();refreshGtCross();refreshTiming()}},5000);
const gtCount=()=>rows.filter(r=>r.gt!==null).length;
function renderDispatch(){
 const pending=rows.filter(r=>r.route!=="auto").length;
 const unassigned=Boolean(batch&&!batch.cvat&&!batch.practice&&!batch.gt_cross&&!batch.timing);
 $("practiceDispatch").hidden=batch?.source!=="sample";
 $("practiceDispatch").disabled=busy||!unassigned||!pending;
 $("liveDispatch").disabled=busy||!unassigned||!pending||!config.cvat.enabled
   ||(config.cvat.lite&&!selectedReviewers.size);
 $("gtCrossDispatch").hidden=!batch||!config.cvat.gt_cross_available;
 $("gtCrossDispatch").disabled=busy||!unassigned||!gtCount()||rows.some(r=>r.labels!==null);
 $("timingDispatch").hidden=!batch||!config.cvat.timing_available;
 $("timingDispatch").disabled=busy||!unassigned||rows.length<2||rows.some(r=>r.labels!==null);
 $("testConnection").hidden=!config.cvat.enabled;
 $("testConnection").textContent=config.cvat.lite?"Tải thành viên CVAT":"Kiểm tra kết nối";
 $("cvatReviewerPicker").hidden=!config.cvat.lite||!unassigned||!cvatReviewers?.length;
 $("openCvat").href=config.cvat.url||"https://app.cvat.ai/";
 $("openCvat").textContent=config.cvat.lite?"Mở CVAT Local":"Mở CVAT";
 $("newSample").disabled=busy;
 const connection=config.cvat.enabled
   ? "CVAT: "+config.cvat.url+(config.cvat.org?" · "+config.cvat.org:"")+
     (unassigned&&config.cvat.lite&&cvatReviewers===null?" · Tải thành viên trước khi giao job.":"")
   : "CVAT thật chưa cấu hình. Có thể chia thử bằng lô mẫu.";
 $("dispatchInfo").textContent=(batch?pending+" / "+rows.length+" ảnh trong hàng đợi · ":"")
   +(batch?.practice?"Đã chia thử · ":batch?.cvat?"Đã gửi yêu cầu giao · ":batch?.gt_cross?"Đã chia GT chéo A/B · ":batch?.timing?"Đã giao lượt đo thời gian · ":"")+connection;
 $("dispatchInfo").title=$("dispatchInfo").textContent;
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
 const reviewers=config.cvat.lite?[...selectedReviewers]:config.cvat.users;
 if(!confirm("Gửi "+count+" ảnh và prelabel đến "+destination+" để giao cho "+reviewers.join(", ")+"?"))return;
 const id=batch.id;
 return changeAssignment(()=>post("/api/batches/"+id+"/dispatch",{mode:"cvat",reviewers}),id);
};
$("gtCrossDispatch").onclick=async()=>{
 if(busy||!clean())return;
 const id=batch.id;
 busy=true;renderDispatch();
 try{
   const {reviewers}=await api("/api/cvat/gt-reviewers");
   if(reviewers.length<2)throw Error("Organization cần ít nhất hai Worker đang hoạt động.");
   if(batch.id!==id)return;
   for(const input of ["gtReviewerA","gtReviewerB"]){
     $(input).replaceChildren(...reviewers.map(name=>new Option(name,name)));
   }
   $("gtReviewerB").selectedIndex=1;
   $("gtCrossFormStatus").textContent="";
   $("gtCrossCount").textContent=gtCount()+" ảnh có GT sẽ được giao cho cả hai người, mỗi người trong một job riêng.";
   pause();$("gtCrossDialog").showModal();
 }catch(e){notify(e.message)}
 finally{busy=false;renderDispatch()}
};
$("timingDispatch").onclick=async()=>{
 if(busy||!clean())return;
 const id=batch.id;
 busy=true;renderDispatch();
 try{
   const {reviewers}=await api("/api/cvat/gt-reviewers");
   if(reviewers.length<2)throw Error("Organization cần ít nhất hai Worker đang hoạt động.");
   if(batch.id!==id)return;
   for(const input of ["timingReviewerA","timingReviewerB"]){
     $(input).replaceChildren(...reviewers.map(name=>new Option(name,name)));
   }
   $("timingReviewerB").selectedIndex=1;
   $("timingReviewerC").replaceChildren(new Option("Không chọn người thứ ba",""),
     ...reviewers.map(name=>new Option(name,name)));
   $("timingReviewerCLabel").hidden=reviewers.length<3;
   if(reviewers.length>=3&&rows.length>=3)$("timingReviewerC").value=reviewers[2];
   $("timingFormStatus").textContent="";
   renderTimingPlan();
   pause();$("timingDialog").showModal();
 }catch(e){notify(e.message)}
 finally{busy=false;renderDispatch()}
};
function timingReviewers(){
 return [$("timingReviewerA").value,$("timingReviewerB").value,$("timingReviewerC").value].filter(Boolean);
}
function renderTimingPlan(){
 const groups=timingReviewers().length;
 $("timingCount").textContent=rows.length+" ảnh được chia thành "+groups+" nhóm, mỗi ảnh xuất hiện đúng một lần ở mỗi phương pháp.";
 $("timingOrder").textContent=groups===3
   ?"A gán từ đầu nhóm 1, review nhóm 3. B gán từ đầu nhóm 2, review nhóm 1. C gán từ đầu nhóm 3, review nhóm 2. Mỗi người làm nhóm có số nhỏ hơn trước."
   :"A gán từ đầu nhóm 1 và review nhóm 2. B làm ngược lại. Cả hai bắt đầu với nhóm 1.";
 $("timingSubmit").textContent="Giao "+(2*groups)+" job trên CVAT";
}
$("timingReviewerC").onchange=renderTimingPlan;
$("timingForm").onsubmit=async e=>{
 e.preventDefault();
 if(busy)return;
 const id=batch.id;
 const reviewers=timingReviewers();
 if(new Set(reviewers).size!==reviewers.length){
   $("timingFormStatus").textContent="Chọn Worker khác nhau cho từng lượt.";
   return;
 }
 if(rows.length<reviewers.length){
   $("timingFormStatus").textContent="Cần ít nhất "+reviewers.length+" ảnh cho số người đã chọn.";
   return;
 }
 busy=true;$("timingSubmit").disabled=true;
 try{
   await post("/api/batches/"+id+"/timing",{reviewers});
   $("timingDialog").close();
   await init(id);
   notify("Đã xếp hàng tạo "+(2*reviewers.length)+" job để đo thời gian.");
 }catch(e){$("timingFormStatus").textContent=e.message;return}
 finally{busy=false;$("timingSubmit").disabled=false;renderDispatch()}
 switchPage(true);
};
for(const prefix of ["gtCross","gtAdjudicate","timing"]){
 const dialog=$(prefix+"Dialog");
 $(prefix+"Close").onclick=()=>{if(!busy)dialog.close()};
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 dialog.onclose=resume;
}
$("gtCrossForm").onsubmit=async e=>{
 e.preventDefault();
 if(busy)return;
 const reviewers=[$("gtReviewerA").value,$("gtReviewerB").value];
 if(reviewers[0]===reviewers[1]){
   $("gtCrossFormStatus").textContent="Chọn hai Worker khác nhau.";
   return;
 }
 const id=batch.id;
 busy=true;$("gtCrossSubmit").disabled=true;
 try{
   await post("/api/batches/"+id+"/gt-cross",{reviewers});
   $("gtCrossDialog").close();
   await init(id);
   notify("Đã xếp hàng tạo hai job GT chéo.");
 }catch(e){$("gtCrossFormStatus").textContent=e.message;return}
 finally{busy=false;$("gtCrossSubmit").disabled=false;renderDispatch()}
 switchPage(true);
};
$("testConnection").onclick=async()=>{
 try{
   const result=await post("/api/cvat/check");
   if(config.cvat.lite){
     if(cvatReviewers===null)result.users.forEach(name=>selectedReviewers.add(name));
     cvatReviewers=result.users;
     for(const name of selectedReviewers)if(!cvatReviewers.includes(name))selectedReviewers.delete(name);
     $("cvatReviewers").replaceChildren(...cvatReviewers.map(name=>{
       const label=node("label",null,"cvat-reviewer");
       const box=node("input");box.type="checkbox";box.checked=selectedReviewers.has(name);
       box.onchange=()=>{
         if(box.checked)selectedReviewers.add(name);else selectedReviewers.delete(name);
         renderDispatch();
       };
       label.append(box,node("span",name));return label;
     }));
     renderDispatch();
   }
   notify(result.users.length?"Đã tìm thấy "+result.users.join(", ")+" trên CVAT.":"Organization chưa có Worker đang hoạt động.");
 }catch(e){notify(e.message,"err")}
};
document.addEventListener("keydown",e=>{
 if(stats||!current||busy||document.querySelector("dialog[open]"))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"){e.preventDefault();if(!$("save").disabled)$("save").click();return}
 const tag=document.activeElement?.tagName;
 if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==="z"&&tag!=="INPUT"&&tag!=="TEXTAREA"){if(undoStack.length&&canEdit()){e.preventDefault();undo()}return}
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT")return;
 const k=e.key;
 if((k==="b"||k==="B")&&!$("addBox").disabled){e.preventDefault();$("addBox").click()}
 else if(k==="Escape"&&(drawing||picked>=0)){e.preventDefault();drawing=false;picked=-1;renderCanvas()}
 else if((k==="Delete"||k==="Backspace")&&!$("removeBox").disabled){e.preventDefault();$("removeBox").click()}
 else if(k==="1"||k==="2"||k==="3"||k==="4"){
  const btn=document.querySelectorAll("[data-layer]")[Number(k)-1];
  if(btn&&!btn.disabled){e.preventDefault();btn.click()}
 }else if(k==="ArrowDown"||k==="ArrowUp"||k==="ArrowRight"||k==="ArrowLeft"){
  const visible=visibleRows();
  const idx=visible.findIndex(r=>r.id===current.id);
  if(idx<0)return;
  const next=visible[idx+(k==="ArrowDown"||k==="ArrowRight"?1:-1)];
  if(next&&clean()){e.preventDefault();select(next);document.querySelector(".row.sel")?.scrollIntoView({block:"nearest"})}
 }
});
init().catch(e=>notify(e.message,"err"));
