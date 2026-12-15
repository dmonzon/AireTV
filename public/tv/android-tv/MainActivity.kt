package app.airetv.smarttv

import android.annotation.SuppressLint
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.KeyEvent
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.fragment.app.FragmentActivity
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.ui.PlayerView

/**
 * AireTV Android TV / Google TV Native Launcher Activity.
 *
 * Renders adaptive HLS streams natively using AndroidX Media3 ExoPlayer
 * (zero CORS restrictions, hardware decoding, direct residential IP) underneath
 * a transparent WebView running the AireTV 10-foot D-Pad interface and EPG.
 */
class MainActivity : FragmentActivity() {

    companion object {
        // Reemplaza por tu URL publicada de AireTV (HTTPS)
        private const val AIRETV_APP_URL = "https://tu-dominio-airetv.example.com/"
        private const val USER_AGENT =
            "Mozilla/5.0 (Linux; Android 11; SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }

    private lateinit var rootLayout: FrameLayout
    private lateinit var playerView: PlayerView
    private lateinit var webView: WebView
    private var exoPlayer: ExoPlayer? = null
    private var lastVolume: Float = 0.85f
    private var isMuted: Boolean = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        rootLayout = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0A0E14"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        // 1. Hardware-accelerated native ExoPlayer surface (bottom layer)
        playerView = PlayerView(this).apply {
            useController = false
            setBackgroundColor(Color.BLACK)
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        rootLayout.addView(playerView)

        // 2. Transparent 10-foot WebView for AireTV OSD, EPG & Favorites (top layer)
        webView = WebView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
                allowFileAccess = false
                allowContentAccess = false
                userAgentString = "$userAgentString AndroidTV AireTV"
            }
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val allowedHost = Uri.parse(AIRETV_APP_URL).host
                    return request?.url?.host != allowedHost
                }
            }
            addJavascriptInterface(AireTvNativeBridge(), "AireTvAndroid")
            isFocusable = true
            isFocusableInTouchMode = true
        }
        rootLayout.addView(webView)
        setContentView(rootLayout)

        initExoPlayer()
        webView.loadUrl(AIRETV_APP_URL)
        webView.requestFocus()
    }

    private fun initExoPlayer() {
        exoPlayer = ExoPlayer.Builder(this).build().also { player ->
            playerView.player = player
            player.addListener(object : Player.Listener {
                override fun onPlaybackStateChanged(state: Int) {
                    when (state) {
                        Player.STATE_BUFFERING -> notifyWeb("buffering", "")
                        Player.STATE_READY -> {
                            if (player.playWhenReady) {
                                notifyWeb("playing", player.videoSize.height.toString())
                            }
                        }
                        Player.STATE_ENDED -> notifyWeb("error", "La transmisión finalizó.")
                        else -> Unit
                    }
                }

                override fun onVideoSizeChanged(videoSize: VideoSize) {
                    if (videoSize.height > 0 && player.isPlaying) {
                        notifyWeb("playing", videoSize.height.toString())
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    val msg = "Señal no disponible en ExoPlayer (${error.errorCodeName})."
                    notifyWeb("error", msg)
                }
            })
        }
    }

    private fun notifyWeb(event: String, payload: String) {
        val safeEvent = event.replace("'", "")
        val safePayload = payload.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ")
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__airetvNativeEvent && window.__airetvNativeEvent('$safeEvent', '$safePayload');",
                null
            )
        }
    }

    private fun isSafeStreamUrl(raw: String?): Boolean {
        if (raw.isNullOrBlank() || raw.length > 2048) return false
        val uri = Uri.parse(raw.trim())
        val scheme = uri.scheme?.lowercase()
        return (scheme == "https" || scheme == "http") &&
            !uri.host.isNullOrBlank() &&
            uri.userInfo.isNullOrEmpty()
    }

    inner class AireTvNativeBridge {
        @JavascriptInterface
        fun playStream(url: String?, title: String?) {
            if (!isSafeStreamUrl(url)) {
                notifyWeb("error", "Enlace HLS inválido.")
                return
            }
            val safeUrl = url!!.trim()
            runOnUiThread {
                val player = exoPlayer ?: return@runOnUiThread
                notifyWeb("loading", "")
                val dataSourceFactory = DefaultHttpDataSource.Factory()
                    .setUserAgent(USER_AGENT)
                    .setConnectTimeoutMs(8500)
                    .setReadTimeoutMs(8500)
                    .setAllowCrossProtocolRedirects(true)

                val mediaSource = HlsMediaSource.Factory(dataSourceFactory)
                    .createMediaSource(MediaItem.fromUri(Uri.parse(safeUrl)))

                player.setMediaSource(mediaSource)
                player.volume = if (isMuted) 0f else lastVolume
                player.prepare()
                player.playWhenReady = true
            }
        }

        @JavascriptInterface
        fun pause() {
            runOnUiThread { exoPlayer?.pause() }
        }

        @JavascriptInterface
        fun resume() {
            runOnUiThread { exoPlayer?.play() }
        }

        @JavascriptInterface
        fun stop() {
            runOnUiThread {
                exoPlayer?.stop()
                exoPlayer?.clearMediaItems()
            }
        }

        @JavascriptInterface
        fun setMuted(muted: Boolean) {
            isMuted = muted
            runOnUiThread { exoPlayer?.volume = if (muted) 0f else lastVolume }
        }

        @JavascriptInterface
        fun setVolume(volume: Float) {
            lastVolume = volume.coerceIn(0f, 1f)
            runOnUiThread { exoPlayer?.volume = if (isMuted) 0f else lastVolume }
        }

        @JavascriptInterface
        fun setVideoBounds(x: Int, y: Int, width: Int, height: Int) {
            runOnUiThread {
                val density = resources.displayMetrics.density
                val params = FrameLayout.LayoutParams(
                    (width * density).toInt().coerceAtLeast(160),
                    (height * density).toInt().coerceAtLeast(90),
                    Gravity.TOP or Gravity.START
                ).apply {
                    leftMargin = (x * density).toInt().coerceAtLeast(0)
                    topMargin = (y * density).toInt().coerceAtLeast(0)
                }
                playerView.layoutParams = params
            }
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK && event.action == KeyEvent.ACTION_DOWN) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'GoBack', keyCode: 4 }));",
                null
            )
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onPause() {
        super.onPause()
        exoPlayer?.pause()
    }

    override fun onDestroy() {
        exoPlayer?.release()
        exoPlayer = null
        super.onDestroy()
    }
}
