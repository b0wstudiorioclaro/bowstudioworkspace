# Entrar com Google

Vale para o modo equipe (Supabase). No modo local não há login social; o botão não aparece. A versão anterior, com Firebase, continua documentada em `legacy/`.

## Como funciona

- As telas de login, criar conta e convite mostram **Entrar com Google** acima do formulário com senha. Os dois jeitos de entrar convivem.
- O botão chama `supabase.auth.signInWithOAuth` com PKCE (`src/components/ui/GoogleButton.tsx`). O Google confirma o e-mail, então o Supabase não envia e-mail de confirmação e o limite de envio deixa de afetar o cadastro.
- O gatilho `app.enforce_invitation` continua valendo: uma conta Google sem convite pendente para o mesmo e-mail é recusada. O Supabase devolve `Database error saving new user`, que o app mostra como "Este e-mail não tem convite".
- Na primeira entrada, `app.handle_new_user` cria o perfil com o nome do Google e liga a pessoa à organização com o papel e as áreas do convite.
- Erros devolvidos pelo Google na URL são guardados por um script em `index.html` antes do roteador e exibidos na tela de login.
- Quem já tem conta com senha e entra com o Google do mesmo e-mail continua na mesma conta: o Supabase vincula as duas identidades.

## Configuração

### 1. Google Cloud Console

1. Acesse <https://console.cloud.google.com/> com a conta Google do estúdio e crie um projeto (ex.: `BOW Studio Gestão`).
2. Em **APIs e serviços → Tela de consentimento OAuth** (ou **Google Auth Platform → Branding**), escolha o tipo **Externo** e preencha o nome do app, o e-mail de suporte e o e-mail do desenvolvedor. Em **Domínios autorizados**, adicione `supabase.co` e `github.io` (ou o domínio próprio, quando houver).
3. Em **Público**, clique em **Publicar app**. Os escopos usados (`openid`, `email`, `profile`) não exigem verificação do Google. Sem publicar, só as contas listadas como testadoras conseguem entrar.
4. Em **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**, escolha **Aplicativo da Web**.
   - **Origens JavaScript autorizadas:** `https://b0wstudiorioclaro.github.io`
   - **URIs de redirecionamento autorizados:** a URL de callback que o Supabase mostra no passo 2, no formato `https://<id-do-projeto>.supabase.co/auth/v1/callback`
5. Copie o **ID do cliente** e a **Chave secreta do cliente**. A chave secreta vai somente para o painel do Supabase, nunca para o código ou o repositório.

### 2. Supabase

1. Em **Authentication → Sign In / Providers → Google**, ative o provedor, cole o ID do cliente e a chave secreta e salve. A URL de callback aparece nessa mesma tela.
2. Em **Authentication → URL Configuration**:
   - **Site URL:** `https://b0wstudiorioclaro.github.io/bowstudioworkspace/`
   - **Redirect URLs:** `https://b0wstudiorioclaro.github.io/bowstudioworkspace/` e, para testes locais, `http://localhost:5173/`

### 3. Teste

1. Na tela de convites do workspace, convide uma conta Google de teste.
2. Abra o link do convite numa janela anônima, clique em **Continuar com Google** e escolha a conta convidada. A pessoa deve entrar direto na organização.
3. Tente entrar com uma conta Google sem convite. Deve aparecer "Este e-mail não tem convite".

Referências: [Login com Google no Supabase](https://supabase.com/docs/guides/auth/social-login/auth-google) e [credenciais OAuth do Google](https://support.google.com/cloud/answer/6158849).

## Cena da tela de acesso

A cena usa a mesma versão do Three.js e o SVG do [hero institucional](https://bowstudio.com.br/). O símbolo desacelera sob o cursor, gira ao arrastar e salta com clique ou toque. O núcleo e o SVGLoader estão em `vendor/` com licença MIT. A tela mostra uma imagem do primeiro quadro durante o carregamento, com movimento reduzido ou sem WebGL.
