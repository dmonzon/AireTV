import {
  Check,
  Copy,
  Download,
  Eye,
  FileCode2,
  Link2,
  ListPlus,
  MonitorSmartphone,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  buildSampleXmltv,
  IPTV_ORG_PR_URL,
  SAMPLE_M3U_PLAYLIST,
} from '../data/latamChannels';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Channel, MediaSource, TvPreferences } from '../types/tv';
import { detectSmartTvPlatform } from '../utils/remoteControl';
import { detectNativeTvEngine } from '../utils/tvNativePlayer';

type SetupTab = 'sources' | 'tv-kit' | 'preferences';

const TIZEN_CONFIG_PREVIEW = `<?xml version="1.0" encoding="UTF-8"?>
<widget xmlns="http://www.w3.org/ns/widgets"
        xmlns:tizen="http://tizen.org/ns/widgets"
        id="http://airetv.app/AireTV"
        version="1.0.0" viewmodes="maximized">
  <tizen:application id="AireTV0001.AireTV"
                     package="AireTV0001"
                     required_version="5.0"/>
  <name>AireTV</name>
  <content src="index.html"/>
  <icon src="pwa-512x512.png"/>
  <tizen:privilege name="http://tizen.org/privilege/internet"/>
  <tizen:privilege name="http://tizen.org/privilege/tv.inputdevice"/>
  <tizen:privilege name="http://tizen.org/privilege/tv.audio"/>
  <access origin="*" subdomains="true"/>
  <tizen:profile name="tv-samsung"/>
  <tizen:setting screen-orientation="landscape"
                 encryption="enable"
                 hwkey-event="enable"/>
</widget>`;

const ANDROID_TV_MANIFEST_PREVIEW = `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="app.airetv.smarttv">
  <uses-permission android:name="android.permission.INTERNET" />
  <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
  <uses-feature android:name="android.software.leanback" android:required="true" />
  <uses-feature android:name="android.hardware.touchscreen" android:required="false" />
  <application android:allowBackup="false"
               android:hardwareAccelerated="true"
               android:label="AireTV"
               android:theme="@style/Theme.Leanback"
               android:usesCleartextTraffic="false">
    <activity android:name=".MainActivity"
              android:exported="true"
              android:screenOrientation="landscape">
      <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LEANBACK_LAUNCHER" />
      </intent-filter>
    </activity>
  </application>
</manifest>`;

function buildAndroidMainActivitySnippet(appUrl: string): string {
  const safeUrl = appUrl.trim() || 'https://tu-dominio-airetv.example.com/';
  return `// app/src/main/java/app/airetv/smarttv/MainActivity.kt
// Reproductor nativo Media3 ExoPlayer (sin CORS) + WebView transparente AireTV
private const val AIRETV_APP_URL = "${safeUrl}"

// En onCreate():
// 1. PlayerView (ExoPlayer HLS nativo, IP doméstica directa) en capa inferior
// 2. WebView transparente arriba con:
//    webView.addJavascriptInterface(AireTvNativeBridge(), "AireTvAndroid")
//    webView.loadUrl(AIRETV_APP_URL)
// AireTV detecta window.AireTvAndroid automáticamente y reproduce sin CORS.`;
}

const ANDROID_GRADLE_PREVIEW = `dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.fragment:fragment-ktx:1.8.5")
    implementation("androidx.leanback:leanback:1.0.0")
    implementation("androidx.media3:media3-exoplayer:1.5.1")
    implementation("androidx.media3:media3-exoplayer-hls:1.5.1")
    implementation("androidx.media3:media3-ui:1.5.1")
}`;

const WEBOS_APPINFO_PREVIEW = `{
  "id": "app.airetv.smarttv",
  "version": "1.0.0",
  "vendor": "AireTV",
  "type": "web",
  "main": "index.html",
  "title": "AireTV",
  "icon": "pwa-192x192.png",
  "largeIcon": "pwa-512x512.png",
  "bgColor": "#0A0E14",
  "resolution": "1920x1080",
  "disableBackHistoryAPI": true,
  "handlesRelaunch": true
}`;

interface SourcesAndTvViewProps {
  sources: MediaSource[];
  preferences: TvPreferences;
  catalogChannels: Channel[];
  totalChannels: number;
  totalEpgPrograms: number;
  onImportM3uText: (name: string, content: string, origin: 'url' | 'file' | 'text', url?: string) => { ok: boolean; message: string };
  onImportXmltvText: (name: string, content: string, origin: 'url' | 'file' | 'text', url?: string) => { ok: boolean; message: string };
  onToggleSource: (sourceId: string) => void;
  onDeleteSource: (sourceId: string) => void;
  onUpdatePreferences: (patch: Partial<TvPreferences>) => void;
  onRestoreHiddenChannel: (channelId: string | 'all') => void;
  onSetCustomStreamUrl: (channelId: string, url: string | null) => { ok: boolean; message: string };
  onExportBackup: () => string;
  onImportBackup: (json: string) => { ok: boolean; message: string };
}

export const SourcesAndTvView: React.FC<SourcesAndTvViewProps> = ({
  sources,
  preferences,
  catalogChannels,
  totalChannels,
  totalEpgPrograms,
  onImportM3uText,
  onImportXmltvText,
  onToggleSource,
  onDeleteSource,
  onUpdatePreferences,
  onRestoreHiddenChannel,
  onSetCustomStreamUrl,
  onExportBackup,
  onImportBackup,
}) => {
  const [activeTab, setActiveTab] = useState<SetupTab>('sources');

  // M3U import form state
  const [m3uName, setM3uName] = useState('');
  const [m3uUrl, setM3uUrl] = useState('');
  const [m3uRaw, setM3uRaw] = useState('');
  const [m3uStatus, setM3uStatus] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [m3uLoading, setM3uLoading] = useState(false);

  // XMLTV import form state
  const [xmlName, setXmlName] = useState('');
  const [xmlUrl, setXmlUrl] = useState('');
  const [xmlRaw, setXmlRaw] = useState('');
  const [xmlStatus, setXmlStatus] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [xmlLoading, setXmlLoading] = useState(false);

  // Copy & backup feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Per-channel custom stream URL override editor
  const [selectedOverrideChannelId, setSelectedOverrideChannelId] = useState<string>(
    () => catalogChannels[0]?.id ?? ''
  );
  const [overrideUrlInput, setOverrideUrlInput] = useState<string>(() => {
    const first = catalogChannels[0];
    if (!first) return '';
    return preferences.customStreamUrls[first.id] ?? first.streamUrl;
  });
  const [overrideFeedback, setOverrideFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const selected =
      catalogChannels.find((c) => c.id === selectedOverrideChannelId) ??
      catalogChannels[0];
    if (!selected) return;
    if (selected.id !== selectedOverrideChannelId) {
      setSelectedOverrideChannelId(selected.id);
    }
    setOverrideUrlInput(
      preferences.customStreamUrls[selected.id] ?? selected.streamUrl
    );
  }, [catalogChannels, selectedOverrideChannelId, preferences.customStreamUrls]);

  const m3uFileRef = useRef<HTMLInputElement | null>(null);
  const xmlFileRef = useRef<HTMLInputElement | null>(null);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const detectedPlatform = detectSmartTvPlatform();
  const detectedNativeEngine = detectNativeTvEngine();
  const [tvAppUrl, setTvAppUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://tu-dominio-airetv.example.com/'
  );
  const [downloadingKt, setDownloadingKt] = useState(false);

  const handleDownloadConfiguredMainActivity = async () => {
    setDownloadingKt(true);
    try {
      const resp = await fetch('/tv/android-tv/MainActivity.kt');
      const template = await resp.text();
      const targetUrl = tvAppUrl.trim() || 'https://tu-dominio-airetv.example.com/';
      const configured = template.replace(
        'https://tu-dominio-airetv.example.com/',
        targetUrl
      );
      handleDownloadText('MainActivity.kt', configured, 'text/plain; charset=utf-8');
    } catch {
      handleDownloadText(
        'MainActivity.kt',
        buildAndroidMainActivitySnippet(tvAppUrl),
        'text/plain; charset=utf-8'
      );
    } finally {
      setDownloadingKt(false);
    }
  };

  const handleFetchM3uUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setM3uStatus(null);
    const trimmedUrl = m3uUrl.trim();
    const trimmedRaw = m3uRaw.trim();

    if (!trimmedUrl && !trimmedRaw) {
      setM3uStatus({
        type: 'error',
        text: 'Ingresa una URL pública .m3u/.m3u8 o pega el contenido M3U.',
      });
      return;
    }

    if (trimmedRaw && !trimmedUrl) {
      const res = onImportM3uText(m3uName.trim() || 'Lista M3U local', trimmedRaw, 'text');
      setM3uStatus({ type: res.ok ? 'ok' : 'error', text: res.message });
      if (res.ok) {
        setM3uName('');
        setM3uRaw('');
      }
      return;
    }

    setM3uLoading(true);
    try {
      const resp = await fetch(`/api/proxy/m3u?url=${encodeURIComponent(trimmedUrl)}`);
      if (!resp.ok) {
        const body = (await resp.json().catch(() => ({}))) as { error?: string };
        setM3uStatus({
          type: 'error',
          text: body.error ?? `No se pudo descargar la lista (HTTP ${resp.status}).`,
        });
        return;
      }
      const text = await resp.text();
      const res = onImportM3uText(
        m3uName.trim() || new URL(trimmedUrl).hostname,
        text,
        'url',
        trimmedUrl
      );
      setM3uStatus({ type: res.ok ? 'ok' : 'error', text: res.message });
      if (res.ok) {
        setM3uName('');
        setM3uUrl('');
      }
    } catch {
      setM3uStatus({
        type: 'error',
        text: 'Error de red al consultar la lista M3U remota.',
      });
    } finally {
      setM3uLoading(false);
    }
  };

  const handleQuickImportPuertoRico = async () => {
    setM3uStatus(null);
    setM3uLoading(true);
    try {
      const resp = await fetch(`/api/proxy/m3u?url=${encodeURIComponent(IPTV_ORG_PR_URL)}`);
      if (!resp.ok) {
        const body = (await resp.json().catch(() => ({}))) as { error?: string };
        setM3uStatus({
          type: 'error',
          text: body.error ?? `No se pudo descargar la lista de Puerto Rico (HTTP ${resp.status}).`,
        });
        return;
      }
      const text = await resp.text();
      const res = onImportM3uText(
        'Puerto Rico (IPTV-org)',
        text,
        'url',
        IPTV_ORG_PR_URL
      );
      setM3uStatus({ type: res.ok ? 'ok' : 'error', text: res.message });
    } catch {
      setM3uStatus({
        type: 'error',
        text: 'Error de red al descargar la lista pública de Puerto Rico.',
      });
    } finally {
      setM3uLoading(false);
    }
  };

  const handleFetchXmltv = async (e: React.FormEvent) => {
    e.preventDefault();
    setXmlStatus(null);
    const trimmedUrl = xmlUrl.trim();
    const trimmedRaw = xmlRaw.trim();

    if (!trimmedUrl && !trimmedRaw) {
      setXmlStatus({
        type: 'error',
        text: 'Ingresa una URL pública XMLTV (.xml) o pega el documento XMLTV.',
      });
      return;
    }

    if (trimmedRaw && !trimmedUrl) {
      const res = onImportXmltvText(xmlName.trim() || 'Guía XMLTV local', trimmedRaw, 'text');
      setXmlStatus({ type: res.ok ? 'ok' : 'error', text: res.message });
      if (res.ok) {
        setXmlName('');
        setXmlRaw('');
      }
      return;
    }

    setXmlLoading(true);
    try {
      const resp = await fetch(`/api/proxy/xmltv?url=${encodeURIComponent(trimmedUrl)}`);
      if (!resp.ok) {
        const body = (await resp.json().catch(() => ({}))) as { error?: string };
        setXmlStatus({
          type: 'error',
          text: body.error ?? `No se pudo descargar la guía XMLTV (HTTP ${resp.status}).`,
        });
        return;
      }
      const text = await resp.text();
      const res = onImportXmltvText(
        xmlName.trim() || new URL(trimmedUrl).hostname,
        text,
        'url',
        trimmedUrl
      );
      setXmlStatus({ type: res.ok ? 'ok' : 'error', text: res.message });
      if (res.ok) {
        setXmlName('');
        setXmlUrl('');
      }
    } catch {
      setXmlStatus({
        type: 'error',
        text: 'Error de red al consultar la guía XMLTV remota.',
      });
    } finally {
      setXmlLoading(false);
    }
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'm3u' | 'xmltv'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const maxBytes = kind === 'm3u' ? 5 * 1024 * 1024 : 15 * 1024 * 1024;
    if (file.size > maxBytes) {
      const msg =
        kind === 'm3u'
          ? 'El archivo M3U supera el límite permitido de 5 MB.'
          : 'El archivo XMLTV supera el límite permitido de 15 MB.';
      if (kind === 'm3u') {
        setM3uStatus({ type: 'error', text: msg });
      } else {
        setXmlStatus({ type: 'error', text: msg });
      }
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (kind === 'm3u') {
        const res = onImportM3uText(file.name, content, 'file');
        setM3uStatus({ type: res.ok ? 'ok' : 'error', text: res.message });
      } else {
        const res = onImportXmltvText(file.name, content, 'file');
        setXmlStatus({ type: res.ok ? 'ok' : 'error', text: res.message });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in restricted sandbox
    }
  };

  const handleDownloadText = (filename: string, content: string, mime = 'text/plain') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setBackupFeedback({
        type: 'error',
        text: 'El archivo de respaldo supera el límite permitido de 2 MB.',
      });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportBackup(text);
      setBackupFeedback({ type: res.ok ? 'ok' : 'error', text: res.message });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#0A0E14]">
      {/* Header & Tabs */}
      <div className="shrink-0 px-8 pt-7 pb-5 border-b border-[#263244] bg-[#0D131D]/60">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">
              Fuentes, Smart TV y Ajustes
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              <span className="font-mono tabular-nums text-slate-200">{totalChannels}</span>{' '}
              canales activos ·{' '}
              <span className="font-mono tabular-nums text-slate-200">{totalEpgPrograms}</span>{' '}
              bloques EPG · Almacenamiento local sin cuenta
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Secciones de configuración"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#131A24] border border-[#263244]"
          >
            {(
              [
                { id: 'sources', label: 'M3U y XMLTV' },
                { id: 'tv-kit', label: 'Android, Tizen y LG' },
                { id: 'preferences', label: 'Preferencias locales' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`tv-focusable px-4 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 ${
                    active ? 'bg-[#1B2432] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto tv-scroll px-8 py-6">
        {activeTab === 'sources' && (
          <div className="max-w-6xl space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* M3U Importer */}
              <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Importar lista M3U / M3U8
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Añade canales FTA regionales por URL remota, archivo local o texto.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={m3uLoading}
                      onClick={() => {
                        void handleQuickImportPuertoRico();
                      }}
                      className="tv-focusable px-3 py-1.5 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#E11D48]/50 text-xs font-medium text-white whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      Cargar lista PR
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setM3uName('Regionales Latam (Ejemplo)');
                        setM3uUrl('');
                        setM3uRaw(SAMPLE_M3U_PLAYLIST);
                      }}
                      className="tv-focusable px-3 py-1.5 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
                    >
                      Cargar ejemplo
                    </button>
                  </div>
                </div>

                <form onSubmit={handleFetchM3uUrl} className="mt-4 space-y-3.5">
                  <div>
                    <label htmlFor="m3u-name" className="block text-xs font-medium text-slate-300 mb-1">
                      Nombre de la lista
                    </label>
                    <input
                      id="m3u-name"
                      type="text"
                      value={m3uName}
                      onChange={(e) => setM3uName(e.target.value)}
                      placeholder="Ej. Regionales Argentina y Colombia"
                      className="tv-focusable w-full h-10 px-3 rounded-lg bg-[#0A0E14] border border-[#263244] text-sm text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="m3u-url" className="block text-xs font-medium text-slate-300 mb-1">
                      URL pública (.m3u / .m3u8)
                    </label>
                    <input
                      id="m3u-url"
                      type="url"
                      value={m3uUrl}
                      onChange={(e) => setM3uUrl(e.target.value)}
                      placeholder="https://iptv-org.github.io/iptv/languages/spa.m3u"
                      className="tv-focusable w-full h-10 px-3 rounded-lg bg-[#0A0E14] border border-[#263244] text-sm text-white placeholder:text-slate-500 font-mono"
                    />
                  </div>

                  <div>
                    <label htmlFor="m3u-raw" className="block text-xs font-medium text-slate-300 mb-1">
                      O pegar contenido M3U directamente
                    </label>
                    <textarea
                      id="m3u-raw"
                      rows={3}
                      value={m3uRaw}
                      onChange={(e) => setM3uRaw(e.target.value)}
                      placeholder="#EXTM3U&#10;#EXTINF:-1,Mi Canal Regional&#10;https://..."
                      className="tv-focusable w-full p-3 rounded-lg bg-[#0A0E14] border border-[#263244] text-xs text-slate-200 placeholder:text-slate-500 font-mono"
                    />
                  </div>

                  {m3uStatus && (
                    <p
                      role="status"
                      className={`text-xs font-medium ${
                        m3uStatus.type === 'ok' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {m3uStatus.text}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={m3uLoading}
                      className="tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      <ListPlus className="w-4 h-4" />
                      {m3uLoading ? 'Descargando…' : 'Importar M3U'}
                    </button>

                    <input
                      ref={m3uFileRef}
                      type="file"
                      accept=".m3u,.m3u8,text/plain"
                      onChange={(e) => handleFileUpload(e, 'm3u')}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => m3uFileRef.current?.click()}
                      className="tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-slate-200 text-sm font-medium whitespace-nowrap"
                    >
                      <Upload className="w-4 h-4" />
                      Subir archivo .m3u
                    </button>
                  </div>
                </form>
              </section>

              {/* XMLTV Importer */}
              <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Importar guía EPG (XMLTV)
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Sincroniza horarios reales por tvg-id mediante URL o archivo XMLTV.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setXmlName('Guía Especial XMLTV');
                      setXmlUrl('');
                      setXmlRaw(buildSampleXmltv(Date.now()));
                    }}
                    className="tv-focusable px-3 py-1.5 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
                  >
                    Cargar ejemplo
                  </button>
                </div>

                <form onSubmit={handleFetchXmltv} className="mt-4 space-y-3.5">
                  <div>
                    <label htmlFor="xml-name" className="block text-xs font-medium text-slate-300 mb-1">
                      Nombre de la guía
                    </label>
                    <input
                      id="xml-name"
                      type="text"
                      value={xmlName}
                      onChange={(e) => setXmlName(e.target.value)}
                      placeholder="Ej. EPG Cono Sur"
                      className="tv-focusable w-full h-10 px-3 rounded-lg bg-[#0A0E14] border border-[#263244] text-sm text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="xml-url" className="block text-xs font-medium text-slate-300 mb-1">
                      URL pública XMLTV (.xml)
                    </label>
                    <input
                      id="xml-url"
                      type="url"
                      value={xmlUrl}
                      onChange={(e) => setXmlUrl(e.target.value)}
                      placeholder="https://ejemplo.org/epg-latam.xml"
                      className="tv-focusable w-full h-10 px-3 rounded-lg bg-[#0A0E14] border border-[#263244] text-sm text-white placeholder:text-slate-500 font-mono"
                    />
                  </div>

                  <div>
                    <label htmlFor="xml-raw" className="block text-xs font-medium text-slate-300 mb-1">
                      O pegar contenido XMLTV directamente
                    </label>
                    <textarea
                      id="xml-raw"
                      rows={3}
                      value={xmlRaw}
                      onChange={(e) => setXmlRaw(e.target.value)}
                      placeholder="<tv><programme start='...' stop='...' channel='dw.es'>...</programme></tv>"
                      className="tv-focusable w-full p-3 rounded-lg bg-[#0A0E14] border border-[#263244] text-xs text-slate-200 placeholder:text-slate-500 font-mono"
                    />
                  </div>

                  {xmlStatus && (
                    <p
                      role="status"
                      className={`text-xs font-medium ${
                        xmlStatus.type === 'ok' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {xmlStatus.text}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={xmlLoading}
                      className="tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      <ListPlus className="w-4 h-4" />
                      {xmlLoading ? 'Sincronizando…' : 'Importar XMLTV'}
                    </button>

                    <input
                      ref={xmlFileRef}
                      type="file"
                      accept=".xml,application/xml,text/xml"
                      onChange={(e) => handleFileUpload(e, 'xmltv')}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => xmlFileRef.current?.click()}
                      className="tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-slate-200 text-sm font-medium whitespace-nowrap"
                    >
                      <Upload className="w-4 h-4" />
                      Subir archivo .xml
                    </button>
                  </div>
                </form>
              </section>
            </div>

            {/* Registered External Sources Table */}
            <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6">
              <h2 className="font-display text-lg font-bold text-white">
                Fuentes importadas ({sources.length})
              </h2>
              {sources.length === 0 ? (
                <p className="text-sm text-slate-400 mt-2">
                  Todavía no has importado listas externas. Actualmente está activo el catálogo base Free-to-Air de Latinoamérica.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[#263244]">
                  {sources.map((src) => (
                    <div
                      key={src.id}
                      className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {src.name}
                        </p>
                        <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                          {src.type.toUpperCase()} · {src.itemCount}{' '}
                          {src.type === 'm3u' ? 'canales' : 'programas'} · Origen:{' '}
                          {src.origin}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleSource(src.id)}
                          className={`tv-focusable px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap ${
                            src.enabled
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-[#1B2432] border-[#263244] text-slate-400'
                          }`}
                        >
                          {src.enabled ? 'Activa' : 'Pausada'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSource(src.id)}
                          aria-label={`Eliminar fuente ${src.name}`}
                          className="tv-focusable p-2 rounded-lg bg-[#1B2432] hover:bg-red-950/70 border border-[#263244] text-slate-300 hover:text-red-300"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'tv-kit' && (
          <div className="max-w-6xl space-y-6">
            {/* Platform + Native Engine Detection Banner */}
            <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-5">
                <div className="flex items-start gap-4">
                  <MonitorSmartphone className="w-6 h-6 text-[#E11D48] mt-0.5 shrink-0" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Modo Smart TV nativo (sin bloqueos CORS)
                    </h2>
                    <p className="text-sm text-slate-300 mt-1">
                      Entorno:{' '}
                      <span className="font-mono text-white">
                        {detectedPlatform === 'tizen'
                          ? 'Samsung Tizen TV'
                          : detectedPlatform === 'webos'
                            ? 'LG webOS TV'
                            : detectedPlatform === 'android-tv'
                              ? 'Android TV / Google TV'
                              : 'Navegador Web TV'}
                      </span>{' '}
                      · Motor de video:{' '}
                      <span className="font-mono text-emerald-400">
                        {detectedNativeEngine === 'tizen-avplay'
                          ? 'Samsung Tizen AVPlay (directo sin CORS)'
                          : detectedNativeEngine === 'android-exoplayer'
                            ? 'Android TV ExoPlayer (directo sin CORS)'
                            : detectedPlatform === 'webos'
                              ? 'LG webOS Nativo (app .ipk sin CORS)'
                              : 'Web HLS.js (navegador)'}
                      </span>
                      {isInstalled ? ' · App instalada' : ''}
                    </p>
                    <p className="text-xs text-slate-400 mt-1.5 max-w-3xl leading-relaxed">
                      Al empaquetar AireTV como app nativa en Samsung Tizen (.wgt), LG webOS (.ipk) o Android TV (.apk), la app reproduce directo desde tu IP doméstica sin restricciones CORS de navegador.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {!isInstalled && isInstallable && (
                    <button
                      type="button"
                      onClick={() => {
                        void install();
                      }}
                      className="tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      Instalar app PWA
                    </button>
                  )}

                  {!isInstalled && isIOS && (
                    <button
                      type="button"
                      onClick={() => setShowIOSGuide((v) => !v)}
                      className="tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#1B2432] border border-[#263244] text-white text-sm font-medium whitespace-nowrap"
                    >
                      Instalar en iOS / Safari
                    </button>
                  )}
                </div>
              </div>

              {/* Dynamic Published URL Configurator for Android TV Wrapper */}
              <div className="pt-4 border-t border-[#263244]">
                <label
                  htmlFor="tv-published-url"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  URL publicada de tu app AireTV (se inyecta automáticamente en MainActivity.kt al descargar)
                </label>
                <input
                  id="tv-published-url"
                  type="text"
                  value={tvAppUrl}
                  onChange={(e) => setTvAppUrl(e.target.value)}
                  placeholder="https://tu-app-airetv.run.app/"
                  className="tv-focusable w-full max-w-2xl h-10 px-3 rounded-lg bg-[#0A0E14] border border-[#263244] text-sm text-white placeholder:text-slate-500 font-mono"
                />
              </div>
            </section>

            {showIOSGuide && (
              <div className="rounded-xl border border-[#263244] bg-[#1B2432] p-4 text-sm text-slate-200">
                1. Pulsa el botón <strong>Compartir</strong> en Safari. 2. Elige{' '}
                <strong>Agregar a pantalla de inicio</strong> para abrir AireTV en modo pantalla completa.
              </div>
            )}

            {/* Packaging Files Grid (2x2) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* 1. Android TV Native ExoPlayer MainActivity.kt */}
              <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6 flex flex-col">
                <div>
                  <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-[#E11D48]" />
                    Android TV · MainActivity.kt (ExoPlayer sin CORS)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Reproductor nativo Media3 HLS detrás de WebView transparente con puente <span className="font-mono">AireTvAndroid</span> y soporte PiP en Guía EPG.
                  </p>
                </div>

                <pre className="mt-4 flex-1 overflow-x-auto rounded-lg bg-[#0A0E14] border border-[#263244] p-4 text-[11px] leading-relaxed font-mono text-slate-300">
                  {buildAndroidMainActivitySnippet(tvAppUrl)}
                </pre>

                <div className="flex flex-wrap items-center gap-2.5 mt-4">
                  <button
                    type="button"
                    disabled={downloadingKt}
                    onClick={() => {
                      void handleDownloadConfiguredMainActivity();
                    }}
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-xs font-semibold text-white whitespace-nowrap disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloadingKt ? 'Preparando…' : 'Descargar MainActivity.kt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyText('gradle', ANDROID_GRADLE_PREVIEW)}
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-xs font-medium text-white whitespace-nowrap"
                  >
                    {copiedId === 'gradle' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'gradle' ? 'Gradle copiado' : 'Copiar Gradle'}
                  </button>
                  <a
                    href="/tv/android-tv/build.gradle.kts"
                    download="build.gradle.kts"
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-xs font-medium text-slate-200 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    build.gradle.kts
                  </a>
                </div>
              </section>

              {/* 2. Android TV AndroidManifest.xml */}
              <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6 flex flex-col">
                <div>
                  <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-slate-300" />
                    Android TV · AndroidManifest.xml (Leanback)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configura el lanzador Leanback, aceleración por hardware y orientación horizontal para Android TV, Google TV y Fire TV.
                  </p>
                </div>

                <pre className="mt-4 flex-1 overflow-x-auto rounded-lg bg-[#0A0E14] border border-[#263244] p-4 text-[11px] leading-relaxed font-mono text-slate-300">
                  {ANDROID_TV_MANIFEST_PREVIEW}
                </pre>

                <div className="flex items-center gap-2.5 mt-4">
                  <button
                    type="button"
                    onClick={() => handleCopyText('android', ANDROID_TV_MANIFEST_PREVIEW)}
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-xs font-medium text-white whitespace-nowrap"
                  >
                    {copiedId === 'android' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'android' ? 'Copiado' : 'Copiar Manifest'}
                  </button>
                  <a
                    href="/tv/android-tv/AndroidManifest.xml"
                    download="AndroidManifest.xml"
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar Manifest
                  </a>
                </div>
              </section>

              {/* 3. Samsung Tizen config.xml */}
              <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6 flex flex-col">
                <div>
                  <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-slate-300" />
                    Samsung Tizen · config.xml (AVPlay nativo)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Incluye <span className="font-mono">tv.inputdevice</span>, <span className="font-mono">tv.audio</span> e <span className="font-mono">internet</span> con cifrado activo para compilar el paquete <span className="font-mono">.wgt</span>.
                  </p>
                </div>

                <pre className="mt-4 flex-1 overflow-x-auto rounded-lg bg-[#0A0E14] border border-[#263244] p-4 text-[11px] leading-relaxed font-mono text-slate-300">
                  {TIZEN_CONFIG_PREVIEW}
                </pre>

                <div className="flex items-center gap-2.5 mt-4">
                  <button
                    type="button"
                    onClick={() => handleCopyText('tizen', TIZEN_CONFIG_PREVIEW)}
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-xs font-medium text-white whitespace-nowrap"
                  >
                    {copiedId === 'tizen' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'tizen' ? 'Copiado' : 'Copiar config.xml'}
                  </button>
                  <a
                    href="/tv/tizen/config.xml"
                    download="config.xml"
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar config.xml
                  </a>
                </div>
              </section>

              {/* 4. LG webOS appinfo.json */}
              <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6 flex flex-col">
                <div>
                  <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-[#E11D48]" />
                    LG webOS TV · appinfo.json (.ipk)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configurado en 1080p horizontal con <span className="font-mono">disableBackHistoryAPI: true</span> para que el botón Atrás del Magic Remote navegue dentro de AireTV.
                  </p>
                </div>

                <pre className="mt-4 flex-1 overflow-x-auto rounded-lg bg-[#0A0E14] border border-[#263244] p-4 text-[11px] leading-relaxed font-mono text-slate-300">
                  {WEBOS_APPINFO_PREVIEW}
                </pre>

                <div className="flex items-center gap-2.5 mt-4">
                  <button
                    type="button"
                    onClick={() => handleCopyText('webos', WEBOS_APPINFO_PREVIEW)}
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-xs font-medium text-white whitespace-nowrap"
                  >
                    {copiedId === 'webos' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'webos' ? 'Copiado' : 'Copiar appinfo.json'}
                  </button>
                  <a
                    href="/tv/webos/appinfo.json"
                    download="appinfo.json"
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar appinfo.json
                  </a>
                </div>
              </section>
            </div>

            {/* Step-by-step Smart TV Build & Install Guide (3 platforms) */}
            <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6">
              <h3 className="font-display text-lg font-bold text-white">
                Guía rápida de empaquetado e instalación
              </h3>
              <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs text-slate-300 leading-relaxed">
                <div className="p-4 rounded-lg bg-[#0A0E14] border border-[#263244]">
                  <p className="font-semibold text-white">LG webOS TV (.ipk)</p>
                  <ol className="mt-2 space-y-1.5 list-decimal list-inside text-slate-300">
                    <li>Instala <strong>Developer Mode</strong> desde la LG Content Store, activa el modo desarrollador y habilita <strong>Key Server</strong>.</li>
                    <li>Ejecuta <span className="font-mono text-white">npx vite build --base=./</span> y coloca <span className="font-mono">appinfo.json</span> dentro de <span className="font-mono">dist/</span>.</li>
                    <li>Empaqueta e instala con <span className="font-mono text-white">ares-package dist</span> y <span className="font-mono text-white">ares-install -d tv app.airetv.smarttv_1.0.0_all.ipk</span>.</li>
                  </ol>
                </div>

                <div className="p-4 rounded-lg bg-[#0A0E14] border border-[#263244]">
                  <p className="font-semibold text-white">Android TV / Google TV (.apk)</p>
                  <ol className="mt-2 space-y-1.5 list-decimal list-inside text-slate-300">
                    <li>Crea un proyecto <strong>Empty Views Activity (TV)</strong> en Android Studio con paquete <span className="font-mono">app.airetv.smarttv</span>.</li>
                    <li>Reemplaza <span className="font-mono">MainActivity.kt</span>, <span className="font-mono">AndroidManifest.xml</span> y <span className="font-mono">build.gradle.kts</span>.</li>
                    <li>Activa Depuración ADB en el TV y ejecuta <span className="font-mono text-white">adb install app-release.apk</span>.</li>
                  </ol>
                </div>

                <div className="p-4 rounded-lg bg-[#0A0E14] border border-[#263244]">
                  <p className="font-semibold text-white">Samsung Tizen TV (.wgt · VS Code)</p>
                  <ol className="mt-2 space-y-1.5 list-decimal list-inside text-slate-300">
                    <li>Compila con <span className="font-mono text-white">npx vite build --base=./</span>, copia <span className="font-mono">config.xml</span> en <span className="font-mono">dist/</span> y ábrelo en <strong>VS Code</strong> con la extensión <strong>Tizen TV</strong>.</li>
                    <li>Crea tu certificado Samsung con <span className="font-mono text-white">Tizen TV: Run Certificate Manager</span> y configura la IP del TV con <span className="font-mono text-white">Set Target Device Address</span>.</li>
                    <li>Empaqueta e instala ejecutando <span className="font-mono text-white">Build Signed Package</span> y <span className="font-mono text-white">Launch Application</span>.</li>
                  </ol>
                </div>
              </div>
            </section>

            {/* Remote Control Keycode Matrix */}
            <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6">
              <h3 className="font-display text-lg font-bold text-white">
                Mapa de teclas integrado (LG webOS · Samsung Tizen · Android TV · Teclado)
              </h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#263244] text-slate-400">
                      <th className="py-2.5 pr-4 font-medium">Acción</th>
                      <th className="py-2.5 pr-4 font-medium">LG webOS</th>
                      <th className="py-2.5 pr-4 font-medium">Samsung Tizen</th>
                      <th className="py-2.5 pr-4 font-medium">Android TV</th>
                      <th className="py-2.5 font-medium">Teclado Web</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#263244]/60 text-slate-200 font-mono">
                    <tr>
                      <td className="py-2.5 pr-4 font-sans">Navegación espacial</td>
                      <td className="py-2.5 pr-4">D-Pad (37–40)</td>
                      <td className="py-2.5 pr-4">D-Pad (37–40)</td>
                      <td className="py-2.5 pr-4">DPAD_UP/DOWN/LEFT/RIGHT</td>
                      <td className="py-2.5">Flechas</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 font-sans">Volver / Cerrar OSD</td>
                      <td className="py-2.5 pr-4">Back (461)</td>
                      <td className="py-2.5 pr-4">Return (10009)</td>
                      <td className="py-2.5 pr-4">KEYCODE_BACK (4)</td>
                      <td className="py-2.5">Esc / Backspace</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 font-sans">Zapping canal + / −</td>
                      <td className="py-2.5 pr-4">Ch+/Ch− (33/34 · 427/428)</td>
                      <td className="py-2.5 pr-4">ChannelUp/Down (427/428)</td>
                      <td className="py-2.5 pr-4">CHANNEL_UP/DOWN (166/167)</td>
                      <td className="py-2.5">RePág / AvPág · + / −</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 font-sans">Abrir Guía EPG</td>
                      <td className="py-2.5 pr-4">Guide (458)</td>
                      <td className="py-2.5 pr-4">Guide (458)</td>
                      <td className="py-2.5 pr-4">KEYCODE_GUIDE (172)</td>
                      <td className="py-2.5">Tecla G</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 font-sans">Marcar Favorito</td>
                      <td className="py-2.5 pr-4">Botón Rojo (403)</td>
                      <td className="py-2.5 pr-4">ColorF0Red (403)</td>
                      <td className="py-2.5 pr-4">Botón Estrella / F</td>
                      <td className="py-2.5">Tecla F</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'preferences' && (
          <div className="max-w-3xl space-y-6">
            <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6 space-y-5">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#E11D48]" />
                <h2 className="font-display text-lg font-bold text-white">
                  Streaming HLS y comportamiento local
                </h2>
              </div>

              <div className="flex items-center justify-between gap-4 py-2 border-t border-[#263244]">
                <div>
                  <p className="text-sm font-medium text-white">
                    Usar proxy de servidor por defecto para señales HLS
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Útil para emisoras regionales sin cabeceras CORS en navegadores Smart TV.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.useServerProxyByDefault}
                  onClick={() =>
                    onUpdatePreferences({
                      useServerProxyByDefault: !preferences.useServerProxyByDefault,
                    })
                  }
                  className={`tv-focusable min-h-[38px] px-4 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                    preferences.useServerProxyByDefault
                      ? 'bg-[#E11D48] border-[#E11D48] text-white'
                      : 'bg-[#1B2432] border-[#263244] text-slate-300'
                  }`}
                >
                  {preferences.useServerProxyByDefault ? 'Activado' : 'Automático'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 py-2 border-t border-[#263244]">
                <div>
                  <p className="text-sm font-medium text-white">
                    Restringir zapping CH+/CH− a favoritos
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Al cambiar de canal en pantalla completa solo recorrerá tu lista personalizada.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.favoritesOnlyZapping}
                  onClick={() =>
                    onUpdatePreferences({
                      favoritesOnlyZapping: !preferences.favoritesOnlyZapping,
                    })
                  }
                  className={`tv-focusable min-h-[38px] px-4 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                    preferences.favoritesOnlyZapping
                      ? 'bg-[#E11D48] border-[#E11D48] text-white'
                      : 'bg-[#1B2432] border-[#263244] text-slate-300'
                  }`}
                >
                  {preferences.favoritesOnlyZapping ? 'Solo favoritos' : 'Todos'}
                </button>
              </div>
            </section>

            {/* Hidden Channels Management */}
            <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <Eye className="w-5 h-5 text-slate-300 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-white">
                      Canales ocultos ({preferences.hiddenChannelIds.length})
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Los canales con geobloqueo o fuera de línea que ocultes desde el reproductor aparecen aquí para restaurarlos cuando quieras.
                    </p>
                  </div>
                </div>
                {preferences.hiddenChannelIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onRestoreHiddenChannel('all')}
                    className="tv-focusable inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-xs font-medium text-white whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restaurar todos
                  </button>
                )}
              </div>

              {preferences.hiddenChannelIds.length === 0 ? (
                <p className="text-xs text-slate-400 mt-4 pt-3 border-t border-[#263244]">
                  No hay canales ocultos. Si una señal muestra bloqueo regional o queda fuera de línea, puedes ocultarla directamente desde su tarjeta de diagnóstico.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[#263244] border-t border-[#263244]">
                  {preferences.hiddenChannelIds.map((hiddenId) => {
                    const ch = catalogChannels.find((c) => c.id === hiddenId);
                    const label = ch
                      ? `CH ${ch.number} · ${ch.name}`
                      : `Canal ${hiddenId}`;
                    return (
                      <div
                        key={hiddenId}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {label}
                          </p>
                          {ch && (
                            <p className="text-xs text-slate-400 mt-0.5">
                              {ch.country} ·{' '}
                              {ch.category === 'noticias'
                                ? 'Noticias'
                                : ch.category === 'deportes'
                                  ? 'Deportes'
                                  : 'Regional'}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRestoreHiddenChannel(hiddenId)}
                          aria-label={`Restaurar ${ch ? ch.name : hiddenId}`}
                          className="tv-focusable inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-xs font-medium text-white whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restaurar
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Per-Channel Custom .m3u8 URL Override */}
            <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6">
              <div className="flex items-center gap-2.5">
                <Link2 className="w-5 h-5 text-slate-300" />
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    URL alternativa por canal (.m3u8)
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Reemplaza el enlace HLS de cualquier emisora si cambió de servidor, sin perder su guía EPG ni su posición en favoritos.
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!selectedOverrideChannelId) return;
                  const res = onSetCustomStreamUrl(
                    selectedOverrideChannelId,
                    overrideUrlInput
                  );
                  setOverrideFeedback({
                    type: res.ok ? 'ok' : 'error',
                    text: res.message,
                  });
                }}
                className="mt-4 pt-4 border-t border-[#263244] space-y-3.5"
              >
                <div>
                  <label
                    htmlFor="override-channel-select"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Seleccionar canal
                  </label>
                  <select
                    id="override-channel-select"
                    value={selectedOverrideChannelId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedOverrideChannelId(nextId);
                      setOverrideFeedback(null);
                      const ch = catalogChannels.find((c) => c.id === nextId);
                      if (ch) {
                        setOverrideUrlInput(
                          preferences.customStreamUrls[ch.id] ?? ch.streamUrl
                        );
                      }
                    }}
                    className="tv-focusable w-full h-10 px-3 rounded-lg bg-[#0A0E14] border border-[#263244] text-sm text-white"
                  >
                    {catalogChannels.map((ch) => {
                      const hasOverride = Boolean(
                        preferences.customStreamUrls[ch.id]
                      );
                      return (
                        <option key={ch.id} value={ch.id}>
                          CH {ch.number} · {ch.name} ({ch.country})
                          {hasOverride ? ' — URL personalizada' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="override-stream-url"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Enlace de streaming HLS (.m3u8)
                  </label>
                  <input
                    id="override-stream-url"
                    type="text"
                    value={overrideUrlInput}
                    onChange={(e) => setOverrideUrlInput(e.target.value)}
                    placeholder="https://servidor.ejemplo.com/live/index.m3u8"
                    className="tv-focusable w-full h-10 px-3 rounded-lg bg-[#0A0E14] border border-[#263244] text-sm text-white placeholder:text-slate-500 font-mono"
                  />
                </div>

                {overrideFeedback && (
                  <p
                    role="status"
                    className={`text-xs font-medium ${
                      overrideFeedback.type === 'ok'
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {overrideFeedback.text}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    className="tv-focusable inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold whitespace-nowrap"
                  >
                    Guardar URL
                  </button>
                  {selectedOverrideChannelId &&
                    Boolean(
                      preferences.customStreamUrls[selectedOverrideChannelId]
                    ) && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = onSetCustomStreamUrl(
                            selectedOverrideChannelId,
                            null
                          );
                          setOverrideFeedback({
                            type: res.ok ? 'ok' : 'error',
                            text: res.message,
                          });
                        }}
                        className="tv-focusable inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-slate-200 text-sm font-medium whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Restaurar original
                      </button>
                    )}
                </div>
              </form>
            </section>

            {/* Local JSON Backup & Restore */}
            <section className="rounded-xl border border-[#263244] bg-[#131A24] p-6">
              <h2 className="font-display text-lg font-bold text-white">
                Respaldo local del televisor
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Exporta tus favoritos, orden personalizado y listas M3U importadas a un archivo JSON para restaurarlos en otro Smart TV sin necesidad de cuentas en la nube.
              </p>

              {backupFeedback && (
                <p
                  role="status"
                  className={`mt-3 text-xs font-medium ${
                    backupFeedback.type === 'ok' ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {backupFeedback.text}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 mt-4">
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadText(
                      'airetv-respaldo-local.json',
                      onExportBackup(),
                      'application/json'
                    )
                  }
                  className="tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-sm font-medium text-white whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Exportar respaldo JSON
                </button>

                <input
                  ref={backupFileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreBackupFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => backupFileRef.current?.click()}
                  className="tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-sm font-medium text-slate-200 whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  Restaurar desde JSON
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
