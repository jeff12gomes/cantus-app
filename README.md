# CANTUS
Hinário digital e plataforma de gestão de ministérios de louvor, responsivo para Android, iPhone e desktop.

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

Os 516 registros de `data/hinario.json` são importados sem alterar o esquema de origem. O repositório assíncrono `ISongRepository` usa atualmente `LocalStorageSongRepository`; edições, músicas novas e arranjos são mesclados por número e guardados em `cantus_custom_songs_v2`. Favoritos, perfil de demonstração e tema também permanecem no dispositivo.

O leitor público contém busca por título/número/letra, filtros por tipo e assunto, favoritos, metadados e modo de leitura. A Área do Ministério oferece acervo editável, cifra ChordPro com transposição em semitons, metadados de arranjo e modo palco. Repertório/cultos e escalas estão estruturados como áreas de próxima etapa. O seletor de perfil Líder/Admin habilita a edição; Membro mantém o acervo somente para consulta.

## PWA

O manifesto e service worker permanecem ativos para instalação e cache offline. Publique o conteúdo de `dist/` em HTTPS. Em desenvolvimento, `localhost` permite testar a instalação; no iOS, use **Compartilhar → Adicionar à Tela de Início**.
