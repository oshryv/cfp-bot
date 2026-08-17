// Endpoint que o Twilio chama toda vez que um morador manda mensagem no WhatsApp.
// Deploy: Vercel. Configura essa URL como webhook no Twilio Sandbox
// (Messaging > Try it out > Sandbox settings > "When a message comes in").

import { createClient } from '@supabase/supabase-js';
import Anthropic from '@anthropic-ai/sdk';
import twilio from 'twilio';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Lista de números autorizados (opcional). Deixe vazio [] pra permitir qualquer número.
const NUMEROS_AUTORIZADOS = []; // ex: ['whatsapp:+5511999999999']

async function getEmbedding(text) {
  const res = await fetch('https://api.voyageai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.VOYAGE_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ input: [text], model: 'voyage-3', input_type: 'query' })
  });
  const data = await res.json();
  return data.data[0].embedding;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).send('Method not allowed');

  const from = req.body.From; // ex: "whatsapp:+5511999999999"
  const pergunta = req.body.Body;

  if (NUMEROS_AUTORIZADOS.length && !NUMEROS_AUTORIZADOS.includes(from)) {
    return respond(res, 'Seu número não está autorizado a usar esse assistente. Fale com a síndica.');
  }

  if (!pergunta || !pergunta.trim()) {
    return respond(res, 'Manda sua pergunta sobre o condomínio (atas, regulamento, status de obras etc).');
  }

  try {
    // 1. busca chunks relevantes no Supabase
    const queryEmbedding = await getEmbedding(pergunta);
    const { data: matches, error } = await supabase.rpc('match_documentos', {
      query_embedding: queryEmbedding,
      match_count: 5
    });
    if (error) throw error;

    const contexto = matches.map(m => `[Fonte: ${m.fonte}]\n${m.conteudo}`).join('\n\n---\n\n');

    // 2. manda pra Claude com o contexto
    const completion = await anthropic.messages.create({
      model: 'claude-haiku-4-5',
      max_tokens: 500,
      system: `Você é o assistente do condomínio. Responda a pergunta do morador usando APENAS as informações do contexto abaixo. Se a resposta não estiver no contexto, diga que não tem essa informação e sugira falar com a síndica/administradora. Seja direto e objetivo, responda em português.\n\nCONTEXTO:\n${contexto}`,
      messages: [{ role: 'user', content: pergunta }]
    });

    const resposta = completion.content[0].text;
    return respond(res, resposta);

  } catch (err) {
    console.error(err);
    return respond(res, 'Deu um erro aqui processando sua pergunta. Tenta de novo em alguns minutos.');
  }
}

function respond(res, message) {
  const twiml = new twilio.twiml.MessagingResponse();
  twiml.message(message);
  res.setHeader('Content-Type', 'text/xml');
  res.status(200).send(twiml.toString());
}
