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
        h('button', { class: 'btn', onClick: onCreate }, '+ Nuevo proyecto')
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
  const toolsInput = h('input', { value: (project.tools || []).join(', '), placeholder: 'Herramientas (coma separadas)' });
  toolsInput.addEventListener('change', () => updateProject(project.id, { tools: toolsInput.value.split(',').map(s => s.trim()).filter(Boolean) }));

  const toolbar = h('div', { class: 'toolbar' },
    h('button', { class: 'btn secondary', onClick: () => addNodeAtCenter() }, 'Nodo'),
    h('button', { class: 'btn secondary', onClick: () => centerView() }, 'Centrar')
  );

  const canvas = h('div', { class: 'canvas' });
  const board = h('div', { class: 'board' }, toolbar, canvas);

  // Minimal draggable nodes on the canvas
  const nodes = project.nodes || [];
  for (const node of nodes) board.appendChild(renderNode(node));

  function renderNode(node) {
    const el = h('div', { class: 'node', style: `position:absolute;left:${node.x}px;top:${node.y}px;background:#1b2130;border:1px solid rgba(255,255,255,0.08);color:#e8ecf1;padding:10px 12px;border-radius:10px;min-width:120px;box-shadow:0 6px 18px rgba(0,0,0,0.35);` }, node.label || 'Nodo');
    el.draggable = true;
    el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', JSON.stringify({ id: node.id })); });
    canvas.addEventListener('dragover', e => e.preventDefault());
    canvas.addEventListener('drop', e => {
      e.preventDefault();
      const data = JSON.parse(e.dataTransfer.getData('text/plain'));
      if (data.id === node.id) {
        const rect = board.getBoundingClientRect();
        node.x = e.clientX - rect.left - 60;
        node.y = e.clientY - rect.top - 20;
        el.style.left = node.x + 'px';
        el.style.top = node.y + 'px';
        persistNodes();
      }
    });
    return el;
  }

  function persistNodes() {
    const p = getProject(project.id);
    updateProject(project.id, { nodes: p.nodes });
  }

  function addNodeAtCenter() {
    const rect = board.getBoundingClientRect();
    const newNode = { id: `${Date.now()}-${Math.random().toString(36).slice(2,6)}`, x: rect.width/2 - 60, y: rect.height/2 - 20, label: 'Nuevo nodo' };
    const p = getProject(project.id);
    p.nodes = [...(p.nodes || []), newNode];
    updateProject(project.id, { nodes: p.nodes });
    board.appendChild(renderNode(newNode));
  }

  function centerView() {
    board.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  }

  // Chat scaffold (no backend). Echos input for now.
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
    // Fake AI reply
    setTimeout(() => appendMsg('ai', 'Gracias, procesando tu idea: ' + text), 400);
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
      toolsInput,
      h('button', { class: 'btn secondary', onClick: () => { if (confirm('¿Eliminar este proyecto?')) { deleteProject(project.id); navigate('/'); } } }, 'Eliminar proyecto')
    )
  );

  const layout = h('div', { class: 'project-layout' },
    h('div', { class: 'board' }, toolbar, canvas),
    h('div', { class: 'chat' },
      h('div', { class: 'chat-header' }, h('div', { class: 'title' }, 'Chat con Agente'), h('a', { href: '#/' }, 'Salir')),
      chatMessages,
      h('div', { class: 'chat-input' }, chatInputEl, sendBtn),
    )
  );

  // Reuse created board element that already has nodes
  layout.replaceChild(board, layout.firstChild);

  return renderShell([metaCard, layout]);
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


