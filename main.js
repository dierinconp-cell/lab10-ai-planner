// Simple router using hash: #/ and #/project/:id
const routes = {
  '/': renderHome,
  '/project': renderProject,
};

function navigate(path) {
  window.location.hash = `#${path}`;
}

function getRoute() {
  const hash = window.location.hash.replace(/^#/, '') || '/';
  const [base, param] = hash.split('/').filter(Boolean);
  if (!base) return { path: '/', params: {} };
  if (base === 'project') return { path: '/project', params: { id: param } };
  return { path: '/', params: {} };
}

// Storage
const STORAGE_KEY = 'ai_planner_projects_v1';

function readProjects() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function writeProjects(projects) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
}

function deleteProject(projectId) {
  const projects = readProjects().filter(p => p.id !== projectId);
  writeProjects(projects);
}

function createProject({ name }) {
  const now = Date.now();
  const project = {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    name: name || 'Nuevo Proyecto',
    goal: '',
    tools: [],
    createdAt: now,
    updatedAt: now,
    nodes: [],
    edges: [],
    chat: [],
  };
  const projects = readProjects();
  projects.unshift(project);
  writeProjects(projects);
  return project;
}

function updateProject(projectId, partial) {
  const projects = readProjects();
  const idx = projects.findIndex(p => p.id === projectId);
  if (idx === -1) return;
  projects[idx] = { ...projects[idx], ...partial, updatedAt: Date.now() };
  writeProjects(projects);
}

function getProject(projectId) {
  return readProjects().find(p => p.id === projectId);
}

// Rendering
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== undefined && v !== null) el.setAttribute(k, v);
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

function renderShell(content) {
  return h('div', { class: 'app-shell' },
    h('div', { class: 'topbar' },
      h('div', { class: 'brand' }, h('div', { class: 'brand-dot' }), 'AI Planner'),
      h('div', { class: 'spacer' }),
      h('div', {}, h('a', { href: '#/' }, 'Inicio'))
    ),
    h('div', { class: 'shell-body' }, content),
  );
}

function renderHome() {
  const projects = readProjects();
  const container = h('div', { class: 'card' },
    h('div', { class: 'projects-header' },
      h('div', { class: 'title' }, 'Proyectos'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onClick: onCreate }, '+ Nuevo proyecto'),
        h('input', { type: 'file', accept: 'application/json', style: 'display:none', id: 'importFile' }),
        h('button', { class: 'btn secondary', onClick: () => document.getElementById('importFile').click() }, 'Importar'),
      )
    ),
    projects.length === 0 ? h('div', { class: 'muted' }, 'No hay proyectos. Crea uno nuevo.') :
    h('div', { class: 'project-list' }, projects.map(p =>
      h('div', { class: 'project-item' },
        h('a', { href: `#/project/${p.id}` },
          h('h3', {}, p.name || 'Proyecto sin nombre'),
          h('div', { class: 'muted' }, new Date(p.updatedAt).toLocaleString('es-ES')),
          h('div', { class: 'row' }, h('span', { class: 'muted' }, (p.tools || []).join(', ') || 'Sin herramientas')),
        ),
        h('div', { class: 'row' },
          h('button', { class: 'btn secondary', onClick: () => onExport(p) }, 'Exportar'),
          h('button', { class: 'btn secondary', onClick: () => onDelete(p) }, 'Eliminar')
        )
      )
    ))
  );

  function onCreate() {
    const name = prompt('Nombre del proyecto:') || 'Nuevo Proyecto';
    const project = createProject({ name });
    navigate(`/project/${project.id}`);
  }

  // import handler
  container.querySelector('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || !data.id) {
        alert('Archivo inválido');
        return;
      }
      // ensure new id
      const imported = { ...data, id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`, createdAt: Date.now(), updatedAt: Date.now() };
      const all = readProjects();
      all.unshift(imported);
      writeProjects(all);
      render();
    } catch (err) {
      alert('No se pudo importar el archivo');
    } finally {
      e.target.value = '';
    }
  });

  function onDelete(p) {
    if (!confirm(`¿Eliminar "${p.name}"? Esta acción no se puede deshacer.`)) return;
    deleteProject(p.id);
    render();
  }

  function onExport(p) {
    const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(p.name || 'proyecto').replace(/\s+/g,'_').toLowerCase()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return renderShell(container);
}

function renderProject(params) {
  const project = getProject(params.id);
  if (!project) return renderShell(h('div', {}, 'Proyecto no encontrado. ', h('a', { href: '#/' }, 'Volver')));

  const nameInput = h('input', { value: project.name, placeholder: 'Nombre del proyecto' });
  nameInput.addEventListener('change', () => updateProject(project.id, { name: nameInput.value }));
  const goalInput = h('input', { value: project.goal || '', placeholder: 'Objetivo del proyecto' });
  goalInput.addEventListener('change', () => updateProject(project.id, { goal: goalInput.value }));
  const toolsInput = h('input', { value: '', placeholder: 'Añadir herramienta y Enter' });
  const tagsWrap = h('div', { class: 'tags' }, ...(project.tools || []).map(renderTag));
  toolsInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = toolsInput.value.trim();
      if (!val) return;
      const p = getProject(project.id);
      const next = Array.from(new Set([...(p.tools || []), val]));
      updateProject(project.id, { tools: next });
      tagsWrap.appendChild(renderTag(val));
      toolsInput.value = '';
    }
  });
  function renderTag(t) {
    const tag = h('span', { class: 'tag' }, t, h('span', { class: 'x', onClick: () => removeTag(t) }, '×'));
    return tag;
  }
  function removeTag(t) {
    const p = getProject(project.id);
    const next = (p.tools || []).filter(x => x !== t);
    updateProject(project.id, { tools: next });
    // rerender tags
    tagsWrap.innerHTML = '';
    next.forEach(x => tagsWrap.appendChild(renderTag(x)));
  }

  // Board state and elements
  let view = { x: 0, y: 0, k: 1 };
  let connectMode = false;
  let connectSourceId = null;
  let spaceDown = false;
  let isPanning = false;
  let panStart = { x: 0, y: 0 };
  let viewStart = { x: 0, y: 0 };
  let dragging = null; // { node, dx, dy }
  let marquee = null; // { x, y, w, h }
  const selectedNodeIds = new Set();
  const selectedEdgeIds = new Set();

  const connectBtn = h('button', { class: 'btn secondary', onClick: toggleConnect }, 'Conectar');
  const delBtn = h('button', { class: 'btn secondary', onClick: deleteSelection }, 'Eliminar');
  const toolbar = h('div', { class: 'toolbar' },
    h('button', { class: 'btn secondary', onClick: () => addNodeAtCenter() }, 'Nodo'),
    h('button', { class: 'btn secondary', onClick: () => centerView() }, 'Centrar'),
    connectBtn,
    delBtn,
  );

  const canvas = h('div', { class: 'canvas' });
  const edgesSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  edgesSvg.setAttribute('class', 'edges');
  const edgesGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  edgesSvg.appendChild(edgesGroup);
  const viewport = h('div', { class: 'viewport' });

  const board = h('div', { class: 'board' }, toolbar, canvas, edgesSvg, viewport);

  // Draggable nodes
  const nodes = project.nodes || [];
  for (const node of nodes) viewport.appendChild(renderNode(node));
  renderEdges();
  applyView();

  function worldFromEvent(e) {
    const rect = board.getBoundingClientRect();
    const x = (e.clientX - rect.left - view.x) / view.k;
    const y = (e.clientY - rect.top - view.y) / view.k;
    return { x, y };
  }

  function renderNode(node) {
    const el = h('div', { class: 'node', style: `position:absolute;left:${node.x}px;top:${node.y}px;background:#1b2130;border:1px solid rgba(255,255,255,0.08);color:#e8ecf1;padding:10px 12px;border-radius:10px;min-width:120px;box-shadow:0 6px 18px rgba(0,0,0,0.35);` }, node.label || 'Nodo');
    el.addEventListener('mousedown', (e) => {
      if (spaceDown) return; // panning
      const w = worldFromEvent(e);
      dragging = { node, dx: w.x - node.x, dy: w.y - node.y };
      if (!e.shiftKey) clearSelection();
      selectedNodeIds.add(node.id);
      updateSelectionStyles();
      e.stopPropagation();
      e.preventDefault();
    });
    el.addEventListener('click', (e) => {
      if (!connectMode) return;
      e.stopPropagation();
      if (!connectSourceId) {
        connectSourceId = node.id;
        connectBtn.classList.add('active');
      } else if (connectSourceId && connectSourceId !== node.id) {
        const newEdge = { id: `${Date.now()}-${Math.random().toString(36).slice(2,6)}`, sourceId: connectSourceId, targetId: node.id };
        const p = getProject(project.id);
        p.edges = [...(p.edges || []), newEdge];
        updateProject(project.id, { edges: p.edges });
        connectSourceId = null;
        renderEdges();
      }
    });
    el.addEventListener('dblclick', () => {
      const val = prompt('Etiqueta del nodo:', node.label || '');
      if (val == null) return;
      node.label = val.trim() || 'Nodo';
      el.textContent = node.label;
      persistNodes();
      renderEdges();
    });
    return el;
  }

  board.addEventListener('mousemove', (e) => {
    if (dragging) {
      const w = worldFromEvent(e);
      const dx = w.x - dragging.dx - dragging.node.x;
      const dy = w.y - dragging.dy - dragging.node.y;
      // move all selected nodes by delta
      const p = getProject(project.id);
      for (const n of (p.nodes || [])) {
        if (selectedNodeIds.has(n.id)) {
          n.x += dx;
          n.y += dy;
        }
      }
      // update DOM positions
      Array.from(viewport.children).forEach(ch => {
        const label = ch.textContent || 'Nodo';
        const match = (p.nodes || []).find(nn => (nn.label || 'Nodo') === label);
        if (match) { ch.style.left = match.x + 'px'; ch.style.top = match.y + 'px'; }
      });
      renderEdges();
    } else if (isPanning) {
      const rect = board.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      view.x = viewStart.x + (mx - panStart.x);
      view.y = viewStart.y + (my - panStart.y);
      applyView();
    } else if (marquee) {
      const w = worldFromEvent(e);
      marquee.w = w.x - marquee.x;
      marquee.h = w.y - marquee.y;
      updateMarqueeEl();
      selectWithinMarquee();
      updateSelectionStyles();
    }
  });
  board.addEventListener('mouseup', () => {
    if (dragging) {
      persistNodes();
    }
    dragging = null;
    isPanning = false;
    if (marquee) { removeMarquee(); }
  });
  board.addEventListener('mouseleave', () => { dragging = null; isPanning = false; if (marquee) removeMarquee(); });

  board.addEventListener('mousedown', (e) => {
    if (spaceDown) {
      const rect = board.getBoundingClientRect();
      panStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      viewStart = { x: view.x, y: view.y };
      isPanning = true;
      return;
    }
    // start marquee when clicking empty space with Shift
    if (e.shiftKey) {
      const w = worldFromEvent(e);
      marquee = { x: w.x, y: w.y, w: 0, h: 0 };
      createMarqueeEl();
      clearSelection();
      updateSelectionStyles();
    } else {
      clearSelection();
      updateSelectionStyles();
    }
  });

  board.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = board.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - view.x) / view.k;
    const wy = (my - view.y) / view.k;
    const factor = Math.exp(-e.deltaY * 0.001);
    const newK = Math.max(0.3, Math.min(2, view.k * factor));
    view.x = mx - wx * newK;
    view.y = my - wy * newK;
    view.k = newK;
    applyView();
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { spaceDown = true; }
    if (e.code === 'Delete' || e.code === 'Backspace') { deleteSelection(); }
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') { spaceDown = false; } });

  function applyView() {
    viewport.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`;
    edgesGroup.setAttribute('transform', `translate(${view.x}, ${view.y}) scale(${view.k})`);
  }

  function renderEdges() {
    while (edgesGroup.firstChild) edgesGroup.removeChild(edgesGroup.firstChild);
    const p = getProject(project.id);
    const edges = p.edges || [];
    const byId = new Map((p.nodes || []).map(n => [n.id, n]));
    for (const edge of edges) {
      const a = byId.get(edge.sourceId);
      const b = byId.get(edge.targetId);
      if (!a || !b) continue;
      const x1 = a.x + 60, y1 = a.y + 20;
      const x2 = b.x + 60, y2 = b.y + 20;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const d = `M ${x1} ${y1} L ${x2} ${y2}`;
      path.setAttribute('d', d);
      path.setAttribute('class', 'edge-path' + (selectedEdgeIds.has(edge.id) ? ' selected' : ''));
      path.addEventListener('click', (e) => { e.stopPropagation(); toggleEdgeSelection(edge.id, e.shiftKey); });
      edgesGroup.appendChild(path);
    }
  }

  function persistNodes() {
    const p = getProject(project.id);
    updateProject(project.id, { nodes: p.nodes });
  }

  function addNodeAtCenter() {
    const rect = board.getBoundingClientRect();
    const cx = (rect.width / 2 - view.x) / view.k;
    const cy = (rect.height / 2 - view.y) / view.k;
    const newNode = { id: `${Date.now()}-${Math.random().toString(36).slice(2,6)}`, x: cx - 60, y: cy - 20, label: 'Nuevo nodo' };
    const p = getProject(project.id);
    p.nodes = [...(p.nodes || []), newNode];
    updateProject(project.id, { nodes: p.nodes });
    viewport.appendChild(renderNode(newNode));
    renderEdges();
  }

  function centerView() {
    view = { x: 0, y: 0, k: 1 };
    applyView();
  }

  function toggleConnect() {
    connectMode = !connectMode;
    connectSourceId = null;
    connectBtn.classList.toggle('active', connectMode);
  }

  function clearSelection() { selectedNodeIds.clear(); selectedEdgeIds.clear(); }
  function toggleEdgeSelection(id, multi) { if (!multi) selectedEdgeIds.clear(); if (selectedEdgeIds.has(id)) selectedEdgeIds.delete(id); else selectedEdgeIds.add(id); updateSelectionStyles(); }
  function updateSelectionStyles() {
    // nodes
    Array.from(viewport.children).forEach(ch => {
      const label = ch.textContent || 'Nodo';
      const p = getProject(project.id);
      const node = (p.nodes || []).find(nn => (nn.label || 'Nodo') === label);
      ch.classList.toggle('selected', node ? selectedNodeIds.has(node.id) : false);
    });
    // edges
    Array.from(edgesGroup.children).forEach((pathEl, idx) => {
      const p = getProject(project.id);
      const edge = (p.edges || [])[idx];
      if (edge) pathEl.classList.toggle('selected', selectedEdgeIds.has(edge.id));
    });
  }

  function deleteSelection() {
    const p = getProject(project.id);
    if (!p) return;
    if (selectedNodeIds.size === 0 && selectedEdgeIds.size === 0) return;
    // remove edges connected to selected nodes
    const remainingEdges = (p.edges || []).filter(e => !selectedNodeIds.has(e.sourceId) && !selectedNodeIds.has(e.targetId) && !selectedEdgeIds.has(e.id));
    const remainingNodes = (p.nodes || []).filter(n => !selectedNodeIds.has(n.id));
    updateProject(project.id, { nodes: remainingNodes, edges: remainingEdges });
    // remove DOM
    viewport.innerHTML = '';
    for (const n of remainingNodes) viewport.appendChild(renderNode(n));
    selectedNodeIds.clear(); selectedEdgeIds.clear();
    renderEdges();
  }

  function createMarqueeEl() {
    const el = h('div', { class: 'marquee' });
    el.style.left = marquee.x + 'px';
    el.style.top = marquee.y + 'px';
    el.style.width = '0px';
    el.style.height = '0px';
    viewport.appendChild(el);
  }
  function updateMarqueeEl() {
    const el = viewport.querySelector('.marquee');
    if (!el) return;
    const x = Math.min(marquee.x, marquee.x + marquee.w);
    const y = Math.min(marquee.y, marquee.y + marquee.h);
    const w = Math.abs(marquee.w);
    const h = Math.abs(marquee.h);
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.width = w + 'px';
    el.style.height = h + 'px';
  }
  function removeMarquee() {
    const el = viewport.querySelector('.marquee');
    if (el) el.remove();
    marquee = null;
  }
  function selectWithinMarquee() {
    const p = getProject(project.id);
    if (!p) return;
    selectedNodeIds.clear();
    const x = Math.min(marquee.x, marquee.x + marquee.w);
    const y = Math.min(marquee.y, marquee.y + marquee.h);
    const w = Math.abs(marquee.w);
    const h = Math.abs(marquee.h);
    for (const n of (p.nodes || [])) {
      if (n.x >= x && n.y >= y && (n.x + 120) <= (x + w) && (n.y + 40) <= (y + h)) {
        selectedNodeIds.add(n.id);
      }
    }
  }

  // Chat
  const chatMessages = h('div', { class: 'chat-messages' }, ...(project.chat || []).map(m => h('div', { class: `msg ${m.role}` }, m.content)));
  const chatInputEl = h('input', { placeholder: 'Pregúntale al agente…' });
  const sendBtn = h('button', { class: 'btn' }, 'Enviar');
  sendBtn.addEventListener('click', onSend);
  chatInputEl.addEventListener('keydown', e => { if (e.key === 'Enter') onSend(); });

  function onSend() {
    const text = chatInputEl.value.trim();
    if (!text) return;
    chatInputEl.value = '';
    appendMsg('user', text);
    sendToOpenAI(text).catch(() => {
      appendMsg('ai', 'Error al contactar OpenAI. Revisa tu API key en Configuración.');
    });
  }

  function appendMsg(role, content) {
    chatMessages.appendChild(h('div', { class: `msg ${role}` }, content));
    const p = getProject(project.id);
    p.chat = [...(p.chat || []), { role, content }];
    updateProject(project.id, { chat: p.chat });
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  const metaCard = h('div', { class: 'card', style: 'margin-bottom:12px;' },
    h('div', { class: 'row', style: 'gap:12px; flex-wrap: wrap;' },
      nameInput,
      goalInput,
    ),
    h('div', { class: 'row', style: 'gap:12px; flex-wrap: wrap; margin-top:8px;' },
      toolsInput,
      tagsWrap,
      h('button', { class: 'btn secondary', onClick: duplicateProject }, 'Duplicar proyecto'),
      h('button', { class: 'btn secondary', onClick: () => { if (confirm('¿Eliminar este proyecto?')) { deleteProject(project.id); navigate('/'); } } }, 'Eliminar proyecto')
    )
  );

  const layout = h('div', { class: 'project-layout' },
    board,
    h('div', { class: 'chat' },
      h('div', { class: 'chat-header' },
        h('div', { class: 'title' }, 'Chat con Agente'),
        h('div', { class: 'row' },
          h('button', { class: 'btn secondary', onClick: openSettings }, 'Configuración'),
          h('a', { href: '#/' }, 'Salir')
        )
      ),
      chatMessages,
      h('div', { class: 'chat-input' }, chatInputEl, sendBtn),
    )
  );

  return renderShell([metaCard, layout]);

  function duplicateProject() {
    const original = getProject(project.id);
    const now = Date.now();
    const copy = {
      ...original,
      id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
      name: `${original.name || 'Proyecto'} (copia)`,
      createdAt: now,
      updatedAt: now,
    };
    const all = readProjects();
    all.unshift(copy);
    writeProjects(all);
    navigate(`/project/${copy.id}`);
  }
}

function render() {
  const { path, params } = getRoute();
  const root = document.getElementById('app');
  root.innerHTML = '';
  const view = routes[path] ? routes[path](params || {}) : renderHome();
  root.appendChild(view);
}

window.addEventListener('hashchange', render);
window.addEventListener('load', render);

// Settings and OpenAI integration
const SETTINGS_KEY = 'ai_planner_settings_v1';
function readSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; }
}
function writeSettings(s) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); }

async function sendToOpenAI(userText) {
  const { apiKey, model } = readSettings();
  if (!apiKey) throw new Error('missing api key');
  const m = model || 'gpt-4o-mini';
  const body = {
    model: m,
    messages: [
      { role: 'system', content: 'Eres un asistente para planificar proyectos de IA.' },
      { role: 'user', content: userText }
    ]
  };
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error('openai http error');
  const data = await res.json();
  const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || 'Sin respuesta';
  const { path, params } = getRoute();
  if (path === '/project') {
    const p = getProject(params.id);
    if (p) {
      const chatDiv = document.querySelector('.chat-messages');
      if (chatDiv) chatDiv.appendChild(h('div', { class: 'msg ai' }, content));
      p.chat = [...(p.chat || []), { role: 'ai', content }];
      updateProject(p.id, { chat: p.chat });
      if (chatDiv) chatDiv.scrollTop = chatDiv.scrollHeight;
    }
  }
}

function openSettings() {
  const s = readSettings();
  const backdrop = h('div', { class: 'backdrop' });
  const apiKeyInput = h('input', { value: s.apiKey || '', placeholder: 'OpenAI API Key (sk-...)' });
  const modelSelect = h('select', {},
    h('option', { value: 'gpt-4o-mini', selected: (s.model || 'gpt-4o-mini') === 'gpt-4o-mini' }, 'gpt-4o-mini'),
    h('option', { value: 'gpt-4o', selected: s.model === 'gpt-4o' }, 'gpt-4o'),
    h('option', { value: 'gpt-3.5-turbo', selected: s.model === 'gpt-3.5-turbo' }, 'gpt-3.5-turbo')
  );
  const modal = h('div', { class: 'modal' },
    h('h2', {}, 'Configuración'),
    h('div', { class: 'field' }, h('label', {}, 'API Key'), apiKeyInput),
    h('div', { class: 'field' }, h('label', {}, 'Modelo'), modelSelect),
    h('div', { class: 'modal-actions' },
      h('button', { class: 'btn secondary', onClick: close }, 'Cancelar'),
      h('button', { class: 'btn', onClick: save }, 'Guardar')
    )
  );
  function close() { backdrop.remove(); }
  function save() {
    writeSettings({ apiKey: apiKeyInput.value.trim(), model: modelSelect.value });
    close();
  }
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);
}


