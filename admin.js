(() => {
  const SUPABASE_URL = "https://xzdpeejdgeiqgptvchlh.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_wdLpGiUR0qw6v5KcJg1eWA_rvBHmHjF";
  const { createClient } = window.supabase;
  const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const $ = id => document.getElementById(id);
  const state = { user:null, profile:null, canManage:false, enquiries:[], projects:[], quotes:[], payments:[], expenses:[], logs:[], currentEnquiry:null };
  const statusLabels = {new:"New",reviewing:"Reviewing",quoted:"Quoted",approved:"Approved",in_progress:"In progress",completed:"Completed",declined:"Declined",archived:"Archived"};
  const projectLabels = {not_started:"Not started",in_progress:"In progress",waiting_for_customer:"Waiting for customer",review:"Review",completed:"Completed",cancelled:"Cancelled"};
  const quoteLabels = {draft:"Draft",sent:"Sent",accepted:"Accepted",rejected:"Rejected",expired:"Expired"};
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmtDate = value => value ? new Date(value).toLocaleDateString() : "Not set";
  const money = value => value == null ? "Not set" : new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(value));
  const whatsappNumber = value => {
    let digits = String(value || "").replace(/\D/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.startsWith("0")) digits = "234" + digits.slice(1);
    else if (digits.length === 10) digits = "234" + digits;
    return /^\d{8,15}$/.test(digits) ? digits : "";
  };
  const setStatus = (id, message) => { $(id).textContent = message || ""; };
  const show = (id, visible) => $(id).classList.toggle("hidden", !visible);

  $("loginForm").addEventListener("submit", async event => {
    event.preventDefault(); setStatus("authStatus","Signing in…");
    const { data, error } = await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
    if (error) { setStatus("authStatus",error.message); return; }
    await initialise(data.user);
  });

  $("showRecovery").addEventListener("click", () => {
    $("recoveryEmail").value = $("email").value.trim();
    show("loginForm",false); show("recoveryForm",true); setStatus("authStatus","");
  });
  $("cancelRecovery").addEventListener("click", () => {
    show("recoveryForm",false); show("loginForm",true); setStatus("authStatus","");
  });
  $("recoveryForm").addEventListener("submit", async event => {
    event.preventDefault();
    const email = $("recoveryEmail").value.trim();
    setStatus("authStatus","Sending password reset email…");
    const redirectTo = window.location.origin + window.location.pathname + "?flow=recovery";
    const { error } = await db.auth.resetPasswordForEmail(email,{redirectTo});
    if (error) { setStatus("authStatus","Could not send reset email: " + error.message); return; }
    setStatus("authStatus","If an account exists for that address, a password reset link has been sent. Open the newest email on this device.");
  });

  $("setPasswordForm").addEventListener("submit", async event => {
    event.preventDefault();
    const password = $("newPassword").value;
    if (password.length < 10) { setStatus("passwordStatus","Use at least 10 characters."); return; }
    if (password !== $("confirmPassword").value) { setStatus("passwordStatus","The passwords do not match."); return; }
    setStatus("passwordStatus","Saving your password…");
    const { data, error } = await db.auth.updateUser({password});
    if (error) { setStatus("passwordStatus","Password update failed: " + error.message); return; }
    $("setPasswordForm").reset();
    window.history.replaceState({},document.title,window.location.pathname);
    show("passwordPanel",false);
    setStatus("authStatus","Password saved. Checking staff access…");
    await initialise(data.user);
  });

  $("refreshBtn").addEventListener("click", async () => { $("refreshBtn").disabled = true; await refreshAll(); $("refreshBtn").disabled = false; });

  $("logoutBtn").addEventListener("click", async () => {
    await db.auth.signOut(); state.user = null; state.profile = null;
    show("appPanel",false); show("authPanel",true); setStatus("authStatus","You have signed out.");
  });

  async function initialise(user) {
    state.user = user;
    const { data:profile, error } = await db.from("staff_profiles").select("full_name,role,is_active").eq("user_id",user.id).maybeSingle();
    if (error || !profile || !profile.is_active) {
      await db.auth.signOut();
      setStatus("authStatus","This account is not authorised for staff access. Ask the owner to add it to the staff allow-list. No business records were opened.");
      return;
    }
    state.profile = profile;
    state.canManage = ["owner","admin"].includes(profile.role);
    $("welcome").textContent = "Signed in as " + profile.full_name + " · " + (profile.role === "admin" ? "manager" : profile.role);
    $("createQuoteBtn").classList.toggle("hidden", !state.canManage);
    $("createProjectBtn").classList.toggle("hidden", !state.canManage);
    $("paymentsTab").classList.toggle("hidden", !state.canManage);
    $("financeTab").classList.toggle("hidden", !state.canManage);
    show("authPanel",false); show("appPanel",true);
    await refreshAll();
  }

  async function refreshAll() {
    setStatus("appStatus","Loading business records…");
    const results = await Promise.all([
      db.from("customer_enquiries").select("*").order("created_at",{ascending:false}),
      db.from("projects").select("*").order("created_at",{ascending:false}),
      db.from("quotes").select("*").order("created_at",{ascending:false}),
      db.from("communication_logs").select("*").order("created_at",{ascending:false}),
      state.canManage ? db.from("project_payments").select("*").order("received_at",{ascending:false}) : Promise.resolve({data:[],error:null}),
      state.canManage ? db.from("project_expenses").select("*").order("spent_at",{ascending:false}) : Promise.resolve({data:[],error:null})
    ]);
    const failed = results.find(result => result.error);
    if (failed) { setStatus("appStatus","Could not load records: " + failed.error.message); return; }
    [state.enquiries,state.projects,state.quotes,state.logs,state.payments,state.expenses] = results.map(result => result.data || []);
    renderAll(); setStatus("appStatus","");
  }

  function renderAll() {
    $("statTotal").textContent = state.enquiries.length;
    $("statReview").textContent = state.enquiries.filter(e => ["new","reviewing"].includes(e.status)).length;
    $("statProjects").textContent = state.projects.filter(p => ["not_started","in_progress","waiting_for_customer","review"].includes(p.status)).length;
    $("statQuotes").textContent = state.quotes.filter(q => ["draft","sent"].includes(q.status)).length;
    $("statFollowUps").textContent = state.logs.filter(log => log.follow_up_at && !log.follow_up_completed_at && new Date(log.follow_up_at) <= new Date()).length;
    renderEnquiries(); renderProjects(); renderQuotes(); renderPayments(); renderFinance(); renderLogs(); populateLogEnquiries(); populatePaymentProjects(); populateExpenseProjects();
  }

  function renderEnquiries() {
    const term = $("enquirySearch").value.trim().toLowerCase(), filter = $("statusFilter").value;
    const rows = state.enquiries.filter(e => (!filter || e.status === filter) && [e.customer_name,e.phone,e.service,e.business_name].join(" ").toLowerCase().includes(term));
    if (!rows.length) { $("enquiriesTable").innerHTML = '<div class="empty">No matching enquiries yet. Add a real customer request to begin.</div>'; return; }
    $("enquiriesTable").innerHTML = '<table><thead><tr><th>Customer</th><th>Service</th><th>Source</th><th>Received</th><th>Status</th><th>Manage</th></tr></thead><tbody>' + rows.map(e => '<tr><td><strong>'+esc(e.customer_name)+'</strong><br><span class="muted">'+esc(e.phone)+'</span></td><td>'+esc(e.service)+'</td><td><span class="pill">'+esc(e.source==="website"?"Website":"Manual")+'</span></td><td>'+fmtDate(e.created_at)+'</td><td><span class="pill">'+esc(statusLabels[e.status]||e.status)+'</span></td><td><div class="row-actions"><select aria-label="Change status for '+esc(e.customer_name)+'" data-enquiry-status="'+e.id+'" '+(state.canManage?'':'disabled')+'>'+Object.entries(statusLabels).map(([v,l])=>'<option value="'+v+'" '+(e.status===v?'selected':'')+'>'+l+'</option>').join("")+'</select><button class="btn secondary" data-open-enquiry="'+e.id+'">Details</button></div></td></tr>').join("")+'</tbody></table>';
  }

  function renderProjects() {
    if (!state.projects.length) { $("projectsTable").innerHTML = '<div class="empty">No project records yet. Create a project after a customer approves the scope.</div>'; return; }
    $("projectsTable").innerHTML = '<table><thead><tr><th>Project</th><th>Enquiry</th><th>Agreed amount</th><th>Due date</th><th>Status</th></tr></thead><tbody>'+state.projects.map(p=>{const e=state.enquiries.find(x=>x.id===p.enquiry_id);return '<tr><td><strong>'+esc(p.project_name)+'</strong></td><td>'+esc(e?.customer_name||"Customer record")+'</td><td>'+money(p.agreed_amount)+'</td><td>'+fmtDate(p.due_date)+'</td><td><select data-project-status="'+p.id+'" '+(state.canManage?'':'disabled')+'>'+Object.entries(projectLabels).map(([v,l])=>'<option value="'+v+'" '+(p.status===v?'selected':'')+'>'+l+'</option>').join("")+'</select></td></tr>';}).join("")+'</tbody></table>';
  }

  function renderQuotes() {
    if (!state.quotes.length) { $("quotesTable").innerHTML = '<div class="empty">No quotations have been recorded. Draft quotes will appear here.</div>'; return; }
    $("quotesTable").innerHTML = '<table><thead><tr><th>Customer</th><th>Amount</th><th>Scope</th><th>Valid until</th><th>Status</th><th>Delivery</th></tr></thead><tbody>'+state.quotes.map(q=>{const e=state.enquiries.find(x=>x.id===q.enquiry_id);const canPrepare=Boolean(whatsappNumber(e?.phone));return '<tr><td><strong>'+esc(e?.customer_name||"Customer record")+'</strong><br><span class="muted">'+esc(e?.phone||"No phone")+'</span></td><td><strong>'+money(q.amount)+'</strong></td><td>'+esc(q.scope.slice(0,100))+'</td><td>'+fmtDate(q.valid_until)+'</td><td><select data-quote-status="'+q.id+'" '+(state.canManage?'':'disabled')+'>'+Object.entries(quoteLabels).map(([v,l])=>'<option value="'+v+'" '+(q.status===v?'selected':'')+'>'+l+'</option>').join("")+'</select></td><td><button class="btn secondary" data-prepare-quote="'+q.id+'" '+(!state.canManage||!canPrepare?'disabled title="A valid customer WhatsApp number is required"':'')+'>Prepare WhatsApp</button></td></tr>';}).join("")+'</tbody></table><p class="muted">This opens a message for staff to review and send. It does not send automatically. Mark a quote as Sent only after you have sent it.</p>';
  }

  function renderPayments() {
    const received = state.payments.reduce((sum,p)=>sum+Number(p.amount||0),0);
    const outstanding = state.projects.reduce((sum,p)=>{
      if(p.agreed_amount==null)return sum;
      const paid=state.payments.filter(x=>x.project_id===p.id).reduce((n,x)=>n+Number(x.amount||0),0);
      return sum+Math.max(0,Number(p.agreed_amount)-paid);
    },0);
    $("statReceived").textContent=money(received);
    $("statOutstanding").textContent=money(outstanding);
    show("financialStats",state.canManage); show("outstandingStats",state.canManage);
    $("paymentsSummary").textContent=state.payments.length+" recorded payment(s). Totals are based only on saved payment records and project agreed amounts.";
    if(!state.payments.length){$("paymentsTable").innerHTML='<div class="empty">No payments recorded yet. Record a deposit or final balance after funds are received.</div>';return;}
    $("paymentsTable").innerHTML='<table><thead><tr><th>Project</th><th>Customer</th><th>Amount received</th><th>Method</th><th>Reference</th><th>Date received</th></tr></thead><tbody>'+state.payments.map(p=>{const project=state.projects.find(x=>x.id===p.project_id);const enquiry=state.enquiries.find(x=>x.id===project?.enquiry_id);return '<tr><td>'+esc(project?.project_name||"Project record")+'</td><td>'+esc(enquiry?.customer_name||"Customer record")+'</td><td><strong>'+money(p.amount)+'</strong></td><td>'+esc((p.payment_method||"").replace("_"," "))+'</td><td>'+esc(p.payment_reference||"Not supplied")+'</td><td>'+new Date(p.received_at).toLocaleString()+'</td></tr>';}).join("")+'</tbody></table><p class="muted">Payment records are append-only in this dashboard to preserve an audit trail. Corrections require an owner-reviewed adjustment process.</p>';
  }

  function populatePaymentProjects() {
    $("payProject").innerHTML='<option value="">Choose a project</option>'+state.projects.map(p=>{const e=state.enquiries.find(x=>x.id===p.enquiry_id);return '<option value="'+p.id+'">'+esc(p.project_name)+' · '+esc(e?.customer_name||"Customer")+' · '+money(p.agreed_amount)+'</option>';}).join("");
  }

  function renderFinance() {
    const totalCosts=state.expenses.reduce((sum,x)=>sum+Number(x.amount||0),0);
    const totalReceived=state.payments.reduce((sum,x)=>sum+Number(x.amount||0),0);
    const netCash=totalReceived-totalCosts;
    $("statExpenses").textContent=money(totalCosts);
    $("statNetCash").textContent=money(netCash);
    show("expenseStats",state.canManage);show("netCashStats",state.canManage);
    $("financeSummary").textContent="Recorded payments: "+money(totalReceived)+" · Recorded paid costs: "+money(totalCosts)+" · Cash difference: "+money(netCash)+". This excludes unrecorded costs, taxes, owner withdrawals and other overheads.";
    const eligible=state.projects.filter(p=>p.agreed_amount!==null&&p.agreed_amount!==undefined);
    if(!eligible.length){$("projectMarginTable").innerHTML='<div class="empty">No projects have an agreed amount yet. Add an agreed project amount to estimate its margin.</div>';}
    else{$("projectMarginTable").innerHTML='<table><thead><tr><th>Project</th><th>Agreed amount</th><th>Recorded costs</th><th>Estimated margin before overheads</th></tr></thead><tbody>'+eligible.map(p=>{const e=state.enquiries.find(x=>x.id===p.enquiry_id);const cost=state.expenses.filter(x=>x.project_id===p.id).reduce((n,x)=>n+Number(x.amount||0),0);const margin=Number(p.agreed_amount)-cost;return '<tr><td>'+esc(p.project_name)+'<br><span class="muted">'+esc(e?.customer_name||"Customer")+'</span></td><td>'+money(p.agreed_amount)+'</td><td>'+money(cost)+'</td><td><strong>'+money(margin)+'</strong></td></tr>';}).join("")+'</tbody></table><p class="muted">Estimated margin = agreed project amount minus recorded direct costs. It is not net profit and excludes costs not entered here.</p>';}
    if(!state.expenses.length){$("expensesTable").innerHTML='<div class="empty">No project costs recorded. Add costs only after payment has actually been made.</div>';return;}
    $("expensesTable").innerHTML='<table><thead><tr><th>Project</th><th>Category</th><th>Description</th><th>Amount</th><th>Reference</th><th>Date paid</th></tr></thead><tbody>'+state.expenses.map(x=>{const p=state.projects.find(y=>y.id===x.project_id);return '<tr><td>'+esc(p?.project_name||"Project record")+'</td><td>'+esc(x.category.replace("_"," "))+'</td><td>'+esc(x.description)+'</td><td><strong>'+money(x.amount)+'</strong></td><td>'+esc(x.expense_reference||"Not supplied")+'</td><td>'+new Date(x.spent_at).toLocaleString()+'</td></tr>';}).join("")+'</tbody></table><p class="muted">Expense records are append-only in this dashboard. Corrections require an owner-reviewed adjustment process.</p>';
  }

  function populateExpenseProjects() {
    $("expenseProject").innerHTML='<option value="">Choose a project</option>'+state.projects.map(p=>{const e=state.enquiries.find(x=>x.id===p.enquiry_id);return '<option value="'+p.id+'">'+esc(p.project_name)+' · '+esc(e?.customer_name||"Customer")+'</option>';}).join("");
  }

  function renderLogs() {
    const openFollowUps = state.logs.filter(log => log.follow_up_at && !log.follow_up_completed_at).sort((a,b)=>new Date(a.follow_up_at)-new Date(b.follow_up_at));
    if (!openFollowUps.length) $("followUpQueue").innerHTML = '<div class="empty">No open follow-ups. Add a reminder when you log your next customer interaction.</div>';
    else $("followUpQueue").innerHTML = '<table><thead><tr><th>Customer</th><th>Due</th><th>Latest note</th><th>Action</th></tr></thead><tbody>'+openFollowUps.map(log=>{const e=state.enquiries.find(x=>x.id===log.enquiry_id);const due=new Date(log.follow_up_at);const overdue=due<=new Date();return '<tr><td><strong>'+esc(e?.customer_name||"Customer record")+'</strong><br><span class="muted">'+esc(e?.phone||"")+'</span></td><td><span class="pill">'+(overdue?'Due / overdue':'Upcoming')+'</span><br>'+due.toLocaleString()+'</td><td>'+esc(log.summary)+'</td><td><button class="btn secondary" data-complete-followup="'+log.id+'" '+(state.canManage?'':'disabled')+'>Mark complete</button></td></tr>';}).join("")+'</tbody></table>';
    if (!state.logs.length) { $("activityTable").innerHTML = '<div class="empty">No communication entries yet. Log each meaningful customer contact and next follow-up.</div>'; return; }
    $("activityTable").innerHTML = '<table><thead><tr><th>Date</th><th>Customer</th><th>Channel</th><th>Direction</th><th>Summary</th><th>Follow-up</th></tr></thead><tbody>'+state.logs.map(log=>{const e=state.enquiries.find(x=>x.id===log.enquiry_id);return '<tr><td>'+fmtDate(log.created_at)+'</td><td>'+esc(e?.customer_name||"Customer record")+'</td><td>'+esc(log.channel)+'</td><td>'+esc(log.direction)+'</td><td>'+esc(log.summary)+'</td><td>'+fmtDate(log.follow_up_at)+'</td></tr>';}).join("")+'</tbody></table>';
  }

  function populateLogEnquiries() {
    $("logEnquiry").innerHTML = '<option value="">Choose an enquiry</option>'+state.enquiries.map(e=>'<option value="'+e.id+'">'+esc(e.customer_name)+' · '+esc(e.service)+'</option>').join("");
  }

  $("enquirySearch").addEventListener("input",renderEnquiries);
  $("statusFilter").addEventListener("change",renderEnquiries);
  $("followUpQueue").addEventListener("click",async event=>{
    const button=event.target.closest("[data-complete-followup]"); if(!button)return;
    button.disabled=true;
    const {error}=await db.from("communication_logs").update({follow_up_completed_at:new Date().toISOString()}).eq("id",button.dataset.completeFollowup);
    if(error){setStatus("appStatus","Could not complete follow-up: "+error.message);button.disabled=false;return;}
    await refreshAll();setStatus("appStatus","Follow-up marked complete.");
  });

  $("enquiriesTable").addEventListener("click",event=>{
    const btn=event.target.closest("[data-open-enquiry]"); if(!btn)return;
    state.currentEnquiry=state.enquiries.find(e=>e.id===btn.dataset.openEnquiry); if(!state.currentEnquiry)return;
    const e=state.currentEnquiry;
    $("detailContent").innerHTML='<dl class="detail-list">'+[
      ["Customer",e.customer_name],["Phone",e.phone],["Email",e.email],["Business",e.business_name],["Service",e.service],["Status",statusLabels[e.status]],["Project brief",e.project_brief],["Deliverables",e.deliverables],["Audience",e.target_audience],["Goal",e.project_goal],["Usage",e.usage],["Deadline",fmtDate(e.deadline)],["Budget",e.budget_range],["Reference",e.reference_url],["Received",new Date(e.created_at).toLocaleString()]
    ].map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v||"Not supplied")+'</dd>').join("")+'</dl>';
    $("createProjectBtn").disabled = e.status !== "approved";
    $("createProjectBtn").title = e.status === "approved" ? "Create an approved project" : "Mark this enquiry approved after customer acceptance before creating a project";
    $("detailDialog").showModal();
  });

  $("enquiriesTable").addEventListener("change",async event=>{
    const id=event.target.dataset.enquiryStatus;if(!id)return;
    const {error}=await db.from("customer_enquiries").update({status:event.target.value}).eq("id",id);
    if(error){setStatus("appStatus","Status update failed: "+error.message);await refreshAll();return;}
    await refreshAll();setStatus("appStatus","Enquiry status updated.");
  });
  $("projectsTable").addEventListener("change",async event=>{
    const id=event.target.dataset.projectStatus;if(!id)return;
    const payload={status:event.target.value,completed_at:event.target.value==="completed"?new Date().toISOString():null};
    const {error}=await db.from("projects").update(payload).eq("id",id);
    if(error){setStatus("appStatus","Project update failed: "+error.message);await refreshAll();return;}
    await refreshAll();setStatus("appStatus","Project status updated.");
  });
  $("quotesTable").addEventListener("click",event=>{
    const button=event.target.closest("[data-prepare-quote]");
    if(!button)return;
    const quote=state.quotes.find(item=>item.id===button.dataset.prepareQuote);
    if(!quote)return;
    const enquiry=state.enquiries.find(item=>item.id===quote.enquiry_id);
    const number=whatsappNumber(enquiry?.phone);
    if(!number){setStatus("appStatus","A valid customer WhatsApp number is required before preparing this quote.");return;}
    const lines=[
      "Hello "+(enquiry.customer_name||""),
      "",
      "Here is your quotation from Saeed Media Hub:",
      "Service: "+enquiry.service,
      "Quoted amount: "+money(quote.amount),
      "",
      "Scope and deliverables:",
      quote.scope,
      "",
      "Terms: "+(quote.terms||"As agreed with our team."),
      "Valid until: "+fmtDate(quote.valid_until),
      "",
      "Please review the quotation and reply if you approve or would like to discuss any detail. Work begins only after the scope, timeline and payment terms are agreed."
    ];
    const url="https://wa.me/"+number+"?text="+encodeURIComponent(lines.join("\n"));
    window.open(url,"_blank","noopener,noreferrer");
    setStatus("appStatus","WhatsApp draft prepared. Review and send it yourself, then mark the quote as Sent.");
  });

  $("quotesTable").addEventListener("change",async event=>{
    const id=event.target.dataset.quoteStatus;if(!id)return;
    const quote = state.quotes.find(item => item.id === id);
    const {error}=await db.from("quotes").update({status:event.target.value}).eq("id",id);
    if(error){setStatus("appStatus","Quote update failed: "+error.message);await refreshAll();return;}
    if (quote && ["accepted","rejected"].includes(event.target.value)) {
      const enquiryStatus = event.target.value === "accepted" ? "approved" : "declined";
      const updateResult = await db.from("customer_enquiries").update({status:enquiryStatus}).eq("id",quote.enquiry_id);
      if (updateResult.error) { setStatus("appStatus","Quote saved, but enquiry status needs a manual update: "+updateResult.error.message); await refreshAll(); return; }
    }
    await refreshAll();setStatus("appStatus","Quote status updated. Accepted quotes move the enquiry to approved.");
  });

  $("showEnquiryForm").addEventListener("click",()=>show("enquiryForm",true));
  $("cancelEnquiry").addEventListener("click",()=>{$("enquiryForm").reset();show("enquiryForm",false);});
  $("enquiryForm").addEventListener("submit",async event=>{
    event.preventDefault();setStatus("appStatus","Saving enquiry…");
    const value=id=>$(id).value.trim();
    const record={customer_name:value("eName"),phone:value("ePhone"),email:value("eEmail")||null,business_name:value("eBusiness")||null,service:value("eService"),deadline:value("eDeadline")||null,project_brief:value("eBrief"),budget_range:value("eBudget")||null,target_audience:value("eAudience")||null,source:"manual",created_by:state.user.id,assigned_to:state.user.id};
    const {error}=await db.from("customer_enquiries").insert(record);
    if(error){setStatus("appStatus","Could not save enquiry: "+error.message);return;}
    $("enquiryForm").reset();show("enquiryForm",false);await refreshAll();setStatus("appStatus","Enquiry saved.");
  });

  $("closeDetail").addEventListener("click",()=>$("detailDialog").close());
  $("createQuoteBtn").addEventListener("click",()=>{
    if(!state.currentEnquiry)return;
    $("qScope").value=state.currentEnquiry.deliverables||state.currentEnquiry.project_brief;
    $("quoteDialog").showModal();
  });
  $("quoteForm").addEventListener("submit",async event=>{
    event.preventDefault();const e=state.currentEnquiry;if(!e)return;
    setStatus("appStatus","Saving quotation…");
    const record={enquiry_id:e.id,amount:Number($("qAmount").value),scope:$("qScope").value.trim(),terms:$("qTerms").value.trim()||null,valid_until:$("qValid").value||null,created_by:state.user.id};
    const {error}=await db.from("quotes").insert(record);
    if(error){setStatus("appStatus","Could not save quote: "+error.message);return;}
    await db.from("customer_enquiries").update({status:"quoted"}).eq("id",e.id);
    $("quoteDialog").close();$("quoteForm").reset();$("detailDialog").close();await refreshAll();setStatus("appStatus","Draft quotation saved. It has not been sent to the customer.");
  });

  $("createProjectBtn").addEventListener("click",()=>{
    if(!state.currentEnquiry)return;
    if (state.currentEnquiry.status !== "approved") {
      setStatus("appStatus","A project can only be created after the customer accepts the quote and the enquiry is marked approved.");
      return;
    }
    const acceptedQuote = state.quotes.find(q => q.enquiry_id === state.currentEnquiry.id && q.status === "accepted");
    $("pName").value=state.currentEnquiry.business_name||state.currentEnquiry.service+" project";
    $("pAmount").value=acceptedQuote ? acceptedQuote.amount : "";
    $("projectDialog").showModal();
  });
  $("projectForm").addEventListener("submit",async event=>{
    event.preventDefault();const e=state.currentEnquiry;if(!e)return;
    setStatus("appStatus","Creating project record…");
    const acceptedQuote = state.quotes.find(q => q.enquiry_id === e.id && q.status === "accepted");
    const record={enquiry_id:e.id,quote_id:acceptedQuote?.id||null,project_name:$("pName").value.trim(),agreed_amount:$("pAmount").value?Number($("pAmount").value):null,start_date:$("pStart").value||null,due_date:$("pDue").value||null,created_by:state.user.id};
    const {error}=await db.from("projects").insert(record);
    if(error){setStatus("appStatus","Could not create project: "+error.message);return;}
    $("projectDialog").close();$("projectForm").reset();$("detailDialog").close();await refreshAll();setStatus("appStatus","Project record created.");
  });

  $("showPaymentForm").addEventListener("click",()=>{
    if(!state.canManage){setStatus("appStatus","Only the owner or a manager can record payments.");return;}
    $("paymentForm").reset();
    populatePaymentProjects();
    $("payReceivedAt").value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
    $("paymentDialog").showModal();
  });
  $("paymentForm").addEventListener("submit",async event=>{
    event.preventDefault();
    if(!state.canManage||!state.user)return;
    const amount=Number($("payAmount").value);
    if(!Number.isFinite(amount)||amount<=0){setStatus("appStatus","Enter a payment amount greater than zero.");return;}
    const project=state.projects.find(p=>p.id===$("payProject").value);
    if(!project){setStatus("appStatus","Choose a valid project.");return;}
    const record={project_id:project.id,amount,currency:"NGN",payment_method:$("payMethod").value,payment_reference:$("payReference").value.trim()||null,received_at:$("payReceivedAt").value?new Date($("payReceivedAt").value).toISOString():new Date().toISOString(),notes:$("payNotes").value.trim()||null,recorded_by:state.user.id};
    setStatus("appStatus","Saving payment record…");
    const {error}=await db.from("project_payments").insert(record);
    if(error){setStatus("appStatus","Could not save payment: "+error.message);return;}
    $("paymentDialog").close();$("paymentForm").reset();await refreshAll();setStatus("appStatus","Payment recorded. Revenue totals have been refreshed.");
  });

  $("showExpenseForm").addEventListener("click",()=>{
    if(!state.canManage){setStatus("appStatus","Only the owner or a manager can record project costs.");return;}
    $("expenseForm").reset();populateExpenseProjects();
    $("expenseSpentAt").value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
    $("expenseDialog").showModal();
  });
  $("expenseForm").addEventListener("submit",async event=>{
    event.preventDefault();if(!state.canManage||!state.user)return;
    const amount=Number($("expenseAmount").value);
    if(!Number.isFinite(amount)||amount<=0){setStatus("appStatus","Enter an amount greater than zero.");return;}
    const project=state.projects.find(p=>p.id===$("expenseProject").value);
    if(!project){setStatus("appStatus","Choose a valid project.");return;}
    const description=$("expenseDescription").value.trim();
    if(description.length<3){setStatus("appStatus","Add a clear expense description.");return;}
    const record={project_id:project.id,amount,currency:"NGN",category:$("expenseCategory").value,description,expense_reference:$("expenseReference").value.trim()||null,spent_at:$("expenseSpentAt").value?new Date($("expenseSpentAt").value).toISOString():new Date().toISOString(),recorded_by:state.user.id};
    setStatus("appStatus","Saving project cost…");
    const {error}=await db.from("project_expenses").insert(record);
    if(error){setStatus("appStatus","Could not save project cost: "+error.message);return;}
    $("expenseDialog").close();$("expenseForm").reset();await refreshAll();setStatus("appStatus","Project cost recorded. Financial totals refreshed.");
  });

  $("showLogForm").addEventListener("click",()=>show("logForm",true));
  $("cancelLog").addEventListener("click",()=>{ $("logForm").reset();show("logForm",false); });
  $("logForm").addEventListener("submit",async event=>{
    event.preventDefault();setStatus("appStatus","Saving communication entry…");
    const record={enquiry_id:$("logEnquiry").value,channel:$("logChannel").value,direction:$("logDirection").value,summary:$("logSummary").value.trim(),follow_up_at:$("logFollowUp").value?new Date($("logFollowUp").value).toISOString():null,logged_by:state.user.id};
    const {error}=await db.from("communication_logs").insert(record);
    if(error){setStatus("appStatus","Could not save interaction: "+error.message);return;}
    $("logForm").reset();show("logForm",false);await refreshAll();setStatus("appStatus","Communication entry saved.");
  });

  document.querySelectorAll("[data-tab]").forEach(button=>button.addEventListener("click",()=>{
    document.querySelectorAll("[data-tab]").forEach(tab=>tab.classList.toggle("active",tab===button));
    ["enquiries","projects","quotes","payments","finance","activity"].forEach(name=>show("view-"+name,name===button.dataset.tab));
  }));
  document.querySelectorAll("[data-close]").forEach(button=>button.addEventListener("click",()=>$(button.dataset.close).close()));

  const callbackParams = new URLSearchParams(window.location.search);
  const callbackHash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const callbackFlow = callbackParams.get("flow") || callbackHash.get("type");
  const isPasswordCallback = ["invite","recovery"].includes(callbackFlow);

  db.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && isPasswordCallback)) {
      show("authPanel",false); show("appPanel",false); show("passwordPanel",true);
      $("passwordHeading").textContent = callbackFlow === "invite" ? "Create your staff password" : "Reset your staff password";
      $("passwordHelp").textContent = "Choose a strong password of at least 10 characters. Your password is never shared with staff.";
    }
  });

  db.auth.getSession().then(({data,error})=>{
    if (error) { setStatus("authStatus","Could not restore your sign-in session: " + error.message); return; }
    if (isPasswordCallback && data.session) {
      show("authPanel",false); show("appPanel",false); show("passwordPanel",true);
      $("passwordHeading").textContent = callbackFlow === "invite" ? "Create your staff password" : "Reset your staff password";
    } else if (data.session) {
      initialise(data.session.user);
    }
  });
})();