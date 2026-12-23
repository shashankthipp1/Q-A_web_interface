// Browser-only preview for static hosting. The normal workspace uses FastAPI.
const previewDocuments = new Map();
let previewId = 0;
function previewWords(text) {
  const stop = new Set('a an and are as at be by for from in is it of on or that the this to was what when where which who with does'.split(' '));
  return (text.toLowerCase().match(/[a-z0-9]+/g) || []).filter(word => word.length > 1 && !stop.has(word));
}
async function previewApi(url, options = {}) {
  const method = options.method || 'GET';
  if (url === '/api/documents' && method === 'GET') {
    return [...previewDocuments.values()].map(({id, name, chunks}) => ({id, name, chunks: chunks.length}));
  }
  if (url === '/api/documents' && method === 'POST') {
    const file = options.body.get('file');
    if (!file || !/\.(txt|md)$/i.test(file.name)) throw new Error('The browser preview accepts TXT and MD files.');
    if (file.size > 10 * 1024 * 1024) throw new Error('File exceeds the 10 MB limit.');
    const text = await file.text();
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (!words.length) throw new Error('No text was found in the document.');
    const chunks = [];
    for (let i = 0; i < words.length; i += 145) {
      chunks.push(words.slice(i, i + 180).join(' '));
      if (i + 180 >= words.length) break;
    }
    const id = String(++previewId);
    previewDocuments.set(id, {id, name: file.name, chunks});
    return {id, name: file.name, chunks: chunks.length};
  }
  if (url.startsWith('/api/documents/') && method === 'DELETE') {
    previewDocuments.delete(url.split('/').pop());
    return null;
  }
  if (url === '/api/ask' && method === 'POST') {
    if (!previewDocuments.size) throw new Error('Upload a document first.');
    const {question} = JSON.parse(options.body);
    const query = new Set(previewWords(question));
    const ranked = [];
    for (const doc of previewDocuments.values()) for (const text of doc.chunks) {
      const words = new Set(previewWords(text));
      const score = [...query].filter(word => words.has(word)).length;
      if (score) ranked.push({name: doc.name, document_id: doc.id, page: 1, text, score});
    }
    ranked.sort((a,b) => b.score - a.score);
    const sources = ranked.slice(0, 4).map((source, i) => ({...source, number: i + 1}));
    const sentences = sources.flatMap(source => source.text.split(/(?<=[.!?])\s+/).map(text => ({
      text, number: source.number, score: previewWords(text).filter(word => query.has(word)).length
    }))).filter(item => item.score).sort((a,b) => b.score - a.score);
    const answer = sentences.slice(0, 3).map(item => item.text + ' [' + item.number + ']').join('\n\n');
    return {answer: answer || "I couldn't find a relevant passage in the uploaded documents.", mode: 'extractive', sources};
  }
  throw new Error('Request failed.');
}
