# Ideias para RPG online

Propostas ainda não feitas, da que mais ajuda a mesa para a que menos ajuda. Esforço: P (um dia), M (alguns dias), G (semanas).

## Antes de abrir para outros mestres

1. **Login de verdade (M).** Hoje a senha fica em texto puro no banco e é comparada no navegador. O Firebase Authentication resolve isso e permite regras de acesso no Firestore: cada um mexe só na própria ficha, e o mestre, nas da sua mesa. Rolagens secretas e a vida dos inimigos hoje só ficam escondidas na tela; com as regras, ficam protegidas também no banco.
2. **Campanhas (M).** A sessão se encerra depois de 6 horas sem ninguém. Uma campanha guardaria jogadores, mapas, notas e o sistema de regras, e cada encontro continuaria de onde parou. O sistema passaria a ser da campanha, e não do navegador.
3. **Criar o sistema pela tela (G).** Um formulário para nome, cores, atributos e barras, salvo no banco. O mestre não precisaria editar arquivos nem publicar o app.

## Durante o jogo

4. **Rolar clicando na ficha (P).** Tocar em "DES" rola o teste; tocar no dano de uma habilidade rola o dano.
5. **Aplicar dano pela conversa (P).** Uma rolagem de dano na Mesa ganha o botão "Aplicar em…", com a lista de tokens.
6. **Pedir teste (P).** O mestre escolhe "Teste de MEN" e os jogadores recebem um botão para rolar. Os resultados chegam juntos.
7. **Bestiário do mestre (M).** Guardar inimigos prontos (nome, imagem, vida, ataques) e colocá-los no mapa com um clique.
8. **Aviso de "sua vez" (P).** Som curto e vibração no celular.
9. **Condições no token (P).** Ícones de envenenado, caído ou invisível, ligados aos efeitos que já existem.

## Entre uma sessão e outra

10. **Diário automático (M).** Ao encerrar, gerar um resumo com rolagens marcantes, quem caiu e os níveis ganhos, para o mestre completar.
11. **Marcar a próxima sessão (P).** Os jogadores votam em datas dentro da campanha.
12. **Mural da campanha (M).** Imagens, cartas e pistas já mostradas ficam disponíveis para rever.

## Para dar clima

13. **Trilha por cena (P).** Cada cena do mapa guarda o próprio som e troca junto com ela.
14. **Segurança na mesa (P).** Um botão anônimo de "pausar a cena", que avisa só o mestre.

## Por onde eu começaria

O item 1, porque os outros dependem de contas confiáveis. Depois os itens 4, 5 e 6: são pequenos, usam o que já existe e aceleram todo combate.
