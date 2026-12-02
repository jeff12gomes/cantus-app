# SelahSet

Hinário digital offline e plataforma de gestão de louvor, responsiva para Android, iPhone e desktop.

## Executar em desenvolvimento

```sh
npm install
npm run dev
```

## Build e pré-visualização

```sh
npm run build
npm run preview
```

## Firebase Auth e Firestore

O SelahSet usa Firebase Authentication (provedor **E-mail/Senha**) e o banco Firestore `selahset-database` do projeto `selahset-app`. Copie `.env.example` para `.env.local` e preencha as seis variáveis públicas do SDK Web antes de executar o app:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=selahset-app
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Obtenha os valores em **Firebase Console → Configurações do projeto → Seus apps**. Habilite E-mail/Senha em **Authentication → Sign-in method** e crie o banco `selahset-database` em **Firestore Database**. Para o deploy do GitHub Pages, cadastre os mesmos nomes como **Actions variables** do repositório. Sem a configuração completa, o app continua no modo local/offline.

As regras em `firestore.rules` limitam cada usuário autenticado aos próprios documentos. Publique-as no projeto e banco nomeado com `firebase deploy --only firestore:rules --project selahset-app`. Cada conta tem seu próprio espaço de dados em `users/{uid}`.

No primeiro login, os valores encontrados nas chaves legadas são importados uma vez para a conta atual. A importação não apaga nem renomeia as chaves locais, não substitui documentos que já existem na nuvem e mantém os registros locais caso a operação falhe. Firestore também usa cache persistente com suporte a múltiplas abas.

## Hinário e dados locais

Os 516 registros de `data/hinario.json` são importados sem alterar o esquema de origem. Sem uma sessão Firebase, edições, músicas novas e arranjos são guardados no armazenamento local; com sessão, são sincronizados no Firestore e o armazenamento local serve como origem para a importação inicial. Os favoritos, o perfil de demonstração e o tema continuam salvos no dispositivo.

A Área do Ministério oferece acervo editável, cifra ChordPro com transposição, repertório e cronograma de cultos, gestão de integrantes, bloqueio de indisponibilidade, escalas e confirmação de presença. Os dados remotos são isolados por conta Firebase; para compartilhar dados entre contas, será necessário adicionar um modelo de equipes e associação de membros.

As chaves locais existentes são mantidas para preservar os dados instalados; nenhuma migração ou limpeza de dados é necessária.

Novos códigos de convite usam o formato `SELAH-XXXX`; a validação continua aceitando códigos no formato legado.

## PWA e GitHub Pages

O manifesto e o service worker permitem instalação e cache offline. Publique o conteúdo de `dist/` em HTTPS. O caminho base atual do GitHub Pages permanece `/cantus-app/`; em desenvolvimento, `localhost` permite testar a instalação. No iOS, use **Compartilhar → Adicionar à Tela de Início**.
