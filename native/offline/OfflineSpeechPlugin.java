package com.dinkar.kaanchiai.offline;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name="OfflineSpeech", permissions={
    @Permission(alias="microphone", strings={Manifest.permission.RECORD_AUDIO})
})
public class OfflineSpeechPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private PluginCall pending;
    private TextToSpeech speaker;
    private volatile boolean speakerReady;
    private final Runnable deadline = () -> finishRecognition(null, "Offline recognition timed out. Try again or type.");

    @Override public void load() {
        getActivity().runOnUiThread(() -> {
            speaker = new TextToSpeech(getContext(), status -> speakerReady = status == TextToSpeech.SUCCESS);
        });
    }
    private String language(PluginCall call) {
        String value=call.getString("language","ne-NP");
        return "en-US".equals(value) ? value : "ne-NP";
    }
    @PluginMethod public void listen(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
                call.reject("This phone has no Android on-device speech recognizer. Type a command instead.");
                return;
            }
            if (pending!=null) {call.reject("Already listening.");return;}
            if(getPermissionState("microphone")!=PermissionState.GRANTED) {
                requestPermissionForAlias("microphone",call,"microphonePermissionCallback");
            } else beginRecognition(call);
        });
    }
    @PermissionCallback private void microphonePermissionCallback(PluginCall call) {
        if(getPermissionState("microphone")!=PermissionState.GRANTED) {call.reject("Microphone permission was denied.");return;}
        getActivity().runOnUiThread(() -> beginRecognition(call));
    }
    private void beginRecognition(PluginCall call) {
        if (pending!=null) {call.reject("Already listening.");return;}
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {call.reject("On-device speech recognition unavailable.");return;}
        pending=call;
        try {
            recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onError(int error) {
                    String detail;
                    switch(error) {
                        case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
                        case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:
                            detail="Offline language not available. Choose English or install the phone's offline language model.";break;
                        case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: detail="Microphone permission denied.";break;
                        case SpeechRecognizer.ERROR_NO_MATCH:
                        case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: detail="No speech recognized. Try again or type.";break;
                        default: detail="On-device recognition failed (code "+error+"). Try typing or select a supported offline language.";
                    }
                    finishRecognition(null,detail);
                }
                @Override public void onResults(Bundle results) {
                    ArrayList<String> list=results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if(list==null||list.isEmpty())finishRecognition(null,"No speech recognized.");
                    else finishRecognition(list.get(0),null);
                }
                @Override public void onPartialResults(Bundle partialResults) {}
                @Override public void onEvent(int eventType,Bundle params) {}
            });
            Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE,language(call));
            intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,false);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
            handler.postDelayed(deadline,20000);
            recognizer.startListening(intent);
        } catch(Exception error) {finishRecognition(null,"On-device recognizer could not start. Use typed commands.");}
    }
    private void finishRecognition(String text,String error) {
        handler.removeCallbacks(deadline);
        PluginCall call=pending;pending=null;
        SpeechRecognizer old=recognizer;recognizer=null;
        if(old!=null){try{old.cancel();old.destroy();}catch(Exception ignored){}}
        if(call==null)return;
        if(error!=null)call.reject(error);
        else {JSObject value=new JSObject();value.put("text",text);call.resolve(value);}
    }
    @PluginMethod public void speak(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if(!speakerReady || speaker==null) {call.reject("Offline voice engine is not ready.");return;}
            String text=call.getString("text","");
            if(text.trim().isEmpty()||text.length()>800){call.reject("Enter a short reply to speak.");return;}
            Locale wanted=Locale.forLanguageTag(language(call));
            Set<Voice> voices=speaker.getVoices();
            Voice selected=null;
            if(voices!=null)for(Voice voice:voices) {
                if(voice.isNetworkConnectionRequired()||!wanted.getLanguage().equals(voice.getLocale().getLanguage()))continue;
                if(voice.getFeatures()!=null&&voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))continue;
                if(selected==null||voice.getLocale().equals(wanted))selected=voice;
                if(voice.getLocale().equals(wanted))break;
            }
            if(selected==null){call.reject("No installed offline "+("ne".equals(wanted.getLanguage())?"Nepali":"English")+" voice. Use text or choose another language.");return;}
            if(speaker.setVoice(selected)!=TextToSpeech.SUCCESS){call.reject("Unable to select offline voice.");return;}
            if(speaker.speak(text,TextToSpeech.QUEUE_FLUSH,null,"kaanchi-"+System.nanoTime())!=TextToSpeech.SUCCESS){call.reject("Offline voice could not speak.");return;}
            call.resolve();
        });
    }
    @PluginMethod public void stop(PluginCall call) {
        getActivity().runOnUiThread(()->{
            if(pending!=null)finishRecognition(null,"Listening stopped.");
            if(speaker!=null)speaker.stop();
            call.resolve();
        });
    }
    @PluginMethod public void openOffice(PluginCall call) {
        getActivity().runOnUiThread(()->{
            String app=call.getString("app","");
            String[] permitted;
            if("word".equals(app))permitted=new String[]{"com.microsoft.office.word","com.microsoft.office.officehubrow"};
            else if("excel".equals(app))permitted=new String[]{"com.microsoft.office.excel","com.microsoft.office.officehubrow"};
            else {call.reject("Unsupported app.");return;}
            PackageManager pm=getContext().getPackageManager();
            for(String pkg:permitted){
                Intent intent=pm.getLaunchIntentForPackage(pkg);
                if(intent==null)continue;
                try{getActivity().startActivity(intent);call.resolve();return;}catch(ActivityNotFoundException ignored){}
            }
            call.reject("Office app not installed. Create a document and use the share sheet to open it in a compatible app.");
        });
    }
    @Override protected void handleOnPause() {
        super.handleOnPause();
        if(pending!=null)finishRecognition(null,"Listening stopped while app was not active.");
        if(speaker!=null)speaker.stop();
    }
    @Override protected void handleOnDestroy() {
        if(pending!=null)finishRecognition(null,"App closed.");
        if(speaker!=null){speaker.stop();speaker.shutdown();}
        super.handleOnDestroy();
    }
}
