/**
 * Free FIT Viewer - Lightweight bilingual i18n module (pt-BR / en)
 * Zero dependencies. Auto-detects browser language with localStorage persistence.
 */

const STORAGE_KEY = 'ffv_lang';

const SPORTS_I18N = {
  'pt-BR': {
    0: 'Atividade Genérica',
    1: 'Corrida',
    2: 'Ciclismo',
    3: 'Transição',
    4: 'Treino Fitness',
    5: 'Natação',
    6: 'Basquete',
    7: 'Futebol',
    8: 'Tênis',
    10: 'Treinamento',
    11: 'Caminhada',
    15: 'Multiesporte',
    17: 'Trilha / Hiking',
    18: 'Multiesporte',
    21: 'Remo',
    37: 'Montanhismo',
    41: 'Caiaque',
    43: 'Piso / Esteira'
  },
  en: {
    0: 'Generic Activity',
    1: 'Running',
    2: 'Cycling',
    3: 'Transition',
    4: 'Fitness Training',
    5: 'Swimming',
    6: 'Basketball',
    7: 'Soccer',
    8: 'Tennis',
    10: 'Training',
    11: 'Walking',
    15: 'Multisport',
    17: 'Hiking',
    18: 'Multisport',
    21: 'Rowing',
    37: 'Mountaineering',
    41: 'Kayaking',
    43: 'Treadmill'
  }
};

const SUB_SPORTS_I18N = {
  'pt-BR': {
    0: 'Geral',
    1: 'Esteira',
    2: 'Rua',
    3: 'Trilha',
    4: 'Pista',
    5: 'Spinning',
    6: 'Ciclismo Indoor',
    7: 'Estrada',
    8: 'Mountain Bike',
    17: 'Piscina',
    18: 'Águas Abertas',
    20: 'Treino de Força',
    26: 'Cardio',
    46: 'Gravel',
    58: 'Virtual'
  },
  en: {
    0: 'General',
    1: 'Treadmill',
    2: 'Street',
    3: 'Trail',
    4: 'Track',
    5: 'Spinning',
    6: 'Indoor Cycling',
    7: 'Road',
    8: 'Mountain Bike',
    17: 'Pool',
    18: 'Open Water',
    20: 'Strength Training',
    26: 'Cardio',
    46: 'Gravel',
    58: 'Virtual'
  }
};

const ZONE_NAMES_I18N = {
  'pt-BR': {
    Z1: 'Z1 Recuperação',
    Z2: 'Z2 Aeróbica',
    Z3: 'Z3 Tempo',
    Z4: 'Z4 Limiar',
    Z5: 'Z5 Máximo'
  },
  en: {
    Z1: 'Z1 Recovery',
    Z2: 'Z2 Aerobic',
    Z3: 'Z3 Tempo',
    Z4: 'Z4 Threshold',
    Z5: 'Z5 Maximum'
  }
};

const DICT = {
  'pt-BR': {
    pageTitle: 'Free FIT Viewer — Visualizador gratuito de arquivos .fit, .tcx e .gpx no navegador e Google Drive™',
    pageDescription: 'Visualize arquivos .fit, .fit.gz, .tcx, .tcx.gz e .gpx (Amazfit®/Zepp®, Garmin®, COROS®, Polar®, Suunto®) direto no navegador ou pelo Google Drive™, 100% local, open-source e compatível com LGPD, GDPR e CPRA.',
    skipToContent: 'Pular para o conteúdo principal',
    brandSub: 'Abra, compare e compartilhe seus treinos FIT, GPX e TCX no navegador. Grátis, sem conta e 100% privado.',
    backToApp: '← Voltar ao aplicativo',
    themeDark: '☾ Escuro',
    themeLight: '☀ Claro',
    themeToggleLabel: 'Alternar tema claro e escuro',
    langSwitchLabel: 'Selecionar idioma',

    dropTitle: 'Visualize arquivos .fit, .tcx e .gpx em segundos',
    dropLead: 'Arraste um ou mais arquivos <strong>.fit</strong>, <strong>.fit.gz</strong>, <strong>.tcx</strong>, <strong>.tcx.gz</strong> ou <strong>.gpx</strong> (Amazfit®/Zepp®, Garmin®, COROS®, Polar®, Suunto®) ou abra direto do seu <strong>Google Drive™</strong>. Tudo roda localmente no seu navegador: nenhum dado sai do seu dispositivo.',
    btnLocalFile: 'Escolher arquivo de treino',
    btnDrive: 'Abrir do Google Drive™',
    btnDemo: 'Testar com .fit de exemplo',

    privacyPill: '100% local no navegador · Zero upload para servidor',
    lgpdBadgeTitle: 'Compatível com LGPD, GDPR e CPRA',
    lgpdBadgeDesc: 'Nenhum dado pessoal, coordenada GPS ou métrica de saúde é coletada, vendida, armazenada ou enviada a servidores.',
    lgpdReadPolicy: 'Ver Política de Privacidade',

    drivePendingDefault: '{count} arquivo(s) recebido(s) do Google Drive™. Clique para autorizar e abrir localmente no navegador.',
    drivePendingRetry: 'Não foi possível concluir a abertura automática (ex.: sessão expirada ou pop-up bloqueado). Clique ao lado para autorizar e abrir:',
    btnDriveAuthorize: 'Autorizar e abrir do Google Drive™',
    btnDriveDisconnect: 'Desconectar Google Drive™',

    statusLocalMultiLoaded: '{count} arquivos de treino carregados localmente no navegador.',
    statusLocalErrors: 'Alguns arquivos falharam: {errors}',
    statusDemoLoaded: 'Treino demonstrativo decodificado a partir de um arquivo .FIT binário real gerado na memória.',
    statusDemoError: 'Erro ao gerar demo: {error}',
    statusDriveConnecting: 'Conectando ao Google Drive™ para abrir {count} arquivo(s)...',
    statusDriveAutoConnecting: 'Reaproveitando sessão ativa do Google Drive™ para abrir {count} arquivo(s)...',
    statusDriveLoaded: '{count} arquivo(s) de treino carregado(s) do Google Drive™ diretamente na memória do navegador.',
    statusDriveDisconnected: 'Sessão do Google Drive™ encerrada e token temporário removido do navegador.',
    statusDriveError: 'Erro ao abrir do Google Drive™: {errors}',
    statusDrivePickerOpening: 'Abrindo seletor do Google Drive™...',
    statusDriveInstallConnecting: 'Conectando ao Google Drive™ (escopos mínimos drive.file e drive.install)...',
    statusDriveInstallDone: 'Google Drive™ conectado! Clique com o botão direito em qualquer .fit no Google Drive™ e escolha "Abrir com → Free FIT Viewer".',
    statusDriveUnavailable: 'Integração com Google Drive™ temporariamente indisponível nesta instância.',
    statusDriveGenericError: 'Google Drive™: {error}',

    badgeSourceDrive: 'Google Drive™',
    badgeSourceDemo: 'Demo (.fit sintético)',
    badgeSourceLocal: 'Local',
    badgeCrcOk: 'FIT CRC OK',
    badgeCrcWarn: 'FIT lido (CRC parcial)',
    badgeFormatFitGzOk: 'FIT.GZ CRC OK',
    badgeFormatFitGzWarn: 'FIT.GZ (CRC parcial)',
    badgeFormatTcx: 'TCX XML',
    badgeFormatTcxGz: 'TCX.GZ XML',
    badgeFormatGpx: 'GPX XML',
    badgeFormatGpxGz: 'GPX.GZ XML',
    btnExportJson: 'Exportar JSON',
    btnExportCsv: 'Exportar CSV',
    btnExportGpx: 'Exportar GPX',
    btnSaveCalendar: '📅 Salvar no Google Agenda',
    btnShareCard: '🤳 Gerar Card',
    btnCompareMode: '⇄ Comparar 2 treinos',
    btnCompareActive: '✓ Comparando',
    btnCompareClose: '← Voltar ao treino individual',
    btnCancel: 'Cancelar',

    compareTitle: 'Comparação lado a lado (Ghost Overlay)',
    compareSub: 'Compare métricas, curvas por distância e parciais entre dois treinos abertos.',
    compareWorkoutA: 'Treino A (base)',
    compareWorkoutB: 'Treino B (referência)',
    compareSwapLabel: 'Inverter treinos A e B',
    compareChartTitle: 'Telemetria sobreposta por distância',
    compareChartHint: 'Passe o mouse sobre o gráfico para comparar A e B ponto a ponto.',
    compareSplitsTitle: 'Parciais comparadas (A vs B)',
    cmpColPaceA: 'Ritmo A',
    cmpColPaceB: 'Ritmo B',
    cmpColSpeedA: 'Vel. A',
    cmpColSpeedB: 'Vel. B',
    cmpColDeltaPace: 'Δ Ritmo',
    cmpColDeltaSpeed: 'Δ Vel.',
    cmpColHrA: 'FC A',
    cmpColHrB: 'FC B',
    cmpColDeltaHr: 'Δ FC',

    shareModalTitle: 'Gerar Card Compartilhável (PNG)',
    shareModalSub: 'Renderizado 100% localmente no navegador. Ideal para Stories, WhatsApp ou Feed.',
    shareFormatLabel: 'Formato',
    shareFmtStory: 'Story 9:16',
    shareFmtSquare: 'Feed 1:1',
    shareFmtWide: 'Wide 16:9',
    shareThemeLabel: 'Tema',
    shareThemeDark: 'Escuro',
    shareThemeLight: 'Claro',
    shareThemeTransparent: 'Transparente',
    shareWatermarkLabel: 'Mostrar assinatura discreta',
    shareBtnDownload: 'Baixar PNG',
    shareBtnCopy: 'Copiar imagem',
    shareCopiedOk: 'Imagem copiada para a área de transferência!',
    shareCopyUnsupported: 'Seu navegador não permite copiar imagem direto; use "Baixar PNG".',
    shareDownloadedOk: 'PNG baixado localmente!',

    gpxModalTitle: 'Exportar GPX limpo e anônimo',
    gpxModalSub: 'Converta para .GPX universal protegendo seu endereço de início/fim e dados sensíveis.',
    gpxTrimLabel: 'Recortar início e fim do trajeto (privacidade)',
    gpxTrim0: 'Sem recorte (0 m)',
    gpxStripHrLabel: 'Remover frequência cardíaca (FC)',
    gpxStripCadenceLabel: 'Remover cadência',
    gpxStripTimeLabel: 'Remover data/hora exata (exportar apenas a rota)',
    gpxBtnDownload: 'Baixar arquivo .GPX',
    gpxStatsSummary: '{exported} de {original} pontos GPS mantidos ({trimmed} recortados nas pontas).',
    gpxNoGpsError: 'Este treino não possui coordenadas GPS para exportar em .GPX.',
    calendarOpenedStatus: 'Formulário do Google Agenda aberto em nova aba (padrão fit2cal).',

    kpiDistance: 'Distância',
    kpiRecordsDecoded: '{count} registros decodificados',
    kpiDuration: 'Tempo de treino',
    kpiTotalElapsed: 'Total decorrido: {time}',
    kpiMovingTime: 'Tempo em movimento',
    kpiAvgPace: 'Ritmo médio',
    kpiAvgSpeed: 'Velocidade média',
    kpiDecoupling: 'Deriva Pa:Hr: {val}%',
    kpiNoDecoupling: 'Sem cálculo de deriva',
    kpiHr: 'FC média / máx',
    kpiPeakHr: 'Pico: {hr} bpm',
    kpiNoHrSensor: 'Sem sensor de FC',
    kpiElevation: 'Ganho de elevação',
    kpiDescent: 'Descida: {m} m',
    kpiAltimeterGps: 'Altímetro / GPS',
    kpiCadenceCal: 'Cadência / Calorias',
    kpiCaloriesEst: '{kcal} kcal estimadas',
    kpiAvgPower: '{w} W médios',
    kpiExtraMetric: 'Métrica complementar',

    cardTelemetry: 'Telemetria ao longo do treino',
    metricHrShort: 'FC',
    metricPaceShort: 'Ritmo',
    metricAltitudeShort: 'Elevação',
    metricCadenceShort: 'Cadência',
    metricHrLong: 'Frequência cardíaca',
    metricPaceLong: 'Ritmo / Velocidade',
    metricAltitudeLong: 'Elevação',
    metricCadenceLong: 'Cadência',
    chartNoSeries: 'Este arquivo não contém série de {metric}.',
    chartNoDataReadout: 'Sem dados disponíveis para esta métrica.',
    chartDefaultReadout: 'Média: {avg} · Passe o mouse sobre o gráfico para inspecionar ponto a ponto.',
    chartHrPrefix: 'FC',

    cardRoute: 'Silhueta do trajeto',
    privacyTrimLabel: 'Recortar início/fim (privacidade)',
    routeNoGps: 'Sem coordenadas GPS neste arquivo',
    routeHint: 'Desenho vetorial sem mapa de ruas: preserva a forma sem expor endereços.',

    cardZones: 'Zonas de Frequência Cardíaca',
    maxHrLabel: 'FC máx:',
    zonesEmpty: 'Este arquivo não possui dados de frequência cardíaca para calcular zonas.',

    cardLaps: 'Parciais (Laps / Splits)',
    lapsSourceFit: 'Voltas nativas',
    lapsSourceAuto: 'Parciais automáticas (1 km)',
    lapsEmpty: 'Sem parciais disponíveis neste arquivo.',
    colSplit: 'Parcial',
    colDistance: 'Distância',
    colTime: 'Tempo',
    colPace: 'Ritmo',
    colSpeed: 'Velocidade',
    colAvgHr: 'FC média',
    colCadence: 'Cadência',
    lapLabelFit: 'Volta {n}',
    lapLabelAutoKm: 'Km {n}',
    lapLabelAutoPartial: 'Parcial {n} ({dist} km)',

    inspectorSummary: 'Inspecionar metadados técnicos do arquivo',
    inspectorOriginDrive: 'Google Drive™',
    inspectorOriginDemo: 'Binário .FIT sintético (Demo)',
    inspectorOriginLocal: 'Arquivo local',
    inspectorCrcOk: 'OK',
    inspectorCrcWarn: 'Aviso (CRC divergente ou zerado)',
    dateUnknown: 'Data não informada',
    deviceUnknown: 'Dispositivo FIT',
    manufacturerUnknown: 'Fabricante #{code}',
    sportUnknown: 'Esporte #{code}',

    footerNote: 'Free FIT Viewer',
    footerTrademarks: 'Os formatos .FIT (Flexible and Interoperable Data Transfer) e .TCX (Training Center XML) são tecnologias da Garmin International, Inc. O formato .GPX é um esquema XML aberto mantido pela TopoGrafix. Garmin® e ANT+® são marcas registradas da Garmin Ltd. ou de suas subsidiárias. Amazfit® e Zepp® são marcas registradas da Zepp Health Corporation. COROS® é marca registrada da COROS Wearables, Inc. Polar® é marca registrada da Polar Electro Oy. Suunto® é marca registrada da Suunto Oy. Google Drive™, Google Calendar™ e Google Workspace™ são marcas comerciais da Google LLC. Sem afiliação ou endosso.',
    footerPrivacy: 'Privacidade',
    footerTerms: 'Termos de Uso',
    footerSupport: 'Suporte',
    footerCookies: 'Preferências de cookies',
    footerGitHub: 'GitHub',

    errGisLoad: 'Google Identity Services não ficou disponível no navegador.',
    errGapiLoad: 'Google API loader indisponível.',
    errPickerInit: 'Falha ao inicializar o seletor do Google Drive™.',
    errTokenMissing: 'Não foi possível obter o token de acesso do Google Drive™.',
    errPopupBlocked: 'Autorização do Google Drive™ cancelada ou bloqueada pelo navegador.',
    errSessionExpired: 'Sessão do Google Drive™ expirou. Tente abrir novamente.',
    errDriveMeta: 'Erro ao ler metadados no Google Drive™ (HTTP {status}).',
    errDriveDownload: 'Erro ao baixar "{name}" do Google Drive™ (HTTP {status}).',
    pickerTitle: 'Selecione arquivo(s) .fit, .tcx, .gpx ou .gz no Google Drive™'
  },

  en: {
    pageTitle: 'Free FIT Viewer — Free client-side .fit, .tcx & .gpx viewer for Browser and Google Drive™',
    pageDescription: 'Open and analyze sports .fit, .fit.gz, .tcx, .tcx.gz and .gpx files (Amazfit®/Zepp®, Garmin®, COROS®, Polar®, Suunto®) directly in your browser or Google Drive™. 100% client-side, open-source, and compliant with GDPR, CPRA, and LGPD.',
    skipToContent: 'Skip to main content',
    brandSub: 'Open, compare, and share FIT, GPX, and TCX workouts in your browser. Free, no sign-up, 100% private.',
    backToApp: '← Back to app',
    themeDark: '☾ Dark',
    themeLight: '☀ Light',
    themeToggleLabel: 'Toggle light and dark theme',
    langSwitchLabel: 'Select language',

    dropTitle: 'View .fit, .tcx & .gpx files in seconds',
    dropLead: 'Drag and drop one or more <strong>.fit</strong>, <strong>.fit.gz</strong>, <strong>.tcx</strong>, <strong>.tcx.gz</strong> or <strong>.gpx</strong> files (Amazfit®/Zepp®, Garmin®, COROS®, Polar®, Suunto®) or open them directly from <strong>Google Drive™</strong>. Everything runs locally in your browser: no data ever leaves your device.',
    btnLocalFile: 'Choose workout file',
    btnDrive: 'Open from Google Drive™',
    btnDemo: 'Try sample .fit workout',

    privacyPill: '100% client-side · Zero server uploads',
    lgpdBadgeTitle: 'GDPR, CPRA & LGPD Compliant (Privacy by Design)',
    lgpdBadgeDesc: 'No personal data, GPS coordinates, or health metrics are collected, sold, shared, stored, or transmitted to any server.',
    lgpdReadPolicy: 'Read Privacy Policy',

    drivePendingDefault: '{count} file(s) received from Google Drive™. Click to authorize and open locally in your browser.',
    drivePendingRetry: 'Automatic opening could not complete (for example, expired session or blocked pop-up). Click the button to authorize and open:',
    btnDriveAuthorize: 'Authorize and open from Google Drive™',
    btnDriveDisconnect: 'Disconnect Google Drive™',

    statusLocalMultiLoaded: '{count} workout files loaded locally in your browser.',
    statusLocalErrors: 'Some files failed: {errors}',
    statusDemoLoaded: 'Sample workout decoded from a real binary .FIT file generated in memory.',
    statusDemoError: 'Error generating sample: {error}',
    statusDriveConnecting: 'Connecting to Google Drive™ to open {count} file(s)...',
    statusDriveAutoConnecting: 'Reusing active Google Drive™ session to open {count} file(s)...',
    statusDriveLoaded: '{count} workout file(s) loaded from Google Drive™ directly into browser memory.',
    statusDriveDisconnected: 'Google Drive™ session ended and temporary token cleared from your browser.',
    statusDriveError: 'Error opening from Google Drive™: {errors}',
    statusDrivePickerOpening: 'Opening Google Drive™ file picker...',
    statusDriveInstallConnecting: 'Connecting to Google Drive™ (minimal scopes drive.file and drive.install)...',
    statusDriveInstallDone: 'Google Drive™ connected! Right-click any .fit file in Google Drive™ and choose "Open with → Free FIT Viewer".',
    statusDriveUnavailable: 'Google Drive™ integration is temporarily unavailable in this instance.',
    statusDriveGenericError: 'Google Drive™: {error}',

    badgeSourceDrive: 'Google Drive™',
    badgeSourceDemo: 'Demo (synthetic .fit)',
    badgeSourceLocal: 'Local',
    badgeCrcOk: 'FIT CRC OK',
    badgeCrcWarn: 'FIT loaded (partial CRC)',
    badgeFormatFitGzOk: 'FIT.GZ CRC OK',
    badgeFormatFitGzWarn: 'FIT.GZ (partial CRC)',
    badgeFormatTcx: 'TCX XML',
    badgeFormatTcxGz: 'TCX.GZ XML',
    badgeFormatGpx: 'GPX XML',
    badgeFormatGpxGz: 'GPX.GZ XML',
    btnExportJson: 'Export JSON',
    btnExportCsv: 'Export CSV',
    btnExportGpx: 'Export GPX',
    btnSaveCalendar: '📅 Save to Google Calendar',
    btnShareCard: '🤳 Generate Card',
    btnCompareMode: '⇄ Compare 2 workouts',
    btnCompareActive: '✓ Comparing',
    btnCompareClose: '← Back to single workout',
    btnCancel: 'Cancel',

    compareTitle: 'Side-by-Side Comparison (Ghost Overlay)',
    compareSub: 'Compare KPIs, distance-aligned curves, and splits across two loaded workouts.',
    compareWorkoutA: 'Workout A (base)',
    compareWorkoutB: 'Workout B (reference)',
    compareSwapLabel: 'Swap workouts A and B',
    compareChartTitle: 'Distance-aligned telemetry overlay',
    compareChartHint: 'Hover over the chart to compare A and B point by point.',
    compareSplitsTitle: 'Split-by-split comparison (A vs B)',
    cmpColPaceA: 'Pace A',
    cmpColPaceB: 'Pace B',
    cmpColSpeedA: 'Speed A',
    cmpColSpeedB: 'Speed B',
    cmpColDeltaPace: 'Δ Pace',
    cmpColDeltaSpeed: 'Δ Speed',
    cmpColHrA: 'HR A',
    cmpColHrB: 'HR B',
    cmpColDeltaHr: 'Δ HR',

    shareModalTitle: 'Generate Shareable Workout Card (PNG)',
    shareModalSub: 'Rendered 100% locally in your browser. Great for Stories, WhatsApp, or Feed.',
    shareFormatLabel: 'Format',
    shareFmtStory: 'Story 9:16',
    shareFmtSquare: 'Feed 1:1',
    shareFmtWide: 'Wide 16:9',
    shareThemeLabel: 'Theme',
    shareThemeDark: 'Dark',
    shareThemeLight: 'Light',
    shareThemeTransparent: 'Transparent',
    shareWatermarkLabel: 'Show subtle footer signature',
    shareBtnDownload: 'Download PNG',
    shareBtnCopy: 'Copy image',
    shareCopiedOk: 'Image copied to clipboard!',
    shareCopyUnsupported: 'Direct image copy is not supported in this browser; use "Download PNG".',
    shareDownloadedOk: 'PNG downloaded locally!',

    gpxModalTitle: 'Export Clean & Anonymous GPX',
    gpxModalSub: 'Convert to universal .GPX while trimming start/end privacy zones and optional biometrics.',
    gpxTrimLabel: 'Trim start and end of route (privacy)',
    gpxTrim0: 'No trim (0 m)',
    gpxStripHrLabel: 'Strip heart rate (HR)',
    gpxStripCadenceLabel: 'Strip cadence',
    gpxStripTimeLabel: 'Strip exact timestamps (route only)',
    gpxBtnDownload: 'Download .GPX file',
    gpxStatsSummary: '{exported} of {original} GPS points kept ({trimmed} trimmed from ends).',
    gpxNoGpsError: 'This workout has no GPS coordinates to export as .GPX.',
    calendarOpenedStatus: 'Google Calendar event form opened in a new tab (fit2cal format).',

    kpiDistance: 'Distance',
    kpiRecordsDecoded: '{count} records decoded',
    kpiDuration: 'Workout time',
    kpiTotalElapsed: 'Elapsed: {time}',
    kpiMovingTime: 'Moving time',
    kpiAvgPace: 'Avg pace',
    kpiAvgSpeed: 'Avg speed',
    kpiDecoupling: 'Pa:Hr drift: {val}%',
    kpiNoDecoupling: 'No drift calculation',
    kpiHr: 'Avg / max HR',
    kpiPeakHr: 'Peak: {hr} bpm',
    kpiNoHrSensor: 'No HR sensor',
    kpiElevation: 'Elevation gain',
    kpiDescent: 'Descent: {m} m',
    kpiAltimeterGps: 'Altimeter / GPS',
    kpiCadenceCal: 'Cadence / Calories',
    kpiCaloriesEst: '{kcal} kcal estimated',
    kpiAvgPower: '{w} W avg',
    kpiExtraMetric: 'Additional metric',

    cardTelemetry: 'Workout telemetry',
    metricHrShort: 'HR',
    metricPaceShort: 'Pace',
    metricAltitudeShort: 'Elevation',
    metricCadenceShort: 'Cadence',
    metricHrLong: 'Heart rate',
    metricPaceLong: 'Pace / Speed',
    metricAltitudeLong: 'Elevation',
    metricCadenceLong: 'Cadence',
    chartNoSeries: 'This file does not contain a {metric} series.',
    chartNoDataReadout: 'No data available for this metric.',
    chartDefaultReadout: 'Average: {avg} · Hover over the chart to inspect point by point.',
    chartHrPrefix: 'HR',

    cardRoute: 'Route silhouette',
    privacyTrimLabel: 'Trim start/end (privacy)',
    routeNoGps: 'No GPS coordinates in this file',
    routeHint: 'Vector silhouette with no street map: preserves route shape without exposing addresses.',

    cardZones: 'Heart Rate Zones',
    maxHrLabel: 'Max HR:',
    zonesEmpty: 'This file does not contain heart rate data to compute zones.',

    cardLaps: 'Splits & Laps',
    lapsSourceFit: 'Native laps',
    lapsSourceAuto: 'Auto splits (1 km)',
    lapsEmpty: 'No splits available in this file.',
    colSplit: 'Split',
    colDistance: 'Distance',
    colTime: 'Time',
    colPace: 'Pace',
    colSpeed: 'Speed',
    colAvgHr: 'Avg HR',
    colCadence: 'Cadence',
    lapLabelFit: 'Lap {n}',
    lapLabelAutoKm: 'Km {n}',
    lapLabelAutoPartial: 'Split {n} ({dist} km)',

    inspectorSummary: 'Inspect technical file metadata',
    inspectorOriginDrive: 'Google Drive™',
    inspectorOriginDemo: 'Synthetic binary .FIT (Demo)',
    inspectorOriginLocal: 'Local file',
    inspectorCrcOk: 'OK',
    inspectorCrcWarn: 'Warning (mismatched or zero CRC)',
    dateUnknown: 'Date unavailable',
    deviceUnknown: 'FIT Device',
    manufacturerUnknown: 'Manufacturer #{code}',
    sportUnknown: 'Sport #{code}',

    footerNote: 'Free FIT Viewer',
    footerTrademarks: 'The .FIT (Flexible and Interoperable Data Transfer) and .TCX (Training Center XML) formats are technologies of Garmin International, Inc. The .GPX format is an open XML schema maintained by TopoGrafix. Garmin® and ANT+® are registered trademarks of Garmin Ltd. or its subsidiaries. Amazfit® and Zepp® are registered trademarks of Zepp Health Corporation. COROS® is a registered trademark of COROS Wearables, Inc. Polar® is a registered trademark of Polar Electro Oy. Suunto® is a registered trademark of Suunto Oy. Google Drive™, Google Calendar™ and Google Workspace™ are trademarks of Google LLC. No affiliation or endorsement.',
    footerPrivacy: 'Privacy Policy',
    footerTerms: 'Terms of Service',
    footerSupport: 'Support',
    footerCookies: 'Cookie preferences',
    footerGitHub: 'GitHub',

    errGisLoad: 'Google Identity Services could not be loaded in this browser.',
    errGapiLoad: 'Google API loader is unavailable.',
    errPickerInit: 'Failed to initialize Google Drive™ file picker.',
    errTokenMissing: 'Could not obtain a Google Drive™ access token.',
    errPopupBlocked: 'Google Drive™ authorization was canceled or blocked by the browser.',
    errSessionExpired: 'Google Drive™ session expired. Please try opening again.',
    errDriveMeta: 'Failed to read Google Drive™ file metadata (HTTP {status}).',
    errDriveDownload: 'Failed to download "{name}" from Google Drive™ (HTTP {status}).',
    pickerTitle: 'Select .fit, .tcx, .gpx or .gz file(s) from Google Drive™'
  }
};

let currentLang = 'pt-BR';

function normalizeLang(raw) {
  if (!raw) return null;
  const lower = String(raw).toLowerCase();
  if (lower.startsWith('pt')) return 'pt-BR';
  if (lower.startsWith('en')) return 'en';
  return null;
}

export function initLang() {
  const params = new URLSearchParams(window.location.search);
  const urlLang = normalizeLang(params.get('lang'));
  const saved = normalizeLang(localStorage.getItem(STORAGE_KEY));
  const nav = normalizeLang(navigator.language || navigator.userLanguage);

  currentLang = urlLang || saved || nav || 'en';
  document.documentElement.lang = currentLang;
  return currentLang;
}

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  const normalized = normalizeLang(lang) || 'en';
  currentLang = normalized;
  localStorage.setItem(STORAGE_KEY, normalized);
  document.documentElement.lang = normalized;
  return currentLang;
}

export function t(key, vars = {}) {
  const table = DICT[currentLang] || DICT.en;
  let str = table[key] ?? DICT.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

export function formatDecimal(val, digits = 2) {
  if (val == null || !Number.isFinite(val)) return '—';
  const fixed = Number(val).toFixed(digits);
  return currentLang === 'pt-BR' ? fixed.replace('.', ',') : fixed;
}

export function formatDateLocale(date) {
  if (!date) return t('dateUnknown');
  try {
    return new Intl.DateTimeFormat(currentLang === 'pt-BR' ? 'pt-BR' : 'en-US', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function getSportLabel(code) {
  const map = SPORTS_I18N[currentLang] || SPORTS_I18N.en;
  return map[code] || t('sportUnknown', { code });
}

export function getSubSportLabel(code) {
  if (!code) return '';
  const map = SUB_SPORTS_I18N[currentLang] || SUB_SPORTS_I18N.en;
  return map[code] || '';
}

export function getZoneName(id) {
  const map = ZONE_NAMES_I18N[currentLang] || ZONE_NAMES_I18N.en;
  return map[id] || id;
}

const VLIBRAS_APP_URL = 'https://vlibras.gov.br/app';
const VLIBRAS_SCRIPT_URL = `${VLIBRAS_APP_URL}/vlibras-plugin.js`;
const VLIBRAS_HOST_SELECTOR = 'div[vw], [id^="vlibras-"]';

const vlibrasState = {
  loading: false,
  initialized: false,
  container: null
};

function getOrCreateVLibrasContainer() {
  if (vlibrasState.container && document.body.contains(vlibrasState.container)) {
    return vlibrasState.container;
  }

  let container = document.querySelector('div[vw]');
  if (!container) {
    container = document.createElement('div');
    container.setAttribute('vw', '');
    container.className = 'enabled';

    const accessBtn = document.createElement('div');
    accessBtn.setAttribute('vw-access-button', '');
    accessBtn.className = 'active';

    const pluginWrapper = document.createElement('div');
    pluginWrapper.setAttribute('vw-plugin-wrapper', '');

    const topWrapper = document.createElement('div');
    topWrapper.className = 'vw-plugin-top-wrapper';
    pluginWrapper.appendChild(topWrapper);

    container.appendChild(accessBtn);
    container.appendChild(pluginWrapper);
    document.body.appendChild(container);
  }

  vlibrasState.container = container;
  return container;
}

function setVLibrasVisible(visible) {
  document.querySelectorAll(VLIBRAS_HOST_SELECTOR).forEach((el) => {
    el.classList.toggle('ffv-vw-hidden', !visible);
    el.hidden = !visible;
    if (visible) {
      el.removeAttribute('aria-hidden');
      el.style.removeProperty('display');
    } else {
      el.setAttribute('aria-hidden', 'true');
      el.style.setProperty('display', 'none', 'important');
    }
  });
}

function initVLibrasInstance() {
  if (vlibrasState.initialized) return;
  if (window.VLibras && typeof window.VLibras.Widget === 'function') {
    new window.VLibras.Widget(VLIBRAS_APP_URL);
    vlibrasState.initialized = true;
    setVLibrasVisible(currentLang === 'pt-BR');
  }
}

export function syncVLibrasWidget(lang = currentLang) {
  if (typeof document === 'undefined' || !document.body) return;

  const isPortuguese = lang === 'pt-BR';

  if (!isPortuguese) {
    if (document.querySelector(VLIBRAS_HOST_SELECTOR)) {
      setVLibrasVisible(false);
    }
    return;
  }

  getOrCreateVLibrasContainer();
  setVLibrasVisible(true);

  if (vlibrasState.initialized) return;

  if (window.VLibras && typeof window.VLibras.Widget === 'function') {
    initVLibrasInstance();
    return;
  }

  if (vlibrasState.loading) return;
  vlibrasState.loading = true;

  const script = document.createElement('script');
  script.src = VLIBRAS_SCRIPT_URL;
  script.async = true;
  script.dataset.ffvVlibras = '1';
  script.addEventListener('load', () => {
    vlibrasState.loading = false;
    if (currentLang === 'pt-BR') {
      getOrCreateVLibrasContainer();
      setVLibrasVisible(true);
      initVLibrasInstance();
    }
  });
  script.addEventListener('error', () => {
    vlibrasState.loading = false;
  });
  document.body.appendChild(script);
}

export function applyStaticTranslations() {
  document.documentElement.lang = currentLang;

  const pageTitleKey = document.body?.dataset?.titleKey;
  if (pageTitleKey) {
    document.title = t(pageTitleKey);
  }

  const descEl = document.querySelector('meta[name="description"]');
  if (descEl && document.body?.dataset?.descKey) {
    descEl.setAttribute('content', t(document.body.dataset.descKey));
  }

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });

  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });

  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });

  document.querySelectorAll('[data-lang-block]').forEach((el) => {
    el.hidden = el.dataset.langBlock !== currentLang;
  });

  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    const isActive = btn.dataset.langBtn === currentLang;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });

  syncVLibrasWidget(currentLang);
}

/**
 * Shared bootstrap for legal and support pages (privacy.html, terms.html, support.html)
 */
export function initSimplePage() {
  initLang();

  const themeToggle = document.getElementById('themeToggle');
  const setTheme = (theme) => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('theme-dark', isDark);
    if (themeToggle) {
      themeToggle.textContent = isDark ? t('themeLight') : t('themeDark');
      themeToggle.setAttribute('aria-label', t('themeToggleLabel'));
    }
    localStorage.setItem('ffv_theme', theme);
  };

  const savedTheme = localStorage.getItem('ffv_theme');
  const initialTheme = (savedTheme === 'dark' || savedTheme === 'light')
    ? savedTheme
    : (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

  const refresh = () => {
    applyStaticTranslations();
    const isDark = document.documentElement.classList.contains('theme-dark');
    if (themeToggle) {
      themeToggle.textContent = isDark ? t('themeLight') : t('themeDark');
      themeToggle.setAttribute('aria-label', t('themeToggleLabel'));
    }
    const titlePt = document.body?.dataset?.titlePt;
    const titleEn = document.body?.dataset?.titleEn;
    if (titlePt && titleEn) {
      document.title = currentLang === 'pt-BR' ? titlePt : titleEn;
    }
  };

  setTheme(initialTheme);
  refresh();

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const next = document.documentElement.classList.contains('theme-dark') ? 'light' : 'dark';
      setTheme(next);
    });
  }

  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLang(btn.dataset.langBtn);
      refresh();
    });
  });
}
