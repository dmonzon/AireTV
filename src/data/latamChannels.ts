import type { Channel, EpgProgram } from '../types/tv';

// Reliable public adaptive multi-bitrate HLS stream used only if a user clicks
// "Probar señal de respaldo ABR" when a regional broadcaster applies geoblocking.
export const ABR_DIAGNOSTIC_HLS =
  'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

export const IPTV_ORG_PR_URL =
  'https://iptv-org.github.io/iptv/countries/pr.m3u';

export const BUILTIN_LATAM_CHANNELS: Channel[] = [
  {
    id: 'dw-es',
    number: 101,
    name: 'DW Español',
    shortCode: 'DW',
    country: 'Panregional',
    city: 'Latinoamérica · Señal Abierta',
    category: 'noticias',
    streamUrl:
      'https://dwamdstream104.akamaized.net/hls/live/2015530/dwstream104/stream04/streamPlaylist.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: false,
    tvgId: 'dw.es',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Cobertura informativa continua en español para Latinoamérica, análisis internacional, economía regional y documentales de actualidad.',
    accentHex: '#0284C7',
    sourceId: 'builtin',
  },
  {
    id: 'france24-es',
    number: 102,
    name: 'France 24 Español',
    shortCode: 'F24',
    country: 'Panregional',
    city: 'Bogotá · París',
    category: 'noticias',
    streamUrl:
      'https://live.france24.com/hls/live/2037220-b/F24_ES_HI_HLS/master_5000.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: false,
    tvgId: 'france24.es',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Redacción en Bogotá con boletines en vivo cada media hora, corresponsales en toda América Latina y debates geopolíticos.',
    accentHex: '#0EA5E9',
    sourceId: 'builtin',
  },
  {
    id: 'ar-canal26',
    number: 103,
    name: 'Canal 26 Noticias',
    shortCode: 'C26',
    country: 'Argentina',
    city: 'Buenos Aires',
    category: 'noticias',
    streamUrl:
      'https://stream-gtlc.telecentro.net.ar/hls/canal26hls/main.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'canal26.ar',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Noticias de última hora desde Buenos Aires, tránsito metropolitano, política argentina y panorama del Cono Sur en directo 24/7.',
    accentHex: '#E11D48',
    sourceId: 'builtin',
  },
  {
    id: 'ar-tvpublica',
    number: 104,
    name: 'TV Pública Argentina',
    shortCode: 'TVP',
    country: 'Argentina',
    city: 'Buenos Aires · Nacional',
    category: 'noticias',
    streamUrl:
      'https://cntlnk-main-edge-access.secure.footprint.net/entrypoint/c7_vivo01_dai_source-20001_all_1080p.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'tvpublica.ar',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Televisión pública federal de Argentina con noticieros nacionales, deportes federados y programación cultural en vivo.',
    accentHex: '#2563EB',
    sourceId: 'builtin',
  },
  {
    id: 'mx-canal-once',
    number: 105,
    name: 'Canal Once Noticias',
    shortCode: 'C11',
    country: 'México',
    city: 'Ciudad de México',
    category: 'noticias',
    streamUrl:
      'https://vivo.canaloncelive.tv/alivepkgr3/ngrp:cepro_all/playlist.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'canalonce.mx',
    language: 'Español',
    resolutionHint: '720p ABR',
    description:
      'Emisora pública del Instituto Politécnico Nacional con Once Noticias en vivo, análisis económico y cobertura desde México.',
    accentHex: '#9333EA',
    sourceId: 'builtin',
  },
  {
    id: 'co-rtvc-noticias',
    number: 106,
    name: 'RTVC Noticias',
    shortCode: 'RTVC',
    country: 'Colombia',
    city: 'Bogotá · Regional',
    category: 'noticias',
    streamUrl:
      'https://streaming.rtvc.gov.co/TV_Senal_Colombia_live/smil:live.smil/playlist.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'rtvc.co',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Sistema de Medios Públicos de Colombia con informativos regionales desde el Caribe, Pacífico, Andes y Amazonía.',
    accentHex: '#D97706',
    sourceId: 'builtin',
  },
  {
    id: 'cl-24horas',
    number: 107,
    name: '24 Horas Chile',
    shortCode: '24H',
    country: 'Chile',
    city: 'Santiago',
    category: 'noticias',
    streamUrl:
      'https://mdstrm.com/live-stream-playlist/57d1a22064f5d85712b20dab.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: '24horas.cl',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Señal informativa de Televisión Nacional de Chile con red de centros regionales desde Arica hasta Punta Arenas.',
    accentHex: '#DC2626',
    sourceId: 'builtin',
  },
  {
    id: 'pe-tvperu-noticias',
    number: 108,
    name: 'TVPerú Noticias',
    shortCode: 'TVPE',
    country: 'Perú',
    city: 'Lima · Nacional',
    category: 'noticias',
    streamUrl:
      'https://cdnhd.iblups.com/hls/777b4d4cc0984575a7d14f6ee57dbcaf.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'tvperu.pe',
    language: 'Español',
    resolutionHint: '720p ABR',
    description:
      'Información continua desde Lima y corresponsales regionales de costa, sierra y selva del Perú.',
    accentHex: '#B91C1C',
    sourceId: 'builtin',
  },
  {
    id: 'mx-claro-sports',
    number: 201,
    name: 'Claro Sports Latam',
    shortCode: 'CSPT',
    country: 'México',
    city: 'Ciudad de México · Latam',
    category: 'deportes',
    streamUrl:
      'https://dai.google.com/linear/hls/event/yHoQ-112Q2-3v_05_h6G8w/master.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'clarosports.mx',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Deportes en vivo para toda Latinoamérica: fútbol regional, atletismo, ciclismo, judo, análisis post-partido y torneos panamericanos.',
    accentHex: '#16A34A',
    sourceId: 'builtin',
  },
  {
    id: 'ar-deportv',
    number: 202,
    name: 'DeporTV Argentina',
    shortCode: 'DPTV',
    country: 'Argentina',
    city: 'Buenos Aires · Federal',
    category: 'deportes',
    streamUrl:
      'https://live-01-02-eltrece.vodgc.net/eltrecetv/index.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'deportv.ar',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Canal público argentino de deportes: fútbol federal, básquet nacional, hockey, vóley, automovilismo y resúmenes de la fecha.',
    accentHex: '#15803D',
    sourceId: 'builtin',
  },
  {
    id: 'co-senal-colombia',
    number: 203,
    name: 'Señal Deportes Colombia',
    shortCode: 'SDC',
    country: 'Colombia',
    city: 'Bogotá · Medellín',
    category: 'deportes',
    streamUrl:
      'https://streaming.rtvc.gov.co/TV_Senal_Colombia_live/smil:live.smil/playlist.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'senaldeportes.co',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Transmisiones abiertas de ciclismo colombiano, fútbol femenino, patinaje de velocidad y competencias regionales.',
    accentHex: '#CA8A04',
    sourceId: 'builtin',
  },
  {
    id: 'latam-redbull-tv',
    number: 204,
    name: 'Red Bull TV Deportes',
    shortCode: 'RBTV',
    country: 'Panregional',
    city: 'Deportes en Vivo · Global',
    category: 'deportes',
    streamUrl:
      'https://rbmn-live.akamaized.net/hls/live/590964/BoRB-AT/master.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: false,
    tvgId: 'redbulltv.latam',
    language: 'Español / Multi',
    resolutionHint: '1080p ABR',
    description:
      'Eventos deportivos extremos, rally raid, surf en el Pacífico, ciclismo MTB en los Andes y competencias en directo sin suscripción.',
    accentHex: '#E11D48',
    sourceId: 'builtin',
  },
  {
    id: 'es-rtve-24h',
    number: 109,
    name: 'RTVE 24h Internacional',
    shortCode: '24H',
    country: 'Panregional',
    city: 'Madrid · Iberoamérica',
    category: 'noticias',
    streamUrl: 'https://ztnr.rtve.es/ztnr/1694255.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: false,
    tvgId: 'rtve24h.es',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Telediarios en directo, economía iberoamericana, ciencia y mesas de debate internacional en señal abierta.',
    accentHex: '#F97316',
    sourceId: 'builtin',
  },
  {
    id: 'cgtn-es',
    number: 110,
    name: 'CGTN Español',
    shortCode: 'CGTN',
    country: 'Panregional',
    city: 'Internacional · Español',
    category: 'noticias',
    streamUrl: 'https://news.cgtn.com/resource/live/espanol/cgtn-e.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: false,
    tvgId: 'cgtn.es',
    language: 'Español',
    resolutionHint: '720p ABR',
    description:
      'Boletines informativos en español sobre comercio Asia–Latinoamérica, tecnología y actualidad global.',
    accentHex: '#0F766E',
    sourceId: 'builtin',
  },
  {
    id: 'pr-wipr',
    number: 111,
    name: 'WIPR-TV 6.1 Puerto Rico',
    shortCode: 'WIPR',
    country: 'Puerto Rico',
    city: 'San Juan · Televisión Pública',
    category: 'noticias',
    streamUrl: 'https://streamwipr.pr/hls/stream/1/index.m3u8',
    alternateStreamUrl: 'https://streamwipr.pr/hls/stream/index.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'WIPRTV61.pr@HD',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Corporación de Puerto Rico para la Difusión Pública (Canal 6): Notiséis 360, cultura puertorriqueña, emergencias y programación educativa.',
    accentHex: '#0284C7',
    sourceId: 'builtin',
  },
  {
    id: 'pr-radio-isla',
    number: 112,
    name: 'Radio Isla TV',
    shortCode: 'ISLA',
    country: 'Puerto Rico',
    city: 'San Juan · 1320 AM / TV',
    category: 'noticias',
    streamUrl:
      'https://panel2.videocontentstreaming.com/live/4fd37e086394ac7e11a87acbc55e8f91.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'RadioIslaTV.pr@SD',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Análisis político, noticias locales de última hora, clima del Caribe y entrevistas en vivo desde San Juan.',
    accentHex: '#E11D48',
    sourceId: 'builtin',
  },
  {
    id: 'pr-teleonce',
    number: 113,
    name: 'TeleOnce Puerto Rico',
    shortCode: 'T11',
    country: 'Puerto Rico',
    city: 'San Juan · Canal 11',
    category: 'noticias',
    streamUrl:
      'https://live.11-cdn.com/TeleOnce/3fc63fe00050c646635f16b071cd33e2.sdp/playlist.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'TeleOnce.pr@HD',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Las Noticias TeleOnce, Jugando Pelota Dura y cobertura local de toda la isla en transmisión abierta.',
    accentHex: '#2563EB',
    sourceId: 'builtin',
  },
  {
    id: 'pr-wkaq2',
    number: 114,
    name: 'WKAQ 2.2 · Punto 2 PR',
    shortCode: 'WKAQ',
    country: 'Puerto Rico',
    city: 'San Juan · Canal 2.2',
    category: 'noticias',
    streamUrl:
      'https://nbculocallive.akamaized.net/hls/live/2037499/puertorico/stream2/master.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: false,
    tvgId: 'WKAQTV22.pr@HD',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Señal local de San Juan con ediciones informativas, pronóstico tropical y actualidad puertorriqueña.',
    accentHex: '#0EA5E9',
    sourceId: 'builtin',
  },
  {
    id: 'pr-wapa-41',
    number: 115,
    name: 'WAPA-TV 4.1 Puerto Rico',
    shortCode: 'WAPA4',
    country: 'Puerto Rico',
    city: 'Guaynabo · Canal 4 (NotiCentro)',
    category: 'noticias',
    streamUrl: 'https://wapa.hostless.app/WAPA-TV-4-1.m3u8',
    alternateStreamUrl: 'https://wapa-updater.onrender.com/WAPA-TV-4-1.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: false,
    tvgId: 'WAPATV41.pr@HD',
    language: 'Español',
    resolutionHint: '1080p ABR',
    description:
      'Señal abierta de WAPA-TV Canal 4 (NotiCentro y especiales locales desde Puerto Rico; disponible en vivo según horario de transmisión abierta).',
    accentHex: '#0284C7',
    sourceId: 'builtin',
  },
  {
    id: 'pr-mastv',
    number: 116,
    name: 'Más TV Puerto Rico 23.1',
    shortCode: 'MAS23',
    country: 'Puerto Rico',
    city: 'San Juan · WXWZ-LD 23.1',
    category: 'noticias',
    streamUrl:
      'https://5bf8041cb3fed.streamlock.net/mastvpr/mastvpr/playlist.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: true,
    tvgId: 'WXWZLD231.pr@HD',
    language: 'Español',
    resolutionHint: '720p ABR',
    description:
      'Televisión local puertorriqueña 24/7 con entrevistas comunitarias, música y programación variada desde la isla.',
    accentHex: '#D97706',
    sourceId: 'builtin',
  },
  {
    id: 'pr-wapa-deportes',
    number: 205,
    name: 'WAPA Deportes 4.2',
    shortCode: 'WAPA',
    country: 'Puerto Rico',
    city: 'Guaynabo · San Juan',
    category: 'deportes',
    streamUrl: 'https://wapa.hostless.app/WAPA-TV-4-2.m3u8',
    alternateStreamUrl: 'https://wapa-updater.onrender.com/WAPA-TV-4-2.m3u8',
    fallbackStreamUrl: ABR_DIAGNOSTIC_HLS,
    useProxy: false,
    tvgId: 'WAPATV42.pr@HD',
    language: 'Español',
    resolutionHint: '720p ABR',
    description:
      'Deportes locales de Puerto Rico: Baloncesto Superior Nacional (BSN), béisbol invernal LBPRC, voleibol y boxeo boricua (activo durante eventos en vivo).',
    accentHex: '#16A34A',
    sourceId: 'builtin',
  },
];

interface ProgramTemplate {
  title: string;
  subtitle?: string;
  category: string;
  description: string;
  durationMins: number;
  isLive?: boolean;
}

const EPG_TEMPLATES: Record<string, ProgramTemplate[]> = {
  'dw.es': [
    {
      title: 'DW Noticias — Edición Latinoamérica',
      subtitle: 'Panorama político y económico',
      category: 'Noticias',
      description:
        'Resumen en directo de los acontecimientos más relevantes en América Latina, Europa y los mercados internacionales.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Fuerza Latina',
      subtitle: 'Historias de liderazgo regional',
      category: 'Actualidad',
      description:
        'Reportajes sobre protagonistas que transforman sus comunidades desde México hasta el Cono Sur.',
      durationMins: 30,
    },
    {
      title: 'Enfoque Económico',
      subtitle: 'Mercados, energía e innovación',
      category: 'Economía',
      description:
        'Análisis con economistas latinoamericanos sobre inflación, comercio exterior y transición energética.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Reporteros en Ruta',
      category: 'Documental',
      description:
        'Crónicas periodísticas de investigación desde fronteras, ciudades costeras y centros urbanos.',
      durationMins: 60,
    },
  ],
  'france24.es': [
    {
      title: 'El Noticiero desde Bogotá',
      subtitle: 'Directo para toda la región',
      category: 'Noticias',
      description:
        'Actualidad minuto a minuto desde nuestra redacción latinoamericana con corresponsales en 14 capitales.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'El Debate Latinoamericano',
      subtitle: 'Mesa de análisis en vivo',
      category: 'Debate',
      description:
        'Especialistas y periodistas analizan la agenda diplomática, seguridad regional y reformas económicas.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Deportes 24',
      subtitle: 'Fútbol sudamericano y torneos europeos',
      category: 'Deportes',
      description:
        'Goles, previas de copas continentales y seguimiento a los jugadores latinoamericanos en el mundo.',
      durationMins: 30,
      isLive: true,
    },
    {
      title: 'Carrusel Cultural',
      category: 'Cultura',
      description:
        'Cine iberoamericano, música contemporánea y festivales literarios de la región.',
      durationMins: 60,
    },
  ],
  'canal26.ar': [
    {
      title: '26 PM — Noticias en Vivo',
      subtitle: 'Actualidad desde Buenos Aires',
      category: 'Noticias',
      description:
        'Móviles en directo, cotizaciones cambiarias, clima metropolitano y última hora del país y el mundo.',
      durationMins: 90,
      isLive: true,
    },
    {
      title: 'Panorama Internacional 26',
      category: 'Noticias',
      description:
        'Cobertura geopolítica con corresponsales en América, Europa y Medio Oriente.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: '26 Deportes Noche',
      subtitle: 'Liga argentina y copas',
      category: 'Deportes',
      description:
        'Entrenamientos, conferencias de prensa y tabla de posiciones al cierre de la jornada deportiva.',
      durationMins: 60,
      isLive: true,
    },
  ],
  'tvpublica.ar': [
    {
      title: 'Televisión Pública Noticias',
      subtitle: 'Edición Federal',
      category: 'Noticias',
      description:
        'Cobertura informativa de las 24 jurisdicciones argentinas con móviles en vivo y servicio meteorológico.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Fútbol y Pasión Federal',
      subtitle: 'Resumen de la fecha',
      category: 'Deportes',
      description:
        'Análisis táctico de los encuentros del torneo local y seguimiento a las selecciones nacionales.',
      durationMins: 90,
      isLive: true,
    },
    {
      title: 'Documentales del Sur',
      category: 'Cultural',
      description:
        'Producciones audiovisuales sobre naturaleza patagónica, ciencia e historia regional.',
      durationMins: 60,
    },
  ],
  'canalonce.mx': [
    {
      title: 'Once Noticias en Directo',
      subtitle: 'Desde Ciudad de México',
      category: 'Noticias',
      description:
        'Periodismo público con reporteros en todo México, finanzas personales y agenda legislativa.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Diálogos en Confianza',
      category: 'Actualidad',
      description:
        'Conversaciones abiertas con especialistas en salud pública, ciudad y tecnología.',
      durationMins: 60,
    },
    {
      title: 'Deporte Universitario MX',
      category: 'Deportes',
      description:
        'Atletismo, fútbol americano colegial y talentos olímpicos mexicanos rumbo a nuevas competencias.',
      durationMins: 60,
      isLive: true,
    },
  ],
  'rtvc.co': [
    {
      title: 'RTVC Noticias — Emisión Central',
      subtitle: 'Todas las regiones de Colombia',
      category: 'Noticias',
      description:
        'Enlace simultáneo con reporteros en Medellín, Cali, Barranquilla, Bucaramanga y Bogotá.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Crónicas de Territorio',
      category: 'Actualidad',
      description:
        'Reportajes especiales sobre infraestructura, medio ambiente y economías locales colombianas.',
      durationMins: 60,
    },
    {
      title: 'El Pulso Deportivo',
      category: 'Deportes',
      description:
        'Ciclismo de ruta, fútbol profesional colombiano y preparación de delegaciones nacionales.',
      durationMins: 60,
      isLive: true,
    },
  ],
  '24horas.cl': [
    {
      title: '24 Horas Central',
      subtitle: 'Red Nacional Chile',
      category: 'Noticias',
      description:
        'Despacho en vivo desde Santiago y centros regionales con actualidad económica, clima y deportes.',
      durationMins: 90,
      isLive: true,
    },
    {
      title: 'Estado Nacional',
      category: 'Debate',
      description:
        'Entrevistas en profundidad a figuras políticas y analistas de la contingencia chilena.',
      durationMins: 60,
    },
    {
      title: '24 Deportes',
      subtitle: 'Campeonato Nacional y Copa',
      category: 'Deportes',
      description:
        'Compactos de goles, tenis chileno en el circuito ATP y novedades de La Roja.',
      durationMins: 60,
      isLive: true,
    },
  ],
  'tvperu.pe': [
    {
      title: 'TVPerú Noticias — Edición Estelar',
      subtitle: 'Lima y regiones',
      category: 'Noticias',
      description:
        'Información descentralizada con corresponsales desde Cusco, Arequipa, Trujillo e Iquitos.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Perú Deportivo',
      category: 'Deportes',
      description:
        'Actualidad de la Liga 1, vóley peruano, surf en la costa del Pacífico y atletismo.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Sucedió en el Perú',
      category: 'Cultural',
      description:
        'Recorrido histórico y cultural por el patrimonio andino y costero.',
      durationMins: 60,
    },
  ],
  'clarosports.mx': [
    {
      title: 'Claro Sports en Vivo — Jugando Claro',
      subtitle: 'Mesa de análisis continental',
      category: 'Deportes',
      description:
        'Debate en directo sobre fútbol mexicano, sudamericano, Fórmula 1 y agenda olímpica.',
      durationMins: 90,
      isLive: true,
    },
    {
      title: 'Transmisión en Directo: Torneo Regional',
      subtitle: 'Cobertura multicámara',
      category: 'Deportes',
      description:
        'Relato en vivo con estadísticas en tiempo real, previa desde el estadio y zona mixta.',
      durationMins: 120,
      isLive: true,
    },
    {
      title: 'Resumen Deportivo Nocturno',
      category: 'Deportes',
      description:
        'Los mejores momentos de la jornada deportiva en América y Europa.',
      durationMins: 60,
      isLive: true,
    },
  ],
  'deportv.ar': [
    {
      title: 'DeporTV Noticias en Vivo',
      subtitle: 'Toda la agenda del deporte argentino',
      category: 'Deportes',
      description:
        'Resultados en directo del fútbol femenino, Liga Nacional de Básquet, hockey y automovilismo.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Partido en Vivo — Copa Federal',
      subtitle: 'Transmisión abierta HD',
      category: 'Deportes',
      description:
        'Encuentro completo en directo con comentarios tácticos desde el campo de juego.',
      durationMins: 120,
      isLive: true,
    },
    {
      title: 'Tercer Tiempo',
      category: 'Deportes',
      description:
        'Entrevistas y análisis técnico con entrenadores y deportistas olímpicos.',
      durationMins: 60,
    },
  ],
  'senaldeportes.co': [
    {
      title: 'Ruta Andina — Ciclismo en Vivo',
      subtitle: 'Etapa de montaña',
      category: 'Deportes',
      description:
        'Seguimiento etapa por etapa de los escarabajos colombianos con análisis de altimetría.',
      durationMins: 90,
      isLive: true,
    },
    {
      title: 'Fútbol Femenino Regional',
      subtitle: 'Previas y goles',
      category: 'Deportes',
      description:
        'Cobertura completa de la jornada nacional y entrevistas en cancha.',
      durationMins: 90,
      isLive: true,
    },
    {
      title: 'Deporte Escolar y Base',
      category: 'Deportes',
      description:
        'Historias de semilleros deportivos en regiones de Colombia.',
      durationMins: 60,
    },
  ],
  'redbulltv.latam': [
    {
      title: 'UCI Mountain Bike World Series',
      subtitle: 'Final Descenso en Directo',
      category: 'Deportes',
      description:
        'Cobertura integral de la serie mundial de descenso con cámaras a bordo y telemetría.',
      durationMins: 90,
      isLive: true,
    },
    {
      title: 'Rally Raid — Resumen de Etapa',
      category: 'Deportes',
      description:
        'Lo mejor de la navegación en dunas, motos y prototipos con pilotos sudamericanos.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Surf Pacífico: Sesiones de Altura',
      category: 'Deportes',
      description:
        'Competencias abiertas en las mejores olas de Chile, Perú y Centroamérica.',
      durationMins: 60,
    },
  ],
  'rtve24h.es': [
    {
      title: 'Telediario Internacional',
      subtitle: 'En directo',
      category: 'Noticias',
      description:
        'Edición informativa para América y Europa con corresponsales internacionales.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'La Noche en 24 Horas',
      category: 'Debate',
      description:
        'Tertulia de actualidad política, economía europea e iberoamericana.',
      durationMins: 90,
      isLive: true,
    },
    {
      title: 'Deportes 24h',
      category: 'Deportes',
      description:
        'Última hora de LaLiga, baloncesto y competiciones internacionales.',
      durationMins: 30,
      isLive: true,
    },
  ],
  'cgtn.es': [
    {
      title: 'Noticiario CGTN Español',
      subtitle: 'Actualidad global',
      category: 'Noticias',
      description:
        'Boletín informativo en vivo sobre comercio internacional, innovación y cooperación regional.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Diálogo Económico',
      category: 'Economía',
      description:
        'Puentes comerciales, puertos e infraestructura entre Asia y América Latina.',
      durationMins: 60,
    },
    {
      title: 'Puntos de Vista',
      category: 'Actualidad',
      description:
        'Entrevistas con académicos y corresponsales sobre tendencias globales.',
      durationMins: 60,
    },
  ],
  'WIPRTV61.pr@HD': [
    {
      title: 'Notiséis 360 en Vivo',
      subtitle: 'Edición Puerto Rico',
      category: 'Noticias',
      description:
        'Noticias locales desde San Juan y corresponsales en toda la isla, informe del tiempo del Caribe y servicios públicos.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Puerto Rico en Cultura',
      category: 'Cultural',
      description:
        'Música autóctona, historia borincana y documentales producidos por la televisión pública de Puerto Rico.',
      durationMins: 60,
    },
    {
      title: 'Deporte Escolar y Universitario PR',
      subtitle: 'LAI y torneos locales',
      category: 'Deportes',
      description:
        'Seguimiento a las Justas de la LAI, atletismo, natación y baloncesto juvenil en Puerto Rico.',
      durationMins: 60,
      isLive: true,
    },
  ],
  'RadioIslaTV.pr@SD': [
    {
      title: 'Radio Isla 1320 — En Vivo',
      subtitle: 'Análisis y última hora en PR',
      category: 'Noticias',
      description:
        'Mesa de análisis político, entrevistas en vivo desde San Juan y cobertura continua de la agenda pública de la isla.',
      durationMins: 90,
      isLive: true,
    },
    {
      title: 'Tiempo y Tránsito en la Isla',
      category: 'Noticias',
      description:
        'Monitoreo de sistemas tropicales del Caribe, carreteras principales y reportes ciudadanos.',
      durationMins: 60,
      isLive: true,
    },
  ],
  'TeleOnce.pr@HD': [
    {
      title: 'Las Noticias TeleOnce',
      subtitle: 'En directo desde San Juan',
      category: 'Noticias',
      description:
        'Cobertura local de Puerto Rico con equipo de reporteros en área metro, oeste, sur y este de la isla.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Jugando Pelota Dura',
      subtitle: 'Debate local en vivo',
      category: 'Debate',
      description:
        'Panelistas y líderes invitados debaten los temas económicos, energéticos y sociales del día en Puerto Rico.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Las Noticias — Deportes PR',
      category: 'Deportes',
      description:
        'Resumen de puertorriqueños en Grandes Ligas, BSN y boxeo profesional.',
      durationMins: 60,
      isLive: true,
    },
  ],
  'WKAQTV22.pr@HD': [
    {
      title: 'Telenoticias Puerto Rico',
      subtitle: 'Cobertura continua',
      category: 'Noticias',
      description:
        'Actualidad en directo desde San Juan, reportajes de investigación y boletines meteorológicos.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Punto 2 Informa',
      category: 'Actualidad',
      description:
        'Espacio informativo local, comunidad y seguimiento a eventos deportivos de la isla.',
      durationMins: 60,
      isLive: true,
    },
  ],
  'WAPATV42.pr@HD': [
    {
      title: 'BSN en Vivo — Baloncesto Superior Nacional',
      subtitle: 'Transmisión local Puerto Rico',
      category: 'Deportes',
      description:
        'Cobertura del baloncesto puertorriqueño con previa en cancha, estadísticas y entrevistas post-partido.',
      durationMins: 120,
      isLive: true,
    },
    {
      title: 'Béisbol Invernal LBPRC — Resumen',
      subtitle: 'Liga de Béisbol Profesional Roberto Clemente',
      category: 'Deportes',
      description:
        'Jugadas destacadas, tabla de posiciones y análisis de los equipos boricuas.',
      durationMins: 60,
      isLive: true,
    },
    {
      title: 'Voleibol Superior y Boxeo Boricua',
      category: 'Deportes',
      description:
        'Repaso de la jornada del voleibol superior puertorriqueño y carteleras locales.',
      durationMins: 60,
    },
  ],
};

/**
 * Generates a realistic rolling 12-hour EPG schedule centered around `referenceNowMs`
 * so every built-in FTA channel has live "Now" and "Up Next" programming immediately.
 */
export function generateBuiltinEpg(referenceNowMs: number): EpgProgram[] {
  const halfHourMs = 30 * 60 * 1000;
  // Align anchor 2 hours before current half-hour
  const anchorMs = Math.floor(referenceNowMs / halfHourMs) * halfHourMs - 4 * halfHourMs;
  const horizonMs = anchorMs + 12 * 60 * 60 * 1000;

  const programs: EpgProgram[] = [];

  for (const [channelIndex, channel] of BUILTIN_LATAM_CHANNELS.entries()) {
    const templates = EPG_TEMPLATES[channel.tvgId] ?? [
      {
        title: `${channel.name} en Vivo`,
        category: channel.category === 'deportes' ? 'Deportes' : 'Noticias',
        description: channel.description,
        durationMins: 60,
        isLive: true,
      },
    ];

    // Stagger start slightly by 30m on odd channels so the EPG timeline looks naturally varied
    let cursorMs = anchorMs + (channelIndex % 2 === 1 ? halfHourMs : 0);
    if (cursorMs > anchorMs) {
      const lead = templates[templates.length - 1];
      programs.push({
        id: `builtin-${channel.tvgId}-lead`,
        channelTvgId: channel.tvgId,
        title: lead.title,
        subtitle: lead.subtitle,
        category: lead.category,
        description: lead.description,
        startMs: anchorMs,
        endMs: cursorMs,
        isLive: lead.isLive,
      });
    }

    let step = 0;
    while (cursorMs < horizonMs) {
      const tpl = templates[step % templates.length];
      const endMs = cursorMs + tpl.durationMins * 60 * 1000;
      programs.push({
        id: `builtin-${channel.tvgId}-${step}`,
        channelTvgId: channel.tvgId,
        title: tpl.title,
        subtitle: tpl.subtitle,
        category: tpl.category,
        description: tpl.description,
        startMs: cursorMs,
        endMs,
        isLive: tpl.isLive,
      });
      cursorMs = endMs;
      step += 1;
    }
  }

  return programs;
}

export const SAMPLE_M3U_PLAYLIST = `#EXTM3U
#EXTINF:-1 tvg-id="telepacifico.co" tvg-country="CO" group-title="Colombia · Noticias y Región",Telepacífico Cali
https://live.france24.com/hls/live/2037220-b/F24_ES_HI_HLS/master_5000.m3u8
#EXTINF:-1 tvg-id="deportes-andes.pe" tvg-country="PE" group-title="Perú · Deportes Regional",Deportes Andes Lima
https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8
`;

export function buildSampleXmltv(referenceNowMs: number): string {
  const halfHour = 30 * 60 * 1000;
  const startA = Math.floor(referenceNowMs / halfHour) * halfHour;
  const endA = startA + 60 * 60 * 1000;
  const endB = endA + 60 * 60 * 1000;

  const fmt = (ms: number): string => {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}00 +0000`;
  };

  return `<?xml version="1.0" encoding="UTF-8"?>
<tv generator-info-name="AireTV XMLTV">
  <channel id="dw.es"><display-name>DW Español</display-name></channel>
  <programme start="${fmt(startA)}" stop="${fmt(endA)}" channel="dw.es">
    <title lang="es">Especial XMLTV: Cumbre Económica Latam</title>
    <sub-title lang="es">Cobertura en vivo importada</sub-title>
    <desc lang="es">Transmisión especial sincronizada desde guía XMLTV externa con análisis de mercados latinoamericanos.</desc>
    <category lang="es">Noticias</category>
    <live/>
  </programme>
  <programme start="${fmt(endA)}" stop="${fmt(endB)}" channel="dw.es">
    <title lang="es">Análisis Nocturno Internacional</title>
    <desc lang="es">Mesa editorial con corresponsales en Buenos Aires, Bogotá y Ciudad de México.</desc>
    <category lang="es">Debate</category>
  </programme>
</tv>`;
}
