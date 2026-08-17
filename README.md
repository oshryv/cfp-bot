# Condo Bot — Assistente WhatsApp para condomínio

Setup sem precisar instalar nada no computador — tudo via navegador.

## 1. Criar o repositório no GitHub
- Vai em github.com > New repository
- Nome: `condo-bot` (pode ser privado)
- Cria vazio, sem README
- Na página do repo vazio, usa "uploading an existing file" e arrasta TODOS os arquivos
  e pastas deste projeto (mantendo a estrutura: pasta `api/`, pasta `documentos/`,
  `package.json`, `vercel.json`, `supabase-setup.sql`)

## 2. Supabase (já feito)
- Projeto criado, SQL rodado ✅
- Project URL e service_role key em mãos ✅

## 3. Conectar Vercel ao repositório
- Vai em vercel.com, faz login com GitHub
- "Add New" > "Project" > seleciona o repo `condo-bot`
- Antes de clicar em Deploy, expande "Environment Variables" e adiciona:
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_KEY`
  - `VOYAGE_API_KEY`
  - `ANTHROPIC_API_KEY`
  - `INGEST_SECRET` (invente uma senha, ex: `condo2026xyz` — protege a rota de ingestão)
- Clica em Deploy

## 4. Rodar a ingestão (primeira vez e sempre que atualizar documentos)
- Depois do deploy, pega a URL do projeto (ex: `https://condo-bot.vercel.app`)
- Acessa no navegador: `https://condo-bot.vercel.app/api/ingest?secret=SUA_SENHA`
- Deve retornar um JSON tipo `{"ok":true,"arquivos_processados":14,...}`
- Isso processa os documentos da pasta `documentos/` e sobe pro Supabase

## 5. Conectar Twilio
- Ativa o WhatsApp Sandbox (Messaging > Try it out)
- Em Sandbox settings > "When a message comes in", cola:
  `https://condo-bot.vercel.app/api/webhook`
- Manda a mensagem de join do seu WhatsApp pro número do sandbox

## 6. Testar
Manda uma pergunta no WhatsApp, ex: "qual o horário da mensageria?" ou
"quando é a próxima assembleia?"

## Atualizar documentos depois
- Adiciona/edita arquivos `.txt` na pasta `documentos/` no GitHub (Add file > Create/Upload)
- Isso já dispara um novo deploy na Vercel automaticamente
- Acessa de novo a URL do passo 4 pra reindexar

## Próximos passos depois do MVP funcionando
- Sair do sandbox e pedir número WhatsApp Business oficial (aprovação Meta)
- Lista de moradores autorizados (validar número contra uma tabela)
- Log de perguntas feitas pelos moradores
