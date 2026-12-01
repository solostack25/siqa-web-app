package us.siqa.device;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.WebView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

/**
 * Tap-to-talk for "Ask Siqa": Android speech recognition in, Android text-to-speech out.
 * Results go to the page as window.siqaVoice(event, data).
 * Nothing listens until the person taps the mic.
 */
class Voice {
    private final Activity act;
    private final WebView web;
    private SpeechRecognizer rec;
    private TextToSpeech tts;
    private boolean ttsReady = false;

    Voice(Activity act, WebView web) {
        this.act = act;
        this.web = web;
        tts = new TextToSpeech(act, new TextToSpeech.OnInitListener() {
            public void onInit(int status) {
                if (status == TextToSpeech.SUCCESS) {
                    tts.setLanguage(Locale.US);
                    tts.setSpeechRate(0.95f);
                    ttsReady = true;
                }
            }
        });
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            public void onStart(String id) { emit("speaking", ""); }
            public void onDone(String id) { emit("spoken", ""); }
            public void onError(String id) { emit("spoken", ""); }
        });
    }

    boolean available() {
        return SpeechRecognizer.isRecognitionAvailable(act);
    }

    private void emit(final String event, final String data) {
        act.runOnUiThread(new Runnable() {
            public void run() {
                web.evaluateJavascript("window.siqaVoice && window.siqaVoice(" + JSONObject.quote(event) + "," + JSONObject.quote(data) + ")", null);
            }
        });
    }

    void listen() {
        act.runOnUiThread(new Runnable() {
            public void run() {
                stopSpeaking();
                if (!available()) { emit("error", "unavailable"); return; }
                if (rec == null) {
                    rec = SpeechRecognizer.createSpeechRecognizer(act);
                    rec.setRecognitionListener(new RecognitionListener() {
                        public void onReadyForSpeech(Bundle b) { emit("ready", ""); }
                        public void onBeginningOfSpeech() { emit("speech", ""); }
                        public void onRmsChanged(float rms) { emit("level", String.valueOf(Math.max(0f, Math.min(1f, (rms + 2f) / 12f)))); }
                        public void onBufferReceived(byte[] b) { }
                        public void onEndOfSpeech() { emit("thinking", ""); }
                        public void onError(int code) { emit("error", String.valueOf(code)); }
                        public void onResults(Bundle b) { emit("final", first(b)); }
                        public void onPartialResults(Bundle b) { emit("partial", first(b)); }
                        public void onEvent(int t, Bundle b) { }
                    });
                }
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US");
                i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, act.getPackageName());
                try { rec.startListening(i); } catch (Exception e) { emit("error", "start"); }
            }
        });
    }

    void stopListening() {
        act.runOnUiThread(new Runnable() {
            public void run() { if (rec != null) try { rec.cancel(); } catch (Exception ignored) { } }
        });
    }

    private static String first(Bundle b) {
        ArrayList<String> r = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return r == null || r.isEmpty() ? "" : r.get(0);
    }

    void speak(String text) {
        if (!ttsReady || text == null) { emit("spoken", ""); return; }
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "siqa");
    }

    void stopSpeaking() {
        if (tts != null) try { tts.stop(); } catch (Exception ignored) { }
    }

    void destroy() {
        if (rec != null) try { rec.destroy(); } catch (Exception ignored) { }
        if (tts != null) try { tts.shutdown(); } catch (Exception ignored) { }
    }
}
