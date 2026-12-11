/** Versão exibida no badge de novidades (login). Incremente a cada release. */
export const APP_CHANGELOG_VERSION = "3.8.0";

export const CHANGELOG_ENTRIES = [
  {
    version: "3.8.0",
    date: "2026-12-11",
    title: "Modo avançado dos sistemas",
    sections: [
      {
        heading: "Para o mestre",
        items: [
          "No editor de sistemas, o botão Avançado abre um ambiente com blocos ligados: clique num bloco para ver o que ele afeta e mudar os valores.",
          "Modo JSON: edite o sistema como texto. Antes de aplicar, o app mostra os erros e o que não entraria como está escrito.",
          "Manual do formato dentro do app, com um botão que copia o manual e o seu sistema para pedir ajuda a uma IA.",
        ],
      },
    ],
  },
  {
    version: "3.7.0",
    date: "2026-12-10",
    title: "Regras próprias nos sistemas",
    sections: [
      {
        heading: "Para o mestre",
        items: [
          "Fórmulas salvas: dê um nome a uma conta, como BONUS_RACA = NIVEL * 5, e use esse nome em qualquer outra.",
          "Bônus por escolha: se a Raça for Yotun, a ficha ganha bônus em atributo, teste, perícia, máximo de barra ou valor calculado.",
          "Vida por nível escrita como conta, com dados: 1d8 + mod(CON).",
          "Barras que travam ao zerar com regras próprias: para onde vão, se regeneram e quando destravam (valor, rodadas, turnos, nível ou só você).",
          "Rolagens na ficha, como Cura 2d8, que somam ou tiram de barras.",
          "Escolha como cada conta arredonda: para baixo, para cima ou para o mais próximo. O erro aparece enquanto você digita.",
          "Campos do personagem podem ser uma lista de opções.",
        ],
      },
      {
        heading: "Para todos",
        items: [
          "A ficha mostra de onde vem cada bônus, e avisa o que subiu quando um bônus aumenta.",
        ],
      },
    ],
  },
  {
    version: "3.6.0",
    date: "2026-12-08",
    title: "Dados do seu jeito e mais vida na mesa",
    sections: [
      {
        heading: "Para todos",
        items: [
          "Meus dados, no menu: escolha cor e material, desenhe nas faces ou use uma imagem de fundo. Os outros veem os seus dados rolando.",
          "Reações: toque num emoji e ele sobe do seu token.",
          "Passe itens e dinheiro para a ficha de outro jogador, ou deixe no mapa.",
          "Sussurro: na conversa da mesa, escolha uma pessoa e mande texto ou imagem só para ela.",
          "Prêmios no fim da sessão, guardados também no diário da campanha.",
          "Minha vez (em teste): no celular, a sua vez abre um painel só com barras, atalhos e habilidades que dá para usar.",
        ],
      },
      {
        heading: "Para o mestre",
        items: [
          "Objetos e baús no mapa, que os jogadores pegam e guardam na ficha. Podem ficar escondidos até alguém passar num teste.",
          "Apresentações: junte nome, imagem e música para a entrada de um chefe.",
          "Relógio de tensão, nos lembretes: 4, 6 ou 8 partes, para todos ou só para você.",
          "A seta de voltar, ao lado do nome, desfaz dano, cura ou efeito.",
        ],
      },
    ],
  },
  {
    version: "3.5.0",
    date: "2026-12-08",
    title: "Gravações guardadas na conta",
    sections: [
      {
        heading: "Para o mestre",
        items: [
          "Ao parar de gravar, o app junta as vozes sozinho, baixa o MP3 no seu aparelho e guarda uma cópia na sua conta.",
          "Gravações, no menu: ouça, baixe de novo, renomeie ou apague.",
        ],
      },
      {
        heading: "Para todos",
        items: [
          "A gravação aguenta melhor quando você usa outro app no celular, e volta sozinha se o microfone cair.",
          "Um aviso mostra quando a sua voz ainda está sendo enviada.",
        ],
      },
    ],
  },
  {
    version: "3.4.0",
    date: "2026-12-08",
    title: "Tour de novidades e sistemas completos",
    sections: [
      {
        heading: "Para todos",
        items: [
          "Um tour mostra o que mudou. Se você sair no meio, ele continua de onde parou na próxima vez. Para rever, use o menu.",
          "Ao entrar numa sessão, aparecem só as fichas do sistema dela.",
        ],
      },
      {
        heading: "Para o mestre",
        items: [
          "Sistemas de regras: escolha o dado dos testes, crie perícias, moedas, equipamento, pontos de sorte, resultados especiais e lore.",
          "Testes de tirar o valor ou menos, como nos jogos de d100.",
          "Copie o Cataclysm como base, ou troque sistemas por arquivo com outros mestres.",
        ],
      },
      {
        heading: "Correções",
        items: [
          "Em telas médias, o quadro de atributos passava da borda da ficha.",
          "Os termos importantes voltaram a ficar destacados na página de regras.",
        ],
      },
    ],
  },
  {
    version: "3.3.0",
    date: "2026-12-08",
    title: "Campanhas, bestiário, gravador e sistemas próprios",
    sections: [
      {
        heading: "Para todos",
        items: [
          "No d20, 2 e 19 acendem uma aura vermelha ou verde em volta do dado; 1 e 20 piscam a tela.",
          "Clique no nome de um atributo para rolar o teste, ou num dado citado no texto de uma habilidade.",
          "Aviso com som quando é a sua vez e quando o mestre pede um teste.",
          "Pedir pausa (anônimo), no menu da sessão: só o mestre é avisado, sem saber quem pediu.",
          "Campanhas: reveja as imagens já mostradas e o diário que o mestre compartilhar.",
        ],
      },
      {
        heading: "Para o mestre",
        items: [
          "Campanhas guardam sessões, diário automático, tramas e mural. Uma sessão nova pode aproveitar partes de outra.",
          "Prepare sessões com cenas, fichas, imagens e trilhas, e deixe na gaveta até o dia.",
          "Bestiário: fichas prontas fora da lista principal.",
          "Clique num token para aplicar dano, cura, efeitos e condições.",
          "Peça um teste e escolha quem rola.",
          "Trilha por cena, com troca suave e opção de repetir.",
          "Gravação da mesa: cada um aceita e grava do próprio aparelho, e você baixa um MP3 só.",
          "Sistemas de regras: crie o seu pela tela, com atributos, barras, contas, condições e regras.",
        ],
      },
      {
        heading: "Correções",
        items: ["Uma sessão criada há mais de 6 horas podia ser encerrada com gente jogando."],
      },
    ],
  },
  {
    version: "3.2.0",
    date: "2026-12-08",
    title: "Habilidades rolam o dado",
    sections: [
      {
        heading: "Novidades",
        items: [
          "Nas habilidades, o campo «Dano» agora se chama «Dado». Ao clicar em Usar, ele rola sozinho e aparece na mesa.",
          "Aceita atributos, como 2d6+FIS, e texto junto, como 4d8 + sangramento.",
          "Habilidades com dado e sem custo também têm o botão Usar.",
        ],
      },
    ],
  },
  {
    version: "3.1.0",
    date: "2026-12-08",
    title: "Dados 3D e sessões abertas",
    sections: [
      {
        heading: "Novidades",
        items: [
          "Dados 3D com física: o resultado é o lado em que o dado para. Clique em qualquer lugar para pular.",
          "No painel de dados, escolha a animação: 3D, Leve ou Instantânea.",
          "Sessões abertas: veja as mesas em andamento e quem está nelas, e entre sem precisar do código.",
          "A sessão fica aberta enquanto houver alguém nela e se encerra depois de 6 horas vazia.",
        ],
      },
      {
        heading: "Correções",
        items: [
          "Ter uma Certeza guardada não impede mais o descanso: a Inspiração continua acumulando, até 3.",
          "Os campos de texto do inventário, das habilidades e da ficha estão maiores e crescem com o texto.",
        ],
      },
    ],
  },
  {
    version: "3.0.0",
    date: "2026-12-08",
    title: "Visual novo, mesa em tempo real e sistemas próprios",
    sections: [
      {
        heading: "Novidades",
        items: [
          "Aba Mesa: conversa e rolagens de todos na mesma lista. Escreva /r 2d6+3 para rolar pela conversa.",
          "Dados: d100, vantagem, fórmula livre, rolagem secreta e atalhos salvos na ficha.",
          "Mapa: arraste e aproxime com mouse ou dedos, vida nos tokens, destaque de quem está na vez e dois cliques para apontar um lugar.",
          "Mestre: ordem por iniciativa, dano e cura com a vida atual à vista, duplicar inimigos e pintar a névoa arrastando.",
          "Cada RPG pode ter nome, cores, atributos, barras, iniciativa e críticos próprios.",
          "No celular, uma barra embaixo troca entre ficha, mapa, dados e mesa.",
        ],
      },
      {
        heading: "Correções",
        items: [
          "A ficha aberta do jogador mostra na hora o dano dado pelo mestre e não o desfaz mais ao salvar.",
          "Os botões − e + das barras não perdem mais o último clique.",
          "Cancelar o descanso não aplica mais um descanso curto.",
          "Recarregar a página não tira mais você da conta.",
          "Errar o nome no login não cria mais uma conta nova sem perguntar.",
          "Ficha apagada por engano pode ser recuperada em «Desfazer».",
        ],
      },
    ],
  },
  {
    version: "2.2.2",
    date: "2026-06-22",
    title: "Correção crítica — Sessão rápida",
    sections: [
      {
        heading: "Correções",
        items: [
          "Sessão rápida quebrava o app (erro ao fechar o assistente) — tela ficava só com o fundo.",
          "Assistente de sessão agora desmonta de verdade ao criar ou ao mudar de rota.",
          "Overlays do mapa fecham com Esc ou clique fora; áreas sem células não quebram mais o mapa.",
          "Mapa embutido com altura mínima visível; erros exibem mensagem em vez de tela vazia.",
        ],
      },
    ],
  },
  {
    version: "2.2.1",
    date: "2026-06-22",
    title: "Correções de Sessão e Mapa",
    sections: [
      {
        heading: "Correções — Sessão e mapa",
        items: [
          "Tela em branco ao criar sessão (assistente ou rápida): overlay do assistente fechava tarde demais e cobria a interface.",
          "Overlays do mapa (adicionar token, configurações) agora ficam contidos na área do mapa, sem cobrir a tela inteira.",
          "Ao entrar numa sessão, a aba Mapa abre automaticamente.",
          "Botão voltar do navegador volta ao estado normal (fecha modais e restaura a aba Ficha).",
          "Tokens sem nome não quebram mais a renderização do mapa.",
          "Mensagem de erro clara quando a sessão não carrega ou foi encerrada.",
        ],
      },
      {
        heading: "Novidades — Sessão",
        items: [
          "Botão «Terminar sessão» para o mestre (remove a sessão; «Sair da sessão» apenas sai sem apagar).",
        ],
      },
    ],
  },
  {
    version: "2.2.0",
    date: "2026-06-02",
    title: "Biblioteca do Mestre, Rodadas e Correções",
    sections: [
      {
        heading: "Correções — Rolagem de dados",
        items: [
          "Modificador agora é somado uma única vez ao final (soma dos dados + mod), não em cada dado.",
          "Vantagem e desvantagem usam o modificador definido nos campos acima do botão.",
        ],
      },
      {
        heading: "Novidades — Mestre",
        items: [
          "Biblioteca de imagens e sons (URLs ou upload) atrelada ao perfil.",
          "Assistente ao criar sessão: escolher mídia e sequência de mapas.",
          "Contador de rodadas/turnos e lembretes (privados ou públicos).",
          "Handouts de imagem e sons sincronizados na mesa.",
          "Troca de mapas na sequência (tokens separados por cena).",
        ],
      },
      {
        heading: "Novidades — Geral",
        items: [
          "Ícone de novidades na tela de login com badge (!) até você abrir.",
        ],
      },
    ],
  },
  {
    version: "2.1.0",
    date: "2026-06-01",
    title: "Notas de Perfil + Import/Export",
    sections: [
      {
        heading: "Notas de Perfil",
        items: [
          "Notas pessoais com Markdown, tags, busca e fixar.",
          "Rota /notas, sidebar e botão dentro da sessão.",
        ],
      },
      {
        heading: "Import/Export",
        items: [
          "Exportar ficha em JSON por grupos (Mecânica, Narrativa, Personalização).",
          "Importar com resolução de conflitos.",
        ],
      },
    ],
  },
];

export function getLatestChangelogEntry() {
  return CHANGELOG_ENTRIES[0] || null;
}

export function hasUnreadChangelog() {
  if (typeof window === "undefined") return false;
  try {
    const seen = localStorage.getItem(`cataclysm-changelog-seen-${APP_CHANGELOG_VERSION}`);
    return !seen;
  } catch {
    return false;
  }
}

export function markChangelogSeen() {
  try {
    localStorage.setItem(`cataclysm-changelog-seen-${APP_CHANGELOG_VERSION}`, "1");
  } catch {
    // ignore
  }
}
