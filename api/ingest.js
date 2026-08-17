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

async function getEmbedding(text) {
  const res = await fetch('https://api.voyageai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.VOYAGE_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ input: [text], model: 'voyage-3', input_type: 'document' })
  });
  const data = await res.json();
  if (!data.data) throw new Error(`Erro Voyage: ${JSON.stringify(data)}`);
  return data.data[0].embedding;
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

    const log = [];
    for (const file of files) {
      const content = fs.readFileSync(path.join(docsDir, file), 'utf-8');
      const chunks = chunkText(content);

      for (const chunk of chunks) {
        const embedding = await getEmbedding(chunk);
        const { error } = await supabase.from('documentos').insert({
          fonte: file,
          conteudo: chunk,
          embedding
        });
        if (error) throw error;
      }
      log.push(`${file}: ${chunks.length} chunks`);
    }

    return res.status(200).json({ ok: true, arquivos_processados: files.length, detalhe: log });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
