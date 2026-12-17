// Catálogo de temas de programação para gerar exercícios e revisões.
// Usado pelo site (escolha do tema) e pelas funções do servidor (prompts da IA).
// Para adicionar um tema, inclua uma linha [id, nome, descrição, subtemas] na categoria certa.

const cat = (id, emoji, name, description, topics) => ({
  id,
  emoji,
  name,
  description,
  topics: topics.map(([tid, tname, tdesc, subtopics]) => ({
    id: tid,
    name: tname,
    description: tdesc,
    subtopics: subtopics.split(';').map((s) => s.trim()).filter(Boolean),
  })),
});

export const CATEGORIES = [
  cat('fundamentos', '🧱', 'Fundamentos da linguagem', 'A base de todo programa em C++: dados, decisões, repetição e funções.', [
    ['io', 'Entrada e saída formatada', 'Ler e escrever dados com cin/cout no formato exato pedido.', 'cin e cout; getline; leitura até o fim da entrada; iomanip (setw, setprecision, fixed); saída com alinhamento'],
    ['tipos', 'Tipos, operadores e conversões', 'Tipos primitivos, limites, overflow e conversões implícitas e explícitas.', 'int, long long, double, char, bool; static_cast; divisão inteira e resto; overflow; precedência de operadores'],
    ['condicionais', 'Condicionais e lógica booleana', 'Tomar decisões com if, else e switch combinando condições.', 'if/else encadeado; switch; operador ternário; tabelas-verdade; leis de De Morgan'],
    ['lacos', 'Laços e repetição', 'Repetir tarefas com for, while e do-while; contadores e acumuladores.', 'for; while; do-while; break e continue; laços aninhados; padrões com asteriscos'],
    ['funcoes', 'Funções e escopo', 'Dividir o programa em funções reutilizáveis e entender escopo e tempo de vida.', 'parâmetros e retorno; sobrecarga; valores padrão; escopo local e global; static local; funções inline'],
    ['arrays', 'Vetores e matrizes', 'Guardar coleções de valores em arrays e matrizes e percorrê-los.', 'arrays estáticos; std::vector básico; matrizes 2D; busca do maior/menor; rotação e transposição'],
    ['simulacao', 'Simulação passo a passo', 'Reproduzir fielmente as regras de um processo, rodada a rodada.', 'filas de atendimento; jogos simples; relógios e calendários; máquinas de venda; regras de pontuação'],
  ]),
  cat('strings', '🔤', 'Strings e processamento de texto', 'Manipular, analisar e transformar texto de forma eficiente.', [
    ['manipulacao', 'Manipulação de strings', 'Operações do dia a dia com std::string.', 'substr, find, replace; maiúsculas/minúsculas; concatenação; inverter; contar caracteres'],
    ['parsing', 'Parsing e tokenização', 'Quebrar texto em partes e interpretar dados estruturados.', 'stringstream; split por delimitador; ler números de uma linha; datas e horários; formatos tipo CSV'],
    ['padroes', 'Busca de padrões', 'Encontrar ocorrências de um texto em outro de forma eficiente.', 'busca ingênua; KMP; Z-function; Rabin-Karp (hash); contagem de ocorrências'],
    ['palindromos', 'Palíndromos, anagramas e frequências', 'Problemas clássicos baseados em contagem e simetria.', 'palíndromo; anagramas; histograma de letras; maior substring palindrômica; pangramas'],
    ['compressao', 'Codificação e compressão simples', 'Representar texto de forma compacta ou em outra base.', 'RLE (run-length); Base64; conversão de bases; codificação de Huffman (ideia); números romanos'],
    ['regex', 'Expressões regulares', 'Validar e extrair padrões com std::regex.', 'regex_match; regex_search; grupos de captura; validação de e-mail/telefone; substituição'],
  ]),
  cat('memoria', '🧠', 'Ponteiros e gerenciamento de memória', 'Como o C++ usa a memória e como controlá-la sem vazamentos.', [
    ['ponteiros', 'Ponteiros e aritmética de ponteiros', 'Endereços, desreferência e percorrer memória com ponteiros.', 'operador & e *; nullptr; ponteiro para ponteiro; aritmética de ponteiros; arrays e ponteiros'],
    ['referencias', 'Referências e passagem de parâmetros', 'Diferença entre passar por valor, referência e ponteiro.', 'passagem por valor; por referência; const &; retorno por referência; swap'],
    ['alocacao', 'Alocação dinâmica', 'Criar e liberar memória em tempo de execução.', 'new e delete; new[] e delete[]; arrays dinâmicos; vetor dinâmico próprio; realocação'],
    ['smart', 'Ponteiros inteligentes', 'Gerenciar memória automaticamente com a biblioteca padrão.', 'unique_ptr; shared_ptr; weak_ptr; make_unique/make_shared; ciclos de referência'],
    ['raii', 'RAII e gerenciamento de recursos', 'Amarrar a vida de um recurso à vida de um objeto.', 'construtor adquire, destrutor libera; lock_guard; arquivos; escopo; regra do zero'],
    ['layout', 'Layout de memória', 'Pilha, heap, alinhamento e tamanho dos objetos.', 'stack vs heap; sizeof e alignof; padding de structs; segmentos de memória; endereços'],
    ['bugs-memoria', 'Bugs de memória e comportamento indefinido', 'Reconhecer e evitar os erros mais perigosos do C++.', 'dangling pointer; vazamento de memória; double free; acesso fora dos limites; uso após free'],
  ]),
  cat('oop', '🏛️', 'Orientação a Objetos (OOP)', 'Modelar o problema com classes, objetos e relações entre eles.', [
    ['classes', 'Classes e encapsulamento', 'Agrupar dados e comportamento, escondendo detalhes internos.', 'public/private/protected; getters e setters; invariantes; métodos const; membros static'],
    ['construtores', 'Construtores, destrutores e regra dos 3/5/0', 'Ciclo de vida do objeto e cópia correta.', 'lista de inicialização; construtor de cópia; atribuição de cópia; construtor de movimento; destrutor'],
    ['heranca', 'Herança', 'Reaproveitar e especializar comportamento a partir de uma classe base.', 'herança pública; chamada ao construtor base; override; herança múltipla; herança virtual (diamante)'],
    ['polimorfismo', 'Polimorfismo e funções virtuais', 'Tratar objetos diferentes por uma mesma interface.', 'virtual; override e final; vtable; destrutor virtual; dynamic_cast'],
    ['abstratas', 'Classes abstratas e interfaces', 'Definir contratos que outras classes implementam.', 'funções virtuais puras; interfaces; programação para interface; injeção de dependência'],
    ['operadores', 'Sobrecarga de operadores', 'Fazer seus tipos se comportarem como tipos nativos.', 'operadores aritméticos; comparação e <=>; << e >> para streams; operator[]; operator()'],
    ['composicao', 'Composição vs. herança', 'Escolher entre "é um" e "tem um" ao modelar.', 'agregação; composição; delegação; diagramas de classe; acoplamento'],
    ['solid', 'Princípios SOLID', 'Cinco princípios para código orientado a objetos fácil de mudar.', 'responsabilidade única; aberto/fechado; substituição de Liskov; segregação de interfaces; inversão de dependência'],
  ]),
  cat('templates', '🧬', 'Templates e programação genérica', 'Escrever código que funciona para muitos tipos sem repetição.', [
    ['func-templates', 'Templates de função', 'Funções genéricas com dedução de tipos.', 'template<typename T>; dedução de argumentos; max/min genérico; templates com vários parâmetros'],
    ['class-templates', 'Templates de classe', 'Estruturas genéricas como contêineres próprios.', 'Pilha<T>; Par<T,U>; parâmetros não-tipo; CTAD (dedução de classe)'],
    ['especializacao', 'Especialização de templates', 'Comportamento diferente para tipos específicos.', 'especialização total; especialização parcial; tag dispatching'],
    ['variadic', 'Templates variádicos e fold expressions', 'Funções que aceitam qualquer quantidade de argumentos.', 'parameter packs; fold expressions; print genérico; std::tuple'],
    ['concepts', 'Concepts e restrições (C++20)', 'Restringir templates com requisitos legíveis.', 'concept; requires; std::integral; mensagens de erro melhores'],
    ['traits', 'Type traits e SFINAE', 'Inspecionar e transformar tipos em tempo de compilação.', 'std::is_same; enable_if; if constexpr; decltype; declval'],
    ['constexpr', 'Computação em tempo de compilação', 'Calcular valores antes do programa rodar.', 'constexpr; consteval; static_assert; tabelas pré-calculadas; metaprogramação recursiva'],
  ]),
  cat('stl', '📚', 'Biblioteca padrão (STL)', 'Os contêineres e algoritmos prontos que todo programador C++ usa.', [
    ['sequenciais', 'Contêineres sequenciais', 'vector, deque, list, array e quando usar cada um.', 'std::vector; std::deque; std::list; std::array; capacidade e realocação'],
    ['associativos', 'Contêineres associativos ordenados', 'Mapas e conjuntos ordenados por chave.', 'std::map; std::set; multimap e multiset; lower_bound/upper_bound; contagem de frequência'],
    ['hash', 'Contêineres não ordenados (hash)', 'Busca em tempo médio constante.', 'unordered_map; unordered_set; hash personalizado; colisões e load factor'],
    ['adaptadores', 'Adaptadores de contêiner', 'Pilha, fila e fila de prioridade prontas.', 'std::stack; std::queue; std::priority_queue; comparadores personalizados'],
    ['iteradores', 'Iteradores', 'A ponte entre contêineres e algoritmos.', 'begin/end; categorias de iteradores; invalidação; reverse_iterator; inserters'],
    ['algoritmos-stl', 'Algoritmos da STL', 'Resolver problemas comuns sem reinventar a roda.', 'sort e stable_sort; find_if; count_if; accumulate; transform; unique; next_permutation'],
    ['lambdas', 'Lambdas e objetos-função', 'Passar comportamento como parâmetro.', 'sintaxe de lambda; captura por valor e referência; std::function; comparadores; functors'],
    ['ranges', 'Ranges e views (C++20)', 'Pipelines de transformação legíveis e preguiçosos.', 'std::ranges::sort; views::filter; views::transform; views::iota; composição com |'],
  ]),
  cat('estruturas', '🗂️', 'Estruturas de dados', 'Organizar dados para que as operações certas fiquem rápidas.', [
    ['listas', 'Listas encadeadas', 'Nós ligados por ponteiros: inserir, remover e inverter.', 'lista simples; lista dupla; lista circular; inverter lista; detectar ciclo (Floyd)'],
    ['pilhas-filas', 'Pilhas e filas', 'LIFO e FIFO e seus usos clássicos.', 'parênteses balanceados; desfazer/refazer; fila de atendimento; pilha monotônica; fila com duas pilhas'],
    ['circular', 'Deques e buffers circulares', 'Estruturas de tamanho fixo que reaproveitam espaço.', 'buffer circular; deque; janela deslizante máxima; fila de impressão'],
    ['arvores', 'Árvores binárias e BST', 'Hierarquias e busca em árvores binárias.', 'percursos (pré, em, pós-ordem, nível); altura; árvore binária de busca; inserção e remoção'],
    ['balanceadas', 'Árvores balanceadas', 'Garantir operações O(log n) mesmo no pior caso.', 'AVL e rotações; rubro-negra (ideia); B-tree; treap'],
    ['heaps', 'Heaps e filas de prioridade', 'Acessar sempre o maior ou menor elemento rapidamente.', 'heap binário; heapify; heapsort; k maiores elementos; mediana dinâmica'],
    ['tabelas-hash', 'Tabelas hash', 'Implementar sua própria tabela de espalhamento.', 'funções de hash; encadeamento; endereçamento aberto; rehash'],
    ['trie', 'Trie (árvore de prefixos)', 'Buscar palavras e prefixos com eficiência.', 'inserção e busca; autocompletar; contagem de prefixos; dicionário'],
    ['dsu', 'Union-Find (DSU)', 'Juntar conjuntos e saber se dois elementos estão no mesmo grupo.', 'união por rank; compressão de caminho; componentes conexos; detecção de ciclos'],
    ['segment', 'Segment tree e Fenwick (BIT)', 'Consultas e atualizações em intervalos em O(log n).', 'soma em intervalo; mínimo em intervalo; atualização pontual; lazy propagation'],
    ['lru', 'Cache LRU e estruturas compostas', 'Combinar estruturas para obter operações O(1).', 'LRU com lista + hash; LFU; pilha com mínimo; conjunto com sorteio O(1)'],
  ]),
  cat('ordenacao-busca', '🔎', 'Ordenação e busca', 'Colocar dados em ordem e encontrar o que se procura rapidamente.', [
    ['elementares', 'Ordenações elementares', 'Algoritmos simples para entender a ideia de ordenar.', 'bubble sort; selection sort; insertion sort; estabilidade; contagem de trocas'],
    ['eficientes', 'Merge sort e quick sort', 'Ordenação O(n log n) por divisão e conquista.', 'merge sort; quick sort; escolha do pivô; contagem de inversões'],
    ['lineares', 'Ordenações lineares', 'Ordenar sem comparar elementos.', 'counting sort; radix sort; bucket sort'],
    ['busca-binaria', 'Busca linear e binária', 'Procurar em dados ordenados em O(log n).', 'busca binária; lower_bound; primeira/última ocorrência; busca em vetor rotacionado'],
    ['busca-resposta', 'Busca binária na resposta', 'Achar o melhor valor testando "dá para fazer com X?".', 'divisão de tarefas; menor capacidade; raiz quadrada inteira; problemas de otimização monotônicos'],
    ['dois-ponteiros', 'Dois ponteiros e janela deslizante', 'Percorrer o vetor com dois índices para evitar O(n²).', 'par com soma alvo; maior subarray válido; janela de tamanho k; remover duplicados'],
    ['prefixos', 'Somas de prefixo e diferenças', 'Responder somas de intervalos em O(1).', 'soma de prefixo 1D e 2D; vetor de diferenças; contagem de subarrays com soma k'],
  ]),
  cat('recursao', '🔁', 'Recursão e backtracking', 'Resolver problemas grandes chamando a si mesmo em problemas menores.', [
    ['recursao-basica', 'Recursão básica', 'Caso base, chamada recursiva e pilha de chamadas.', 'fatorial; Fibonacci; soma de dígitos; potência; Torre de Hanói'],
    ['divisao-conquista', 'Divisão e conquista', 'Dividir, resolver as partes e combinar.', 'merge sort; exponenciação rápida; par de pontos mais próximos; subarray máximo'],
    ['backtracking', 'Backtracking', 'Explorar todas as possibilidades desfazendo escolhas.', 'permutações; subconjuntos; combinações com soma alvo; geração de senhas'],
    ['puzzles', 'Quebra-cabeças clássicos', 'Problemas de busca exaustiva com poda.', 'N-rainhas; Sudoku; labirinto; passeio do cavalo; caça-palavras'],
    ['memoizacao', 'Memoização', 'Guardar resultados de chamadas para não recalcular.', 'Fibonacci com cache; caminhos em grade; ponte para programação dinâmica'],
    ['flood-fill', 'Flood fill e recursão em grades', 'Preencher e contar regiões conectadas.', 'contar ilhas; balde de tinta; regiões fechadas; maior área'],
  ]),
  cat('dp', '🧮', 'Programação dinâmica', 'Quebrar problemas em subproblemas que se repetem e combinar as respostas.', [
    ['dp-1d', 'DP em uma dimensão', 'Estados indexados por uma posição ou quantidade.', 'escadas; ladrão de casas; maior soma de subarray (Kadane); decodificar mensagens'],
    ['dp-grade', 'DP em grades', 'Caminhos e custos em matrizes.', 'número de caminhos; caminho de custo mínimo; maior quadrado de 1s; obstáculos'],
    ['mochila', 'Problema da mochila', 'Escolher itens com limite de capacidade.', 'mochila 0/1; mochila ilimitada; soma de subconjunto; troco de moedas (DP)'],
    ['dp-strings', 'DP em sequências e strings', 'Comparar e transformar sequências.', 'LCS; distância de edição (Levenshtein); LIS; maior subsequência palindrômica'],
    ['dp-intervalos', 'DP em intervalos', 'Estados definidos por um intervalo [i, j].', 'multiplicação de cadeia de matrizes; cortar bastão; estourar balões'],
    ['dp-bitmask', 'DP com bitmask', 'Representar subconjuntos como bits no estado.', 'caixeiro-viajante (TSP); atribuição de tarefas; cobertura de conjuntos'],
    ['dp-arvores', 'DP em árvores', 'Combinar respostas dos filhos para o pai.', 'conjunto independente máximo; diâmetro; subárvore de maior soma'],
    ['dp-contagem', 'DP de contagem e combinatória', 'Contar maneiras com módulo grande.', 'contagem de caminhos; partições de inteiros; módulo 1e9+7; DP de dígitos'],
  ]),
  cat('guloso', '💰', 'Algoritmos gulosos', 'Fazer a melhor escolha local e provar que ela leva ao ótimo.', [
    ['intervalos', 'Escalonamento de intervalos', 'Escolher o máximo de atividades sem conflito.', 'seleção de atividades; salas de reunião; mesclar intervalos; pontos que cobrem intervalos'],
    ['troco', 'Troco e moedas', 'Quando o guloso funciona e quando falha.', 'sistema de moedas canônico; contraexemplos; menor número de notas'],
    ['huffman', 'Código de Huffman', 'Compressão ótima por frequência de símbolos.', 'árvore de Huffman; fila de prioridade; tamanho do código'],
    ['ordenar-guloso', 'Ordenar e escolher', 'Problemas resolvidos ordenando por um critério esperto.', 'prazos e multas; tarefas com deadline; mochila fracionária; minimizar espera'],
  ]),
  cat('grafos', '🕸️', 'Grafos', 'Modelar redes, mapas e dependências como vértices e arestas.', [
    ['representacao', 'Representação de grafos', 'Lista e matriz de adjacência, grau e tipos de grafo.', 'lista de adjacência; matriz de adjacência; grafos dirigidos e ponderados; grau'],
    ['bfs', 'Busca em largura (BFS)', 'Explorar por camadas e achar o menor número de passos.', 'menor caminho sem pesos; níveis; BFS em grade; BFS multi-fonte'],
    ['dfs', 'Busca em profundidade (DFS)', 'Explorar até o fim e voltar.', 'componentes conexos; detecção de ciclo; grafo bipartido; DFS iterativa'],
    ['caminho-minimo', 'Caminho mínimo', 'Menor custo entre vértices com pesos.', 'Dijkstra; Bellman-Ford; Floyd-Warshall; reconstrução do caminho; ciclos negativos'],
    ['mst', 'Árvore geradora mínima', 'Conectar tudo com o menor custo total.', 'Kruskal; Prim; DSU; redes de cabos'],
    ['topologica', 'Ordenação topológica e DAGs', 'Ordenar tarefas que dependem umas das outras.', 'algoritmo de Kahn; DFS pós-ordem; pré-requisitos de disciplinas; caminho mais longo em DAG'],
    ['scc', 'Componentes fortemente conexos', 'Grupos onde todos alcançam todos.', 'Kosaraju; Tarjan; grafo condensado; 2-SAT (ideia)'],
    ['pontes', 'Pontes e pontos de articulação', 'Arestas e vértices críticos de uma rede.', 'low-link; pontes; vértices de corte; redes resilientes'],
    ['fluxo', 'Fluxo máximo e emparelhamento', 'Quanto dá para passar de uma origem a um destino.', 'Ford-Fulkerson; Edmonds-Karp; emparelhamento bipartido; corte mínimo'],
    ['arvores-grafo', 'Problemas em árvores', 'Grafos sem ciclos e suas propriedades.', 'diâmetro; LCA; profundidade; centro da árvore; binary lifting'],
  ]),
  cat('matematica', '➗', 'Matemática e teoria dos números', 'A matemática que aparece o tempo todo em programação.', [
    ['primos', 'Números primos e crivo', 'Testar e gerar primos de forma eficiente.', 'teste de primalidade; crivo de Eratóstenes; fatoração; divisores'],
    ['mdc', 'MDC, MMC e Euclides', 'Divisibilidade e o algoritmo de Euclides.', 'MDC; MMC; Euclides estendido; equações diofantinas; frações irredutíveis'],
    ['modular', 'Aritmética modular', 'Contas com resto e números gigantes.', 'exponenciação rápida; inverso modular; módulo 1e9+7; pequeno teorema de Fermat'],
    ['combinatoria', 'Combinatória', 'Contar arranjos, combinações e permutações.', 'fatorial; combinações (Pascal); permutações com repetição; princípio da inclusão-exclusão'],
    ['probabilidade', 'Probabilidade e simulação', 'Estimar resultados com sorteios e contagem.', 'geradores aleatórios (<random>); Monte Carlo; valor esperado; sementes fixas para testes'],
    ['bigint', 'Números grandes', 'Aritmética além de 64 bits.', 'soma e multiplicação de strings numéricas; fatorial grande; potências enormes'],
    ['sequencias', 'Sequências e séries', 'Padrões numéricos e suas fórmulas.', 'progressões; Fibonacci; Collatz; números perfeitos e amigos; dígitos'],
  ]),
  cat('numerico', '📈', 'Computação numérica e científica', 'Resolver problemas contínuos com números de ponto flutuante.', [
    ['ponto-flutuante', 'Ponto flutuante e precisão', 'Como double funciona e onde ele engana.', 'IEEE 754; epsilon e comparação; erro de arredondamento; somatório de Kahan'],
    ['raizes', 'Raízes de funções', 'Encontrar onde f(x) = 0.', 'bisseção; Newton-Raphson; secante; critérios de parada'],
    ['integracao', 'Integração e derivação numérica', 'Calcular áreas e taxas de variação aproximadas.', 'regra do trapézio; Simpson; diferenças finitas; Euler para EDOs'],
    ['algebra-linear', 'Álgebra linear', 'Matrizes, vetores e sistemas de equações.', 'multiplicação de matrizes; eliminação de Gauss; determinante; matriz inversa; exponenciação de matrizes'],
    ['estatistica', 'Estatística descritiva', 'Resumir conjuntos de dados.', 'média, mediana, moda; desvio padrão; percentis; histograma; regressão linear simples'],
  ]),
  cat('bits', '💡', 'Manipulação de bits', 'Trabalhar diretamente com os bits dos números.', [
    ['operadores-bits', 'Operadores bit a bit', 'AND, OR, XOR, NOT e deslocamentos.', '& | ^ ~; << e >>; ligar, desligar e inverter bits; binário para decimal'],
    ['mascaras', 'Máscaras e flags', 'Guardar várias opções booleanas em um número.', 'permissões (rwx); enum de flags; bitset; testar bit'],
    ['truques', 'Truques com bits', 'Soluções elegantes com operações de bits.', 'potência de 2; contar bits (popcount); elemento único com XOR; menor bit ligado'],
    ['subconjuntos-bits', 'Enumeração de subconjuntos', 'Percorrer todos os subconjuntos usando bits.', 'laço de 0 a 2^n; submáscaras; código de Gray'],
    ['serializacao', 'Endianness e dados binários', 'Como números são guardados em bytes.', 'little vs big endian; empacotar e desempacotar; checksums simples; hexdump'],
  ]),
  cat('geometria', '📐', 'Geometria computacional', 'Pontos, retas e polígonos resolvidos com precisão.', [
    ['vetores-2d', 'Vetores e produto vetorial', 'A ferramenta base da geometria computacional.', 'struct Ponto; produto escalar; produto vetorial; orientação (esquerda/direita); distância'],
    ['segmentos', 'Retas e segmentos', 'Interseções e posições relativas.', 'interseção de segmentos; distância ponto-reta; retas paralelas; projeção'],
    ['poligonos', 'Polígonos', 'Área, perímetro e pertinência.', 'fórmula do laço (shoelace); ponto dentro de polígono; polígono convexo; centroide'],
    ['fecho-convexo', 'Fecho convexo', 'O menor polígono convexo que contém todos os pontos.', 'Graham scan; Andrew monotone chain; perímetro do fecho'],
    ['circulos', 'Círculos e distâncias', 'Problemas com raios, colisões e proximidade.', 'interseção de círculos; ponto mais próximo; retângulos sobrepostos'],
  ]),
  cat('grafica', '🎨', 'Computação gráfica', 'Gerar e transformar imagens com matemática (testável em texto e arquivos PPM).', [
    ['rasterizacao', 'Rasterização', 'Desenhar linhas e formas em uma grade de pixels.', 'algoritmo de Bresenham; círculo do ponto médio; preenchimento de polígonos; desenho em ASCII'],
    ['transformacoes', 'Transformações geométricas', 'Mover, girar e escalar com matrizes.', 'translação; rotação; escala; coordenadas homogêneas; composição de transformações'],
    ['imagens', 'Processamento de imagens', 'Manipular pixels e aplicar filtros.', 'formato PPM/PGM; tons de cinza; brilho e contraste; blur e convolução; detecção de bordas (Sobel)'],
    ['fractais', 'Fractais', 'Imagens infinitamente detalhadas a partir de regras simples.', 'Mandelbrot em ASCII; Sierpinski; curva de Koch; L-systems'],
    ['ray-tracing', 'Ray tracing básico', 'Simular raios de luz para gerar imagens 3D.', 'interseção raio-esfera; sombreamento difuso; câmera; sombras'],
    ['projecao-3d', 'Projeção 3D', 'Levar pontos 3D para a tela 2D.', 'projeção perspectiva; projeção ortográfica; z-buffer; cubo em wireframe'],
    ['curvas', 'Curvas e interpolação', 'Movimentos e formas suaves.', 'interpolação linear (lerp); curvas de Bézier; splines; easing para animação'],
    ['colisao', 'Detecção de colisão', 'Saber quando objetos se tocam.', 'AABB; círculo-círculo; SAT (ideia); grade espacial'],
  ]),
  cat('arquivos', '📁', 'Arquivos e entrada/saída', 'Ler, escrever e organizar dados persistentes.', [
    ['texto', 'Arquivos de texto', 'Ler e gravar arquivos linha a linha com fstream.', 'ifstream e ofstream; modos de abertura; tratamento de erros de abertura; anexar'],
    ['binarios', 'Arquivos binários', 'Gravar estruturas diretamente em bytes.', 'read e write; seekg/seekp; registros de tamanho fixo; acesso aleatório'],
    ['csv', 'CSV e dados tabulares', 'Importar e exportar planilhas simples.', 'parsing de CSV; campos com aspas; relatórios agregados; ordenação de registros'],
    ['serializacao-texto', 'Serialização de objetos', 'Salvar e carregar objetos em formatos de texto.', 'formato chave=valor; JSON simples feito à mão; INI; versionamento de formato'],
    ['streams', 'Streams e formatação', 'A hierarquia de streams do C++.', 'stringstream; manipuladores; estado do stream (fail, eof); sobrecarga de <<'],
    ['filesystem', 'std::filesystem', 'Navegar por pastas e arquivos (C++17).', 'listar diretórios; caminhos; tamanho de arquivos; criar e remover pastas'],
  ]),
  cat('erros', '🛡️', 'Tratamento de erros e robustez', 'Programas que lidam bem com entradas ruins e falhas.', [
    ['excecoes', 'Exceções', 'Sinalizar e tratar erros com try/catch.', 'throw; try/catch; hierarquia std::exception; exceções próprias; rethrow'],
    ['optional', 'optional, variant e expected', 'Erros e ausência de valor sem exceções.', 'std::optional; std::variant; std::expected (C++23); códigos de erro'],
    ['validacao', 'Validação de entrada', 'Nunca confiar no que o usuário digita.', 'checar cin.fail; limites; formatos; mensagens claras; repetir leitura'],
    ['garantias', 'Garantias de exceção', 'O que continua válido quando algo falha.', 'garantia básica; forte; noexcept; copy-and-swap'],
    ['asserts', 'Asserts e contratos', 'Documentar e verificar suposições do código.', 'assert; static_assert; pré e pós-condições; invariantes de classe'],
  ]),
  cat('concorrencia', '⚡', 'Concorrência e paralelismo', 'Fazer várias coisas ao mesmo tempo com segurança.', [
    ['threads', 'Threads', 'Criar e sincronizar o término de threads.', 'std::thread; join e detach; passar argumentos; jthread (C++20)'],
    ['mutex', 'Exclusão mútua', 'Proteger dados compartilhados de condições de corrida.', 'std::mutex; lock_guard; unique_lock; condição de corrida; seção crítica'],
    ['condicao', 'Variáveis de condição', 'Fazer threads esperarem por eventos.', 'condition_variable; produtor-consumidor; fila bloqueante; despertar espúrio'],
    ['atomicos', 'Operações atômicas', 'Sincronização sem locks.', 'std::atomic; contador atômico; compare_exchange; ordem de memória (ideia)'],
    ['async', 'Tarefas assíncronas', 'Executar trabalho e buscar o resultado depois.', 'std::async; std::future; std::promise; packaged_task'],
    ['deadlock', 'Deadlocks e problemas clássicos', 'Situações em que threads travam umas às outras.', 'jantar dos filósofos; deadlock; std::scoped_lock; leitores e escritores'],
    ['thread-pool', 'Thread pool e paralelismo de dados', 'Distribuir trabalho entre várias threads.', 'pool de threads; dividir vetor em blocos; algoritmos paralelos (execution::par)'],
  ]),
  cat('moderno', '✨', 'C++ moderno (11 a 23)', 'Recursos novos que deixam o código mais seguro e expressivo.', [
    ['auto', 'auto, decltype e inferência de tipos', 'Deixar o compilador deduzir tipos.', 'auto; decltype; range-based for; structured bindings'],
    ['move', 'Semântica de movimento', 'Transferir recursos em vez de copiar.', 'rvalue references; std::move; construtor de movimento; perfect forwarding'],
    ['vocabulario', 'Tipos de vocabulário', 'Tipos modernos para expressar intenção.', 'std::optional; std::variant e std::visit; std::any; std::string_view; std::span'],
    ['lambdas-modernas', 'Lambdas avançadas', 'Lambdas genéricas, recursivas e em templates.', 'lambdas genéricas (auto); captura com inicialização; lambdas recursivas; IIFE'],
    ['cpp20', 'Novidades do C++20 e C++23', 'Os recursos mais recentes da linguagem.', 'operador <=>; std::format; ranges; concepts; std::print (C++23)'],
    ['corrotinas', 'Corrotinas e módulos (ideia)', 'Funções que pausam e continuam; organização em módulos.', 'co_yield; geradores; co_await (conceito); import e módulos'],
  ]),
  cat('padroes', '🧩', 'Padrões de projeto (Design Patterns)', 'Soluções reutilizáveis para problemas comuns de design.', [
    ['criacionais', 'Padrões de criação', 'Formas flexíveis de criar objetos.', 'Singleton; Factory Method; Abstract Factory; Builder; Prototype'],
    ['estruturais', 'Padrões estruturais', 'Compor classes e objetos em estruturas maiores.', 'Adapter; Decorator; Composite; Facade; Proxy'],
    ['comportamentais', 'Padrões comportamentais', 'Organizar a comunicação entre objetos.', 'Observer; Strategy; Command; State; Iterator; Template Method'],
    ['visitor', 'Visitor e double dispatch', 'Adicionar operações sem mudar as classes.', 'Visitor clássico; std::variant + std::visit; árvores de expressão'],
    ['idiomas', 'Idiomas do C++', 'Padrões específicos da linguagem.', 'PIMPL; CRTP; type erasure; NVI (interface não virtual); copy-and-swap'],
    ['arquitetura', 'Arquitetura de software', 'Organizar programas maiores em camadas.', 'MVC; camadas; injeção de dependência; event-driven; plugins'],
  ]),
  cat('sistemas', '🖥️', 'Sistemas operacionais e baixo nível', 'Como o computador funciona por baixo, simulado em C++.', [
    ['escalonamento', 'Escalonamento de processos', 'Decidir qual processo usa a CPU.', 'FCFS; SJF; Round-Robin; prioridades; tempo médio de espera'],
    ['paginacao', 'Gerência de memória', 'Simular paginação e substituição de páginas.', 'FIFO; LRU; ótimo (Belady); faltas de página; tabela de páginas'],
    ['alocadores', 'Alocadores de memória', 'Implementar seu próprio gerenciador de memória.', 'first fit; best fit; free list; pool allocator; fragmentação'],
    ['fs-simulado', 'Sistemas de arquivos', 'Simular diretórios, inodes e blocos.', 'árvore de diretórios; comandos mkdir/ls/cd; alocação de blocos; caminhos'],
    ['shell', 'Interpretador de comandos', 'Ler, interpretar e executar comandos.', 'parsing de comandos; variáveis; histórico; pipes (simulados)'],
    ['cpu', 'Arquitetura de computadores', 'Simular uma CPU simples.', 'registradores; conjunto de instruções; ciclo busca-execução; montador simples; cache'],
  ]),
  cat('redes', '🌐', 'Redes e protocolos', 'Comunicação entre computadores, simulada com entrada e saída.', [
    ['ip', 'Endereçamento IP e sub-redes', 'Calcular redes, máscaras e faixas de endereços.', 'IPv4; máscara e CIDR; endereço de rede e broadcast; validação de IP'],
    ['protocolos', 'Protocolos e pacotes', 'Montar e interpretar mensagens de protocolos.', 'cabeçalhos; parsing de HTTP; codificação de URL; máquina de estados de protocolo'],
    ['roteamento', 'Roteamento', 'Escolher caminhos em uma rede.', 'tabela de roteamento; maior prefixo; vetor de distâncias; estado de enlace'],
    ['confiabilidade', 'Detecção de erros e confiabilidade', 'Garantir que os dados chegaram certos.', 'checksum; CRC; bit de paridade; código de Hamming; janela deslizante (simulada)'],
    ['sockets', 'Sockets (conceitos)', 'Como programas trocam dados por TCP e UDP.', 'cliente-servidor; TCP vs UDP; portas; servidor de eco (simulado)'],
    ['falhas-parciais', 'Falhas parciais, retentativas e idempotência', 'Sistemas distribuídos em que uma parte responde e outra falha, simulados com eventos na entrada.', 'timeout e retentativa com backoff exponencial; chave de idempotência; deduplicação de mensagens; entrega pelo menos uma vez vs exatamente uma vez; circuit breaker; consistência eventual'],
  ]),
  cat('compiladores', '⚙️', 'Compiladores e interpretadores', 'Transformar texto em algo que o computador executa.', [
    ['lexico', 'Análise léxica', 'Quebrar código-fonte em tokens.', 'tokenizador; números, identificadores e operadores; comentários; erros léxicos'],
    ['parser', 'Análise sintática', 'Entender a estrutura de uma expressão ou linguagem.', 'parser recursivo descendente; gramáticas; precedência; árvore sintática (AST)'],
    ['expressoes', 'Avaliação de expressões', 'Calcular expressões matemáticas em texto.', 'notação polonesa reversa (RPN); shunting-yard; calculadora com parênteses; variáveis'],
    ['automatos', 'Autômatos e máquinas de estado', 'Modelos formais de computação.', 'autômato finito determinístico; NFA; máquina de estados; máquina de Turing (simulada)'],
    ['vm', 'Máquinas virtuais e bytecode', 'Executar instruções de uma linguagem inventada.', 'VM de pilha; bytecode; interpretador de mini-linguagem; Brainf*ck'],
  ]),
  cat('dados', '🗄️', 'Bancos de dados e sistemas de informação', 'Armazenar, indexar e consultar registros.', [
    ['crud', 'CRUD e cadastros', 'Criar, ler, atualizar e remover registros.', 'cadastro de alunos/produtos; busca por chave; validação; persistência em arquivo'],
    ['consultas', 'Consultas em memória', 'Filtrar, agrupar e juntar dados como em SQL.', 'filtros; group by; join entre tabelas; ordenação por várias colunas; top-k'],
    ['indices', 'Índices', 'Acelerar buscas em grandes volumes.', 'índice com map; índice invertido; B-tree (ideia); busca por intervalo'],
    ['transacoes', 'Transações, atomicidade e consistência', 'Manter os dados corretos mesmo com falhas e acessos simultâneos.', 'propriedades ACID; atomicidade (tudo ou nada); log de operações e desfazer (rollback); inconsistência de dados e como detectá-la; atualização perdida e leitura suja (simuladas); controle de estoque; saldo bancário'],
  ]),
  cat('jogos', '🎮', 'Jogos e simulações', 'Regras, estados e física, do tabuleiro ao game loop.', [
    ['tabuleiro', 'Jogos de tabuleiro', 'Representar tabuleiros e validar jogadas.', 'jogo da velha; damas; movimentos do xadrez; Batalha Naval; Lig 4'],
    ['automatos-celulares', 'Autômatos celulares', 'Regras locais que geram comportamentos complexos.', 'Jogo da Vida (Conway); Regra 110; formigas de Langton; simulação de incêndio florestal'],
    ['game-loop', 'Game loop e estados', 'Atualizar e desenhar o mundo a cada quadro.', 'máquina de estados do jogo; entidades; inventário; turnos'],
    ['fisica', 'Física simples', 'Movimento, gravidade e colisões.', 'velocidade e aceleração; lançamento oblíquo; colisão elástica; integração de Euler'],
    ['ia-jogos', 'IA para jogos', 'Inimigos e oponentes que tomam decisões.', 'minimax; poda alfa-beta; pathfinding A*; comportamentos por estados'],
    ['eventos-discretos', 'Simulação de eventos discretos', 'Simular sistemas com eventos ordenados no tempo.', 'fila de eventos; banco com caixas; elevadores; tráfego'],
  ]),
  cat('ia', '🤖', 'Inteligência artificial e dados', 'Algoritmos clássicos de IA e aprendizado de máquina feitos do zero.', [
    ['busca-heuristica', 'Busca heurística', 'Encontrar caminhos usando estimativas.', 'A*; busca gulosa; heurística de Manhattan; quebra-cabeça de 8 peças'],
    ['ml-classico', 'Aprendizado de máquina clássico', 'Modelos simples que aprendem com dados.', 'k-vizinhos (k-NN); regressão linear; árvore de decisão; matriz de confusão'],
    ['clustering', 'Agrupamento (clustering)', 'Separar dados em grupos parecidos.', 'k-means; distância euclidiana; normalização'],
    ['redes-neurais', 'Redes neurais simples', 'O neurônio artificial e o treinamento.', 'perceptron; função de ativação; descida do gradiente; porta XOR'],
    ['geneticos', 'Algoritmos genéticos e otimização', 'Buscar soluções imitando a evolução.', 'população; seleção; cruzamento; mutação; têmpera simulada'],
  ]),
  cat('seguranca', '🔐', 'Segurança e criptografia', 'Proteger dados e validar informações.', [
    ['classicas', 'Cifras clássicas', 'Criptografia histórica e como quebrá-la.', 'César; Vigenère; substituição; análise de frequência; cifra de transposição'],
    ['hashing', 'Funções de hash', 'Resumos de dados e suas aplicações.', 'hash de strings (polinomial); djb2; FNV; verificação de integridade; senhas com sal'],
    ['assimetrica', 'Criptografia moderna (simplificada)', 'As ideias por trás do RSA e da troca de chaves.', 'RSA com números pequenos; Diffie-Hellman; XOR e one-time pad'],
    ['validadores', 'Dígitos verificadores', 'Validar documentos e códigos.', 'CPF e CNPJ; algoritmo de Luhn (cartões); ISBN; código de barras EAN'],
    ['seguro', 'Programação segura', 'Evitar falhas que viram vulnerabilidades.', 'buffer overflow; sanitização de entrada; overflow de inteiros; princípio do menor privilégio'],
    ['fronteiras', 'Fronteiras de confiança', 'Decidir onde um dado deixa de ser confiável e validar exatamente ali.', 'mapear fronteiras de confiança (modelagem de ameaças simples); validar na entrada e confiar dentro; autenticação vs autorização; controle de acesso por papéis (RBAC); injeção de SQL e de comandos (simulada); lista de permissão vs lista de bloqueio'],
  ]),
  cat('qualidade', '🧪', 'Testes, qualidade e boas práticas', 'Escrever código correto, legível e fácil de manter.', [
    ['testes', 'Testes unitários', 'Verificar automaticamente se o código funciona.', 'asserts; casos de borda; mini-framework de testes; GoogleTest/Catch2 (ideia)'],
    ['tdd', 'TDD', 'Escrever o teste antes do código.', 'vermelho-verde-refatorar; testes como especificação; katas'],
    ['refatoracao', 'Refatoração e código limpo', 'Melhorar o código sem mudar o comportamento.', 'nomes claros; funções pequenas; remover duplicação; code smells'],
    ['complexidade', 'Análise de complexidade (Big-O)', 'Estimar quanto tempo e memória o algoritmo gasta.', 'notação O; melhor/pior caso; complexidade amortizada; limites de entrada'],
    ['build', 'Compilação e organização do projeto', 'Do código-fonte ao executável.', 'headers e .cpp; include guards; linker; CMake; namespaces'],
    ['depuracao', 'Depuração', 'Encontrar e corrigir bugs de forma sistemática.', 'prints estratégicos; gdb; sanitizers; reproduzir o bug; busca binária no bug'],
  ]),
  cat('engenharia', '🏗️', 'Engenharia de software', 'Do requisito ao sistema em produção: design, processo, escala e operação, praticados em programas C++ testáveis.', [
    ['requisitos', 'Requisitos funcionais e de qualidade', 'Transformar requisitos escritos em regras que o programa verifica.', 'requisito funcional virando regra de negócio; critérios de aceitação (dado/quando/então); requisitos de qualidade medidos (tempo de resposta, limites, disponibilidade); rastrear requisito até o teste; achar requisitos conflitantes ou ambíguos'],
    ['ageis', 'Metodologias ágeis (simuladas)', 'Simular o dia a dia de um time ágil a partir de dados de entrada.', 'backlog priorizado; planejamento de sprint pela capacidade do time; story points e velocidade; gráfico de burndown em texto; quadro Kanban com limite de WIP; lead time e cycle time'],
    ['acoplamento', 'Acoplamento e coesão', 'Separar responsabilidades para que uma mudança não quebre o resto do sistema.', 'acoplamento forte vs fraco; coesão de módulos; depender de interfaces, não de implementações; lei de Deméter; grafo de dependências entre módulos (achar ciclos); eventos para desacoplar'],
    ['legado', 'Código legado sem abstração e sem testes', 'Deixar testável um código monolítico sem mudar o que ele faz.', 'testes de caracterização (golden master); extrair funções de um main gigante; costuras (seams) e injeção de dependência; trocar relógio, aleatoriedade e E/S por versões falsas; refatorar em passos pequenos'],
    ['escalabilidade', 'Escalabilidade e capacidade', 'Fazer o sistema aguentar mais carga dividindo e equilibrando o trabalho.', 'balanceamento de carga (round-robin, menos conexões); particionamento e sharding; hashing consistente; cache com expiração (TTL); limitação de taxa (token bucket); filas e back-pressure'],
    ['observabilidade', 'Observabilidade: logs, métricas e tracing', 'Entender o que o sistema faz em produção pelos sinais que ele emite.', 'logs estruturados e níveis de log; contadores, histogramas e percentis (p50, p95, p99); tracing com spans e ID de correlação; alertas por limite e por taxa de erro; SLI, SLO e orçamento de erro'],
  ]),
  cat('desempenho', '🚀', 'Desempenho e otimização', 'Fazer o programa rodar mais rápido e gastar menos memória.', [
    ['cache', 'Cache e localidade de memória', 'Por que a ordem de acesso aos dados importa.', 'linha de cache; percorrer matriz por linha vs coluna; estrutura de arrays vs array de estruturas'],
    ['copias', 'Evitar cópias desnecessárias', 'Passar e retornar objetos de forma eficiente.', 'const &; move; reserve; emplace_back; RVO'],
    ['benchmark', 'Medição e benchmark', 'Medir antes de otimizar.', 'std::chrono; comparar algoritmos; perfis; otimizações do compilador (-O2)'],
    ['fast-io', 'Entrada e saída rápidas', 'Ler e escrever grandes volumes de dados.', 'ios::sync_with_stdio(false); cin.tie; buffers; leitura manual'],
    ['otimizacao-algoritmica', 'Otimização algorítmica', 'Trocar O(n²) por O(n log n) ou O(n).', 'pré-processamento; tabelas de consulta; poda; memoização'],
  ]),
];

export const TOPIC_COUNT = CATEGORIES.reduce((n, c) => n + c.topics.length, 0);

/** Procura a categoria e, opcionalmente, o tema. Retorna null se não existir. */
export function findTopic(categoryId, topicId) {
  const category = CATEGORIES.find((c) => c.id === categoryId);
  if (!category) return null;
  if (!topicId) return { category, topic: null };
  const topic = category.topics.find((t) => t.id === topicId);
  return topic ? { category, topic } : null;
}

/** Nome curto da seleção, como "OOP › Herança". */
export function topicLabel(sel) {
  if (!sel) return 'Variado';
  return sel.topic ? `${sel.category.name} › ${sel.topic.name}` : sel.category.name;
}

/** Descrição da seleção para a IA. */
export function topicPrompt(sel) {
  if (!sel) return '';
  const { category, topic } = sel;
  if (topic) {
    return `Tema: ${topic.name} (categoria ${category.name}). ${topic.description}
Subtemas possíveis: ${topic.subtopics.join('; ')}.`;
  }
  return `Categoria: ${category.name}. ${category.description}
Temas da categoria: ${category.topics.map((t) => `${t.name} (${t.subtopics.join(', ')})`).join('; ')}.`;
}
