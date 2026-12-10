# 🧩 Gerador de exercícios C++

Landing page que gera **listas de 10 exercícios de lógica em C++** e **ideias de projetos** para o portfólio, nas dificuldades Fácil, Médio e Difícil.

- **Exercícios**: temas variados que não repetem os do seu histórico, com tabelas e diagramas (Mermaid) quando ajudam.
- **Correção automática**: o código é compilado e executado contra casos de teste no [Judge0](https://judge0.com). Depois, a IA diz se está correto, sugere melhorias e, se estiver errado, mostra como deveria ser e por quê.
- **Projetos**: envie o código colado ou o link de um repositório público do GitHub. A IA aponta requisitos que faltam, problemas de design (orientação a objetos) e melhorias.
- **Histórico** salvo só no navegador (localStorage), sem conta. Dá para reabrir listas antigas e continuar.
- Visual inspirado no Notion, com tema **☀️ Dia / 🌙 Noite**.

Tudo roda em serviços gratuitos: **Vercel** (site + funções), **Google Gemini** (IA, plano gratuito do AI Studio) e **Judge0 CE** (plano gratuito da RapidAPI). As chaves ficam só no servidor (variáveis de ambiente da Vercel), nunca no código do navegador.

## Como colocar no ar

### 1. Chave do Gemini (IA)
1. Acesse <https://aistudio.google.com/apikey> com sua conta Google.
2. Clique em **Create API key** e copie a chave.

### 2. Chave do Judge0 (compilar e testar)
1. Crie uma conta em <https://rapidapi.com>.
2. Abra <https://rapidapi.com/judge0-official/api/judge0-ce>, vá em **Pricing** e assine o plano **Basic** (gratuito).
3. Na aba **Endpoints**, copie o valor de `X-RapidAPI-Key`.

> O plano gratuito tem uma cota diária pequena. Cada correção usa poucas requisições, porque os testes vão em um único lote.

### 3. Vercel
1. Entre em <https://vercel.com> com o GitHub.
2. **Add New… → Project**, importe o repositório `gerador-cpp` (Framework Preset: **Other**; não precisa de comando de build).
3. Em **Environment Variables**, adicione:
   - `GEMINI_API_KEY` = chave do passo 1
   - `JUDGE0_RAPIDAPI_KEY` = chave do passo 2
   - (opcional) `APP_PASSWORD` = uma senha, para que só você use as suas cotas
4. Clique em **Deploy**. Se mudar variáveis depois, faça **Redeploy**.

Outras variáveis opcionais estão em [`.env.example`](.env.example).

## Trocar de IA

A camada de IA fica em [`api/_lib/ai.js`](api/_lib/ai.js). Para usar o [Groq](https://console.groq.com/keys) (também gratuito), defina `AI_PROVIDER=groq` e `GROQ_API_KEY`. Para outro provedor, adicione uma função com a mesma assinatura em `PROVIDERS`.

Se o modelo padrão do Gemini mudar, defina `GEMINI_MODEL` (o app também tenta alguns modelos alternativos sozinho).

## Rodar localmente

Requer Node 18+.

```bash
cp .env.example .env   # preencha as chaves
npm run dev            # http://localhost:3000
npm test               # testes das funções (sem chamar as APIs de verdade)
```

## Estrutura

```
public/            site estático (HTML, CSS, JS sem build)
  js/app.js        telas: início, lista de exercícios, projeto, histórico
  js/storage.js    histórico e tema no localStorage
  vendor/          marked e DOMPurify (Markdown seguro)
api/               funções serverless da Vercel
  generate-exercises.js, generate-project.js
  run-tests.js     Judge0: compila e roda os testes
  review-exercise.js, review-project.js
  _lib/            IA, Judge0, GitHub e utilitários
dev-server.mjs     servidor local que imita a Vercel
```

### Como os testes ficam confiáveis
A IA gera, junto com cada exercício, uma solução de referência. Na primeira correção, essa referência roda no mesmo lote do Judge0 que o seu código, e a saída dela passa a ser a resposta esperada. Assim, um erro da IA ao escrever a saída esperada não faz você reprovar.
