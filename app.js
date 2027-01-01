const STATUSES=["New","Qualified","Price Sent","Follow-up","Booked","Lost"];
let leads=[];
let view="today";
let currentUser=null;
let currentProfile=null;
let profiles=[];
let authMode="login";
let calCursor=null; // Date at 1st of displayed month
let selectedDate=null; // YYYY-MM-DD
const $=id=>document.getElementById(id);
const cfg=window.GD_CRM_CONFIG||{};
const supabaseClient=(window.supabase&&cfg.supabaseUrl&&cfg.supabaseAnonKey)
  ? window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey)
  : null;

const todayStr=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return d.toISOString().slice(0,10)};
const balance=l=>Math.max(0,(+l.price||0)-(+l.advance||0));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const orNull=v=>v===""||v==null?null:v;

// Live Supabase table columns -> existing UI field names.
function fromDb(row){
  return {
    id:row.id,
    name:row.customer_name??row.name??"",
    phone:row.phone??"",
    inquiry_date:row.enquiry_date??row.inquiry_date??"",
    cake_date:row.cake_date??"",
    cake_time:row.cake_time?String(row.cake_time).slice(0,5):"",
    status:row.status??"New",
    assigned:row.assignee??row.assigned??"Himani",
    cake_type:row.cake_type??"",
    flavour:row.flavour??"",
    size:row.size??"",
    price:+row.price||0,
    advance:+row.advance||0,
    balance:row.balance==null?balance(row):+row.balance,
    next_follow_up:row.next_follow_up??"",
    notes:row.notes??""
  };
}
// Existing UI field names -> live Supabase table columns.
// balance is generated in Postgres, so it is never sent.
function toDb(lead){
  return {
    customer_name:lead.name,
    phone:lead.phone,
    enquiry_date:orNull(lead.inquiry_date),
    cake_date:orNull(lead.cake_date),
    cake_time:orNull(lead.cake_time),
    status:lead.status,
    assignee:lead.assigned,
    cake_type:orNull(lead.cake_type),
    flavour:orNull(lead.flavour),
    size:orNull(lead.size),
    price:+lead.price||0,
    advance:+lead.advance||0,
    next_follow_up:orNull(lead.next_follow_up),
    notes:orNull(lead.notes)
  };
}

function showLogin(message=""){
  currentUser=null;
  currentProfile=null;
  profiles=[];
  leads=[];
  $("appView").hidden=true;
  $("userBar").hidden=true;
  $("loginView").hidden=false;
  $("loginMessage").textContent=message;
  if($("dlg").open)$("dlg").close();
}
function showApp(user){
  currentUser=user;
  $("loginView").hidden=true;
  $("appView").hidden=false;
  $("userBar").hidden=false;
  $("userEmail").textContent=currentProfile?`${currentProfile.full_name||user?.email||""} (${user?.email||""})`:(user?.email||"");
  $("userRole").textContent=currentProfile?.role||"";
  $("adminTab").hidden=currentProfile?.role!=="admin";
  $("loginMessage").textContent="";
}
function setAppMessage(message=""){$("appMessage").textContent=message}


async function loadProfile(user){
  const {data,error}=await supabaseClient.from("profiles").select("*").eq("id",user.id).maybeSingle();
  if(error)throw new Error("Could not load your employee profile. Run supabase/schema.sql first. ("+error.message+")");
  return data;
}
async function enterApp(user){
  let profile;
  try{profile=await loadProfile(user);}catch(e){await supabaseClient.auth.signOut();showLogin(e.message);return;}
  if(!profile||!profile.is_active){
    await supabaseClient.auth.signOut();
    showLogin("This account is not an active Gifted Delights employee. Ask the admin to add your email in Admin · Employees.");
    return;
  }
  currentProfile=profile;
  showApp(user);
  await loadProfiles();
  await loadLeads();
}
async function loadProfiles(){
  const {data,error}=await supabaseClient.from("profiles").select("*").order("full_name");
  if(error){profiles=[currentProfile];}
  else profiles=data||[];
  // Assignee choices come from active employees (fallback to the original three).
  const names=[...new Set(profiles.filter(x=>x.is_active).map(x=>x.full_name).filter(Boolean))];
  const opts=(names.length?names:["Himani","Nitin bhai","Kunal"]);
  $("f_assigned").innerHTML=opts.map(n=>`<option>${esc(n)}</option>`).join("");
  $("filterAssigned").innerHTML='<option value="">All assigned</option>'+opts.map(n=>`<option>${esc(n)}</option>`).join("");
  renderEmployees();
}
function renderEmployees(){
  if(currentProfile?.role!=="admin")return;
  $("employeeList").innerHTML=profiles.length?profiles.map(x=>`
   <div class="employee ${x.is_active?"":"inactive"}">
     <div><strong>${esc(x.full_name||"-")}</strong> <span class="badge">${esc(x.role)}</span><br>
     <small>${esc(x.email)} · ${x.is_active?"Active":"Deactivated"}${x.id?"":" · password not set yet"}</small></div>
     <div class="employee-actions">
       <select onchange="changeRole('${x.email}',this.value)" ${x.email===currentProfile.email?"disabled":""}>
         ${["sales","manager","admin"].map(r=>`<option value="${r}" ${x.role===r?"selected":""}>${r}</option>`).join("")}
       </select>
       <button onclick="toggleActive('${x.email}',${!x.is_active})" ${x.email===currentProfile.email?"disabled":""}>${x.is_active?"Deactivate":"Reactivate"}</button>
       <button onclick="removeEmployee('${x.email}')" ${x.email===currentProfile.email?"disabled":""}>Remove</button>
     </div>
   </div>`).join(""):'<p class="empty">No employees yet.</p>';
}
async function adminUpdate(email,patch,okMsg){
  const {error}=await supabaseClient.from("profiles").update(patch).eq("email",email);
  $("adminMessage").textContent=error?("Failed: "+error.message):okMsg;
  if(!error)await loadProfiles();
}
window.changeRole=(email,role)=>adminUpdate(email,{role},"Role updated.");
window.toggleActive=(email,is_active)=>adminUpdate(email,{is_active},is_active?"Employee reactivated.":"Employee deactivated — CRM access blocked.");
window.removeEmployee=async email=>{
  if(!confirm("Remove "+email+"? They will lose CRM access immediately."))return;
  const {error}=await supabaseClient.from("profiles").delete().eq("email",email);
  $("adminMessage").textContent=error?("Failed: "+error.message):"Employee removed.";
  if(!error)await loadProfiles();
};

async function loadLeads(){
  if(!supabaseClient||!currentUser)return;
  setAppMessage("Loading leads…");
  const {data,error}=await supabaseClient
    .from("leads")
    .select("*")
    .order("created_at",{ascending:false});
  if(error){
    leads=[];
    render();
    setAppMessage("Could not load leads from Supabase. Please check login / RLS policy and try again. ("+error.message+")");
    return;
  }
  leads=(data||[]).map(fromDb);
  setAppMessage("");
  render();
}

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
  $("list").innerHTML=rows.length?rows.map(leadCard).join(""):'<p class="empty">No leads here yet. Add an enquiry to start.</p>';
  if(view==="calendar")renderCalendar();
}
const fmtDate=d=>{
  if(!d)return "Not given";
  const dt=new Date(d+"T00:00:00");
  return isNaN(dt)?d:dt.toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
};
function leadCard(l){
  return `
  <article class="lead">
    <div>
    <div><strong>Number: ${esc(l.phone||"-")}</strong> <span class="badge">${esc(l.status)}</span></div>
    <div><strong>Inquiry received: ${esc(fmtDate(l.inquiry_date))}</strong></div>
    <div><strong>Event / next meeting date: ${esc(fmtDate(l.cake_date))}${l.cake_time?" · "+esc(l.cake_time):""}</strong></div>
    <small>${esc(l.name||"Unknown")} · Assigned: ${esc(l.assigned||"-")} · Follow-up: ${esc(fmtDate(l.next_follow_up))}</small><br>
    <small>${esc([l.cake_type,l.flavour,l.size].filter(Boolean).join(" · "))}</small><br>
    <small>Price ₹${+l.price||0} · Advance ₹${+l.advance||0} · Balance ₹${balance(l)}</small>
    ${l.notes?`<p>${esc(l.notes)}</p>`:""}</div>
    <div class="lead-actions">
      <a href="https://wa.me/${String(l.phone).replace(/\D/g,"")}" target="_blank" rel="noopener">WhatsApp</a>
      <a href="tel:${esc(l.phone)}">Call</a>
      <button onclick="editLead('${l.id}')">Edit</button>
      ${["admin","manager"].includes(currentProfile?.role)?`<button onclick="deleteLead('${l.id}')">Delete</button>`:""}
    </div>
  </article>`;
}

// ---------- Calendar view ----------
const pad2=n=>String(n).padStart(2,"0");
const dateStr=d=>`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
function renderCalendar(){
  const now=new Date();
  if(!calCursor)calCursor=new Date(now.getFullYear(),now.getMonth(),1);
  if(!selectedDate)selectedDate=dateStr(now);
  const y=calCursor.getFullYear(),m=calCursor.getMonth();
  $("calTitle").textContent=calCursor.toLocaleString("en-IN",{month:"long",year:"numeric"});
  const firstDow=new Date(y,m,1).getDay();
  const daysInMonth=new Date(y,m+1,0).getDate();
  const today=dateStr(now);
  const active=leads.filter(l=>l.status!=="Lost");
  let html="";
  for(let i=0;i<firstDow;i++)html+='<span class="cal-cell empty-cell"></span>';
  for(let day=1;day<=daysInMonth;day++){
    const ds=`${y}-${pad2(m+1)}-${pad2(day)}`;
    const cakes=active.filter(l=>l.cake_date===ds).length;
    const follows=active.filter(l=>l.next_follow_up===ds).length;
    const cls=["cal-cell",ds===today?"today":"",ds===selectedDate?"selected":""].filter(Boolean).join(" ");
    html+=`<button type="button" class="${cls}" onclick="selectCalDate('${ds}')" aria-label="${ds}">
      <span class="cal-day">${day}</span>
      <span class="cal-counts">${cakes?`<span class="cal-count cake" title="Cakes needed">Cake ${cakes}</span>`:""}${follows?`<span class="cal-count follow" title="Follow-ups due">Follow-up ${follows}</span>`:""}</span>
    </button>`;
  }
  $("calGrid").innerHTML=html;
  const cakes=active.filter(l=>l.cake_date===selectedDate)
    .sort((a,b)=>(a.cake_time||"").localeCompare(b.cake_time||""));
  const follows=active.filter(l=>l.next_follow_up===selectedDate);
  const nice=new Date(selectedDate+"T00:00:00").toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  $("calDetail").innerHTML=`
    <h3>${esc(nice)}</h3>
    <h4>Cake Cakes needed (${cakes.length})</h4>
    <div class="cal-list">${cakes.length?cakes.map(leadCard).join(""):'<p class="empty">No cakes needed on this date.</p>'}</div>
    <h4>Follow-up Follow-ups due (${follows.length})</h4>
    <div class="cal-list">${follows.length?follows.map(leadCard).join(""):'<p class="empty">No follow-ups due on this date.</p>'}</div>`;
}
window.selectCalDate=ds=>{selectedDate=ds;renderCalendar();};
window.editLead=id=>{
  if(!currentUser)return;
  const l=leads.find(x=>x.id===id); if(!l)return;
  $("formTitle").textContent="Edit enquiry";
  ["id","name","phone","inquiry_date","cake_date","cake_time","status","assigned","cake_type","flavour","size","price","advance","next_follow_up","notes"]
    .forEach(k=>$("f_"+k).value=l[k]??"");
  $("dlg").showModal();
};
window.deleteLead=async id=>{
  if(!currentUser||!supabaseClient)return;
  if(!confirm("Delete this lead?"))return;
  const {error}=await supabaseClient.from("leads").delete().eq("id",id);
  if(error){setAppMessage("Could not delete lead. ("+error.message+")");return;}
  leads=leads.filter(l=>l.id!==id);
  setAppMessage("");
  render();
};
$("addBtn").onclick=()=>{
  if(!currentUser)return;
  $("form").reset();$("f_id").value="";$("formTitle").textContent="Add enquiry";
  $("f_inquiry_date").value=todayStr();$("f_next_follow_up").value=todayStr(1);$("f_status").value="New";
  $("dlg").showModal();
};
$("cancelBtn").onclick=()=>$("dlg").close();
$("form").onsubmit=async e=>{
  e.preventDefault();
  if(!currentUser||!supabaseClient){showLogin("Please log in first.");return;}
  const get=k=>$("f_"+k).value.trim();
  const lead={id:get("id"),name:get("name"),phone:get("phone"),
    inquiry_date:get("inquiry_date"),cake_date:get("cake_date"),cake_time:get("cake_time"),
    status:get("status"),assigned:get("assigned"),cake_type:get("cake_type"),flavour:get("flavour"),
    size:get("size"),price:+get("price")||0,advance:+get("advance")||0,
    next_follow_up:get("next_follow_up"),notes:get("notes")};
  const payload=toDb(lead);
  let result;
  if(lead.id){
    result=await supabaseClient.from("leads").update(payload).eq("id",lead.id).select().single();
  }else{
    result=await supabaseClient.from("leads").insert(payload).select().single();
  }
  if(result.error){
    setAppMessage("Could not save lead to Supabase. ("+result.error.message+")");
    return;
  }
  const saved=fromDb(result.data);
  const i=leads.findIndex(l=>l.id===saved.id);
  if(i>=0)leads[i]=saved; else leads.unshift(saved);
  $("dlg").close();
  setAppMessage("");
  render();
};
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>{
  view=b.dataset.view;
  document.querySelectorAll(".tabs button").forEach(x=>x.classList.toggle("active",x===b));
  const admin=view==="admin"&&currentProfile?.role==="admin";
  const calendar=view==="calendar";
  $("adminPanel").hidden=!admin;
  $("calendarPanel").hidden=!calendar;
  $("list").hidden=admin||calendar;
  document.querySelector(".toolbar").hidden=admin||calendar;
  if(admin)renderEmployees(); else render();
});
["search","filterStatus","filterAssigned"].forEach(id=>$(id).addEventListener("input",render));


$("calPrev").onclick=()=>{if(!calCursor)calCursor=new Date();calCursor=new Date(calCursor.getFullYear(),calCursor.getMonth()-1,1);renderCalendar();};
$("calNext").onclick=()=>{if(!calCursor)calCursor=new Date();calCursor=new Date(calCursor.getFullYear(),calCursor.getMonth()+1,1);renderCalendar();};
$("calToday").onclick=()=>{const n=new Date();calCursor=new Date(n.getFullYear(),n.getMonth(),1);selectedDate=dateStr(n);renderCalendar();};

$("employeeForm").onsubmit=async e=>{
  e.preventDefault();
  if(currentProfile?.role!=="admin")return;
  const name=$("e_name").value.trim(),email=$("e_email").value.trim().toLowerCase(),
        role=$("e_role").value,password=$("e_password").value;
  $("adminMessage").textContent="Adding employee…";
  // Optional: create their Auth account with a temporary password using a
  // throwaway client so the admin stays logged in.
  if(password){
    const tmp=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {error}=await tmp.auth.signUp({email,password});
    if(error&&!/already|registered/i.test(error.message)){
      $("adminMessage").textContent="Could not create login: "+error.message;return;
    }
  }
  const {error}=await supabaseClient.from("profiles")
    .upsert({email,full_name:name,role,is_active:true},{onConflict:"email"});
  if(error){$("adminMessage").textContent="Failed: "+error.message;return;}
  e.target.reset();
  $("adminMessage").textContent=password
    ?"Employee added. Share the temporary password with them privately; ask them to change it after first login."
    :"Employee added. Set a temporary password for them to log in.";
  await loadProfiles();
};

$("loginForm").onsubmit=async e=>{
  e.preventDefault();
  if(!supabaseClient){$("loginMessage").textContent="Supabase config missing. Check config.js.";return;}
  $("loginBtn").disabled=true;
  $("loginMessage").textContent=authMode==="signup"?"Setting password…":"Logging in…";
  const creds={email:$("loginEmail").value.trim().toLowerCase(),password:$("loginPassword").value};
  const {data,error}=authMode==="signup"
    ?await supabaseClient.auth.signUp(creds)
    :await supabaseClient.auth.signInWithPassword(creds);
  $("loginBtn").disabled=false;
  $("loginPassword").value="";
  if(error){
    showLogin((authMode==="signup"?"Could not set password. ":"Login failed. Check email/password. ")+"("+error.message+")");
    return;
  }
  if(!data.session?.user){
    showLogin("Account created. If email confirmation is on in Supabase, confirm from your inbox, then log in.");
    return;
  }
  await enterApp(data.session.user);
};
$("logoutBtn").onclick=async()=>{
  if(supabaseClient)await supabaseClient.auth.signOut();
  showLogin("Logged out.");
};

initFilters();
showLogin();
(async()=>{
  if(!supabaseClient){
    showLogin("Supabase config missing. Check config.js.");
    return;
  }
  const {data,error}=await supabaseClient.auth.getSession();
  if(error){
    showLogin("Could not check login session. ("+error.message+")");
    return;
  }
  if(data.session?.user){
    await enterApp(data.session.user);
  }else{
    showLogin();
  }
  supabaseClient.auth.onAuthStateChange(async(event,session)=>{
    if(event==="SIGNED_OUT"||!session?.user){
      showLogin(event==="SIGNED_OUT"?"Logged out.":"");
    }else if(event==="SIGNED_IN"&&currentUser?.id!==session.user.id){
      await enterApp(session.user);
    }
  });
})();
