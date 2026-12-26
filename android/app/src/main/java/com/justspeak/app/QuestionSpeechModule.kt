package com.justspeak.app

import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.Locale

/** Ephemeral question playback using an already installed, non-network Android TTS voice. */
class QuestionSpeechModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val mainHandler = Handler(Looper.getMainLooper())
  private var tts: TextToSpeech? = null
  private var initializing = false
  private val pending = mutableListOf<(Boolean) -> Unit>()
  private var utteranceSequence = 0
  private var speechGeneration = 0
  private var activeUtteranceId: String? = null

  override fun getName() = "QuestionSpeech"

  private fun emit(state: String, message: String? = null) {
    val payload = Arguments.createMap().apply {
      putString("state", state)
      if (message != null) putString("message", message)
    }
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("QuestionSpeechState", payload)
  }

  private fun emitForUtterance(utteranceId: String?, state: String, message: String? = null) {
    mainHandler.post {
      if (utteranceId == null || utteranceId != activeUtteranceId) return@post
      if (state != "speaking") activeUtteranceId = null
      emit(state, message)
    }
  }

  private fun selectInstalledEnglishVoice(engine: TextToSpeech): Boolean {
    if (engine.isLanguageAvailable(Locale.US) < TextToSpeech.LANG_AVAILABLE) return false
    val installed = engine.voices.orEmpty().filter { voice ->
      voice.locale.language.equals("en", ignoreCase = true) && !voice.isNetworkConnectionRequired
    }
    val chosen = installed.firstOrNull { it.locale.toLanguageTag().equals("en-US", ignoreCase = true) }
      ?: installed.firstOrNull()
      ?: return false
    return engine.setVoice(chosen) == TextToSpeech.SUCCESS
  }

  private fun withReadyEngine(callback: (Boolean) -> Unit) {
    mainHandler.post {
      val existing = tts
      if (existing != null) {
        callback(selectInstalledEnglishVoice(existing))
        return@post
      }
      pending.add(callback)
      if (initializing) return@post
      initializing = true
      var created: TextToSpeech? = null
      created = TextToSpeech(context.applicationContext) { status ->
        mainHandler.post {
          initializing = false
          val ready = status == TextToSpeech.SUCCESS && created != null && selectInstalledEnglishVoice(created!!)
          if (ready) {
            tts = created
            created!!.setSpeechRate(0.86f)
            Log.i("QuestionSpeech", "ready voice=${created!!.voice?.name} locale=${created!!.voice?.locale?.toLanguageTag()} networkRequired=${created!!.voice?.isNetworkConnectionRequired}")
            created!!.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
              override fun onStart(utteranceId: String?) = emitForUtterance(utteranceId, "speaking")
              override fun onDone(utteranceId: String?) = emitForUtterance(utteranceId, "idle")
              @Deprecated("Deprecated in Android")
              override fun onError(utteranceId: String?) = emitForUtterance(utteranceId, "error", "TTS_PLAYBACK_FAILED")
              override fun onError(utteranceId: String?, errorCode: Int) = emitForUtterance(utteranceId, "error", "TTS_PLAYBACK_FAILED")
              override fun onStop(utteranceId: String?, interrupted: Boolean) = emitForUtterance(utteranceId, "idle")
            })
          } else {
            created?.shutdown()
          }
          val callbacks = pending.toList()
          pending.clear()
          callbacks.forEach { it(ready) }
        }
      }
    }
  }

  @ReactMethod
  fun isAvailable(promise: Promise) {
    withReadyEngine { available -> promise.resolve(available) }
  }

  @ReactMethod
  fun speak(text: String, locale: String, promise: Promise) {
    if (text.isBlank()) {
      promise.reject("EMPTY_QUESTION", "Question text is empty")
      return
    }
    mainHandler.post {
      // Capture on the same queue as stop(), before waiting for engine initialization.
      val generation = speechGeneration
      withReadyEngine { available ->
        if (generation != speechGeneration) {
          promise.resolve(null)
          return@withReadyEngine
        }
        val engine = tts
        if (!available || engine == null) {
          promise.reject("LOCAL_ENGLISH_VOICE_UNAVAILABLE", "No installed offline English TTS voice")
          return@withReadyEngine
        }
        // The bridge requests en-US. A different installed English voice is accepted if en-US is absent.
        val requested = Locale.forLanguageTag(locale)
        val preferred = engine.voices.orEmpty().firstOrNull {
          it.locale.toLanguageTag().equals(requested.toLanguageTag(), ignoreCase = true) && !it.isNetworkConnectionRequired
        }
        if (preferred != null) engine.voice = preferred
        engine.setSpeechRate(0.86f)
        engine.stop()
        utteranceSequence += 1
        Log.i("QuestionSpeech", "speak utterance=question-$utteranceSequence locale=${engine.voice?.locale?.toLanguageTag()} text=$text")
        activeUtteranceId = "question-$utteranceSequence"
        val result = engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, activeUtteranceId)
        if (result == TextToSpeech.SUCCESS) promise.resolve(null)
        else {
          activeUtteranceId = null
          promise.reject("TTS_PLAYBACK_FAILED", "Android TTS rejected the utterance")
        }
      }
    }
  }

  @ReactMethod
  fun stop(promise: Promise) {
    mainHandler.post {
      speechGeneration += 1
      activeUtteranceId = null
      tts?.stop()
      Log.i("QuestionSpeech", "stop")
      emit("idle")
      promise.resolve(null)
    }
  }

  // Required by NativeEventEmitter.
  @ReactMethod fun addListener(eventName: String) = Unit
  @ReactMethod fun removeListeners(count: Int) = Unit

  @ReactMethod
  fun speakWithRate(text: String, locale: String, rate: Double, promise: Promise) {
    if (text.isBlank()) {
      promise.reject("EMPTY_QUESTION", "Question text is empty")
      return
    }
    mainHandler.post {
      val generation = speechGeneration
      withReadyEngine { available ->
        if (generation != speechGeneration) {
          promise.resolve(null)
          return@withReadyEngine
        }
        val engine = tts
        if (!available || engine == null) {
          promise.reject("LOCAL_ENGLISH_VOICE_UNAVAILABLE", "No installed offline English TTS voice")
          return@withReadyEngine
        }
        val requested = Locale.forLanguageTag(locale)
        val preferred = engine.voices.orEmpty().firstOrNull {
          it.locale.toLanguageTag().equals(requested.toLanguageTag(), ignoreCase = true) && !it.isNetworkConnectionRequired
        }
        if (preferred != null) engine.voice = preferred
        val safeRate = if (rate.isFinite()) rate.toFloat().coerceIn(0.5f, 1.5f) else 0.86f
        engine.setSpeechRate(safeRate)
        engine.stop()
        utteranceSequence += 1
        Log.i("QuestionSpeech", "speakWithRate utterance=question-$utteranceSequence rate=$safeRate locale=${engine.voice?.locale?.toLanguageTag()}")
        activeUtteranceId = "question-$utteranceSequence"
        val result = engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, activeUtteranceId)
        if (result == TextToSpeech.SUCCESS) promise.resolve(null)
        else {
          activeUtteranceId = null
          promise.reject("TTS_PLAYBACK_FAILED", "Android TTS rejected the utterance")
        }
      }
    }
  }

  override fun invalidate() {
    mainHandler.post {
      speechGeneration += 1
      activeUtteranceId = null
      tts?.stop()
      tts?.shutdown()
      tts = null
    }
    super.invalidate()
  }
}
