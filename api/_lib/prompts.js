// Textos enviados à IA. Mantidos aqui para facilitar ajustes.

import { topicPrompt } from '../../public/js/topics.js';

export const LEVEL_GUIDE = {
  facil:
    'Fácil: entrada/saída, condicionais, laços, vetores simples, strings básicas, funções. Problemas curtos, uma ideia por exercício.',
  medio:
    'Médio: vetores e matrizes, strings, ordenação, busca, recursão, structs, std::vector/std::map/std::set, simulações e contagem. Exige combinar 2 ou 3 ideias.',
  dificil:
    'Difícil: algoritmos clássicos (programação dinâmica, grafos com BFS/DFS, guloso, busca binária na resposta, backtracking, pilhas/filas/heaps), atenção à complexidade.',
};

export const DIAGRAM_RULES = `Diagramas: quando ajudar a entender (grafos, matrizes, fluxos, árvores, estados), inclua um diagrama em sintaxe Mermaid válida
(ex.: "flowchart LR", "graph TD", "stateDiagram-v2", "classDiagram", "sequenceDiagram"). Use rótulos simples, sem aspas especiais nem parênteses dentro de nós sem colchetes.
Para grades/matrizes prefira uma tabela Markdown no enunciado. Quando não ajudar, deixe o campo "diagram" como string vazia.`;

// O site não renderiza LaTeX, e as barras invertidas das fórmulas quebram o JSON.
const NO_LATEX = 'NÃO use LaTeX nem cifrões para fórmulas: escreva em texto simples, como O(N log N), 2 <= N <= 100000 e 10^5.';

export const SYSTEM_TEACHER = `Você é um professor experiente de C++ que cria material didático em português do Brasil.
Escreva enunciados claros, com contexto curto e interessante, formato de entrada e saída bem definidos (leitura por std::cin, escrita por std::cout)
e sem ambiguidade sobre espaços e quebras de linha. Use C++17. ${NO_LATEX}
Responda SEMPRE apenas com JSON válido, sem texto fora do JSON.`;

export const SYSTEM_REVIEWER = `Você é um revisor de código C++ gentil, direto e preciso, que ensina em português do Brasil.
Explique o raciocínio, cite trechos do código quando útil e use blocos de código \`\`\`cpp para mostrar correções.
${NO_LATEX}
Responda SEMPRE apenas com JSON válido, sem texto fora do JSON.`;

export function listAvoid(themes) {
  const list = (Array.isArray(themes) ? themes : [])
    .filter((t) => typeof t === 'string' && t.trim())
    .slice(0, 150)
    .map((t) => t.slice(0, 120));
  return list.length ? list.map((t) => `- ${t}`).join('\n') : '(nenhum ainda)';
}

// Alguns temas (gráficos, rede, threads, arquivos) não são testáveis direto pela entrada/saída padrão.
export const TESTABLE_RULE = `Todo exercício é corrigido rodando o programa com uma entrada (cin) e comparando a saída (cout) com a esperada.
Se o tema envolver algo que não dá para testar assim (janelas, rede real, arquivos no disco, tempo real, aleatoriedade),
SIMULE: leia os dados pela entrada padrão e peça uma saída determinística em texto (ex.: imagem como grade ASCII ou PPM em texto,
pacotes como linhas de texto, threads com resultado final que não dependa da ordem de execução, sorteios com semente fixa).
Se o tema for de processo ou conceito (requisitos, metodologias ágeis, arquitetura, observabilidade), transforme-o em um programa:
o aluno implementa as regras, cálculos ou validações do conceito sobre dados lidos da entrada (ex.: planejar uma sprint pela capacidade,
calcular percentis de latência de um log, checar critérios de aceitação) e imprime um resultado determinístico.`;

/** Bloco de foco no tema escolhido pelo usuário (vazio no modo variado). */
export function focusText(sel) {
  if (!sel) return '';
  return `
FOCO OBRIGATÓRIO: todos os exercícios devem treinar o tema abaixo, cada um com um subtema ou ângulo diferente
(do uso básico ao mais elaborado, adaptado ao nível pedido).
${topicPrompt(sel)}
${TESTABLE_RULE}
`;
}
