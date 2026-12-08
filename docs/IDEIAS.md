# Ideias para RPG online

## Feitas em 08/12/2026

| Ideia | Como ficou |
|---|---|
| Campanhas | Reúnem sessões, diário, tramas (só do mestre) e mural. Uma sessão nova pode aproveitar cenas, mídia, tokens e áreas de outra. |
| Criar o sistema pela tela | Menu › Sistemas de regras. Ver [SISTEMAS.md](SISTEMAS.md). |
| Rolar clicando na ficha | Botão no nome do atributo e nos dados citados nos textos, fora dos campos de edição. |
| Dano, cura e efeito pelo token | No lugar de "aplicar dano pela conversa": o mestre clica no token e escreve o valor. |
| Pedir teste | O mestre escolhe quem rola. A dificuldade pode ficar escondida. |
| Bestiário | Fichas completas engavetadas, fora da lista principal. |
| Aviso de "sua vez" | Aviso na tela, som curto e vibração. |
| Condições no token | Lista comum, ou a do sistema de regras. |
| Diário automático | Resumo ao encerrar a sessão, para o mestre completar e compartilhar. |
| Gravador da mesa | Cada pessoa aceita e grava do próprio aparelho. Ao parar, um MP3 só é baixado no aparelho do mestre e guardado na conta dele. |
| Sessões preparadas | No lugar de "marcar a próxima sessão": a sessão fica na gaveta até o dia, e uma já usada pode voltar para lá. |
| Mural da campanha | As imagens mostradas ficam disponíveis para rever. |
| Trilha por cena | Troca suave, com repetir, seguir para a próxima ou tocar uma vez. |
| Pausa anônima | Avisa só o mestre. Só o horário do pedido é salvo. |
| Reações | Quatro emojis que sobem do token de quem tocou. |
| Prêmios da sessão | Aparecem para todos ao terminar e entram no diário. Rolagens secretas e do mestre não contam. |
| Dados personalizados | Cores, material, imagem de fundo e desenho por dado. A mesa vê a rolagem com os dados da pessoa. |
| Entrada de chefe | Pacotes com nome, frase, imagem, música e cor, que podem ser ligados a uma criatura do bestiário. |
| Minha vez | **Em teste, pode sair.** Para tirar: `MyTurn.jsx`, `MyTurn.css` e o uso em `EditorLayout.jsx`. |
| Passar item ou dinheiro | Sai de uma ficha e entra na outra no mesmo passo. Também dá para deixar no mapa. |
| Desfazer | Seta de voltar no token e na lista de combate. Vale até recarregar a página. |
| Sussurro | Texto ou imagem da biblioteca para uma pessoa só. |
| Objetos e baús | No lugar da antiga área "Prop / grupo". Podem ficar escondidos até alguém passar num teste. |
| Relógio de tensão | Uma opção dos lembretes, com 4, 6 ou 8 partes. |

## Recusadas

- **Votação rápida, resumo do que a pessoa perdeu e tabelas aleatórias.** O grupo não usaria.
- **Login de verdade.** O app é só do grupo, e a senha serve para ninguém mexer sem querer na ficha do outro. Vale rever se o app for aberto a mesas de fora: hoje, o que fica escondido na tela não está protegido no banco.

## Limites conhecidos

- **Escondido só na tela:** objetos escondidos e sussurros não aparecem para os outros no app, mas o banco não os protege.
- **Gravador:** a página precisa ficar aberta. Trocar de app costuma funcionar, mas depende do celular: ligações e apps que usam o microfone o tiram do site, e a economia de bateria pode suspender a página. No iPhone, use o Safari normal, não o site instalado na tela inicial. Quando a pessoa volta, a gravação continua sozinha. As vozes separadas (cerca de 240 KB por pessoa por minuto) são apagadas depois que o MP3 é guardado (cerca de 18 MB por hora).
- **Sistema de regras:** a escolha vale por navegador. Ao entrar numa sessão que usa outro, o app avisa e troca com um clique.
