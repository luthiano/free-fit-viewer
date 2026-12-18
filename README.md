# Free FIT Viewer

Visualizador gratuito, open-source (MIT) e 100% client-side para arquivos de treino `.fit`, `.fit.gz`, `.tcx`, `.tcx.gz` e `.gpx` gerados por dispositivos como Amazfit®/Zepp®, Garmin®, COROS®, Polar® e Suunto®, com suporte a arrastar-e-soltar local e integração nativa ao menu **"Abrir com"** e ao seletor do **Google Drive™**.

URL de publicação: `https://luthiano.com/free-fit-viewer/`

> **Aviso de independência e propriedade intelectual:** projeto pessoal independente de Luthiano Vasconcelos, sem vínculo institucional com o TRE-CE e sem afiliação, patrocínio ou endosso de Garmin International, Inc., Zepp Health Corporation, COROS Wearables, Inc., Polar Electro Oy, Suunto Oy ou Google LLC. Os formatos `.FIT` (*Flexible and Interoperable Data Transfer*) e `.TCX` (*Training Center XML*) são tecnologias da Garmin International, Inc., e o formato `.GPX` é um esquema XML aberto mantido pela TopoGrafix.

## Principais características
- **100% client-side (zero backend):** arquivos `.fit`, `.fit.gz`, `.tcx`, `.tcx.gz` e `.gpx` são descompactados e decodificados diretamente na memória do navegador (via `DecompressionStream('gzip')` e `DOMParser` nativos); nenhum dado de treino ou coordenada GPS é enviado a servidores.
- **Conformidade por arquitetura (LGPD, GDPR e CPRA):** sem coleta, armazenamento, venda ou compartilhamento de dados pessoais ou sensíveis de saúde.
- **Interface bilíngue (PT-BR / EN) e acessibilidade:** detecção automática de idioma, seletor `PT | EN`, navegação por teclado (*skip link*) e widget oficial **VLibras (Gov.br)** carregado sob demanda apenas na versão em português (PT-BR).
- **Parsers puros em JavaScript (MIT, zero dependências):**
  - `.FIT` / `.FIT.GZ`: cabeçalhos FIT 1.0/2.0, validação CRC-16, *developer fields*, timestamps comprimidos, sessões, laps e telemetria;
  - `.TCX` / `.TCX.GZ`: atividades, voltas nativas, trackpoints, FC, cadência e extensões `<TPX>`;
  - `.GPX` / `.GPX.GZ`: trilhas e rotas com cálculo automático de distância (Haversine), velocidade suavizada, elevação com filtro anti-jitter e parciais de 1 km.
- **Integração Google Drive™ com privilégio mínimo:** usa exclusivamente os escopos não sensíveis `drive.file` e `drive.install` (sem acesso amplo ao Drive e sem necessidade de auditoria paga CASA).
- **Visualizações e ferramentas incluídas (v0.3.0):**
  - KPIs de distância, tempo, ritmo/velocidade, FC média/máx, elevação, cadência/calorias e deriva aeróbica (Pa:Hr);
  - Gráfico interativo de telemetria (FC, Ritmo, Elevação e Cadência) e silhueta vetorial com recorte opcional de privacidade;
  - Distribuição de zonas de FC (Z1–Z5) com FC máxima ajustável e tabela de parciais;
  - **Salvar no Google Agenda (via URL, 0 escopos OAuth extras):** abre o evento pré-preenchido no padrão `fit2cal` (emoji, métricas e link clicável para o arquivo no Google Drive, se disponível);
  - **Gerar Card PNG (100% local via Canvas 2D):** gera cards prontos para Story 9:16, Feed 1:1 e Wide 16:9 nos temas Escuro, Claro e **Transparente** (PNG alpha para colar sobre fotos), com download e cópia para a área de transferência;
  - **Modo Comparação lado a lado (*Ghost Overlay*):** compara 2 treinos abertos com deltas de KPI, curvas sobrepostas por distância (km) e tabela de parciais comparadas;
  - **Conversor e Anonimizador `.GPX`:** converte qualquer treino com GPS para `.gpx` limpo, com recorte configurável de início/fim em metros (200 m a 1.000 m) e opções para remover FC, cadência e timestamps;
  - Exportação rápida em JSON (sem GPS), CSV e inspetor técnico de metadados.

## Execução local
```bash
python3 -m http.server 8080
```
Abra `http://localhost:8080` no navegador.

## Configuração do Google Drive (Google Cloud Console)
1. Crie um projeto no Google Cloud Console e ative **Google Drive API** (e opcionalmente **Google Picker API**).
2. Em **OAuth consent screen**, configure **External** e inclua apenas os escopos não sensíveis `drive.file` e `drive.install`.
3. Em **Credentials**, crie um **OAuth Client ID (Web application)** com *Authorized JavaScript origins*:
   - `https://luthiano.com`
   - `http://localhost:8080` (opcional para testes locais)
4. Em **Google Drive API → Drive UI Integration**, configure:
   - **Open URL:** `https://luthiano.com/free-fit-viewer/`
   - **Primary MIME types:** `application/vnd.ant.fit`
   - **Secondary MIME types:** `application/octet-stream`
   - **Secondary file extensions:** `fit`
   - Marque suporte a abrir múltiplos arquivos.
5. Informe o `clientId` (e `appId`) em `js/config.js` e cadastre a chave da Google Picker API como *Actions Secret* `GOOGLE_PICKER_API_KEY` (injetada apenas no artefato de deploy via `.github/workflows/deploy-pages.yml`, mantendo o repositório público sem chaves expostas).

## Propriedade Intelectual e Marcas Registradas

- **Formatos `.FIT` (*Flexible and Interoperable Data Transfer*) e `.TCX` (*Training Center XML*):** tecnologias da **Garmin International, Inc.** (Garmin Ltd. ou suas subsidiárias). Este projeto implementa parsers independentes em JavaScript apenas para leitura local e interoperabilidade com arquivos do próprio usuário, sem redistribuir código proprietário ou SDK oficial da Garmin®.
- **Formato `.GPX`:** esquema XML aberto mantido pela **TopoGrafix**.
- **Garmin®** e **ANT+®** são marcas registradas da **Garmin Ltd.** ou de suas subsidiárias (incluindo a **Garmin International, Inc.**).
- **Amazfit®** e **Zepp®** são marcas registradas da **Zepp Health Corporation** e/ou de suas afiliadas (incluindo Anhui Huami Information Technology Co., Ltd.).
- **COROS®** é marca registrada da **COROS Wearables, Inc.** (e Guangdong COROS Sports Technology Co., Ltd.).
- **Polar®** é marca registrada da **Polar Electro Oy**.
- **Suunto®** é marca registrada da **Suunto Oy**.
- **Google Drive™**, **Google Calendar™** e **Google Workspace™** são marcas comerciais da **Google LLC**.

Todas as marcas citadas pertencem exclusivamente aos seus respectivos proprietários e são utilizadas apenas de forma descritiva/nominativa para indicar compatibilidade técnica, sem qualquer afiliação ou endosso.
