package com.dinkar.kaanchiai.models;

import android.Manifest;
import android.app.AlertDialog;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Spinner;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.text.InputType;
import android.view.ViewGroup;
import org.json.JSONObject;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.k2fsa.sherpa.onnx.FeatureConfig;
import com.k2fsa.sherpa.onnx.OfflineModelConfig;
import com.k2fsa.sherpa.onnx.OfflineRecognizer;
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig;
import com.k2fsa.sherpa.onnx.OfflineStream;
import com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTts;
import com.k2fsa.sherpa.onnx.OfflineTtsConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig;
import com.k2fsa.sherpa.onnx.GeneratedAudio;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.Arrays;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(name="OfflineSpeech",permissions={@Permission(alias="microphone",strings={Manifest.permission.RECORD_AUDIO})})
public class OfflineSpeechPlugin extends Plugin {
    private static final int RATE=16000;
    private static final int MAX_SAMPLES=RATE*10;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Handler main=new Handler(Looper.getMainLooper());
    private final AtomicInteger listenGeneration=new AtomicInteger();
    private final AtomicInteger speakGeneration=new AtomicInteger();
    private final Object playbackLock=new Object();
    private AudioTrack playback;
    private volatile boolean recordingBusy=false;
    private OfflineRecognizer recognizer;
    private String recognizerLanguage="";
    private OfflineTts tts;
    private File modelDir;

    private void copyAsset(String path,File target) throws Exception {
        String[] children=getContext().getAssets().list(path);
        if(children!=null&&children.length>0){
            if(!target.isDirectory()&&!target.mkdirs())throw new IllegalStateException("Cannot create model directory");
            for(String child:children)copyAsset(path+"/"+child,new File(target,child));
            return;
        }
        File parent=target.getParentFile();
        if(parent!=null&&!parent.isDirectory()&&!parent.mkdirs())throw new IllegalStateException("Cannot create model directory");
        try(InputStream in=getContext().getAssets().open(path);FileOutputStream out=new FileOutputStream(target)){
            byte[] data=new byte[65536];int count;while((count=in.read(data))!=-1)out.write(data,0,count);
        }
    }
    private File ensureAssets() throws Exception {
        if(modelDir!=null)return modelDir;
        File dir=new File(getContext().getFilesDir(),"kaanchi-models-v1");
        File done=new File(dir,".complete");
        if(!done.exists()){copyAsset("kaanchi-models",dir);if(!done.createNewFile()&&!done.exists())throw new IllegalStateException("Model setup marker failed");}
        modelDir=dir;return dir;
    }
    private OfflineRecognizer asr(String language) throws Exception {
        if(recognizer!=null&&recognizerLanguage.equals(language))return recognizer;
        if(recognizer!=null){recognizer.release();recognizer=null;recognizerLanguage="";}
        File base=new File(ensureAssets(),"whisper");
        OfflineWhisperModelConfig whisper=new OfflineWhisperModelConfig();
        whisper.setEncoder(new File(base,"tiny-encoder.int8.onnx").getAbsolutePath());
        whisper.setDecoder(new File(base,"tiny-decoder.int8.onnx").getAbsolutePath());
        whisper.setLanguage(language);whisper.setTask("transcribe");
        OfflineModelConfig model=new OfflineModelConfig();
        model.setWhisper(whisper);model.setTokens(new File(base,"tiny-tokens.txt").getAbsolutePath());model.setNumThreads(2);model.setProvider("cpu");
        FeatureConfig features=new FeatureConfig();features.setSampleRate(RATE);features.setFeatureDim(80);
        OfflineRecognizerConfig config=new OfflineRecognizerConfig();config.setFeatConfig(features);config.setModelConfig(model);
        recognizer=new OfflineRecognizer(null,config);recognizerLanguage=language;return recognizer;
    }
    private OfflineTts ttsEngine() throws Exception {
        if(tts!=null)return tts;
        File base=new File(ensureAssets(),"nepali-tts");
        OfflineTtsVitsModelConfig vits=new OfflineTtsVitsModelConfig();
        vits.setModel(new File(base,"ne_NP-google-x_low.onnx").getAbsolutePath());
        vits.setTokens(new File(base,"tokens.txt").getAbsolutePath());
        vits.setDataDir(new File(base,"espeak-ng-data").getAbsolutePath());
        OfflineTtsModelConfig model=new OfflineTtsModelConfig();model.setVits(vits);model.setNumThreads(2);model.setProvider("cpu");
        OfflineTtsConfig config=new OfflineTtsConfig();config.setModel(model);
        tts=new OfflineTts(null,config);return tts;
    }
    interface VoiceResult {
        void status(String message);
        void success(String text);
        void error(String message);
    }
    private String failure(String stage, Throwable error) {
        String detail=error.getMessage();
        return stage+" failed ("+error.getClass().getSimpleName()+")"+(detail==null?"":": "+detail.substring(0,Math.min(200,detail.length())));
    }
    private void report(VoiceResult callback,String message) { main.post(()->callback.status(message)); }
    private void success(VoiceResult callback,String text) { main.post(()->callback.success(text)); }
    private void error(VoiceResult callback,String message) { main.post(()->callback.error(message)); }
    @PluginMethod public void listen(PluginCall call){
        if(getPermissionState("microphone")!=PermissionState.GRANTED){requestPermissionForAlias("microphone",call,"microphonePermissionCallback");return;}
        begin(call);
    }
    @PermissionCallback private void microphonePermissionCallback(PluginCall call){
        if(getPermissionState("microphone")!=PermissionState.GRANTED){call.reject("Microphone permission was denied.");return;}begin(call);
    }
    private void begin(PluginCall call) {
        beginVoice(call.getString("language","ne-NP"),new VoiceResult() {
            public void status(String message){JSObject o=new JSObject();o.put("message",message);notifyListeners("voiceProgress",o);}
            public void success(String text){JSObject out=new JSObject();out.put("text",text);call.resolve(out);}
            public void error(String message){call.reject(message);}
        });
    }
    private synchronized void beginVoice(String locale,VoiceResult callback){
        if(recordingBusy){error(callback,"Already listening or processing. Wait or tap Stop.");return;}
        recordingBusy=true;
        int token=listenGeneration.incrementAndGet();
        speakGeneration.incrementAndGet();stopPlayback();
        String language="en-US".equals(locale)?"en":"ne";
        worker.execute(()->{
            String stage="Opening offline speech model";
            try{
                report(callback,"Loading offline microphone model. First use can take several seconds…");
                OfflineRecognizer local=asr(language);
                if(token!=listenGeneration.get()){error(callback,"Listening cancelled.");return;}
                stage="Microphone capture";
                float[] samples=record(token,callback);
                if(token!=listenGeneration.get()){error(callback,"Listening cancelled.");return;}
                if(samples.length<RATE/3){error(callback,"Microphone captured silence. Check mic access and speak close to the phone.");return;}
                stage="Offline recognition";
                report(callback,"Recognizing your speech locally…");
                OfflineStream stream=local.createStream();
                String result;
                try{stream.acceptWaveform(samples,RATE);local.decode(stream);result=local.getResult(stream).getText();}
                finally{stream.release();}
                if(token!=listenGeneration.get()){error(callback,"Listening cancelled.");return;}
                if(result==null||result.trim().isEmpty()){error(callback,"No speech recognized. Try a short command.");return;}
                success(callback,result.trim());
            }catch(Throwable err){error(callback,failure(stage,err));}
            finally{recordingBusy=false;}
        });
    }
    private float[] record(int token, VoiceResult callback) throws Exception {
        int min=AudioRecord.getMinBufferSize(RATE,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
        if(min<=0)throw new IllegalStateException("Audio recording unsupported");
        AudioRecord mic=new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,RATE,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(min,4096));
        float[] samples=new float[MAX_SAMPLES];short[] tmp=new short[1024];int count=0,quiet=0,voicedChunks=0;
        try{
            if(mic.getState()!=AudioRecord.STATE_INITIALIZED)throw new IllegalStateException("AudioRecord init failed");
            mic.startRecording();if(mic.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IllegalStateException("Mic failed to start");
            report(callback,"Listening now. Speak one short command…");
            long finish=android.os.SystemClock.elapsedRealtime()+12000;
            while(count<samples.length&&token==listenGeneration.get()&&android.os.SystemClock.elapsedRealtime()<finish){
                int n=mic.read(tmp,0,Math.min(tmp.length,samples.length-count));if(n<0)throw new IllegalStateException("Mic read failed");
                if(n==0){Thread.sleep(10);continue;}
                double total=0;for(int i=0;i<n;i++){float x=tmp[i]/32768f;samples[count+i]=x;total+=x*x;}count+=n;
                double rms=Math.sqrt(total/n);
                if(rms>0.008){voicedChunks++;quiet=0;}else if(voicedChunks>=3)quiet+=n;
                if(voicedChunks>=3&&quiet>RATE*0.8&&count>RATE)break;
            }
        }finally{try{mic.stop();}catch(Exception ignored){}mic.release();}
        if(voicedChunks<3)return new float[0];
        return Arrays.copyOf(samples,count);
    }
    @PluginMethod public void speak(PluginCall call){
        speakVoice(call.getString("text",""),call.getInt("speaker",0),new VoiceResult() {
            public void status(String message){JSObject o=new JSObject();o.put("message",message);notifyListeners("voiceProgress",o);}
            public void success(String text){call.resolve();}
            public void error(String message){call.reject(message);}
        });
    }
    private void speakVoice(String input,int selected,VoiceResult callback){
        String text=input.trim();
        if(text.isEmpty()||text.length()>800){error(callback,"Enter a short reply.");return;}
        int speaker=Math.max(0,Math.min(17,selected));
        int token=speakGeneration.incrementAndGet();stopPlayback();
        worker.execute(()->{
            String stage="Local voice model";
            try{
                report(callback,"Preparing offline speaker…");
                OfflineTts local=ttsEngine();
                if(token!=speakGeneration.get()) {error(callback,"Speech cancelled.");return;}
                GeneratedAudio generated=local.generate(text,Math.min(speaker,Math.max(0,local.numSpeakers()-1)),1.0f);
                if(token!=speakGeneration.get()) {error(callback,"Speech cancelled.");return;}
                float[] audio=generated.getSamples();short[] pcm=new short[audio.length];
                float peak=0;
                for(int i=0;i<audio.length;i++){peak=Math.max(peak,Math.abs(audio[i]));pcm[i]=(short)(Math.max(-1f,Math.min(1f,audio[i]))*32767);}
                if(pcm.length==0||peak<0.0001f){error(callback,"Local voice returned no audible audio.");return;}
                stage="Media speaker";
                AudioTrack track=new AudioTrack.Builder().setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(generated.getSampleRate()).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()).setBufferSizeInBytes(pcm.length*2).setTransferMode(AudioTrack.MODE_STATIC).build();
                synchronized(playbackLock){
                    if(token!=speakGeneration.get()){track.release();error(callback,"Speech cancelled.");return;}
                    if(track.getState()!=AudioTrack.STATE_INITIALIZED){track.release();throw new IllegalStateException("AudioTrack unavailable");}
                    int wrote=track.write(pcm,0,pcm.length,AudioTrack.WRITE_BLOCKING);
                    if(wrote!=pcm.length){track.release();throw new IllegalStateException("Playback buffer incomplete");}
                    playback=track;track.play();
                }
                report(callback,"Playing voice through media speaker. Raise media volume if needed.");
                long duration=(long)pcm.length*1000/generated.getSampleRate()+350;
                main.postDelayed(()->{synchronized(playbackLock){if(playback==track)stopPlaybackLocked();}},duration);
                success(callback,"Voice generated and played ("+pcm.length+" samples).");
            }catch(Throwable err){error(callback,failure(stage,err));}
        });
    }

    // Native diagnostic and voice input work even when the WebView JavaScript fails.
    public void showNativePanel(){
        android.app.Activity activity=getActivity();
        LinearLayout box=new LinearLayout(activity);box.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(18*activity.getResources().getDisplayMetrics().density);box.setPadding(pad,pad,pad,pad);
        TextView status=new TextView(activity);status.setText("Ready. Test speaker or tap Listen. No Internet required.");
        Spinner language=new Spinner(activity);
        ArrayAdapter<String> choices=new ArrayAdapter<>(activity,android.R.layout.simple_spinner_dropdown_item,new String[]{"नेपाली","English"});
        language.setAdapter(choices);
        EditText transcript=new EditText(activity);transcript.setHint("Recognized text");transcript.setSingleLine(false);transcript.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        Button listen=new Button(activity);listen.setText("Listen (native)");
        Button test=new Button(activity);test.setText("Test speaker");
        Button use=new Button(activity);use.setText("Use command in app");
        Button stop=new Button(activity);stop.setText("Stop audio");
        box.addView(status);box.addView(language);box.addView(listen);box.addView(test);box.addView(transcript);box.addView(use);box.addView(stop);
        AlertDialog dialog=new AlertDialog.Builder(activity).setTitle("Kaanchi offline voice 2.1.1").setView(box).setNegativeButton("Close",null).create();
        VoiceResult recognition=new VoiceResult(){
            public void status(String message){if(dialog.isShowing())status.setText(message);}
            public void success(String text){if(dialog.isShowing()){transcript.setText(text);status.setText("Heard: "+text+" — review and use command.");listen.setEnabled(true);}}
            public void error(String message){if(dialog.isShowing()){status.setText(message);listen.setEnabled(true);}}
        };
        listen.setOnClickListener(v->{
            if(activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
                status.setText("Allow microphone permission, then tap Listen again.");
                activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},4101);return;
            }
            status.setText("Preparing microphone…");listen.setEnabled(false);
            beginVoice(language.getSelectedItemPosition()==1?"en-US":"ne-NP",recognition);
        });
        test.setOnClickListener(v->{
            status.setText("Preparing voice…");test.setEnabled(false);
            speakVoice("नमस्ते। म कान्छी हुँ। मेरो आवाज सुनिँदै छ?",0,new VoiceResult(){
                public void status(String message){if(dialog.isShowing())status.setText(message);}
                public void success(String text){if(dialog.isShowing()){status.setText(text+" Raise media volume if silent.");test.setEnabled(true);}}
                public void error(String message){if(dialog.isShowing()){status.setText(message);test.setEnabled(true);}}
            });
        });
        stop.setOnClickListener(v->{listenGeneration.incrementAndGet();speakGeneration.incrementAndGet();stopPlayback();status.setText("Stopping. Wait for model to finish…");});
        use.setOnClickListener(v->{
            String text=transcript.getText().toString().trim();
            if(text.isEmpty()){status.setText("Speak or type a command first.");return;}
            // Transfer reviewed text only; never execute without the user's separate Run tap.
            String js="(function(){var e=document.getElementById('command');if(!e)return false;e.value="+JSONObject.quote(text.substring(0,Math.min(550,text.length())))+";e.scrollIntoView();return !!document.documentElement.dataset.kaanchiReady;})()";
            getBridge().getWebView().evaluateJavascript(js,result->{if("true".equals(result))dialog.dismiss();else status.setText("App controls did not load. Voice recognition works; restart the app.");});
        });
        dialog.setOnDismissListener(d->{listenGeneration.incrementAndGet();speakGeneration.incrementAndGet();stopPlayback();});
        dialog.show();
    }
    private void stopPlayback(){synchronized(playbackLock){stopPlaybackLocked();}}
    private void stopPlaybackLocked(){AudioTrack track=playback;playback=null;if(track!=null){try{track.stop();}catch(Exception ignored){}track.release();}}
    @PluginMethod public void stop(PluginCall call){listenGeneration.incrementAndGet();speakGeneration.incrementAndGet();stopPlayback();call.resolve();}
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

    @Override protected void handleOnPause(){super.handleOnPause();listenGeneration.incrementAndGet();speakGeneration.incrementAndGet();stopPlayback();}
    @Override protected void handleOnDestroy(){listenGeneration.incrementAndGet();speakGeneration.incrementAndGet();stopPlayback();worker.execute(()->{if(recognizer!=null)recognizer.release();if(tts!=null)tts.release();});worker.shutdown();super.handleOnDestroy();}
}
