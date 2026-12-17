# Gerador de prompts 3D (com login e Pix)

Site onde a pessoa cria uma conta, compra **20 usos por R$ 4,99 (Pix)** e gera prompts de cena em inglês, com até 900 caracteres, para colar no YouTube Create. Cada clique em "Criar prompts" gasta 1 uso, mesmo com 3 cenas.

O site já vem com os dois vídeos virais no topo (1,2 mi e 155 mil).

## O que tem aqui

- `server.js`: o servidor inteiro (login, saldo, Claude, Pix). Não precisa instalar nada, só ter o Node 20 ou mais novo.
- `public/`: as telas do site e os vídeos.
- `test/run.js`: teste que simula o Claude e o Mercado Pago e confere o fluxo todo (`node test/run.js`).
- `.env.example`: lista das variáveis que você configura no servidor.

## Como o dinheiro e os usos funcionam

1. A pessoa toca em "Comprar mais usos". O site pede um Pix de R$ 4,99 ao Mercado Pago e mostra o QR Code e o "copia e cola".
2. Quando o Pix é pago, o site confere o pagamento direto no Mercado Pago (valor e pedido) e libera os 20 usos **uma única vez**.
3. Se a pessoa pagar e fechar a página, os usos entram quando ela abrir o site de novo.
4. Se o Claude der erro na hora de gerar, o uso é devolvido.

## Passo a passo para publicar

### 1. Chave do Claude
Crie uma conta em console.anthropic.com, gere uma chave de API (`ANTHROPIC_API_KEY`) e coloque crédito na conta. Cada geração custa centavos para você, veja a tabela de preços no site deles antes de definir o seu preço.

### 2. Mercado Pago
1. Em mercadopago.com.br/developers, crie uma aplicação com **Checkout API** (pagamentos online).
2. Copie o **Access Token de produção** (começa com `APP_USR`). Ele é o `MP_ACCESS_TOKEN`.
3. Depois que o site estiver no ar, vá em **Webhooks** da aplicação, escolha o modo **Produção**, coloque a URL `https://SEU-SITE/api/webhook/mercadopago`, marque o evento **Order (Mercado Pago)** e salve. Ele mostra uma **assinatura secreta**: copie para `MP_WEBHOOK_SECRET`.

Os nomes dos menus do Mercado Pago mudam de vez em quando. O webhook é um reforço: o site também confere o pagamento sozinho.

### 3. Colocar no ar (exemplo com o Render)
1. Suba esta pasta para um repositório no GitHub.
2. No Render, crie um **Web Service** ligado ao repositório. Comando para iniciar: `node server.js`. Não precisa de comando de build.
3. Em **Environment**, cadastre as variáveis do arquivo `.env.example` (as obrigatórias primeiro).
4. **Importante, os dados ficam em arquivo.** Contas e saldos ficam em `DATA_DIR/db.json`. Se o servidor apagar os arquivos quando reinicia (é o caso dos planos gratuitos de muitos serviços), você **perde as contas e os saldos**. Use um disco persistente (confira se o seu plano oferece), aponte `DATA_DIR` para ele e faça cópia do `db.json` de vez em quando. Railway e Fly.io também têm volumes.

### 4. Teste antes de divulgar
Crie uma conta de teste, compre os R$ 4,99 de verdade, confira se os 20 usos entraram e gere um prompt. Depois confira no painel do Mercado Pago se o valor caiu.

## Dar usos na mão (para quem comprou o e-book ou entrou no VIP)
Defina `ADMIN_KEY` (mínimo 16 caracteres) e rode, trocando os valores:

```
curl -X POST https://SEU-SITE/api/admin/grant \
  -H "content-type: application/json" \
  -H "x-admin-key: SUA_ADMIN_KEY" \
  -d '{"email":"pessoa@exemplo.com","uses":20}'
```

Para dar usos grátis a quem cria conta, use `FREE_USES` (por exemplo `FREE_USES=2`).

## O que ainda não tem
- **"Esqueci minha senha"**: não existe, porque o site não envia e-mail. Quem esquecer precisa falar com você.
- **Reembolso**: é feito pelo painel do Mercado Pago, e os usos você tira na mão editando o `db.json`.
- **Política de privacidade e termos de uso**: o site guarda e-mail e senha (a senha fica embaralhada, ninguém lê). Você precisa de uma política de privacidade. Fale com um contador sobre nota fiscal e impostos.

## Rodar no seu computador
```
ANTHROPIC_API_KEY=... MP_ACCESS_TOKEN=... node server.js
```
Abra http://localhost:3000. Sem as chaves o site abre, mas não gera prompt nem cobra.
