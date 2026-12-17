# 🧩 Gerador de exercícios C++

Landing page que gera **listas de 10 exercícios de lógica em C++** e **ideias de projetos** para o portfólio, nas dificuldades Fácil, Médio e Difícil.

- **Exercícios**: temas variados que não repetem os do seu histórico, com tabelas e diagramas (Mermaid) quando ajudam.
- **Temas**: 204 temas em 32 categorias (OOP, estruturas de dados, grafos, programação dinâmica, computação gráfica, concorrência, redes, compiladores, design patterns, engenharia de software, C++ moderno…). Escolha um tema, uma categoria inteira ou deixe variado. A lista completa está em [`TEMAS.md`](TEMAS.md).
- **Revisão diária**: se você não conhece o tema, pode pedir **uma revisão por dia**: a IA gera um guia de estudo curto (ideia central, exemplo em C++, receita, erros comuns, pontos-chave e um teste rápido). As revisões ficam salvas no navegador para reler quando quiser.
- **Correção automática**: o código é compilado e executado contra casos de teste no [Wandbox](https://wandbox.org), um compilador online gratuito que não pede conta nem chave. Depois, a IA diz se está correto, sugere melhorias e, se estiver errado, mostra como deveria ser e por quê.
- **Projetos**: envie o código colado ou o link de um repositório público do GitHub. A IA aponta requisitos que faltam, problemas de design (orientação a objetos) e melhorias.
- **Histórico** salvo só no navegador (localStorage), sem conta. Dá para reabrir listas antigas e continuar.
  - Cada endereço do site tem o seu próprio histórico: o domínio de produção e cada link de *preview* da Vercel (um por PR) guardam listas separadas. Use **⬇️ Exportar histórico** (rodapé do menu) para baixar um `.json` e **⬆️ Importar** em outro endereço ou navegador para juntar tudo, sem apagar nada.
- **PDF da lista**: o botão **📄 Baixar PDF** monta uma versão para impressão (enunciados, nível, exemplos e, se quiser, suas resoluções, revisões da IA, dicas e casos de teste) e abre a impressão do navegador; escolha **Salvar como PDF**. Funciona offline, sem serviço externo.
- Visual inspirado no Notion, com tema **☀️ Dia / 🌙 Noite**.

Tudo roda em serviços gratuitos, sem cartão: **Vercel** (site + funções), **Google Gemini** (IA, plano gratuito do AI Studio) e **Wandbox** (compilação). A única chave é a do Gemini, e ela fica só no servidor (variáveis de ambiente da Vercel), nunca no código do navegador.

## Como colocar no ar

### 1. Chave do Gemini (IA)
1. Acesse <https://aistudio.google.com/apikey> com sua conta Google.
2. Clique em **Create API key** e copie a chave.

### 2. Compilação (nada a fazer)
A compilação usa o Wandbox, que é gratuito e não precisa de conta nem chave.

### 3. Vercel
1. Entre em <https://vercel.com> com o GitHub.
2. **Add New… → Project**, importe o repositório `gerador-cpp` (Framework Preset: **Other**; não precisa de comando de build).
3. Em **Environment Variables**, adicione:
   - `GEMINI_API_KEY` = chave do passo 1
   - (opcional) `APP_PASSWORD` = uma senha, para que só você use as suas cotas
4. Clique em **Deploy**. Se mudar variáveis depois, faça **Redeploy**.

Outras variáveis opcionais estão em [`.env.example`](.env.example).

## Trocar de IA

A camada de IA fica em [`api/_lib/ai.js`](api/_lib/ai.js). Para usar o [Groq](https://console.groq.com/keys) (também gratuito), defina `AI_PROVIDER=groq` e `GROQ_API_KEY`. Para outro provedor, adicione uma função com a mesma assinatura em `PROVIDERS`.

Se o modelo padrão do Gemini mudar, defina `GEMINI_MODEL` (o app também tenta alguns modelos alternativos sozinho).

## Trocar o compilador

A escolha fica em [`api/_lib/runner.js`](api/_lib/runner.js). O padrão é o Wandbox. Se você tiver um [Judge0](https://github.com/judge0/judge0) auto-hospedado (gratuito, mas precisa de um servidor seu), defina `JUDGE0_URL` e o app passa a usá-lo.

> O Wandbox é um serviço comunitário: ele pode ficar lento ou fora do ar às vezes. Nesses casos a revisão por IA continua funcionando, só sem os testes automáticos.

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
  js/storage.js    histórico e tema no localStorage, backup (exportar/importar)
  js/pdf.js        versão de impressão da lista (PDF)
  js/topics.js     catálogo de temas (usado pelo site e pelos prompts da IA)
  vendor/          marked e DOMPurify (Markdown seguro)
api/               funções serverless da Vercel
  generate-themes.js, generate-exercises.js (lista gerada em partes), generate-project.js
  run-tests.js     compila e roda os testes (Wandbox ou Judge0)
  review-exercise.js, review-project.js
  _lib/            IA, compiladores, GitHub e utilitários
dev-server.mjs     servidor local que imita a Vercel
```

### Como os testes ficam confiáveis
A IA gera, junto com cada exercício, uma solução de referência. Na primeira correção, essa referência roda junto com o seu código, e a saída dela passa a ser a resposta esperada. Assim, um erro da IA ao escrever a saída esperada não faz você reprovar.
