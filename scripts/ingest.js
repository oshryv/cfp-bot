// Lê arquivos .txt/.md da pasta /documentos, quebra em chunks, gera embeddings
// e sobe no Supabase. Roda com: node scripts/ingest.js
//
// Embeddings via Voyage AI (parceiro recomendado pela Anthropic, plano free
// generoso). Cria a key em https://dash.voyageai.com

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY; // service role key, não a anon
const VOYAGE_API_KEY = process.env.VOYAGE_API_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const DOCS_DIR = path.join(process.cwd(), 'documentos');
const CHUNK_SIZE = 1000; // caracteres por chunk, ajuste se necessário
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
      'Authorization': `Bearer ${VOYAGE_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      input: [text],
      model: 'voyage-3',
      input_type: 'document'
    })
  });
  const data = await res.json();
  if (!data.data) throw new Error(`Erro Voyage: ${JSON.stringify(data)}`);
  return data.data[0].embedding;
}

async function main() {
  if (!fs.existsSync(DOCS_DIR)) {
    console.error(`Pasta ${DOCS_DIR} não existe. Crie e coloque os .txt/.md dos documentos lá.`);
    process.exit(1);
  }

  const files = fs.readdirSync(DOCS_DIR).filter(f => f.endsWith('.txt') || f.endsWith('.md'));
  console.log(`Encontrados ${files.length} arquivos.`);

  for (const file of files) {
    const fullPath = path.join(DOCS_DIR, file);
    const content = fs.readFileSync(fullPath, 'utf-8');
    const chunks = chunkText(content);
    console.log(`${file}: ${chunks.length} chunks`);

    for (const chunk of chunks) {
      const embedding = await getEmbedding(chunk);
      const { error } = await supabase.from('documentos').insert({
        fonte: file,
        conteudo: chunk,
        embedding
      });
      if (error) console.error(`Erro ao inserir chunk de ${file}:`, error.message);
    }
  }

  console.log('Ingestão concluída.');
}

main();
