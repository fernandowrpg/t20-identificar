# T20 - Identificar Criatura

Módulo Foundry VTT para o sistema Tormenta20: teste de Misticismo (CD 15 + ND) para identificar criaturas.
Sucesso = 1 pergunta, +1 a cada 5 acima da CD. Informações reveladas ficam visíveis a todos no token.

## Instalação
Manifest: `https://github.com/fernandowrpg/t20-identificar/releases/latest/download/module.json`

## Uso
- Selecione seu token, dê target na criatura e use **Shift+I** (ou o botão 🎩 nos controles de token, ou a macro `game.modules.get("t20-identificar-criatura").api.identificar()`).
- **Alt+I** / passar o mouse no token: ver o que se sabe.
- Mestre: botão 📖 no HUD do token para revelar campos e escrever notas.

## Publicar nova versão
Crie uma release no GitHub com tag `vX.Y.Z`; o workflow anexa `module.json` e `module.zip`.
