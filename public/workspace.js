/* Deal Meadow: local authenticated workspace with fictional development data. */
(() => {
  'use strict';
  const english=document.documentElement.lang==='en',t=(en,es)=>english?en:es;
  const roleLabel=role=>english?role:({admin:'administrador',seller:'vendedor',viewer:'lector'}[role]||role);
  const stages = ['New', 'Contacted', 'Proposal', 'Won', 'Lost'];
  const labels = { New:t('New','Nueva'), Contacted:t('Contacted','Contactada'), Proposal:t('Proposal','Propuesta'), Won:t('Won','Ganada'), Lost:t('Lost','Perdida') };
  function activityText(item){if(['StageChange','LeadConverted','QuoteAccepted'].includes(item.kind)){const match=item.text.match(/^(.*): (New|Contacted|Proposal|Won|Lost)$/);if(match)return `${match[1]}: ${labels[match[2]]}`;}return item.text;}
  const emptyState=()=>({deals:[],contacts:[],tasks:[],quotes:[],activity:[],companies:[],leads:[],products:[],automations:[],automationRuns:[],goals:[],team:[],audit:[],me:null,metrics:null});
  let state=emptyState();
  let activeRole='viewer', selectedOrg='', memberships=[], activeDealId='';
  async function request(path, options = {}) {
    const response = await fetch(`/api/${path}`, { ...options, headers: {'Content-Type':'application/json', ...options.headers}, body: options.body ? JSON.stringify(options.body) : undefined });
    if (response.status === 401) { location.href = '/api/auth/signout'; throw new Error(t('Session expired','La sesión expiró')); }
    if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(english?(body.error || `Request failed (${response.status})`):({'Invalid data':'Datos inválidos','Not found':'No encontrado','Read-only role':'Rol de solo lectura','Organization access denied':'Acceso al espacio denegado','Administrator required':'Se requiere administrador','Record is in use; please retry':'El registro está en uso; vuelve a intentarlo','Record already exists':'Ya existe un registro con ese nombre','Lead already converted':'Este prospecto ya se convirtió','Disqualified lead cannot be converted':'Un prospecto descartado no se puede convertir','Converted lead cannot be edited':'El prospecto ya convertido no se puede editar','Company does not match opportunity':'La empresa debe coincidir con la oportunidad','Only draft quotes can be edited':'Solo se pueden editar cotizaciones en borrador','Accepted quote cannot be rejected':'Una cotización aceptada no se puede rechazar','Rejected quote cannot be accepted':'Una cotización rechazada no se puede aceptar','Owner is not a workspace member':'El responsable no pertenece a este espacio','Invalid date':'La fecha no es válida','Quote total exceeds opportunity limit':'El total supera el límite admitido para oportunidades','Opportunity has linked records':'No se puede cambiar la empresa mientras la oportunidad tenga prospectos o cotizaciones vinculados','Contacts must share company and email':'Los contactos deben compartir empresa y correo','Conflicting contact fields':'Los contactos tienen datos diferentes; edítalos antes de fusionar'}[body.error] || `No se pudo completar la solicitud (${response.status})`)); }
    if (response.status === 204) return;
    return response.json();
  }
  async function load() {
    const loadingOrg=selectedOrg;
    try {
      notify(t('Loading workspace…','Cargando espacio…'));
      const period=$('#metrics-period');const query=new URLSearchParams();
      if(period.elements.from.value)query.set('from',new Date(`${period.elements.from.value}T00:00:00.000Z`).toISOString());
      if(period.elements.to.value)query.set('to',new Date(`${period.elements.to.value}T23:59:59.999Z`).toISOString());
      if(period.elements.owner?.value)query.set('owner',period.elements.owner.value);
      const [deals,contacts,tasks,quotes,activity,me,metrics,companies,leads,products,automations,automationRuns,goals,team] = await Promise.all(['deals','contacts','tasks','quotes','activity','me',`metrics${query.size?'?'+query:''}`,'companies','leads','products','automations','automations/runs','goals','team'].map(path => request(path)));
      if(loadingOrg!==selectedOrg||me.orgId!==selectedOrg)return;
      activeRole=me.role;
      state = {
        deals: deals.map(d=>({...d,company:d.company.name,value:Number(d.value),expectedClose:d.expectedClose?.slice(0,10)||''})),
        contacts: contacts.map(c=>({...c,company:c.company.name})),
        tasks: tasks.map(t=>({...t,due:t.due?.slice(0,10) || ''})),
        quotes: quotes.map(q=>({...q,company:q.company.name,validUntil:q.validUntil?.slice(0,10)||'',description:q.lines[0]?.description || '',quantity:Number(q.lines[0]?.quantity || 1),value:Number(quoteCents(q.lines,q.discountPercent,q.taxPercent).total)/100})),
        leads:leads.map(l=>({...l,company:l.company.name,value:Number(l.value),lastContactAt:l.lastContactAt?.slice(0,10)||''})),
        companies,products,automations,automationRuns,goals,team,activity,me,metrics
      };
      document.querySelectorAll('[data-open-dialog]').forEach(b=>b.disabled=me.role==='viewer');
      $('#csv-import').disabled=me.role==='viewer';$('#users-nav').hidden=me.role!=='admin';
      const current=memberships.find(x=>x.organization.id===me.orgId);$('#settings-workspace').textContent=current?.organization.name || t('Workspace','Espacio');$('#settings-role').textContent=t(`Your role: ${me.role}`,`Tu rol: ${roleLabel(me.role)}`);
      if(me.role==='admin') {const [users,auditLog]=await Promise.all([request('users'),request('audit')]);if(loadingOrg!==selectedOrg)return;state.audit=auditLog;const list=$('#users-list');list.replaceChildren();users.forEach(u=>{const row=make('div','list-row');row.append(make('strong','',u.subject),make('span','row-meta',roleLabel(u.role)));list.append(row);});}
      if(me.role!=='admin'&&!$('[data-view="users"]').hidden)view('dashboard');
      draw(); notify(me.role === 'viewer' ? t('Read-only workspace.','Espacio de solo lectura.') : t('Workspace up to date.','Espacio actualizado.'));
    } catch(error) {if(loadingOrg===selectedOrg)notify(error.message);}
  }
  async function change(path, method, body) {const dialog=document.querySelector('dialog[open]:not(.integral-modal)');dialog?.querySelector('.request-error')?.remove();try {notify(t('Saving…','Guardando…'));await request(path,{method,body});await load();return true;} catch(error){notify(error.message);if(dialog){const message=make('p','request-error',error.message);message.setAttribute('role','alert');const actions=dialog.querySelector('.modal-actions');if(actions)actions.before(message);else dialog.append(message)}else{document.querySelector('.crm-toast-error')?.remove();const errorToast=make('div','crm-toast crm-toast-error',error.message);errorToast.setAttribute('role','alert');document.body.append(errorToast);setTimeout(()=>errorToast.remove(),5000)}return false;}}
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const money = n => new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(Number(n) || 0);
  const make = (tag, className, value) => { const el = document.createElement(tag); if (className) el.className = className; if (value != null) el.textContent = value; return el; };
  const status = $('#app-status');
  const notify = message => { if (status) status.textContent = message; };
  const empty = (root, text) => root.append(make('p', 'empty-state', text));
  // Controls share the same authenticated workspace and never introduce sample records.
  const sidebar = $('.sidebar');
  const sidebarToggle = make('button', 'sidebar-toggle', '‹');
  sidebar.id='workspace-sidebar';sidebarToggle.type='button';sidebarToggle.setAttribute('aria-controls','workspace-sidebar');sidebarToggle.setAttribute('aria-expanded','true');
  sidebarToggle.setAttribute('aria-label',t('Collapse sidebar','Contraer barra lateral'));
  sidebarToggle.title=t('Collapse sidebar','Contraer barra lateral'); sidebar.append(sidebarToggle);
  sidebarToggle.addEventListener('click',()=>{
    const collapsed=$('.app').classList.toggle('sidebar-collapsed');
    sidebarToggle.setAttribute('aria-expanded',String(!collapsed));
    sidebarToggle.setAttribute('aria-label',collapsed?t('Expand sidebar','Expandir barra lateral'):t('Collapse sidebar','Contraer barra lateral'));
    sidebarToggle.title=sidebarToggle.getAttribute('aria-label'); sidebarToggle.textContent=collapsed?'›':'‹';
  });
  $$('.side-nav .nav-item').forEach(button=>{
    if(!button.querySelector('.nav-icon')){const icon=make('span','nav-icon','⚙');icon.setAttribute('aria-hidden','true');button.prepend(icon);}
    const text=[...button.childNodes].filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join('').trim();
    [...button.childNodes].filter(node=>node.nodeType===Node.TEXT_NODE).forEach(node=>node.remove());
    const span=make('span','nav-text',text);button.append(span);button.title=text;
  });
  const searchButton=make('button','global-search-button');searchButton.type='button';
  searchButton.append(make('span','search-glyph','⌕'),make('span','search-label',t('Search workspace','Buscar en el espacio')),make('kbd','',/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K'));
  $('.topbar').append(searchButton);
  const searchDialog=make('dialog','modal search-dialog');searchDialog.setAttribute('aria-label',t('Search workspace','Buscar en el espacio'));
  const searchTop=make('div','search-dialog-top'),globalInput=make('input');globalInput.type='search';globalInput.placeholder=t('Search opportunities, contacts, tasks…','Buscar oportunidades, contactos, tareas…');globalInput.setAttribute('aria-label',t('Search all records','Buscar en todos los registros'));
  const closeSearch=make('button','icon-button','×');closeSearch.type='button';closeSearch.setAttribute('aria-label',t('Close','Cerrar'));closeSearch.addEventListener('click',()=>searchDialog.close());searchTop.append(globalInput,closeSearch);
  const searchResults=make('div','search-results');searchResults.setAttribute('aria-live','polite');searchDialog.append(searchTop,searchResults);document.body.append(searchDialog);
  function showSearch(){if(document.querySelector('dialog[open]'))return;globalInput.value='';drawSearch();searchDialog.showModal();globalInput.focus();}
  searchButton.addEventListener('click',showSearch);
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(searchDialog.open)searchDialog.close();else showSearch();}});
  function drawSearch(){
    searchResults.replaceChildren();const term=globalInput.value.trim().toLocaleLowerCase();
    const heading=make('p','search-caption',term?t('RESULTS','RESULTADOS'):t('QUICK ACTIONS','ACCIONES RÁPIDAS'));searchResults.append(heading);
    if(!term){
      const actions=[['dashboard',t('Go to overview','Ir al resumen')],['inbox',t('Go to inbox','Ir a bandeja')],['leads',t('Go to leads','Ir a prospectos')],['pipeline',t('Go to pipeline','Ir a oportunidades')],['contacts',t('Go to contacts','Ir a contactos')],['companies',t('Go to companies','Ir a empresas')],['products',t('Go to catalog','Ir al catálogo')],['tasks',t('Go to tasks','Ir a tareas')],['calendar',t('Go to calendar','Ir al calendario')],['quotes',t('Go to quotes','Ir a cotizaciones')],['communications',t('Go to communications','Ir a comunicaciones')],['automations',t('Go to automations','Ir a automatizaciones')],['reports',t('Go to reports','Ir a reportes')]];
      actions.forEach(([target,label])=>{const b=make('button','search-result',label);b.type='button';b.addEventListener('click',()=>{searchDialog.close();view(target)});searchResults.append(b)});
      if(activeRole!=='viewer'){const b=make('button','search-result',t('+ New opportunity','+ Nueva oportunidad'));b.type='button';b.addEventListener('click',()=>{searchDialog.close();view('pipeline');openDeal()});searchResults.append(b);const task=make('button','search-result',t('+ New task','+ Nueva tarea'));task.type='button';task.addEventListener('click',()=>{searchDialog.close();view('tasks');$('#task-form').reset();window.DealMeadowIntegral?.prepareForm('task');$('#task-dialog').showModal()});searchResults.append(task);}
      return;
    }
    const groups=[
      [t('Opportunity','Oportunidad'),state.deals,d=>`${d.name} ${d.company}`,d=>{view('pipeline');openDetails(d)}],
      [t('Contact','Contacto'),state.contacts,c=>`${c.name} ${c.company} ${c.email}`,c=>{view('contacts');openContact(c)}],
      [t('Task','Tarea'),state.tasks,x=>x.title,()=>view('tasks')],
      [t('Quote','Cotización'),state.quotes,x=>`${x.title} ${x.company}`,()=>view('quotes')],
      [t('Lead','Prospecto'),state.leads,x=>`${x.name} ${x.company} ${x.email||''}`,()=>view('leads')],
      [t('Company','Empresa'),state.companies,x=>x.name,()=>view('companies')],
      [t('Product or service','Producto o servicio'),state.products,x=>x.name,()=>view('products')]
    ];let count=0;
    groups.forEach(([label,items,textFor,action])=>items.filter(item=>textFor(item).toLocaleLowerCase().includes(term)).slice(0,6).forEach(item=>{
      count++;const b=make('button','search-result');b.type='button';b.append(make('span','',item.name||item.title),make('small','',label));b.addEventListener('click',()=>{searchDialog.close();action(item)});searchResults.append(b);
    }));
    if(!count)searchResults.append(make('p','empty-state',t('No matching records in this workspace.','No hay registros que coincidan en este espacio.')));
  }
  globalInput.addEventListener('input',drawSearch);
  searchDialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();searchDialog.close()}});
  const contactsTools=make('div','contacts-tools');
  const contactSearch=make('input','contact-search');contactSearch.type='search';contactSearch.placeholder=t('Search contacts','Buscar contactos');contactSearch.setAttribute('aria-label',t('Search contacts','Buscar contactos'));
  const contactSort=make('select','contact-sort');contactSort.setAttribute('aria-label',t('Sort contacts','Ordenar contactos'));
  [["name",t('Sort by name','Ordenar por nombre')],["company",t('Sort by company','Ordenar por empresa')]].forEach(([value,label])=>{const option=make('option','',label);option.value=value;contactSort.append(option)});
  contactsTools.append(contactSearch,contactSort);$('#contacts-list').before(contactsTools);contactSearch.addEventListener('input',drawLists);contactSort.addEventListener('change',drawLists);
  const contactDialog=make('dialog','modal contact-profile');contactDialog.setAttribute('aria-label',t('Contact profile','Perfil de contacto'));document.body.append(contactDialog);
  function openContact(contact){
    contactDialog.replaceChildren();const top=make('div','modal-heading'),label=make('div');label.append(make('p','eyebrow',t('CONTACT PROFILE','PERFIL DE CONTACTO')),make('h2','',contact.name));
    const close=make('button','icon-button','×');close.type='button';close.setAttribute('aria-label',t('Close','Cerrar'));close.addEventListener('click',()=>contactDialog.close());top.append(label,close);contactDialog.append(top);
    const facts=make('dl','contact-facts');[[t('Company','Empresa'),contact.company],[t('Email','Correo'),contact.email||'—'],...(contact.phone?[[t('Phone','Teléfono'),contact.phone]]:[]),...(contact.jobTitle?[[t('Job title','Cargo'),contact.jobTitle]]:[]),...(contact.location?[[t('Location','Ubicación'),contact.location]]:[])].forEach(([key,value])=>{facts.append(make('dt','',key),make('dd','',value))});contactDialog.append(facts,make('h3','',t('Opportunities at this company','Oportunidades de esta empresa')));
    const linked=state.deals.filter(d=>d.companyId===contact.companyId);if(!linked.length)contactDialog.append(make('p','empty-state',t('No opportunities for this company.','No hay oportunidades para esta empresa.')));
    linked.forEach(deal=>{const b=make('button','contact-linked');b.type='button';b.append(make('span','',deal.name),make('small','',`${labels[deal.stage]} · ${money(deal.value)}`));b.addEventListener('click',()=>{contactDialog.close();view('pipeline');openDetails(deal)});contactDialog.append(b)});
    const activities=state.activity.filter(a=>a.contactId===contact.id||(!a.contactId&&a.companyId===contact.companyId));if(activities.length){contactDialog.append(make('h3','',t('Recent activity for this company','Actividad reciente de esta empresa')));activities.slice(0,6).forEach(a=>contactDialog.append(make('p','profile-activity',activityText(a))));}
    contactDialog.showModal();
  }
  const taskControls=make('div','task-controls');taskControls.setAttribute('role','group');taskControls.setAttribute('aria-label',t('Task view','Vista de tareas'));
  let taskLayout='list',calendarMonth=new Date();calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),1);
  [['list',t('List','Lista')],['board',t('Board','Tablero')],['calendar',t('Calendar','Calendario')]].forEach(([mode,label])=>{const b=make('button','',label);b.type='button';b.dataset.taskLayout=mode;b.setAttribute('aria-pressed',String(mode===taskLayout));b.addEventListener('click',()=>{taskLayout=mode;taskControls.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));drawLists()});taskControls.append(b)});
  $('#tasks-list').before(taskControls);
  const metricPending=make('article','metric-card');metricPending.append(make('div','metric-top',t('Pending tasks','Tareas pendientes')),make('strong','','—'),make('p','',t('Across this workspace','En este espacio')));$('.metrics').append(metricPending);
  let activeView='dashboard';
  function syncLanguage(){const link=$('.language-switch');if(!link)return;const target=new URL(link.getAttribute('href'),location.href);target.searchParams.set('view',activeView);link.setAttribute('href',target.pathname+target.search);}
  function view(name) {
    activeView=name;
    $$('[data-view]').forEach(el => { el.hidden = el.dataset.view !== name; });
    $$('[data-view-target]').forEach(el => { const active = el.dataset.viewTarget === name; el.classList.toggle('active', active); if (active && el.closest('nav')) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); });
    $('#current-view').textContent = ({ dashboard:t('Overview','Resumen'), pipeline:t('Pipeline','Oportunidades'), contacts:t('Contacts','Contactos'), tasks:t('Tasks','Tareas'), quotes:t('Quotes','Cotizaciones'), users:t('Access management','Gestión de accesos'), settings:t('Settings','Ajustes'), inbox:t('Inbox','Bandeja'), leads:t('Leads','Prospectos'), companies:t('Companies','Empresas'), products:t('Products and services','Productos y servicios'), calendar:t('Calendar','Calendario'), communications:t('Communications','Comunicaciones'), automations:t('Automations','Automatizaciones'), reports:t('Reports','Reportes'), relationships:t('Relationship map','Mapa de relaciones'), team:t('Team','Equipo') })[name];
    syncLanguage();
  }
  function drawMetrics() {
    const m=state.metrics;
    $('#metric-open').textContent=m?money(m.openValue):'—';
    $('#metric-won').textContent=m?money(m.wonValue):'—';
    $('#metric-conversion').textContent=m?.conversion!=null?`${Math.round(m.conversion*100)}%`:'—';
    metricPending.querySelector('strong').textContent=m?String(state.tasks.filter(task=>!task.done).length):'—';
    const form=$('#metrics-period');const from=form.elements.from.value,to=form.elements.to.value;
    const periodDeals=state.deals.filter(d=>{const date=d.createdAt.slice(0,10);return (!from||date>=from)&&(!to||date<=to)&&(!form.elements.owner?.value||d.ownerSubject===form.elements.owner.value)});
    const summary = $('#dashboard-stages'); summary.replaceChildren();
    stages.forEach(stage => { const count=periodDeals.filter(d=>d.stage===stage).length;const row=make('div','stage-row');const bar=make('span','stage-bar');const fill=make('span','stage-fill');fill.style.width=`${periodDeals.length&&count?Math.max(4,count/periodDeals.length*100):0}%`;bar.append(fill);row.append(make('span','stage-name',labels[stage]),bar,make('strong','stage-count',String(count)));summary.append(row); });
  }
  let pipelineLayout = 'board', draggedDeal=null;
  function drawDeals() {
    const board = $('#pipeline-board'); board.replaceChildren();
    const term = $('#deal-search').value.trim().toLocaleLowerCase();
    const filter = $('#stage-filter').value;
    const table = $('#pipeline-list'); table.replaceChildren();
    const visibleDeals = state.deals.filter(d => (!filter || filter === 'all' || d.stage === filter) && `${d.name} ${d.company}`.toLocaleLowerCase().includes(term));
    if (!visibleDeals.length) empty(table, t('No matching opportunities.','No hay oportunidades que coincidan.'));
    visibleDeals.forEach(deal => {
      const row = make('article', 'opportunity-row');
      const info = make('div', 'opportunity-info'); info.append(make('h3', '', deal.name), make('p', '', deal.company));
      const amount = make('strong', 'opportunity-value', money(deal.value));
      const select = make('select', 'stage-select'); select.disabled=activeRole==='viewer'; select.setAttribute('aria-label', t(`Stage of ${deal.name}`,`Etapa de ${deal.name}`));
      stages.forEach(stage => { const option = make('option', '', labels[stage]); option.value = stage; option.selected = stage === deal.stage; select.append(option); });
      select.addEventListener('change', async () => {const next=select.value;if (!await change(`deals/${deal.id}/stage`, 'PATCH', {stage:next})) select.value=deal.stage;else if(next==='Won'&&deal.stage!=='Won')window.DealMeadowIntegral?.announceWon(); });
      const edit = make('button', 'text-button', t('Edit','Editar')); edit.type = 'button'; edit.setAttribute('aria-label', t(`Edit ${deal.name}`,`Editar ${deal.name}`)); edit.addEventListener('click', () => openDeal(deal));
      const details=make('button','text-button',t('Details','Detalles'));details.type='button';details.addEventListener('click',()=>openDetails(deal));edit.disabled=activeRole==='viewer';row.append(info, amount, select, details, edit); table.append(row);
    });
    board.hidden = pipelineLayout !== 'board'; table.hidden = pipelineLayout !== 'list';
    stages.filter(stage => !filter || filter === 'all' || filter === stage).forEach(stage => {
      const column = make('section', 'pipeline-column'); column.dataset.stage=stage;
      column.addEventListener('dragover',e=>{if(draggedDeal && activeRole!=='viewer' && draggedDeal.org===selectedOrg){e.preventDefault();e.dataTransfer.dropEffect='move';column.classList.add('drop-target')}});
      column.addEventListener('dragleave',e=>{if(!column.contains(e.relatedTarget))column.classList.remove('drop-target')});
      column.addEventListener('drop',async e=>{e.preventDefault();column.classList.remove('drop-target');const moving=draggedDeal;draggedDeal=null;if(!moving||moving.org!==selectedOrg||activeRole==='viewer'||moving.stage===stage)return;if(await change(`deals/${moving.id}/stage`,'PATCH',{stage})&&stage==='Won')window.DealMeadowIntegral?.announceWon()});
      const matches = state.deals.filter(d => d.stage === stage && `${d.name} ${d.company}`.toLocaleLowerCase().includes(term));
      const head = make('div', 'column-heading');
      head.append(make('h3', '', labels[stage]), make('span', 'stage-count', String(matches.length)));
      column.append(head);
      const sum = matches.reduce((total, deal) => total + Number(deal.value), 0);
      column.append(make('p', 'column-total', money(sum)));
      if (!matches.length) empty(column, term ? t('No matching opportunities.','No hay oportunidades que coincidan.') : t('No opportunities yet.','Aún no hay oportunidades.'));
      matches.forEach(deal => {
        const card = make('article', 'deal-card');card.draggable=activeRole!=='viewer';card.dataset.dealId=deal.id;
        card.addEventListener('dragstart',e=>{if(activeRole==='viewer')return;draggedDeal={id:deal.id,org:selectedOrg,stage:deal.stage};e.dataTransfer.setData('text/plain',deal.id);e.dataTransfer.effectAllowed='move';card.classList.add('is-dragging')});
        card.addEventListener('dragend',()=>{draggedDeal=null;card.classList.remove('is-dragging');$$('.drop-target').forEach(x=>x.classList.remove('drop-target'))});
        card.append(make('h4', 'deal-name', deal.name), make('p', 'deal-company', deal.company), make('strong', 'deal-value', money(deal.value)));
        const row = make('div', 'deal-actions');
        const select = make('select', 'stage-select'); select.disabled=activeRole==='viewer'; select.setAttribute('aria-label', t(`Stage of ${deal.name}`,`Etapa de ${deal.name}`));
        stages.forEach(s => { const option = make('option', '', labels[s]); option.value = s; option.selected = s === deal.stage; select.append(option); });
        select.addEventListener('change', async () => {const next=select.value;if (!await change(`deals/${deal.id}/stage`, 'PATCH', {stage:next})) select.value=deal.stage;else if(next==='Won'&&deal.stage!=='Won')window.DealMeadowIntegral?.announceWon(); });
        const edit = make('button', 'text-button', t('Edit','Editar')); edit.type = 'button'; edit.setAttribute('aria-label', t(`Edit ${deal.name}`,`Editar ${deal.name}`));
        edit.addEventListener('click', () => openDeal(deal));
        const details=make('button','text-button',t('Details','Detalles'));details.type='button';details.addEventListener('click',()=>openDetails(deal));edit.disabled=activeRole==='viewer';row.append(select, details, edit); card.append(row); column.append(card);
      });
      board.append(column);
    });
  }
  function editRecord(type, record) {
    const form = $(`#${type}-form`); form.reset();window.DealMeadowIntegral?.prepareForm(type);
    Object.entries(record).forEach(([key, value]) => { const field = form.elements.namedItem(key); if (field && key !== 'done') field.value = value ?? ''; }); if(type==='quote') renderQuoteLines(record.lines);
    $(`#${type}-dialog`).showModal();
  }
  function recordActions(type, record, label) {
    const actions = make('div', 'record-actions');
    if(activeRole==='viewer'||(type==='quote'&&record.status!=='Draft'))return actions;
    const edit = make('button', 'text-button', t('Edit','Editar')); edit.type = 'button'; edit.setAttribute('aria-label', t(`Edit ${label}`,`Editar ${label}`)); edit.addEventListener('click', () => editRecord(type, record));
    const remove = make('button', 'text-button', t('Delete','Eliminar')); remove.type = 'button'; remove.setAttribute('aria-label', t(`Delete ${label}`,`Eliminar ${label}`));
    remove.addEventListener('click', async () => { if (!confirm(t(`Delete ${label}?`,`¿Eliminar ${label}?`))) return; const collection = { contact: 'contacts', task: 'tasks', quote: 'quotes' }[type]; await change(`${collection}/${record.id}`,'DELETE'); });
    actions.append(edit, remove); return actions;
  }
  function drawLists() {
    const contacts = $('#contacts-list'); contacts.replaceChildren();
    const term=contactSearch.value.trim().toLocaleLowerCase();const matches=state.contacts.filter(c=>`${c.name} ${c.company} ${c.email}`.toLocaleLowerCase().includes(term)).sort((a,b)=>a[contactSort.value].localeCompare(b[contactSort.value]));
    if(!matches.length)empty(contacts,term?t('No matching contacts.','No hay contactos que coincidan.'):t('No contacts yet.','Aún no hay contactos.'));
    else {
      const wrap=make('div','contact-table-wrap'),table=make('table','contact-table'),head=make('thead'),headRow=make('tr');
      [t('Name','Nombre'),t('Company','Empresa'),t('Email','Correo'),t('Actions','Acciones')].forEach(value=>{const th=make('th','',value);th.scope='col';headRow.append(th)});head.append(headRow);const body=make('tbody');
      matches.forEach(contact=>{const row=make('tr','contact-row'),name=make('td'),profile=make('button','contact-name');profile.type='button';const initials=contact.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toLocaleUpperCase();profile.append(make('span','contact-avatar',initials),make('span','',contact.name));profile.addEventListener('click',()=>openContact(contact));name.append(profile);const company=make('td','',contact.company),email=make('td','',contact.email||t('No email','Sin correo')),actions=make('td');actions.append(recordActions('contact',contact,contact.name));row.append(name,company,email,actions);body.append(row)});
      table.append(head,body);wrap.append(table);contacts.append(wrap);
    }
    const tasks=$('#tasks-list');tasks.replaceChildren();
    const taskItem=task=>{const item=make('div','list-row task-row');const input=make('input');input.type='checkbox';input.disabled=activeRole==='viewer';input.checked=!!task.done;input.setAttribute('aria-label',t(`Complete ${task.title}`,`Completar ${task.title}`));
      input.addEventListener('change',async()=>{if(!await change(`tasks/${task.id}`,'PUT',{title:task.title,due:task.due||null,done:input.checked}))input.checked=task.done});
      const detail=make('span','task-details');detail.append(make('strong','',task.title),make('small','',task.due?t(`Due: ${task.due}`,`Fecha límite: ${task.due}`):t('No date','Sin fecha')));item.append(input,detail,make('span','row-meta',task.done?t('Completed','Completada'):t('Pending','Pendiente')),recordActions('task',task,task.title));return item};
    if(taskLayout==='list'){if(!state.tasks.length)empty(tasks,t('No tasks yet.','Aún no hay tareas.'));state.tasks.forEach(task=>tasks.append(taskItem(task)))}
    if(taskLayout==='board'){const board=make('div','task-board');[false,true].forEach(done=>{const lane=make('section','task-lane');const matches=state.tasks.filter(task=>!!task.done===done);const header=make('div','task-lane-title');header.append(make('h3','',done?t('Completed','Completadas'):t('Pending','Pendientes')),make('span','',String(matches.length)));lane.append(header);if(!matches.length)empty(lane,t('No tasks here.','No hay tareas aquí.'));matches.forEach(task=>lane.append(taskItem(task)));board.append(lane)});tasks.append(board)}
    if(taskLayout==='calendar'){
      const bar=make('div','calendar-header'),prev=make('button','button ghost','‹'),next=make('button','button ghost','›');prev.type=next.type='button';prev.setAttribute('aria-label',t('Previous month','Mes anterior'));next.setAttribute('aria-label',t('Next month','Mes siguiente'));
      prev.addEventListener('click',()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);drawLists()});next.addEventListener('click',()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);drawLists()});bar.append(prev,make('strong','',new Intl.DateTimeFormat(english?'en':'es',{month:'long',year:'numeric'}).format(calendarMonth)),next);tasks.append(bar);
      const grid=make('div','calendar-grid');const weekdays=english?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];weekdays.forEach(day=>grid.append(make('span','calendar-weekday',day)));
      const year=calendarMonth.getFullYear(),month=calendarMonth.getMonth(),offset=(new Date(year,month,1).getDay()+6)%7,days=new Date(year,month+1,0).getDate();for(let i=0;i<offset;i++)grid.append(make('span','calendar-blank'));
      for(let day=1;day<=days;day++){const cell=make('div','calendar-day');cell.append(make('strong','',String(day)));const key=`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;state.tasks.filter(task=>task.due===key).forEach(task=>{const label=make('span',`calendar-task${task.done?' completed':''}`,task.title);if(task.done)label.append(make('span','sr-only',t(' — completed',' — completada')));cell.append(label)});grid.append(cell)}tasks.append(grid);
      const undated=state.tasks.filter(task=>!task.due);if(undated.length){tasks.append(make('h3','calendar-undated',t('No date','Sin fecha')));undated.forEach(task=>tasks.append(taskItem(task)))}
    }
    const quotes = $('#quotes-list'); quotes.replaceChildren();
    if (!state.quotes.length) empty(quotes, t('No example quotes yet.','Aún no hay cotizaciones de ejemplo.'));
    state.quotes.forEach(quote => {
      const item = make('div', 'list-row'); const details = make('div'); details.append(make('strong', '', quote.title), make('p', '', quote.company));
      const download = make('a', 'text-button', t('Download PDF','Descargar PDF')); download.href=`/api/quotes/${quote.id}/pdf${english?'':'?lang=es'}`; item.append(details, make('strong', '', money(quote.value)), download, recordActions('quote', quote, quote.title));window.DealMeadowIntegral?.quoteActions(quote,item);quotes.append(item);
    });
    const activity = $('#activity-list'); activity.replaceChildren();
    if(!state.activity.length)empty(activity,t('Your changes will appear here.','Tus cambios aparecerán aquí.'));
    state.activity.slice(0,8).forEach(item => activity.append(make('p', '', activityText(item))));
  }
  function draw() { drawMetrics(); drawDeals(); drawLists();window.DealMeadowIntegral?.draw(); }
  function openDeal(deal) {
    const form = $('#deal-form'); form.reset();
    window.DealMeadowIntegral?.prepareForm('deal');
    ['id','name','company','value','stage','probability','expectedClose','ownerSubject','lossReason'].forEach(field=>{if(form.elements[field])form.elements[field].value=deal?.[field]??(field==='stage'?'New':'')});
    $('#deal-dialog').showModal();
  }
  function openDetails(deal) {
    activeDealId=deal.id;$('#detail-title').textContent=deal.name;$('#detail-meta').textContent=`${deal.company} · ${labels[deal.stage]} · ${money(deal.value)}`;
    $('#note-form').hidden=activeRole==='viewer';$('#delete-deal').hidden=activeRole==='viewer';$('#detail-status').textContent='';drawDetailHistory();$('#detail-dialog').showModal();
  }
  function drawDetailHistory(){const list=$('#detail-history');list.replaceChildren();const items=state.activity.filter(a=>a.dealId===activeDealId);if(!items.length)empty(list,t('No notes or history yet.','Aún no hay notas ni historial.'));items.forEach(a=>{const row=make('p','',activityText(a));list.append(row);});}
  async function loadOrganizations(){memberships=await request('organizations');const current=await request('workspace');selectedOrg=current.selected;const picker=$('#workspace-select');picker.replaceChildren();memberships.forEach(item=>{const option=make('option','',item.organization.name);option.value=item.organization.id;option.selected=option.value===selectedOrg;picker.append(option)});}
  function clearWorkspaceData(){state=emptyState();activeRole='viewer';$$('[data-open-dialog]').forEach(b=>b.disabled=true);$('#csv-import').disabled=true;$('#users-nav').hidden=true;$('#users-list').replaceChildren();$('#settings-workspace').textContent=t('Workspace','Espacio');$('#settings-role').textContent='';view('dashboard');draw();}
  $('#workspace-select').addEventListener('change',async e=>{const picker=e.target,previous=selectedOrg,next=picker.value;picker.disabled=true;notify(t('Switching workspace…','Cambiando de espacio…'));try{await request('workspace',{method:'POST',body:{orgId:next}});selectedOrg=next;clearWorkspaceData();await load();}catch(error){picker.value=previous;notify(error.message);}finally{picker.disabled=false;}});
  $('#new-workspace').addEventListener('click',()=>{$('#workspace-form').reset();$('#workspace-dialog').showModal();});
  $('#workspace-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{const created=await request('organizations',{method:'POST',body:{name:form.elements.name.value}});await request('workspace',{method:'POST',body:{orgId:created.id}});selectedOrg=created.id;clearWorkspaceData();await loadOrganizations();form.closest('dialog').close();await load();}catch(error){notify(error.message);}});
  $('#member-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget;if(await change('users','POST',{subject:f.elements.subject.value,role:f.elements.role.value}))f.reset();});
  $('#note-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await request('activity',{method:'POST',body:{dealId:activeDealId,text:form.elements.text.value}});form.reset();await load();drawDetailHistory();}catch(error){notify(error.message);}});
  $('#delete-deal').addEventListener('click',async e=>{
    const button=e.currentTarget;
    if(!activeDealId||activeRole==='viewer'||!confirm(t('Delete this opportunity? Its notes and quotes will remain in this workspace.','¿Eliminar esta oportunidad? Sus notas y cotizaciones permanecerán en este espacio.')))return;
    button.disabled=true;$('#detail-status').textContent=t('Deleting…','Eliminando…');
    try {
      await request(`deals/${activeDealId}`,{method:'DELETE'});
      $('#detail-dialog').close();activeDealId='';await load();
      notify(t('Opportunity deleted. Notes and quotes remain in this workspace.','Oportunidad eliminada. Las notas y cotizaciones permanecen en este espacio.'));
    } catch(error) { $('#detail-status').textContent=error.message; }
    finally { button.disabled=false; }
  });
  $('#metrics-period').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget;if(f.elements.from.value&&f.elements.to.value&&f.elements.from.value>f.elements.to.value){notify(t('The start date must be before the end date.','La fecha inicial debe ser anterior a la final.'));return;}await load();});
  $$('[data-view-target]').forEach(button => button.addEventListener('click', () => view(button.dataset.viewTarget)));
  $$('[data-open-dialog]').forEach(button => button.addEventListener('click', () => {
    const type = button.dataset.openDialog;
    if (type === 'deal') openDeal(); else { $(`#${type}-form`).reset();window.DealMeadowIntegral?.prepareForm(type);if(type==='quote') renderQuoteLines(); $(`#${type}-dialog`).showModal(); }
  }));
  $$('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
  $$('[data-layout]').forEach(button => button.addEventListener('click', () => { pipelineLayout = button.dataset.layout; $$('[data-layout]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); drawDeals(); }));
  $('#deal-search').addEventListener('input', drawDeals);
  $('#stage-filter').addEventListener('change', drawDeals);
  $('#deal-form').addEventListener('submit', async e => {
    e.preventDefault(); const f=e.currentTarget; const id=f.elements.id.value;
    const body={name:f.elements.name.value,company:f.elements.company.value,value:Number(f.elements.value.value),stage:f.elements.stage.value,probability:f.elements.probability?.value?Number(f.elements.probability.value):null,expectedClose:f.elements.expectedClose?.value||null,ownerSubject:f.elements.ownerSubject?.value||null,lossReason:f.elements.lossReason?.value||null};
    if(await change(id?`deals/${id}`:'deals',id?'PUT':'POST',body)) f.closest('dialog').close();
  });
  $('#contact-form').addEventListener('submit', async e => {
    e.preventDefault(); const f=e.currentTarget; const id=f.elements.id.value;
    const body={name:f.elements.name.value,company:f.elements.company.value,email:f.elements.email.value,phone:f.elements.phone?.value||null,jobTitle:f.elements.jobTitle?.value||null,location:f.elements.location?.value||null};
    if(await change(id?`contacts/${id}`:'contacts',id?'PUT':'POST',body)) f.closest('dialog').close();
  });
  $('#task-form').addEventListener('submit', async e => {
    e.preventDefault(); const f=e.currentTarget; const id=f.elements.id.value;
    const body={title:f.elements.title.value,due:f.elements.due.value||null,done:state.tasks.find(t=>t.id===id)?.done||false,kind:f.elements.kind?.value||'FollowUp',priority:f.elements.priority?.value||'Normal',recurrence:f.elements.recurrence?.value||'None',ownerSubject:f.elements.ownerSubject?.value||null,dealId:f.elements.dealId?.value||null};
    if(await change(id?`tasks/${id}`:'tasks',id?'PUT':'POST',body)) f.closest('dialog').close();
  });
  $('#quote-form').addEventListener('submit', async e => {
    e.preventDefault(); const f=e.currentTarget; const id=f.elements.id.value;
    const lines=[...$('#quote-lines').querySelectorAll('.quote-line')].map(row=>({description:row.querySelector('[name=description]').value,quantity:Number(row.querySelector('[name=quantity]').value),unitPrice:Number(row.querySelector('[name=unitPrice]').value)}));
    const body={title:f.elements.title.value,company:f.elements.company.value,dealId:f.elements.dealId?.value||null,validUntil:f.elements.validUntil?.value||null,terms:f.elements.terms?.value||null,discountPercent:Number(f.elements.discountPercent?.value||0),taxPercent:Number(f.elements.taxPercent?.value||0),lines};
    if(await change(id?`quotes/${id}`:'quotes',id?'PUT':'POST',body)) f.closest('dialog').close();
  });
  function addQuoteLine(line={}) {
    const row=make('div','quote-line');window.DealMeadowIntegral?.addCatalogPicker(row);
    for(const [label,name,type,value,min] of [[t('Description','Descripción'),'description','text',line.description || '',null],[t('Quantity','Cantidad'),'quantity','number',line.quantity || 1,'0.01'],[t('Unit price (USD)','Precio unitario (USD)'),'unitPrice','number',line.unitPrice || 0,'0']]) {
      const wrapper=make('label','',label);const input=make('input');input.name=name;input.type=type;input.required=true;input.value=value;if(min!==null){input.min=min;input.step='0.01';}wrapper.append(input);row.append(wrapper);
    }
    const remove=make('button','text-button',t('Remove line','Quitar línea'));remove.type='button';remove.addEventListener('click',()=>{if($('#quote-lines').children.length>1){row.remove();updateQuoteTotal()}});row.append(remove);$('#quote-lines').append(row);updateQuoteTotal();
  }
  const quoteTotal=make('p','quote-total');quoteTotal.setAttribute('aria-live','polite');$('#add-quote-line').after(quoteTotal);
  // The server rounds each decimal line to cents with HALF_UP; use integer arithmetic here too.
  function cents(value){const match=String(value||'0').match(/^(\d+)(?:\.(\d{0,2}))?$/);return match?BigInt(match[1])*100n+BigInt((match[2]||'').padEnd(2,'0')):0n;}
  function quoteCents(lines,discount=0,tax=0){const subtotal=lines.reduce((sum,l)=>sum+(cents(l.quantity)*cents(l.unitPrice)+50n)/100n,0n);const deduction=(subtotal*cents(discount)+5000n)/10000n;const taxable=subtotal-deduction;const charge=(taxable*cents(tax)+5000n)/10000n;return {subtotal,discount:deduction,tax:charge,total:taxable+charge};}
  function updateQuoteTotal(){const lines=$$('#quote-lines .quote-line').map(row=>({quantity:row.querySelector('[name=quantity]').value,unitPrice:row.querySelector('[name=unitPrice]').value}));const form=$('#quote-form');const totals=quoteCents(lines,form.elements.discountPercent?.value||0,form.elements.taxPercent?.value||0);const formatted=amount=>`USD ${amount/100n}.${(amount%100n).toString().padStart(2,'0')}`;quoteTotal.textContent=`${t('Subtotal','Subtotal')}: ${formatted(totals.subtotal)} · ${t('Discount','Descuento')}: ${formatted(totals.discount)} · ${t('Tax','Impuesto')}: ${formatted(totals.tax)} · Total: ${formatted(totals.total)}`;}
  $('#quote-lines').addEventListener('input',updateQuoteTotal);$('#quote-form').addEventListener('input',updateQuoteTotal);
  function renderQuoteLines(lines) {$('#quote-lines').replaceChildren();(lines?.length?lines:[{}]).forEach(addQuoteLine);updateQuoteTotal();}
  $('#add-quote-line').addEventListener('click',()=>addQuoteLine());
  $('#csv-import').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const csv=await file.text();await change('contacts/import','POST',{csv});}catch(err){notify(err.message);}e.target.value='';});
  $('#refresh-data').addEventListener('click', load);
  $$('[data-open-dialog]').forEach(b=>b.disabled=true);$('#csv-import').disabled=true;
  document.documentElement.classList.add('js-ready');
  const requestedView=new URLSearchParams(location.search).get('view');
  const initialView=['dashboard','pipeline','contacts','tasks','quotes','users','settings','inbox','leads','companies','products','calendar','communications','automations','reports','relationships','team'].includes(requestedView)?requestedView:'dashboard';
  window.DealMeadow={get state(){return state},get role(){return activeRole},get activeView(){return activeView},get selectedOrg(){return selectedOrg},t,make,money,$,$$,empty,request,change,load,view,openDeal,openDetails,openContact,updateQuoteTotal,quoteCents,activityText};
  view(initialView); loadOrganizations().then(load).catch(error=>notify(error.message));
})();
