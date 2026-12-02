// iPhone app: speaks Arabic letters with the phone's built-in voice.
// The app has no native speech module yet, but iOS's web view has the browser speech API, so a
// tiny hidden web view does the talking. Android's web view has no speech API, so this renders
// nothing there (Android gets a native speech module in the next store build).

import React, { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import { setNativeSpeaker } from '../../lib/quran/audio';

const HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body><script>
function arVoice(){var v=(window.speechSynthesis&&speechSynthesis.getVoices())||[];for(var i=0;i<v.length;i++){if((v[i].lang||'').toLowerCase().indexOf('ar')===0)return v[i];}return null;}
function say(t){try{speechSynthesis.cancel();var u=new SpeechSynthesisUtterance(t);u.lang='ar-SA';u.rate=0.7;var v=arVoice();if(v)u.voice=v;speechSynthesis.speak(u);}catch(e){}}
function hush(){try{speechSynthesis.cancel();}catch(e){}}
try{speechSynthesis.getVoices();speechSynthesis.onvoiceschanged=function(){};}catch(e){}
window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(window.speechSynthesis?'ok':'none');
</script></body></html>`;

export function SpeechBridge() {
  const ref = useRef<any>(null);
  useEffect(() => () => setNativeSpeaker(null), []);
  if (Platform.OS !== 'ios') return null;
  let WebView: any;
  try { WebView = require('react-native-webview').WebView; } catch { return null; }
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 }}>
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html: HTML }}
        javaScriptEnabled
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        onMessage={(e: any) => {
          if (e?.nativeEvent?.data !== 'ok') { setNativeSpeaker(null); return; }
          setNativeSpeaker({
            say: (t: string) => ref.current?.injectJavaScript(`say(${JSON.stringify(t)});true;`),
            stop: () => ref.current?.injectJavaScript('hush();true;'),
          });
        }}
      />
    </View>
  );
}
