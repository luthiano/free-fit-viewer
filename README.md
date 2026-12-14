# Free FIT Viewer

Visualizador gratuito, open-source (MIT) e 100% client-side para arquivos `.fit` (*Flexible and Interoperable Data Transfer*, tecnologia proprietária da Garmin International, Inc.) gerados por dispositivos como Amazfit®/Zepp®, Garmin®, COROS®, Polar® e Suunto®, com suporte a arrastar-e-soltar local e integração nativa ao menu **"Abrir com"** do **Google Drive™**.

URL de publicação: `https://luthiano.com/free-fit-viewer/`

> **Aviso de independência e propriedade intelectual:** projeto pessoal independente de Luthiano Vasconcelos, sem vínculo institucional com o TRE-CE e sem afiliação, patrocínio ou endosso de Garmin International, Inc., Zepp Health Corporation, COROS Wearables, Inc., Polar Electro Oy, Suunto Oy ou Google LLC. O formato `.FIT` (*Flexible and Interoperable Data Transfer*) é tecnologia proprietária pertencente à Garmin International, Inc.

## Principais características
- **100% client-side (zero backend):** o arquivo `.fit` é decodificado diretamente na memória do navegador; nenhum dado de treino ou coordenada GPS é enviado a servidores.
- **Conformidade por arquitetura (LGPD, GDPR e CPRA):** sem coleta, armazenamento, venda ou compartilhamento de dados pessoais ou sensíveis de saúde.
- **Interface bilíngue (PT-BR / EN) e acessibilidade:** detecção automática de idioma, seletor `PT | EN`, navegação por teclado (*skip link*) e widget oficial **VLibras (Gov.br)**.
- **Parser `.fit` puro em JavaScript (MIT, zero dependências):** lê cabeçalhos FIT 1.0/2.0, validação CRC-16, *developer fields*, timestamps comprimidos, sessões, laps e registros de telemetria.
- **Integração Google Drive™ com privilégio mínimo:** usa exclusivamente os escopos não sensíveis `drive.file` e `drive.install` (sem acesso amplo ao Drive e sem necessidade de auditoria paga CASA).
- **Visualizações incluídas no MVP:**
  - KPIs de distância, tempo, ritmo/velocidade, FC média/máx, elevação, cadência/calorias e deriva aeróbica (Pa:Hr);
  - Gráfico interativo de telemetria (FC, Ritmo, Elevação e Cadência);
  - Silhueta vetorial do trajeto (sem mapa de ruas, com recorte opcional de início/fim para privacidade);
  - Distribuição de zonas de FC (Z1–Z5) com FC máxima ajustável;
  - Tabela de parciais (laps nativos ou splits automáticos de 1 km);
  - Exportação rápida de resumo em JSON (sem GPS) e registros em CSV;
  - Inspetor técnico dos metadados binários `.fit`.

## Execução local
```bash
python3 -m http.server 8080
```
Abra `http://localhost:8080` no navegador.

## Configuração do Google Drive (modo Testing no Google Cloud)
1. Crie um projeto no Google Cloud Console e ative **Google Drive API** (e opcionalmente **Google Picker API**).
2. Em **OAuth consent screen**, configure **External**, adicione seu e-mail em **Test users** e inclua apenas os escopos `drive.file` e `drive.install`.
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

- **Formato `.FIT` (*Flexible and Interoperable Data Transfer*):** tecnologia proprietária pertencente à **Garmin International, Inc.** (Garmin Ltd. ou suas subsidiárias). Este projeto implementa um parser independente em JavaScript apenas para leitura local e interoperabilidade com arquivos do próprio usuário, sem redistribuir código proprietário ou SDK oficial da Garmin®.
- **Garmin®** e **ANT+®** são marcas registradas da **Garmin Ltd.** ou de suas subsidiárias (incluindo a **Garmin International, Inc.**).
- **Amazfit®** e **Zepp®** são marcas registradas da **Zepp Health Corporation** e/ou de suas afiliadas (incluindo Anhui Huami Information Technology Co., Ltd.).
- **COROS®** é marca registrada da **COROS Wearables, Inc.** (e Guangdong COROS Sports Technology Co., Ltd.).
- **Polar®** é marca registrada da **Polar Electro Oy**.
- **Suunto®** é marca registrada da **Suunto Oy**.
- **Google Drive™** e **Google Workspace™** são marcas comerciais da **Google LLC**.

Todas as marcas citadas pertencem exclusivamente aos seus respectivos proprietários e são utilizadas apenas de forma descritiva/nominativa para indicar compatibilidade técnica com arquivos `.fit`, sem qualquer afiliação ou endosso.
