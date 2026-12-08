/**
 * Passos do tour de novidades. Mudar TOUR_VERSION oferece o tour de novo a todo mundo.
 * - `for`: "gm" ou "player"; sem ele, aparece para todos
 * - `panel` e `view`: o que abrir antes ("menu" | "main" | "side"; importa no celular)
 * - `tab`: aba da ficha a abrir; `target`: o que destacar. Sem alvo na tela, o texto fica no centro
 * - `demos`: botões para experimentar (ver Tour.jsx)
 */
import { FOCUS } from "../utils/rampageRules";

export const TOUR_VERSION = "3.4";

const STEPS = [
  {
    id: "atributos",
    panel: "main",
    view: "sheet",
    tab: "attributes",
    target: ".stats-grid",
    title: "Role direto da ficha",
    text: "Clique no nome de um atributo para rolar o teste dele. O valor já entra na conta.",
  },
  {
    id: "habilidades",
    panel: "main",
    view: "sheet",
    tab: "abilities",
    target: '[data-tour="tab-abilities"]',
    title: "Habilidades rolam sozinhas",
    text: "“Usar” gasta a barra e rola o campo Dado. Se o texto da habilidade citar um dado, como 2d6, dá para clicar nele também.",
  },
  {
    id: "dados",
    panel: "side",
    view: "dice",
    target: ".dice-mode",
    title: "Dados em 3D",
    text: "Escolha aqui como os dados aparecem. Se o aparelho ficar lento com o 3D, use a animação leve.",
  },
  {
    id: "efeitos",
    panel: "side",
    view: "dice",
    target: ".dice-stage",
    title: "Os extremos do d20 brilham",
    text: "No 2 e no 19, uma aura acende em volta do dado. No 1 e no 20, a tela inteira pisca. Experimente:",
    demos: [2, 19, 1, 20].map((value) => ({ die: value, label: `Tirar ${value}` })),
  },
  {
    id: "descanso",
    panel: "main",
    view: "sheet",
    target: '[data-tour="rest"]',
    title: "Descansar",
    text: `O descanso curto recupera parte das barras, e o longo recupera tudo.${
      FOCUS.inspiration ? ` Quem já estava bem ganha ${FOCUS.inspiration} no descanso longo.` : ""
    }`,
  },
  {
    id: "gaveta",
    for: "player",
    panel: "main",
    view: "sheet",
    target: '[data-tour="shelve"]',
    title: "Guarde fichas na gaveta",
    text: "Uma ficha engavetada sai da lista principal sem ser apagada. Ela fica em “Engavetadas”, no menu.",
  },
  {
    id: "sessoes",
    for: "player",
    panel: "menu",
    target: '[data-tour="join"]',
    title: "Entre na sessão por aqui",
    text: "As sessões abertas aparecem numa lista. É só escolher a do seu mestre.",
  },
  {
    id: "avisos",
    for: "player",
    title: "A mesa chama você",
    text: "Durante a sessão, um aviso com som aparece quando é a sua vez e quando o mestre pede um teste. No pedido, um botão já rola o teste certo.",
    demos: [
      { sound: "turn", label: "Ouvir “sua vez”" },
      { sound: "request", label: "Ouvir “teste pedido”" },
    ],
  },
  {
    id: "pausa",
    for: "player",
    title: "Pausa anônima",
    text: "Precisa de uma pausa? No menu da sessão, use “Pedir pausa (anônimo)”. Só o mestre recebe o aviso, sem o seu nome.",
  },
  {
    id: "gravacao",
    for: "player",
    title: "Gravação da mesa",
    text: "O mestre pode gravar a sessão. Seu microfone só grava se você aceitar. Pode usar outros apps enquanto isso, mas não feche o site nem bloqueie a tela.",
  },
  {
    id: "campanhas",
    for: "player",
    panel: "menu",
    target: '[data-tour="campaigns"]',
    title: "Campanhas",
    text: "Depois de participar de uma sessão da campanha, você pode rever aqui as imagens mostradas e o diário que o mestre compartilhar.",
  },
  {
    id: "mestre-campanhas",
    for: "gm",
    panel: "menu",
    target: '[data-tour="campaigns"]',
    title: "Campanhas",
    text: "Reúnem as sessões, as tramas que só você vê, o mural de imagens e um diário que o app começa a escrever quando a sessão termina.",
  },
  {
    id: "mestre-preparar",
    for: "gm",
    panel: "menu",
    target: '[data-tour="prepare"]',
    title: "Prepare a sessão antes",
    text: "Monte cenas, fichas, imagens e trilhas, e deixe na gaveta até o dia. Uma sessão nova também pode aproveitar partes de outra.",
  },
  {
    id: "mestre-bestiario",
    for: "gm",
    panel: "menu",
    target: '[data-tour="bestiary"]',
    title: "Bestiário",
    text: "Guarde aqui as fichas de criaturas e NPCs, prontas para entrar no mapa e fora da sua lista principal.",
  },
  {
    id: "mestre-token",
    for: "gm",
    title: "Tudo pelo token",
    text: "No mapa, clique num token para aplicar dano, cura, efeitos e condições, ou para abrir a ficha.",
  },
  {
    id: "mestre-teste",
    for: "gm",
    title: "Peça um teste",
    text: "Escolha o teste e quem rola. Cada jogador recebe um aviso com som e um botão para rolar. A dificuldade pode ficar escondida.",
    demos: [{ sound: "request", label: "Ouvir o aviso" }],
  },
  {
    id: "mestre-pausa",
    for: "gm",
    title: "Pausa anônima",
    text: "Os jogadores podem pedir uma pausa sem se identificar. Só você recebe o aviso.",
    demos: [{ sound: "pause", label: "Ouvir o aviso" }],
  },
  {
    id: "mestre-trilha",
    for: "gm",
    title: "Trilha por cena",
    text: "Cada cena pode ter a própria música. Ao trocar de cena, uma some enquanto a outra entra. Dá para repetir, seguir para a próxima ou tocar uma vez.",
  },
  {
    id: "mestre-gravacao",
    for: "gm",
    title: "Grave a mesa",
    text: "Cada pessoa que aceitar grava do próprio aparelho. Ao parar, um MP3 com todas as vozes é baixado e fica guardado em Gravações, no menu. Faça um teste curto antes da sessão.",
  },
  {
    id: "mestre-sistemas",
    for: "gm",
    panel: "menu",
    target: '[data-tour="systems"]',
    title: "Monte outros sistemas de regras",
    text: "Crie um sistema do zero, de um modelo ou de uma cópia do Cataclysm. Dá para mudar dados, atributos, perícias, barras, contas e textos, e baixar o arquivo para outro mestre.",
  },
  {
    id: "meus-dados",
    panel: "side",
    view: "dice",
    target: ".dice-mode",
    title: "Dados do seu jeito",
    text: "Em “Personalizar meus dados”, escolha cores, desenhe nas faces ou use uma imagem. A mesa vê os seus dados quando você rola.",
  },
  {
    id: "passar-itens",
    for: "player",
    panel: "main",
    view: "sheet",
    title: "Passe itens e dinheiro",
    text: "Durante a sessão, o botão “Passar” no inventário manda o item direto para a ficha de outro jogador.",
  },
  {
    id: "mestre-objetos",
    for: "gm",
    title: "Objetos e baús",
    text: "No mapa, em “Área / objeto”, coloque coisas que os jogadores pegam e guardam na ficha. Um objeto escondido só aparece para quem passar no teste que você pedir.",
  },
  {
    id: "mestre-chefe",
    for: "gm",
    title: "Entrada de chefe",
    text: "Em Ferramentas, monte apresentações com nome, imagem e música. Nos lembretes, há também um relógio que enche aos poucos.",
  },
  {
    id: "fim",
    panel: "menu",
    target: '[data-tour="tour"]',
    title: "É isso!",
    text: "Para rever tudo, use “Tour de novidades” no menu. Clique em Concluir para o tour não aparecer de novo.",
  },
];

export const tourSteps = (isGm) => STEPS.filter((s) => !s.for || s.for === (isGm ? "gm" : "player"));
