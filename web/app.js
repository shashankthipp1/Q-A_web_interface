const fileInput = document.querySelector('#file');
const dropzone = document.querySelector('#dropzone');
const statusLine = document.querySelector('#upload-status');
const list = document.querySelector('#documents');
const conversation = document.querySelector('#conversation');
const form = document.querySelector('#question-form');
const question = document.querySelector('#question');
const ask = document.querySelector('#ask');
const staticPreview = location.hostname.endsWith('github.io') || new URLSearchParams(location.search).has('preview');
let stateless = false;
const sessionDocuments = new Map();
if (staticPreview) {
  document.querySelector('.status').textContent = 'Browser preview';
  document.querySelector('.upload small').textContent = 'TXT, MD · up to 10 MB';
  fileInput.accept = '.txt,.md';
  document.querySelector('.hint').textContent = 'Browser preview uses local text matching. Run FastAPI for the full workspace.';
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
async function api(url, options) {
  if (staticPreview) return previewApi(url, options);
  const method = options?.method || 'GET';
  if (stateless) {
    if (url === '/api/documents' && method === 'GET') {
      return [...sessionDocuments.values()].map(d => ({id:d.id, name:d.name, chunks:d.passages.length}));
    }
    if (url.startsWith('/api/documents/') && method === 'DELETE') {
      sessionDocuments.delete(url.split('/').pop()); return null;
    }
    if (url === '/api/ask' && method === 'POST') {
      options = {...options, body: JSON.stringify({...JSON.parse(options.body), documents:[...sessionDocuments.values()]})};
    }
  }
  const response = await fetch(url, options);
  if (!response.ok) {
    let detail = 'Request failed.';
    try { const data = await response.json(); if (typeof data.detail === 'string') detail = data.detail; } catch {}
    throw new Error(detail);
  }
  if (response.status === 204) return null;
  const result = await response.json();
  if (stateless && url === '/api/documents' && method === 'POST') {
    const size = [...sessionDocuments.values(), result].reduce((sum, d) => sum + d.passages.reduce((n,p) => n + p.text.length, 0), 0);
    if (size > 800000 || sessionDocuments.size >= 20) throw new Error('Hosted workspace limit reached. Remove a document first.');
    sessionDocuments.set(result.id, {id:result.id, name:result.name, passages:result.passages});
  }
  return result;
}
async function refresh() {
  const docs = await api('/api/documents');
  document.querySelector('#count').textContent = docs.length;
  list.replaceChildren();
  if (!docs.length) list.append(element('li', 'muted', 'No documents yet.'));
  docs.forEach(doc => {
    const item = element('li'); const info = element('div');
    info.append(element('strong', '', doc.name), element('small', '', doc.chunks + ' indexed passages'));
    const remove = element('button', 'remove', '×');
    remove.setAttribute('aria-label', 'Remove ' + doc.name);
    remove.addEventListener('click', async () => {
      try { await api('/api/documents/' + doc.id, { method: 'DELETE' }); await refresh(); }
      catch (error) { statusLine.textContent = error.message; }
    });
    item.append(info, remove); list.append(item);
  });
}
async function upload(file) {
  if (!file) return;
  statusLine.textContent = 'Indexing ' + file.name + '…';
  const data = new FormData(); data.append('file', file);
  try {
    await api('/api/documents', { method: 'POST', body: data });
    statusLine.textContent = 'Document added.'; await refresh();
  } catch (error) { statusLine.textContent = error.message; }
  fileInput.value = '';
}
fileInput.addEventListener('change', () => upload(fileInput.files[0]));
['dragenter','dragover'].forEach(type => dropzone.addEventListener(type, e => { e.preventDefault(); dropzone.classList.add('drag'); }));
['dragleave','drop'].forEach(type => dropzone.addEventListener(type, e => { e.preventDefault(); dropzone.classList.remove('drag'); }));
dropzone.addEventListener('drop', e => upload(e.dataTransfer.files[0]));
form.addEventListener('submit', async e => {
  e.preventDefault(); const text = question.value.trim(); if (!text || ask.disabled) return;
  conversation.querySelector('.welcome')?.remove();
  conversation.append(element('div', 'question-bubble', text));
  question.value = ''; ask.disabled = true;
  const answer = element('article', 'answer'); answer.textContent = 'Finding relevant passages…'; conversation.append(answer);
  try {
    const result = await api('/api/ask', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ question: text }) });
    answer.replaceChildren(element('h3', '', result.mode === 'ollama' ? 'Generated answer' : 'Passage-based answer'), element('p', 'answer-text', result.answer));
    result.sources.forEach(source => {
      const details = element('details', 'source');
      details.append(element('summary', '', '[' + source.number + '] ' + source.name + ' · page ' + source.page), element('p', '', source.text));
      answer.append(details);
    });
  } catch (error) { answer.textContent = error.message; }
  finally { ask.disabled = false; question.focus(); }
});
async function initialize() {
  if (!staticPreview) {
    const response = await fetch('/api/config');
    if (!response.ok) throw new Error('Could not initialize the workspace.');
    stateless = (await response.json()).stateless;
    if (stateless) {
      document.querySelector('.status').textContent = 'Hosted workspace';
      document.querySelector('.upload small').textContent = 'PDF, DOCX, TXT, MD · up to 2 MB';
      document.querySelector('.hint').textContent = 'Documents stay in this tab until it is closed or reloaded.';
    }
  }
  await refresh();
}
initialize().catch(error => { statusLine.textContent = error.message; });
