const fileInput = document.querySelector('#file');
const dropzone = document.querySelector('#dropzone');
const statusLine = document.querySelector('#upload-status');
const list = document.querySelector('#documents');
const conversation = document.querySelector('#conversation');
const form = document.querySelector('#question-form');
const question = document.querySelector('#question');
const ask = document.querySelector('#ask');
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
async function api(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    let detail = 'Request failed.';
    try { const data = await response.json(); if (typeof data.detail === 'string') detail = data.detail; } catch {}
    throw new Error(detail);
  }
  return response.status === 204 ? null : response.json();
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
refresh().catch(error => { statusLine.textContent = error.message; });
