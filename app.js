const STATUSES=["New","Qualified","Price Sent","Follow-up","Booked","Lost"];
const KEY="gifted-delights-crm-leads-v1";
let leads=JSON.parse(localStorage.getItem(KEY)||"[]");
let view="today";
const $=id=>document.getElementById(id);
const todayStr=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return d.toISOString().slice(0,10)};
const balance=l=>Math.max(0,(+l.price||0)-(+l.advance||0));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function save(){localStorage.setItem(KEY,JSON.stringify(leads));render()}
function initFilters(){
  $("filterStatus").innerHTML='<option value="">All statuses</option>'+STATUSES.map(s=>`<option>${s}</option>`).join("");
  $("f_status").innerHTML=STATUSES.map(s=>`<option>${s}</option>`).join("");
}
function filtered(){
  const q=$("search").value.toLowerCase(),st=$("filterStatus").value,as=$("filterAssigned").value;
  const t=todayStr(),tm=todayStr(1),in7=todayStr(7);
  return leads.filter(l=>{
    if(view==="today" && !(l.next_follow_up && l.next_follow_up<=tm && l.status!=="Lost"))return false;
    if(view==="cakes" && !(l.cake_date && l.cake_date>=t && l.cake_date<=in7 && l.status!=="Lost"))return false;
    if(view==="booked" && l.status!=="Booked")return false;
    if(st && l.status!==st)return false;
    if(as && l.assigned!==as)return false;
    if(q && !JSON.stringify(l).toLowerCase().includes(q))return false;
    return true;
  }).sort((a,b)=>(a.next_follow_up||a.cake_date||"9999").localeCompare(b.next_follow_up||b.cake_date||"9999"));
}
function render(){
  const t=todayStr(),tm=todayStr(1),in7=todayStr(7);
  $("cToday").textContent=leads.filter(l=>l.next_follow_up&&l.next_follow_up<=t&&l.status!=="Lost").length;
  $("cTomorrow").textContent=leads.filter(l=>l.next_follow_up===tm&&l.status!=="Lost").length;
  $("cCakes").textContent=leads.filter(l=>l.cake_date&&l.cake_date>=t&&l.cake_date<=in7&&l.status!=="Lost").length;
  $("cBalance").textContent="₹"+leads.filter(l=>l.status==="Booked").reduce((s,l)=>s+balance(l),0).toLocaleString("en-IN");
  const rows=filtered();
  $("list").innerHTML=rows.length?rows.map(l=>`
  <article class="lead">
    <div><strong>${esc(l.name)}</strong> <span class="badge">${esc(l.status)}</span><br>
    <small>${esc(l.phone)} · Assigned: ${esc(l.assigned||"-")}</small><br>
    <small>Inquiry: ${esc(l.inquiry_date||"-")} · Cake: ${esc(l.cake_date||"-")} ${esc(l.cake_time||"")} · Follow-up: ${esc(l.next_follow_up||"-")}</small><br>
    <small>${esc([l.cake_type,l.flavour,l.size].filter(Boolean).join(" · "))}</small><br>
    <small>Price ₹${+l.price||0} · Advance ₹${+l.advance||0} · Balance ₹${balance(l)}</small>
    ${l.notes?`<p>${esc(l.notes)}</p>`:""}</div>
    <div class="lead-actions">
      <a href="https://wa.me/${String(l.phone).replace(/\D/g,"")}" target="_blank" rel="noopener">WhatsApp</a>
      <a href="tel:${esc(l.phone)}">Call</a>
      <button onclick="editLead('${l.id}')">Edit</button>
      <button onclick="deleteLead('${l.id}')">Delete</button>
    </div>
  </article>`).join(""):'<p class="empty">No leads here yet. Add an enquiry to start.</p>';
}
window.editLead=id=>{
  const l=leads.find(x=>x.id===id); if(!l)return;
  $("formTitle").textContent="Edit enquiry";
  ["id","name","phone","inquiry_date","cake_date","cake_time","status","assigned","cake_type","flavour","size","price","advance","next_follow_up","notes"]
    .forEach(k=>$("f_"+k).value=l[k]??"");
  $("dlg").showModal();
};
window.deleteLead=id=>{if(confirm("Delete this lead?")){leads=leads.filter(l=>l.id!==id);save()}};
$("addBtn").onclick=()=>{
  $("form").reset();$("f_id").value="";$("formTitle").textContent="Add enquiry";
  $("f_inquiry_date").value=todayStr();$("f_next_follow_up").value=todayStr(1);$("f_status").value="New";
  $("dlg").showModal();
};
$("cancelBtn").onclick=()=>$("dlg").close();
$("form").onsubmit=e=>{
  e.preventDefault();
  const get=k=>$("f_"+k).value.trim();
  const lead={id:get("id")||crypto.randomUUID(),name:get("name"),phone:get("phone"),
    inquiry_date:get("inquiry_date"),cake_date:get("cake_date"),cake_time:get("cake_time"),
    status:get("status"),assigned:get("assigned"),cake_type:get("cake_type"),flavour:get("flavour"),
    size:get("size"),price:+get("price")||0,advance:+get("advance")||0,
    next_follow_up:get("next_follow_up"),notes:get("notes")};
  lead.balance=balance(lead);
  const i=leads.findIndex(l=>l.id===lead.id);
  if(i>=0)leads[i]=lead; else leads.unshift(lead);
  $("dlg").close();save();
};
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>{
  view=b.dataset.view;
  document.querySelectorAll(".tabs button").forEach(x=>x.classList.toggle("active",x===b));
  render();
});
["search","filterStatus","filterAssigned"].forEach(id=>$(id).addEventListener("input",render));
initFilters();render();
// Supabase is optional: if config.js is filled, schema is in supabase/schema.sql.
// This first version intentionally uses localStorage so it works immediately on Netlify.
