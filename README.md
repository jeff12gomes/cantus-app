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

## Hinário e dados locais

Os 516 registros de `data/hinario.json` são importados sem alterar o esquema de origem. O repositório assíncrono `ISongRepository` usa atualmente `LocalStorageSongRepository`; edições, músicas novas e arranjos são mesclados por número e guardados no armazenamento local. Os favoritos, o perfil de demonstração e o tema também permanecem salvos no dispositivo.

A Área do Ministério oferece acervo editável, cifra ChordPro com transposição, repertório e cronograma de cultos, gestão de integrantes, bloqueio de indisponibilidade, escalas e confirmação de presença. Os repositórios locais assíncronos são interfaces substituíveis para uma futura integração com Firebase.

As chaves locais existentes são mantidas para preservar os dados instalados; nenhuma migração ou limpeza de dados é necessária.

Novos códigos de convite usam o formato `SELAH-XXXX`; a validação continua aceitando códigos no formato legado.

## PWA e GitHub Pages

O manifesto e o service worker permitem instalação e cache offline. Publique o conteúdo de `dist/` em HTTPS. O caminho base atual do GitHub Pages permanece `/cantus-app/`; em desenvolvimento, `localhost` permite testar a instalação. No iOS, use **Compartilhar → Adicionar à Tela de Início**.
