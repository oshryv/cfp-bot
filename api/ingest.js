// Endpoint de ingestão. Ao invés de rodar local, você acessa essa URL uma vez
// (protegida por senha) e ela processa os documentos e sobe pro Supabase.
//
// Uso: https://SEU-PROJETO.vercel.app/api/ingest?secret=SUA_SENHA
//
// Rode de novo (mesma URL) toda vez que atualizar/adicionar documentos.

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;
const BATCH_SIZE = 100;    // chunks por chamada à Voyage — alto o suficiente pra caber
                            // o volume atual de documentos numa única requisição
const DELAY_MS = 21000;    // pausa entre lotes, só entra em ação se ultrapassar BATCH_SIZE

function chunkText(text) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + CHUNK_SIZE, text.length);
    chunks.push(text.slice(start, end));
    start += CHUNK_SIZE - CHUNK_OVERLAP;
  }
  return chunks;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Recebe um array de textos e retorna um array de embeddings, na mesma ordem
async function getEmbeddingsBatch(texts) {
  const res = await fetch('https://api.voyageai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.VOYAGE_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ input: texts, model: 'voyage-3', input_type: 'document' })
  });
  const data = await res.json();
  if (!data.data) throw new Error(`Erro Voyage: ${JSON.stringify(data)}`);
  return data.data.map(d => d.embedding);
}

export default async function handler(req, res) {
  if (req.query.secret !== process.env.INGEST_SECRET) {
    return res.status(401).json({ error: 'Senha incorreta. Use ?secret=SUA_SENHA na URL.' });
  }

  try {
    // limpa a tabela antes de reindexar (evita duplicar documentos)
    await supabase.from('documentos').delete().neq('id', 0);

    const docsDir = path.join(process.cwd(), 'documentos');
    const files = fs.readdirSync(docsDir).filter(f => f.endsWith('.txt') || f.endsWith('.md'));

    // monta lista única de todos os chunks de todos os arquivos, com a fonte de cada um
    const allChunks = [];
    const log = [];
    for (const file of files) {
      const content = fs.readFileSync(path.join(docsDir, file), 'utf-8');
      const chunks = chunkText(content);
      chunks.forEach(c => allChunks.push({ fonte: file, conteudo: c }));
      log.push(`${file}: ${chunks.length} chunks`);
    }

    // processa em lotes pequenos, com pausa entre eles, pra respeitar rate limit
    for (let i = 0; i < allChunks.length; i += BATCH_SIZE) {
      const batch = allChunks.slice(i, i + BATCH_SIZE);
      const embeddings = await getEmbeddingsBatch(batch.map(b => b.conteudo));

      const rows = batch.map((b, idx) => ({
        fonte: b.fonte,
        conteudo: b.conteudo,
        embedding: embeddings[idx]
      }));

      const { error } = await supabase.from('documentos').insert(rows);
      if (error) throw error;

      if (i + BATCH_SIZE < allChunks.length) await sleep(DELAY_MS);
    }

    return res.status(200).json({ ok: true, arquivos_processados: files.length, total_chunks: allChunks.length, detalhe: log });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
