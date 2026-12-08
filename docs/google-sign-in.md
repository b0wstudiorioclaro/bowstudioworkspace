# Entrar com Google

- O Google Identity Services exibe o botão oficial e entrega uma credencial de identidade ao navegador.
- O workspace troca essa credencial por uma sessão no Firebase via `accounts:signInWithIdp`, reaproveitando a integração REST.
- O Firebase confirma o e-mail do Google. A aprovação administrativa e o perfil continuam determinando o acesso aos dados. A conta principal do estúdio recebe o perfil de Administrador no primeiro acesso.

## Configuração

1. No Firebase Console, abra **Authentication → Sign-in method**, ative **Google** e selecione um e-mail de suporte. Mantenha uma conta por endereço de e-mail.
2. Em **Authentication → Settings → Authorized domains**, adicione `b0wstudiorioclaro.github.io` e o host do domínio final. Para testes, autorize só os hosts usados na prévia.
3. No Google Cloud Console, use um **ID do cliente OAuth do tipo aplicativo da Web** do projeto Firebase. Inclua as origens HTTPS do GitHub Pages e do domínio final em **Origens JavaScript autorizadas**, sem caminho. Para a prévia local, autorize a origem e a porta usadas.
4. Preencha `googleClientId` em `firebase-config.json` com o ID terminado em `.apps.googleusercontent.com`. O código usa só o ID público. O segredo OAuth fica no console do provedor.
5. Valide uma conta Google nova e uma existente no projeto de teste. Se o Firebase pedir confirmação de vínculo, entre com a senha da mesma conta e marque **Vincular esta conta ao Google ao entrar**.
6. Aprove os textos jurídicos e publique o build e as regras de aceite na mesma janela de atualização.

Referências: [Google Identity Services](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid?hl=pt-br) e [Firebase Auth REST](https://firebase.google.com/docs/reference/rest/auth/).

## Cena da tela de acesso

A cena usa a mesma versão do Three.js e o SVG do [hero institucional](https://bowstudio.com.br/). O símbolo desacelera sob o cursor, gira ao arrastar e salta com clique ou toque. O núcleo e o SVGLoader estão em `vendor/` com licença MIT. A tela mostra uma imagem do primeiro quadro durante o carregamento, com movimento reduzido ou sem WebGL.
