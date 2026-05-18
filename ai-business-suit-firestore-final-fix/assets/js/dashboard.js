import { auth, db } from './firebase-config.js';
import { onAuthStateChanged, signOut, updateProfile } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  setDoc
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const content = $('#appContent');
const modalRoot = $('#modalRoot');
const state = {
  user: null,
  view: location.hash?.replace('#','') || 'overview',
  data: {
    leads: [], customers: [], employees: [], leaveRequests: [], projects: [], tasks: [], invoices: [], reports: [], activities: []
  },
  usingLocal: false,
  charts: {},
  settings: {
    company: localStorage.getItem('abs_company') || 'AI Business Suit',
    aiUrl: localStorage.getItem('abs_ai_url') || 'http://localhost:8787/api/ai',
    currency: localStorage.getItem('abs_currency') || '₹'
  },
  subscriptions: []
};

const USER_DATA_COLLECTIONS = [
  'leads',
  'customers',
  'employees',
  'leaveRequests',
  'projects',
  'tasks',
  'invoices',
  'reports',
  'activities'
];

function isSystemDoc(row = {}) {
  return row.id === '_init' || row._system === true;
}

function getFirebaseDebugInfo() {
  return {
    signedIn: Boolean(state.user),
    uid: state.user?.uid || null,
    email: state.user?.email || null,
    projectId: db.app?.options?.projectId || null,
    authDomain: db.app?.options?.authDomain || null,
    path: state.user ? `users/${state.user.uid}` : 'not logged in'
  };
}

const titles = {
  overview: ['Overview', 'Live KPIs, activity and module summaries'],
  ai: ['AI Agent', 'Ask your business assistant to summarize and automate'],
  crm: ['CRM', 'Manage leads, customers and sales pipeline'],
  hrms: ['HRMS', 'Manage employees, leave requests and workforce data'],
  projects: ['PMS', 'Projects, tasks and delivery workflow'],
  analytics: ['Analytics', 'Charts, reports and exportable insights'],
  billing: ['Billing', 'Invoices, subscriptions and revenue tracking'],
  settings: ['Settings', 'Workspace, AI endpoint and account controls']
};

const schemas = {
  leads: {
    title: 'Lead', plural: 'Leads', icon: '🧲', search: ['name','company','email','stage'],
    fields: [
      { key:'name', label:'Lead Name', type:'text', required:true, placeholder:'Ananya Rao' },
      { key:'company', label:'Company', type:'text', required:true, placeholder:'Acme Technologies' },
      { key:'email', label:'Email', type:'email', required:true, placeholder:'lead@company.com' },
      { key:'phone', label:'Phone', type:'text', placeholder:'+91 98765 43210' },
      { key:'value', label:'Deal Value', type:'number', required:true, placeholder:'150000' },
      { key:'stage', label:'Stage', type:'select', options:['New','Qualified','Proposal','Won','Lost'], required:true },
      { key:'source', label:'Source', type:'select', options:['Website','Referral','LinkedIn','Google Ads','Cold Email','Event'] },
      { key:'score', label:'AI Score', type:'number', placeholder:'82' },
      { key:'notes', label:'Notes', type:'textarea', full:true, placeholder:'Requirement, timeline, objections...' }
    ],
    columns: [
      { key:'name', label:'Lead' }, { key:'company', label:'Company' }, { key:'stage', label:'Stage', badge:true }, { key:'value', label:'Value', money:true }, { key:'score', label:'Score' }, { key:'email', label:'Email' }
    ]
  },
  customers: {
    title: 'Customer', plural: 'Customers', icon: '🏢', search: ['name','email','plan','status'],
    fields: [
      { key:'name', label:'Customer Name', type:'text', required:true },
      { key:'email', label:'Email', type:'email', required:true },
      { key:'company', label:'Company', type:'text', required:true },
      { key:'plan', label:'Plan', type:'select', options:['Starter','Pro','Enterprise'] },
      { key:'status', label:'Status', type:'select', options:['Active','Trial','At Risk','Paused'] },
      { key:'mrr', label:'Monthly Revenue', type:'number', placeholder:'25000' },
      { key:'renewalDate', label:'Renewal Date', type:'date' },
      { key:'notes', label:'Notes', type:'textarea', full:true }
    ],
    columns: [
      { key:'name', label:'Customer' }, { key:'company', label:'Company' }, { key:'plan', label:'Plan', badge:true }, { key:'status', label:'Status', badge:true }, { key:'mrr', label:'MRR', money:true }, { key:'renewalDate', label:'Renewal' }
    ]
  },
  employees: {
    title: 'Employee', plural: 'Employees', icon: '👥', search: ['name','role','department','status'],
    fields: [
      { key:'name', label:'Employee Name', type:'text', required:true },
      { key:'email', label:'Email', type:'email', required:true },
      { key:'role', label:'Role', type:'text', required:true, placeholder:'Sales Manager' },
      { key:'department', label:'Department', type:'select', options:['Sales','Marketing','HR','Engineering','Design','Finance','Operations'] },
      { key:'status', label:'Status', type:'select', options:['Active','Onboarding','On Leave','Inactive'] },
      { key:'salary', label:'Salary', type:'number' },
      { key:'joiningDate', label:'Joining Date', type:'date' },
      { key:'notes', label:'Notes', type:'textarea', full:true }
    ],
    columns: [
      { key:'name', label:'Employee' }, { key:'role', label:'Role' }, { key:'department', label:'Department', badge:true }, { key:'status', label:'Status', badge:true }, { key:'salary', label:'Salary', money:true }, { key:'email', label:'Email' }
    ]
  },
  leaveRequests: {
    title: 'Leave Request', plural: 'Leave Requests', icon: '🌴', search: ['employeeName','type','status'],
    fields: [
      { key:'employeeName', label:'Employee Name', type:'text', required:true },
      { key:'type', label:'Leave Type', type:'select', options:['Casual','Sick','Earned','Work From Home','Emergency'] },
      { key:'startDate', label:'Start Date', type:'date', required:true },
      { key:'endDate', label:'End Date', type:'date', required:true },
      { key:'status', label:'Status', type:'select', options:['Pending','Approved','Rejected'] },
      { key:'reason', label:'Reason', type:'textarea', full:true }
    ],
    columns: [
      { key:'employeeName', label:'Employee' }, { key:'type', label:'Type', badge:true }, { key:'startDate', label:'Start' }, { key:'endDate', label:'End' }, { key:'status', label:'Status', badge:true }
    ]
  },
  projects: {
    title: 'Project', plural: 'Projects', icon: '🚀', search: ['name','owner','status','client'],
    fields: [
      { key:'name', label:'Project Name', type:'text', required:true },
      { key:'client', label:'Client', type:'text', required:true },
      { key:'owner', label:'Owner', type:'text', required:true },
      { key:'status', label:'Status', type:'select', options:['Planning','Active','Review','Completed','Blocked'] },
      { key:'deadline', label:'Deadline', type:'date' },
      { key:'budget', label:'Budget', type:'number' },
      { key:'progress', label:'Progress %', type:'number', placeholder:'65' },
      { key:'summary', label:'Summary', type:'textarea', full:true }
    ],
    columns: [
      { key:'name', label:'Project' }, { key:'client', label:'Client' }, { key:'owner', label:'Owner' }, { key:'status', label:'Status', badge:true }, { key:'progress', label:'Progress' }, { key:'deadline', label:'Deadline' }
    ]
  },
  tasks: {
    title: 'Task', plural: 'Tasks', icon: '✅', search: ['title','project','assignee','status','priority'],
    fields: [
      { key:'title', label:'Task Title', type:'text', required:true },
      { key:'project', label:'Project', type:'text', required:true },
      { key:'assignee', label:'Assignee', type:'text' },
      { key:'priority', label:'Priority', type:'select', options:['Low','Medium','High','Critical'] },
      { key:'status', label:'Status', type:'select', options:['Backlog','In Progress','Review','Done'] },
      { key:'dueDate', label:'Due Date', type:'date' },
      { key:'description', label:'Description', type:'textarea', full:true }
    ],
    columns: [
      { key:'title', label:'Task' }, { key:'project', label:'Project' }, { key:'assignee', label:'Assignee' }, { key:'priority', label:'Priority', badge:true }, { key:'status', label:'Status', badge:true }, { key:'dueDate', label:'Due' }
    ]
  },
  invoices: {
    title: 'Invoice', plural: 'Invoices', icon: '💳', search: ['customer','status','invoiceNo'],
    fields: [
      { key:'invoiceNo', label:'Invoice No', type:'text', required:true, placeholder:'INV-1001' },
      { key:'customer', label:'Customer', type:'text', required:true },
      { key:'amount', label:'Amount', type:'number', required:true },
      { key:'status', label:'Status', type:'select', options:['Draft','Sent','Paid','Overdue','Cancelled'] },
      { key:'dueDate', label:'Due Date', type:'date' },
      { key:'notes', label:'Notes', type:'textarea', full:true }
    ],
    columns: [
      { key:'invoiceNo', label:'Invoice' }, { key:'customer', label:'Customer' }, { key:'amount', label:'Amount', money:true }, { key:'status', label:'Status', badge:true }, { key:'dueDate', label:'Due Date' }
    ]
  }
};

const localKey = (name) => `abs_${state.user?.uid || 'demo'}_${name}`;
const money = (n) => `${state.settings.currency}${Number(n || 0).toLocaleString('en-IN')}`;
const esc = (value) => String(value ?? '').replace(/[&<>'"]/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[m]));
const nowText = () => new Date().toLocaleString('en-IN', { dateStyle:'medium', timeStyle:'short' });

function toast(message, type = 'success') {
  let box = $('#toast');
  if (!box) { box = document.createElement('div'); box.id = 'toast'; document.body.appendChild(box); }
  box.textContent = message;
  box.className = `toast show ${type}`;
  clearTimeout(window.__dashToast);
  window.__dashToast = setTimeout(() => box.classList.remove('show'), 3800);
}

function localLoad(name) {
  try { return JSON.parse(localStorage.getItem(localKey(name)) || '[]'); } catch { return []; }
}
function localSave(name, rows) { localStorage.setItem(localKey(name), JSON.stringify(rows)); }
async function addActivity(text, type = 'Activity') {
  const item = {
    id: crypto.randomUUID(),
    text,
    type,
    at: nowText(),
    userId: state.user?.uid || 'local',
    userEmail: state.user?.email || '',
    createdAtLocal: new Date().toISOString()
  };

  // Always show the activity instantly in the UI and keep a browser fallback.
  state.data.activities = [item, ...(state.data.activities || [])].slice(0, 100);
  localSave('activities', state.data.activities);
  renderIfNeeded();

  // Cloud activity history is stored per logged-in user:
  // users/{uid}/activities/{activityId}
  if (!state.user) return;
  try {
    await setDoc(docRef('activities', item.id), {
      ...item,
      createdAt: serverTimestamp()
    }, { merge: true });
  } catch (error) {
    console.warn('Activity cloud save failed; local fallback kept.', error);
    state.usingLocal = true;
  }
}
function colorClass(value) {
  const v = String(value || '').toLowerCase();
  if (['active','paid','won','approved','done','completed','pro','enterprise'].some(x => v.includes(x))) return 'green';
  if (['pending','trial','proposal','review','planning','sent','medium'].some(x => v.includes(x))) return 'orange';
  if (['lost','rejected','overdue','blocked','critical','at risk'].some(x => v.includes(x))) return 'red';
  return 'blue';
}
function badge(value) { return `<span class="badge ${colorClass(value)}">${esc(value || '—')}</span>`; }

function collectionRef(name) { return collection(db, 'users', state.user.uid, name); }
function docRef(name, id) { return doc(db, 'users', state.user.uid, name, id); }


async function ensureUserWorkspace() {
  if (!state.user) throw new Error('No logged-in user found. Please login again.');

  // Force-refresh the auth token so Firestore receives request.auth immediately.
  await state.user.getIdToken(true);

  // This creates the main user document immediately after login:
  // users/{uid}
  await setDoc(doc(db, 'users', state.user.uid), {
    uid: state.user.uid,
    email: state.user.email || '',
    name: state.user.displayName || 'Business User',
    company: state.settings.company || 'AI Business Suit',
    firebaseProjectId: db.app?.options?.projectId || '',
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }, { merge: true });

  // Firestore shows collections only after at least one document exists.
  // These _init docs create every module collection for this logged-in user.
  await Promise.all(USER_DATA_COLLECTIONS.map((name) => {
    const ref = doc(db, 'users', state.user.uid, name, '_init');
    return setDoc(ref, {
      _system: true,
      collection: name,
      message: `${name} collection initialized`,
      userId: state.user.uid,
      userEmail: state.user.email || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }, { merge: true });
  }));

  // Also keep a visible activity item.
  await setDoc(docRef('activities', 'workspace-init'), {
    text: 'Workspace connected to Firestore',
    type: 'System',
    at: nowText(),
    userId: state.user.uid,
    userEmail: state.user.email || '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }, { merge: true });
}

function firestoreErrorMessage(error) {
  const code = error?.code || '';
  const message = error?.message || '';
  if (code.includes('permission-denied')) {
    return `Firestore permission denied. Publish rules for project ${db.app?.options?.projectId || 'unknown'}, then refresh and login again.`;
  }
  if (code.includes('unauthenticated')) {
    return 'Firestore says user is not authenticated. Logout, login again, then retry.';
  }
  if (code.includes('unavailable')) {
    return 'Firestore network unavailable. Check internet connection and Firebase project.';
  }
  if (code.includes('failed-precondition')) {
    return 'Firestore needs an index or database setup. Open browser console for the Firebase link.';
  }
  return `${code ? code + ': ' : ''}${message || 'Firestore write failed.'}`;
}


function loadLocalAll() {
  Object.keys(state.data).forEach(name => state.data[name] = localLoad(name));
}

function subscribeAll() {
  loadLocalAll();

  if (!state.user) {
    toast('You are not logged in. Please login again.', 'error');
    return;
  }

  // Business module data is stored under the logged-in user's document.
  const collections = Object.keys(state.data).filter(x => x !== 'activities');
  collections.forEach(name => {
    const q = query(collectionRef(name), orderBy('createdAt', 'desc'));
    onSnapshot(q, (snapshot) => {
      state.data[name] = snapshot.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(row => !isSystemDoc(row));
      localSave(name, state.data[name]);
      renderIfNeeded();
    }, (error) => {
      console.error(`Firestore read failed for ${name}`, error, getFirebaseDebugInfo());
      state.data[name] = localLoad(name);
      renderIfNeeded();
      toast(`${name} Firestore read failed: ${firestoreErrorMessage(error)}`, 'error');
    });
  });

  // Activity history also syncs to Firestore per user:
  // users/{uid}/activities
  const activityQuery = query(collectionRef('activities'), orderBy('createdAt', 'desc'));
  onSnapshot(activityQuery, (snapshot) => {
    state.data.activities = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(row => !isSystemDoc(row))
      .slice(0, 100);
    localSave('activities', state.data.activities);
    renderIfNeeded();
  }, (error) => {
    console.error('Firestore activity read failed', error, getFirebaseDebugInfo());
    state.data.activities = localLoad('activities');
    renderIfNeeded();
    toast(`Activities Firestore read failed: ${firestoreErrorMessage(error)}`, 'error');
  });
}


async function saveRecord(name, payload, id = null) {
  if (!state.user) {
    toast('You are not logged in. Please login again.', 'error');
    location.href = 'login.html';
    return;
  }

  const schema = schemas[name];
  const clean = { ...payload };
  for (const f of schema.fields) {
    if (f.type === 'number') clean[f.key] = Number(clean[f.key] || 0);
  }

  try {
    let savedId = id;
    if (id) {
      await setDoc(docRef(name, id), {
        ...clean,
        id,
        userId: state.user.uid,
        userEmail: state.user.email || '',
        updatedAt: serverTimestamp()
      }, { merge: true });
    } else {
      const newRef = doc(collectionRef(name));
      savedId = newRef.id;
      await setDoc(newRef, {
        ...clean,
        id: savedId,
        userId: state.user.uid,
        userEmail: state.user.email || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });
    }

    // Update UI immediately. Firestore snapshot will also confirm the change.
    const localRow = {
      id: savedId,
      ...clean,
      userId: state.user.uid,
      userEmail: state.user.email || '',
      updatedAtLocal: new Date().toISOString()
    };
    if (id) {
      const idx = state.data[name].findIndex(r => r.id === id);
      if (idx >= 0) state.data[name][idx] = { ...state.data[name][idx], ...localRow };
    } else {
      state.data[name] = [localRow, ...(state.data[name] || [])];
    }
    localSave(name, state.data[name]);

    await addActivity(`${id ? 'Updated' : 'Created'} ${schema.title}: ${clean.name || clean.title || clean.customer || clean.invoiceNo}`, schema.title);
    toast(`${schema.title} saved to Firestore.`);
  } catch (error) {
    console.error('Firestore save failed.', error, getFirebaseDebugInfo());
    const rows = localLoad(name);
    if (id) {
      const idx = rows.findIndex(r => r.id === id);
      if (idx >= 0) rows[idx] = { ...rows[idx], ...clean, updatedAt: new Date().toISOString() };
    } else {
      rows.unshift({ id: crypto.randomUUID(), ...clean, createdAt: new Date().toISOString() });
    }
    localSave(name, rows);
    state.data[name] = rows;
    await addActivity(`Saved locally because Firestore failed: ${schema.title}`, schema.title);
    toast(`${schema.title} not saved to Firestore: ${firestoreErrorMessage(error)}`, 'error');
  }

  closeModal();
  renderCurrent();
}


async function removeRecord(name, id) {
  const schema = schemas[name];
  if (!confirm(`Delete this ${schema.title}?`)) return;
  try {
    await deleteDoc(docRef(name, id));
    addActivity(`Deleted ${schema.title}`, schema.title);
    toast(`${schema.title} deleted.`);
  } catch (error) {
    console.warn('Firestore delete failed, deleting locally', error);
    const rows = localLoad(name).filter(r => r.id !== id);
    localSave(name, rows); state.data[name] = rows;
    addActivity(`Deleted locally: ${schema.title}`, schema.title);
    toast(`${schema.title} deleted locally.`, 'warn');
  }
  renderCurrent();
}

function closeModal() { modalRoot.innerHTML = ''; }
function openRecordModal(name, id = null) {
  const schema = schemas[name];
  const row = id ? (state.data[name] || []).find(r => r.id === id) : {};
  const fields = schema.fields.map(f => {
    const value = row?.[f.key] ?? '';
    const cls = `field ${f.full ? 'full' : ''}`;
    if (f.type === 'select') {
      return `<div class="${cls}"><label>${esc(f.label)}</label><select class="input" name="${f.key}" ${f.required ? 'required' : ''}>${(f.options || []).map(o => `<option value="${esc(o)}" ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
    }
    if (f.type === 'textarea') return `<div class="${cls}"><label>${esc(f.label)}</label><textarea class="input" name="${f.key}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''}>${esc(value)}</textarea></div>`;
    return `<div class="${cls}"><label>${esc(f.label)}</label><input class="input" name="${f.key}" type="${f.type}" value="${esc(value)}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''}></div>`;
  }).join('');
  modalRoot.innerHTML = `<div class="modal-backdrop" data-close-modal><div class="modal" onclick="event.stopPropagation()"><div class="modal-head"><div><h3>${id ? 'Edit' : 'Add'} ${schema.title}</h3><p style="color:var(--muted);margin:5px 0 0">${schema.icon} Professional business data entry</p></div><button class="btn small" data-close-modal>✕</button></div><form id="recordForm" data-collection="${name}" data-id="${id || ''}"><div class="form-grid">${fields}</div><div class="modal-actions"><button class="btn" type="button" data-close-modal>Cancel</button><button class="btn primary" type="submit">Save ${schema.title}</button></div></form></div></div>`;
}

function renderTable(name, options = {}) {
  const schema = schemas[name];
  const search = (options.search || '').toLowerCase();
  let rows = [...(state.data[name] || [])];
  if (search) rows = rows.filter(row => (schema.search || []).some(k => String(row[k] || '').toLowerCase().includes(search)));
  const tableRows = rows.map(row => `<tr>${schema.columns.map(col => {
    const raw = row[col.key];
    let val = col.money ? money(raw) : col.badge ? badge(raw) : esc(raw || '—');
    if (col.key === 'progress') val = `${Number(raw || 0)}%`;
    return `<td>${val}</td>`;
  }).join('')}<td><button class="btn small" data-action="edit-record" data-collection="${name}" data-id="${row.id}">Edit</button> <button class="btn small danger" data-action="delete-record" data-collection="${name}" data-id="${row.id}">Delete</button></td></tr>`).join('');
  return `<div class="toolbar"><div><h3 style="margin:0">${schema.icon} ${schema.plural}</h3><p style="color:var(--muted);margin:5px 0 0">${rows.length} records</p></div><div style="display:flex;gap:10px;flex-wrap:wrap"><input class="search" data-search-table="${name}" placeholder="Search ${schema.plural.toLowerCase()}..." value="${esc(options.search || '')}"><button class="btn" data-action="export-csv" data-collection="${name}">Export CSV</button><button class="btn primary" data-action="add-record" data-collection="${name}">Add ${schema.title}</button></div></div><div class="table-wrap"><table class="table"><thead><tr>${schema.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}<th>Actions</th></tr></thead><tbody>${tableRows || `<tr><td colspan="${schema.columns.length + 1}"><div class="empty">No ${schema.plural.toLowerCase()} yet. Click Add ${schema.title}.</div></td></tr>`}</tbody></table></div>`;
}

function sum(rows, key) { return rows.reduce((a, r) => a + Number(r[key] || 0), 0); }
function countWhere(rows, key, value) { return rows.filter(r => String(r[key] || '').toLowerCase() === String(value).toLowerCase()).length; }
function getKpis() {
  const leadValue = sum(state.data.leads, 'value');
  const revenue = sum(state.data.customers, 'mrr') + sum(state.data.invoices.filter(i => i.status === 'Paid'), 'amount');
  const openTasks = state.data.tasks.filter(t => t.status !== 'Done').length;
  const overdue = state.data.invoices.filter(i => i.status === 'Overdue').length;
  return { leadValue, revenue, openTasks, overdue };
}
function kpiCard(label, value, trend, icon) { return `<div class="card kpi"><div class="label">${icon} ${label}</div><div class="value">${value}</div><div class="trend">${trend}</div></div>`; }
function renderActivities(limit = 8) {
  const items = (state.data.activities || []).slice(0, limit).map(a => `<div class="activity-item"><span class="activity-dot"></span><div><b>${esc(a.text || a.title || a.message || 'Activity')}</b><small>${esc(a.type)} • ${esc(a.at || '')}</small></div></div>`).join('');
  return `<div class="activity">${items || '<div class="empty">No activity yet. Add data or seed sample records.</div>'}</div>`;
}

function renderOverview() {
  const k = getKpis();
  content.innerHTML = `<div class="grid cols-4">
    ${kpiCard('Pipeline Value', money(k.leadValue), `${state.data.leads.length} total leads`, '🧲')}
    ${kpiCard('Revenue', money(k.revenue), `${state.data.customers.length} customers`, '💰')}
    ${kpiCard('Open Tasks', k.openTasks, `${state.data.projects.length} projects tracked`, '✅')}
    ${kpiCard('Overdue Invoices', k.overdue, 'Needs follow-up', '⚠️')}
  </div>
  <div class="split">
    <div class="card pad chart-card"><div class="card-head"><div><h2>Business Growth</h2><p>Leads, customers, employees and projects overview</p></div><button class="btn" data-view="analytics">View Analytics</button></div><canvas id="overviewChart"></canvas></div>
    <div class="card pad"><div class="card-head"><div><h2>Recent Activity</h2><p>Latest operations</p></div></div>${renderActivities(9)}</div>
  </div>
  <div class="grid cols-3">
    <div class="card pad"><div class="card-head"><h3>CRM Snapshot</h3><button class="btn small" data-view="crm">Open</button></div><p style="color:var(--muted)">${state.data.leads.length} leads • ${countWhere(state.data.leads,'stage','Won')} won • ${state.data.customers.length} customers</p></div>
    <div class="card pad"><div class="card-head"><h3>HRMS Snapshot</h3><button class="btn small" data-view="hrms">Open</button></div><p style="color:var(--muted)">${state.data.employees.length} employees • ${countWhere(state.data.leaveRequests,'status','Pending')} leave approvals pending</p></div>
    <div class="card pad"><div class="card-head"><h3>PMS Snapshot</h3><button class="btn small" data-view="projects">Open</button></div><p style="color:var(--muted)">${state.data.projects.length} projects • ${state.data.tasks.length} tasks • ${countWhere(state.data.tasks,'status','Done')} done</p></div>
  </div>`;
  drawOverviewChart();
}

function renderAI() {
  content.innerHTML = `<div class="ai-shell">
    <div class="card chat">
      <div class="card-head" style="padding:18px 18px 0"><div><h2>AI Business Automation Agent</h2><p>Works with secure backend URL in Settings. Local smart fallback is included.</p></div><span class="badge blue">${esc(state.settings.aiUrl || 'No endpoint')}</span></div>
      <div class="chat-log" id="chatLog"><div class="msg ai">Hello. I can summarize your CRM, HRMS, PMS, invoices and reports. Try: “Summarize hot leads and overdue invoices.”</div></div>
      <form class="chat-form" id="aiForm"><textarea id="aiPrompt" placeholder="Ask your AI business agent..."></textarea><button class="btn primary" type="submit">Send</button></form>
    </div>
    <aside class="card pad"><div class="card-head"><div><h3>Prompt Templates</h3><p>Click to run</p></div></div><div class="prompt-list">
      ${['Summarize today’s business performance','Find high value CRM leads and next actions','Create a project risk report','Draft follow-up actions for overdue invoices','Generate HR leave and staffing summary'].map(p => `<button class="prompt" data-ai-prompt="${esc(p)}">${esc(p)}</button>`).join('')}
    </div><hr style="border-color:var(--line);margin:18px 0"><p style="color:var(--muted);line-height:1.6">For real OpenAI responses, run the included local backend or deploy Firebase Functions, then set the endpoint URL in Settings.</p></aside>
  </div>`;
}

function pipelineHTML() {
  const stages = ['New','Qualified','Proposal','Won'];
  return `<div class="pipeline">${stages.map(stage => {
    const rows = state.data.leads.filter(l => l.stage === stage);
    return `<div class="pipe-col"><h4>${stage}<span>${rows.length}</span></h4>${rows.map(l => `<div class="deal-card"><b>${esc(l.name)}</b><small>${esc(l.company)} • ${money(l.value)}</small></div>`).join('') || '<div class="empty" style="padding:16px">Empty</div>'}</div>`;
  }).join('')}</div>`;
}
function renderCRM() {
  content.innerHTML = `<div class="grid cols-4">
    ${kpiCard('Total Leads', state.data.leads.length, `${countWhere(state.data.leads,'stage','Qualified')} qualified`, '🧲')}
    ${kpiCard('Pipeline', money(sum(state.data.leads,'value')), `${countWhere(state.data.leads,'stage','Won')} won deals`, '💼')}
    ${kpiCard('Customers', state.data.customers.length, `${countWhere(state.data.customers,'status','Active')} active`, '🏢')}
    ${kpiCard('MRR', money(sum(state.data.customers,'mrr')), 'Monthly customer revenue', '📈')}
  </div><div class="card pad"><div class="card-head"><div><h2>Sales Pipeline</h2><p>Lead stages with values</p></div><button class="btn primary" data-action="add-record" data-collection="leads">Add Lead</button></div>${pipelineHTML()}</div>
  <div class="card pad" id="leadsPanel">${renderTable('leads')}</div>
  <div class="card pad" id="customersPanel">${renderTable('customers')}</div>`;
}

function renderHRMS() {
  content.innerHTML = `<div class="grid cols-4">
    ${kpiCard('Employees', state.data.employees.length, `${countWhere(state.data.employees,'status','Active')} active`, '👥')}
    ${kpiCard('Departments', new Set(state.data.employees.map(e => e.department).filter(Boolean)).size, 'Across company', '🏛️')}
    ${kpiCard('Pending Leaves', countWhere(state.data.leaveRequests,'status','Pending'), 'Needs approval', '🌴')}
    ${kpiCard('Payroll', money(sum(state.data.employees,'salary')), 'Monthly salary estimate', '💸')}
  </div><div class="grid cols-2"><div class="card pad">${renderTable('employees')}</div><div class="card pad">${renderTable('leaveRequests')}</div></div>`;
}

function kanbanHTML() {
  const statuses = ['Backlog','In Progress','Review','Done'];
  return `<div class="kanban">${statuses.map(status => {
    const rows = state.data.tasks.filter(t => t.status === status);
    return `<div class="kanban-col"><h4>${status}<span>${rows.length}</span></h4>${rows.map(t => `<div class="task-card"><b>${esc(t.title)}</b><p>${esc(t.project || '')} • ${esc(t.assignee || 'Unassigned')}</p><div>${badge(t.priority || 'Medium')}</div><div class="task-actions" style="margin-top:10px"><button class="btn small" data-action="edit-record" data-collection="tasks" data-id="${t.id}">Edit</button>${status !== 'Done' ? `<button class="btn small success" data-action="task-done" data-id="${t.id}">Done</button>` : ''}</div></div>`).join('') || '<div class="empty" style="padding:16px">No tasks</div>'}</div>`;
  }).join('')}</div>`;
}
function renderProjects() {
  content.innerHTML = `<div class="grid cols-4">
    ${kpiCard('Projects', state.data.projects.length, `${countWhere(state.data.projects,'status','Active')} active`, '🚀')}
    ${kpiCard('Tasks', state.data.tasks.length, `${countWhere(state.data.tasks,'status','Done')} done`, '✅')}
    ${kpiCard('Budget', money(sum(state.data.projects,'budget')), 'Total project budget', '💰')}
    ${kpiCard('Blocked', countWhere(state.data.projects,'status','Blocked'), 'Requires attention', '🚧')}
  </div><div class="card pad"><div class="card-head"><div><h2>Task Kanban</h2><p>Move work from backlog to done</p></div><button class="btn primary" data-action="add-record" data-collection="tasks">Add Task</button></div>${kanbanHTML()}</div>
  <div class="grid cols-2"><div class="card pad">${renderTable('projects')}</div><div class="card pad">${renderTable('tasks')}</div></div>`;
}

function renderAnalytics() {
  const reportRows = state.data.reports.slice(0, 8).map(r => `<tr><td>${esc(r.title)}</td><td>${esc(r.type)}</td><td>${esc(r.created || '')}</td><td><button class="btn small" data-action="download-report" data-id="${r.id}">Download</button></td></tr>`).join('');
  content.innerHTML = `<div class="grid cols-4">
    ${kpiCard('Lead Value', money(sum(state.data.leads,'value')), 'Sales pipeline', '🧲')}
    ${kpiCard('Paid Revenue', money(sum(state.data.invoices.filter(i=>i.status==='Paid'),'amount')), 'Collected invoices', '💳')}
    ${kpiCard('Team Size', state.data.employees.length, 'Employees', '👥')}
    ${kpiCard('Completion', `${state.data.tasks.length ? Math.round(countWhere(state.data.tasks,'status','Done') / state.data.tasks.length * 100) : 0}%`, 'Task completion', '🎯')}
  </div><div class="grid cols-2"><div class="card pad chart-card"><div class="card-head"><h2>Module Distribution</h2><button class="btn" data-action="generate-report">Generate Report</button></div><canvas id="moduleChart"></canvas></div><div class="card pad chart-card"><div class="card-head"><h2>Revenue Breakdown</h2><button class="btn" data-action="export-all">Export All JSON</button></div><canvas id="revenueChart"></canvas></div></div>
  <div class="card pad"><div class="card-head"><div><h2>Generated Reports</h2><p>Download business report snapshots</p></div><button class="btn primary" data-action="generate-report">Generate New Report</button></div><div class="table-wrap"><table class="table"><thead><tr><th>Title</th><th>Type</th><th>Created</th><th>Action</th></tr></thead><tbody>${reportRows || '<tr><td colspan="4"><div class="empty">No reports yet.</div></td></tr>'}</tbody></table></div></div>`;
  drawAnalyticsCharts();
}

function renderBilling() {
  content.innerHTML = `<div class="grid cols-4">
    ${kpiCard('Invoices', state.data.invoices.length, `${countWhere(state.data.invoices,'status','Paid')} paid`, '🧾')}
    ${kpiCard('Collected', money(sum(state.data.invoices.filter(i=>i.status==='Paid'),'amount')), 'Paid invoices', '💰')}
    ${kpiCard('Outstanding', money(sum(state.data.invoices.filter(i=>['Sent','Overdue'].includes(i.status)),'amount')), 'Sent + overdue', '⏳')}
    ${kpiCard('Overdue', countWhere(state.data.invoices,'status','Overdue'), 'Follow up now', '⚠️')}
  </div><div class="card pad">${renderTable('invoices')}</div><div class="grid cols-3">
    <div class="card pad"><h3>Starter</h3><p style="color:var(--muted)">₹0 / month</p><button class="btn">Current Demo</button></div>
    <div class="card pad"><h3>Pro</h3><p style="color:var(--muted)">₹2,499 / month</p><button class="btn primary" data-action="fake-upgrade">Upgrade UI</button></div>
    <div class="card pad"><h3>Enterprise</h3><p style="color:var(--muted)">Custom workflows and integrations</p><button class="btn">Contact Sales</button></div>
  </div>`;
}

function renderSettings() {
  content.innerHTML = `<div class="grid cols-2"><div class="card pad"><div class="card-head"><div><h2>Workspace Settings</h2><p>Saved locally and used across the dashboard</p></div></div><form id="settingsForm" class="settings-list">
    <div class="setting-row"><div><b>Company Name</b><p>Shown in sidebar and reports.</p></div><input class="input" name="company" value="${esc(state.settings.company)}"></div>
    <div class="setting-row"><div><b>Currency Symbol</b><p>Used for dashboard financial values.</p></div><input class="input" name="currency" value="${esc(state.settings.currency)}"></div>
    <div class="setting-row"><div><b>AI Backend URL</b><p>Local default: http://localhost:8787/api/ai. Firebase Hosting can use /api/ai.</p></div><input class="input" name="aiUrl" value="${esc(state.settings.aiUrl)}"></div>
    <button class="btn primary" type="submit">Save Settings</button></form></div>
    <div class="card pad"><div class="card-head"><div><h2>Account</h2><p>Update profile name and data tools</p></div></div><form id="profileForm" class="settings-list"><div class="setting-row"><div><b>Display Name</b><p>Used in dashboard profile.</p></div><input class="input" name="displayName" value="${esc(state.user?.displayName || '')}"></div><button class="btn primary" type="submit">Update Profile</button></form><hr style="border-color:var(--line);margin:18px 0"><div class="settings-list"><button class="btn" data-action="export-all">Export All Data JSON</button><button class="btn" data-action="seed-data">Seed Sample Data</button><button class="btn danger" data-action="clear-local">Clear Local Fallback Data</button></div></div></div>
    <div class="card pad danger-zone"><h3>Security Note</h3><p style="color:var(--muted);line-height:1.7">Never paste OpenAI API keys into frontend JavaScript. Use the included <b>functions</b> backend. If a key was shared publicly, revoke it and create a new one.</p></div>`;
}

function renderCurrent() {
  const [title, subtitle] = titles[state.view] || titles.overview;
  $('#viewTitle').textContent = title; $('#viewSubtitle').textContent = subtitle;
  $$('.nav-item').forEach(btn => btn.classList.toggle('active', btn.dataset.view === state.view));
  history.replaceState(null, '', `#${state.view}`);
  destroyCharts();
  const render = { overview:renderOverview, ai:renderAI, crm:renderCRM, hrms:renderHRMS, projects:renderProjects, analytics:renderAnalytics, billing:renderBilling, settings:renderSettings }[state.view] || renderOverview;
  render();
}
function renderIfNeeded() { if (state.user) renderCurrent(); }
function setView(view) { state.view = view; closeMobile(); renderCurrent(); }
function destroyCharts() { Object.values(state.charts).forEach(c => c?.destroy?.()); state.charts = {}; }

function drawOverviewChart() {
  const canvas = $('#overviewChart'); if (!canvas || !window.Chart) return;
  state.charts.overview = new Chart(canvas, { type:'line', data:{ labels:['Leads','Customers','Employees','Projects','Tasks','Invoices'], datasets:[{ label:'Records', data:[state.data.leads.length,state.data.customers.length,state.data.employees.length,state.data.projects.length,state.data.tasks.length,state.data.invoices.length], tension:.4, fill:true }] }, options:{ responsive:true, plugins:{ legend:{ labels:{ color:'#cbd5e1' } } }, scales:{ x:{ ticks:{ color:'#94a3b8' }, grid:{ color:'rgba(148,163,184,.1)' } }, y:{ ticks:{ color:'#94a3b8' }, grid:{ color:'rgba(148,163,184,.1)' } } } } });
}
function drawAnalyticsCharts() {
  if (!window.Chart) return;
  const moduleCanvas = $('#moduleChart'); const revenueCanvas = $('#revenueChart');
  if (moduleCanvas) state.charts.modules = new Chart(moduleCanvas, { type:'bar', data:{ labels:['Leads','Customers','Employees','Projects','Tasks','Invoices'], datasets:[{ label:'Records', data:[state.data.leads.length,state.data.customers.length,state.data.employees.length,state.data.projects.length,state.data.tasks.length,state.data.invoices.length] }] }, options:{ plugins:{ legend:{ labels:{ color:'#cbd5e1' } } }, scales:{ x:{ ticks:{ color:'#94a3b8' }, grid:{ color:'rgba(148,163,184,.1)' } }, y:{ ticks:{ color:'#94a3b8' }, grid:{ color:'rgba(148,163,184,.1)' } } } } });
  if (revenueCanvas) state.charts.revenue = new Chart(revenueCanvas, { type:'doughnut', data:{ labels:['Lead Pipeline','Customer MRR','Paid Invoices','Outstanding'], datasets:[{ data:[sum(state.data.leads,'value'),sum(state.data.customers,'mrr'),sum(state.data.invoices.filter(i=>i.status==='Paid'),'amount'),sum(state.data.invoices.filter(i=>['Sent','Overdue'].includes(i.status)),'amount')] }] }, options:{ plugins:{ legend:{ labels:{ color:'#cbd5e1' } } } } });
}

function recordToCSV(rows) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]).filter(k => !['createdAt','updatedAt'].includes(k));
  const line = (arr) => arr.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',');
  return [line(keys), ...rows.map(r => line(keys.map(k => r[k])))].join('\n');
}
function downloadFile(filename, content, type = 'application/json') {
  const blob = new Blob([content], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); URL.revokeObjectURL(a.href);
}
function exportCSV(name) {
  const rows = state.data[name] || [];
  downloadFile(`${name}.csv`, recordToCSV(rows), 'text/csv');
  addActivity(`Exported ${schemas[name].plural} CSV`, 'Export');
  toast(`${schemas[name].plural} exported.`);
}
function exportAll() {
  downloadFile('ai-business-suit-data.json', JSON.stringify({ exportedAt: new Date().toISOString(), data: state.data }, null, 2));
  addActivity('Exported all workspace data JSON', 'Export');
  toast('All data exported as JSON.');
}
async function generateReport() {
  const report = {
    id: crypto.randomUUID(),
    title: `Business Report ${new Date().toLocaleDateString('en-IN')}`,
    type: 'Full Operations Snapshot',
    created: nowText(),
    summary: {
      leads: state.data.leads.length,
      customers: state.data.customers.length,
      employees: state.data.employees.length,
      projects: state.data.projects.length,
      tasks: state.data.tasks.length,
      invoices: state.data.invoices.length,
      pipelineValue: sum(state.data.leads, 'value'),
      revenue: getKpis().revenue,
      overdueInvoices: getKpis().overdue
    }
  };
  try { await addDoc(collectionRef('reports'), { ...report, createdAt: serverTimestamp() }); }
  catch { const rows = localLoad('reports'); rows.unshift(report); localSave('reports', rows); state.data.reports = rows; }
  addActivity('Generated business report', 'Report'); toast('Report generated.'); renderCurrent();
}
function downloadReport(id) {
  const report = state.data.reports.find(r => r.id === id);
  if (report) downloadFile(`${report.title.replace(/\s+/g,'-').toLowerCase()}.json`, JSON.stringify(report, null, 2));
}

async function markTaskDone(id) { await saveRecord('tasks', { ...(state.data.tasks.find(t => t.id === id) || {}), status:'Done' }, id); }

function businessContext() {
  return {
    company: state.settings.company,
    kpis: getKpis(),
    counts: Object.fromEntries(Object.keys(state.data).map(k => [k, state.data[k].length])),
    hotLeads: state.data.leads.filter(l => Number(l.score || 0) >= 75 || ['Qualified','Proposal'].includes(l.stage)).slice(0, 8),
    overdueInvoices: state.data.invoices.filter(i => i.status === 'Overdue'),
    activeProjects: state.data.projects.filter(p => ['Active','Blocked','Review'].includes(p.status)).slice(0, 8),
    pendingLeaves: state.data.leaveRequests.filter(l => l.status === 'Pending').slice(0, 8)
  };
}
function localAIResponse(prompt) {
  const ctx = businessContext();
  const lines = [];
  lines.push(`Local AI business summary for ${ctx.company}:`);
  lines.push(`• Pipeline value: ${money(ctx.kpis.leadValue)} across ${ctx.counts.leads} leads.`);
  lines.push(`• Revenue tracked: ${money(ctx.kpis.revenue)} with ${ctx.kpis.overdue} overdue invoices.`);
  lines.push(`• Delivery: ${ctx.counts.projects} projects and ${ctx.kpis.openTasks} open tasks.`);
  lines.push(`• HR: ${ctx.counts.employees} employees and ${ctx.pendingLeaves.length} pending leave requests.`);
  if (ctx.hotLeads.length) lines.push(`\nHot leads: ${ctx.hotLeads.map(l => `${l.name} (${l.company}, ${money(l.value)})`).join('; ')}`);
  if (ctx.overdueInvoices.length) lines.push(`\nOverdue follow-up: ${ctx.overdueInvoices.map(i => `${i.invoiceNo} ${i.customer} ${money(i.amount)}`).join('; ')}`);
  lines.push(`\nSuggested next actions:\n1. Follow up highest value qualified leads.\n2. Close overdue invoices.\n3. Review blocked projects and high-priority tasks.\n4. Generate weekly report from Analytics.`);
  return lines.join('\n');
}
async function askAI(prompt) {
  const url = state.settings.aiUrl?.trim();
  if (!url) return localAIResponse(prompt);
  try {
    const token = await state.user.getIdToken();
    const response = await fetch(url, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${token}` }, body: JSON.stringify({ prompt, context: businessContext() }) });
    if (!response.ok) throw new Error(`AI server returned ${response.status}`);
    const data = await response.json();
    return data.reply || data.message || localAIResponse(prompt);
  } catch (error) {
    console.warn('AI endpoint failed. Using local response.', error);
    return `${localAIResponse(prompt)}\n\nNote: Real AI endpoint failed. Start functions/local-server.js or deploy Firebase Functions, then save the correct URL in Settings.`;
  }
}
function addChat(role, text) {
  const log = $('#chatLog'); if (!log) return;
  log.insertAdjacentHTML('beforeend', `<div class="msg ${role}">${esc(text)}</div>`);
  log.scrollTop = log.scrollHeight;
}
async function runAI(prompt) {
  setView('ai');
  setTimeout(async () => {
    addChat('user', prompt);
    addChat('ai', 'Thinking...');
    const log = $('#chatLog'); const last = log?.lastElementChild;
    const reply = await askAI(prompt);
    if (last) last.textContent = reply;
    addActivity(`AI Agent prompt: ${prompt.slice(0, 70)}`, 'AI');
  }, 50);
}

async function seedData() {
  const samples = {
    leads: [
      { name:'Ananya Rao', company:'NovaCloud Systems', email:'ananya@novacloud.in', phone:'+91 98765 43210', value:420000, stage:'Proposal', source:'Website', score:91, notes:'Needs enterprise CRM with automation.' },
      { name:'Rahul Mehta', company:'UrbanLedger', email:'rahul@urbanledger.com', phone:'+91 91234 56789', value:180000, stage:'Qualified', source:'LinkedIn', score:82, notes:'Interested in HRMS and payroll.' },
      { name:'Priya Nair', company:'ScaleSprint', email:'priya@scalesprint.io', phone:'+91 90000 11122', value:720000, stage:'New', source:'Referral', score:76, notes:'Needs PMS and AI reporting.' }
    ],
    customers: [
      { name:'Karthik Reddy', email:'karthik@finzen.ai', company:'FinZen AI', plan:'Pro', status:'Active', mrr:24999, renewalDate:'2026-08-18', notes:'Uses CRM and PMS modules.' },
      { name:'Meera Sharma', email:'meera@hirepulse.in', company:'HirePulse', plan:'Enterprise', status:'Active', mrr:85000, renewalDate:'2026-10-01', notes:'HRMS-heavy customer.' }
    ],
    employees: [
      { name:'Vikram Singh', email:'vikram@company.com', role:'Sales Manager', department:'Sales', status:'Active', salary:78000, joiningDate:'2024-04-10', notes:'Owns enterprise pipeline.' },
      { name:'Neha Iyer', email:'neha@company.com', role:'HR Lead', department:'HR', status:'Active', salary:65000, joiningDate:'2024-07-12', notes:'Manages hiring and leave.' },
      { name:'Arjun Dev', email:'arjun@company.com', role:'Frontend Engineer', department:'Engineering', status:'Active', salary:90000, joiningDate:'2025-01-15', notes:'Builds dashboards.' }
    ],
    leaveRequests: [
      { employeeName:'Neha Iyer', type:'Casual', startDate:'2026-05-22', endDate:'2026-05-23', status:'Pending', reason:'Family function' },
      { employeeName:'Arjun Dev', type:'Work From Home', startDate:'2026-05-20', endDate:'2026-05-20', status:'Approved', reason:'Focused build day' }
    ],
    projects: [
      { name:'AI CRM Launch', client:'NovaCloud Systems', owner:'Vikram Singh', status:'Active', deadline:'2026-06-15', budget:650000, progress:62, summary:'CRM deployment with AI insights.' },
      { name:'HR Automation Suite', client:'HirePulse', owner:'Neha Iyer', status:'Review', deadline:'2026-06-28', budget:480000, progress:84, summary:'Leave and employee automation.' }
    ],
    tasks: [
      { title:'Design lead scoring model', project:'AI CRM Launch', assignee:'Arjun Dev', priority:'High', status:'In Progress', dueDate:'2026-05-25', description:'Build scoring UI and backend prompt.' },
      { title:'Prepare onboarding checklist', project:'HR Automation Suite', assignee:'Neha Iyer', priority:'Medium', status:'Review', dueDate:'2026-05-21', description:'Checklist for HR onboarding.' },
      { title:'Invoice customer milestone', project:'AI CRM Launch', assignee:'Vikram Singh', priority:'Critical', status:'Backlog', dueDate:'2026-05-19', description:'Send milestone invoice.' }
    ],
    invoices: [
      { invoiceNo:'INV-1001', customer:'FinZen AI', amount:24999, status:'Paid', dueDate:'2026-05-10', notes:'Monthly subscription.' },
      { invoiceNo:'INV-1002', customer:'HirePulse', amount:85000, status:'Sent', dueDate:'2026-05-30', notes:'Enterprise plan.' },
      { invoiceNo:'INV-1003', customer:'UrbanLedger', amount:45000, status:'Overdue', dueDate:'2026-05-08', notes:'Implementation advance.' }
    ]
  };
  try {
    for (const [name, rows] of Object.entries(samples)) {
      const existing = await getDocs(collectionRef(name));
      const realDocs = existing.docs.filter(d => d.id !== '_init');
      if (!realDocs.length) {
        for (const row of rows) {
          const newRef = doc(collectionRef(name));
          await setDoc(newRef, {
            ...row,
            id: newRef.id,
            userId: state.user.uid,
            userEmail: state.user.email || '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }, { merge: true });
        }
      }
    }
    await addActivity('Seeded sample business data', 'System');
    toast('Sample data added to Firestore. Existing collections were not duplicated.');
  } catch (error) {
    console.error('Seed data Firestore failed', error, getFirebaseDebugInfo());
    Object.entries(samples).forEach(([name, rows]) => {
      const current = localLoad(name);
      if (!current.length) localSave(name, rows.map(r => ({ id: crypto.randomUUID(), ...r, createdAt:new Date().toISOString() })));
      state.data[name] = localLoad(name);
    });
    await addActivity('Seeded sample business data locally because Firestore failed', 'System');
    toast(`Sample data not saved to Firestore: ${firestoreErrorMessage(error)}`, 'error');
  }
  setTimeout(renderCurrent, 700);
}

function closeMobile() { $('#sidebar')?.classList.remove('open'); $('#mobileOverlay')?.classList.remove('open'); }
function openMobile() { $('#sidebar')?.classList.add('open'); $('#mobileOverlay')?.classList.add('open'); }

// Events
document.addEventListener('click', async (event) => {
  const close = event.target.closest('[data-close-modal]'); if (close) return closeModal();
  const viewBtn = event.target.closest('[data-view]'); if (viewBtn) return setView(viewBtn.dataset.view);
  const addBtn = event.target.closest('[data-action="add-record"]'); if (addBtn) return openRecordModal(addBtn.dataset.collection);
  const editBtn = event.target.closest('[data-action="edit-record"]'); if (editBtn) return openRecordModal(editBtn.dataset.collection, editBtn.dataset.id);
  const deleteBtn = event.target.closest('[data-action="delete-record"]'); if (deleteBtn) return removeRecord(deleteBtn.dataset.collection, deleteBtn.dataset.id);
  const csvBtn = event.target.closest('[data-action="export-csv"]'); if (csvBtn) return exportCSV(csvBtn.dataset.collection);
  const doneBtn = event.target.closest('[data-action="task-done"]'); if (doneBtn) return markTaskDone(doneBtn.dataset.id);
  const prompt = event.target.closest('[data-ai-prompt]'); if (prompt) return runAI(prompt.dataset.aiPrompt);
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'seed-data') return seedData();
  if (action === 'export-all') return exportAll();
  if (action === 'generate-report') return generateReport();
  if (action === 'download-report') return downloadReport(event.target.closest('[data-id]').dataset.id);
  if (action === 'fake-upgrade') return toast('Stripe checkout UI placeholder. Connect your Stripe backend for real payments.', 'warn');
  if (action === 'clear-local') { if (confirm('Clear local fallback data? Firestore cloud data will remain.')) { Object.keys(state.data).forEach(k => localStorage.removeItem(localKey(k))); loadLocalAll(); renderCurrent(); toast('Local fallback data cleared.'); } }
});

document.addEventListener('input', (event) => {
  const search = event.target.closest('[data-search-table]');
  if (!search) return;
  const name = search.dataset.searchTable;
  const panel = search.closest('.card.pad');
  if (panel) panel.innerHTML = renderTable(name, { search: search.value });
});

document.addEventListener('submit', async (event) => {
  if (event.target.id === 'recordForm') {
    event.preventDefault();
    const form = event.target; const payload = Object.fromEntries(new FormData(form).entries());
    await saveRecord(form.dataset.collection, payload, form.dataset.id || null);
  }
  if (event.target.id === 'aiForm') {
    event.preventDefault();
    const prompt = $('#aiPrompt').value.trim(); if (!prompt) return;
    $('#aiPrompt').value = ''; addChat('user', prompt); addChat('ai', 'Thinking...');
    const last = $('#chatLog')?.lastElementChild;
    const reply = await askAI(prompt);
    if (last) last.textContent = reply;
    addActivity(`AI Agent prompt: ${prompt.slice(0, 70)}`, 'AI');
  }
  if (event.target.id === 'quickCommandForm') {
    event.preventDefault();
    const prompt = $('#quickCommand').value.trim(); if (!prompt) return;
    $('#quickCommand').value = ''; runAI(prompt);
  }
  if (event.target.id === 'settingsForm') {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.target).entries());
    state.settings = { ...state.settings, ...values };
    localStorage.setItem('abs_company', state.settings.company);
    localStorage.setItem('abs_currency', state.settings.currency);
    localStorage.setItem('abs_ai_url', state.settings.aiUrl);
    $('#workspaceName').textContent = state.settings.company;
    addActivity('Updated workspace settings', 'Settings');
    toast('Settings saved.'); renderCurrent();
  }
  if (event.target.id === 'profileForm') {
    event.preventDefault();
    const displayName = new FormData(event.target).get('displayName');
    try { await updateProfile(state.user, { displayName }); await setDoc(doc(db,'users',state.user.uid), { name: displayName, updatedAt: serverTimestamp() }, { merge:true }); addActivity('Updated account profile', 'Account'); toast('Profile updated.'); }
    catch (error) { toast(error.message, 'error'); }
    $('#userName').textContent = displayName || state.user.email;
  }
});

$('#menuToggle')?.addEventListener('click', openMobile);
$('#mobileOverlay')?.addEventListener('click', closeMobile);
$('#logoutBtn')?.addEventListener('click', async () => { await signOut(auth); location.href = 'login.html'; });
window.addEventListener('hashchange', () => { state.view = location.hash.replace('#','') || 'overview'; renderCurrent(); });

window.absFirestoreDebug = {
  state,
  auth,
  db,
  info: getFirebaseDebugInfo,
  async writeTest() {
    if (!state.user) throw new Error('Login first, then run absFirestoreDebug.writeTest()');
    await ensureUserWorkspace();
    const leadRef = doc(collectionRef('leads'));
    await setDoc(leadRef, {
      id: leadRef.id,
      name: 'Console Test Lead',
      company: 'Debug Company',
      email: 'test@example.com',
      phone: '0000000000',
      value: 1000,
      stage: 'New',
      source: 'Console',
      score: 50,
      notes: 'Created from absFirestoreDebug.writeTest()',
      userId: state.user.uid,
      userEmail: state.user.email || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }, { merge: true });
    await addActivity('Console Firestore test lead created', 'Debug');
    return `Created users/${state.user.uid}/leads/${leadRef.id}`;
  }
};

onAuthStateChanged(auth, async (user) => {
  if (!user) { location.href = `login.html?redirect=${encodeURIComponent('dashboard.html')}`; return; }
  state.user = user;
  $('#userName').textContent = user.displayName || 'Business User';
  $('#userEmail').textContent = user.email || '';
  $('#userAvatar').textContent = (user.displayName || user.email || 'AI').slice(0, 2).toUpperCase();
  $('#workspaceName').textContent = state.settings.company;

  try {
    await ensureUserWorkspace();
    console.log('Firestore user path ready:', `users/${user.uid}`);
    toast(`Firestore connected: users/${user.uid}`);
  } catch (error) {
    console.error('Firestore workspace init failed', error);
    toast(firestoreErrorMessage(error), 'error');
  }

  subscribeAll();
  renderCurrent();
});
