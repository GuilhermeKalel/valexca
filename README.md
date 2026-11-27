# 🌸 Valeska Studio IA — Criador de Ofertas

Aplicativo web completo para a loja **Valeska Perfumes & Mimos**, pronto para hospedar na **Vercel** com backend seguro (Serverless Functions) para a API do Google Gemini.

## 📁 Estrutura do Projeto

- `public/index.html` — Aplicativo completo (envio de foto, máscaras de preço, estúdio IA, 3 layouts em 1080px HD, legenda automática e download/compartilhamento).
- `api/generate-image.js` — Função Serverless na Vercel que chama a IA do Google mantendo sua chave secreta protegida no servidor.
- `api/generate-caption.js` — Função Serverless na Vercel para gerar legendas persuasivas para Instagram e WhatsApp.
- `api/health.js` — Verifica se a chave `GEMINI_API_KEY` está configurada corretamente.
- `vercel.json` — Configuração de tempo limite das funções na Vercel (até 60s para geração de imagens).

---

## 🚀 Como subir na Vercel (Passo a Passo)

### 1. Gerar sua chave gratuita da API Gemini
1. Acesse **[aistudio.google.com/apikey](https://aistudio.google.com/apikey)** e faça login com uma conta Google.
2. Clique em **Create API key** (Criar chave de API).
3. Copie a chave gerada (ela começa com `AIza...`).

> **Importante:** A geração de imagens pela API Gemini pode exigir faturamento (Pay-as-you-go) ativado no Google AI Studio dependendo da cota gratuita vigente da sua conta. Mesmo sem faturamento ou em caso de instabilidade, o app possui fallback automático usando a foto original com toda a identidade visual da loja.

### 2. Subir os arquivos para o GitHub
1. Extraia o arquivo `valeska-studio-ia-vercel.zip`.
2. Crie um repositório novo (pode ser **Privado**) em **[github.com/new](https://github.com/new)** chamado `valeska-studio-ia`.
3. Envie os arquivos da pasta `valeska-studio-ia` para o repositório (pelo botão **Add file > Upload files** no GitHub ou via Git).
   - Certifique-se de que `vercel.json`, `package.json`, a pasta `public/` e a pasta `api/` fiquem na **raiz** do repositório.

### 3. Publicar na Vercel
1. Acesse **[vercel.com](https://vercel.com)** e faça login com sua conta do GitHub.
2. Clique em **Add New... > Project** e importe o repositório `valeska-studio-ia`.
3. **Antes de clicar em Deploy**, abra a seção **Environment Variables** e adicione:
   - **Name:** `GEMINI_API_KEY`
   - **Value:** *(cole a chave `AIza...` do Google AI Studio)*
4. Clique em **Deploy** e aguarde cerca de 30 segundos.
5. Pronto! A Vercel vai gerar um link (ex: `https://valeska-studio-ia.vercel.app`) que sua sogra pode abrir no celular e até salvar na tela inicial como aplicativo (**"Adicionar à tela de início"**).

---

## 💡 Dica de Uso no Celular da sua Sogra
- **iPhone (Safari):** Abrir o link da Vercel → tocar no botão de compartilhar (quadrado com seta para cima) → **Adicionar à Tela de Início**.
- **Android (Chrome):** Abrir o link da Vercel → tocar nos três pontinhos → **Adicionar à tela inicial**.
