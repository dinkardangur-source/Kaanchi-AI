package com.dinkar.kaanchiai.models;

import android.Manifest;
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
    @PluginMethod public void listen(PluginCall call){
        if(getPermissionState("microphone")!=PermissionState.GRANTED){requestPermissionForAlias("microphone",call,"microphonePermissionCallback");return;}
        begin(call);
    }
    @PermissionCallback private void microphonePermissionCallback(PluginCall call){
        if(getPermissionState("microphone")!=PermissionState.GRANTED){call.reject("Microphone permission was denied.");return;}begin(call);
    }
    private synchronized void begin(PluginCall call){
        if(recordingBusy){call.reject("Already listening or processing.");return;}
        recordingBusy=true;
        int token=listenGeneration.incrementAndGet();
        speakGeneration.incrementAndGet();stopPlayback();
        String language="en-US".equals(call.getString("language","ne-NP"))?"en":"ne";
        worker.execute(()->{
            try{
                // Load local models before recording; never upload or persist captured speech.
                OfflineRecognizer local=asr(language);
                if(token!=listenGeneration.get()){call.reject("Listening cancelled.");return;}
                notifyListeners("recordingStarted",new JSObject());
                float[] samples=record(token);
                if(token!=listenGeneration.get()){call.reject("Listening cancelled.");return;}
                if(samples.length<RATE/3){call.reject("No speech captured. Try again.");return;}
                OfflineStream stream=local.createStream();
                String result;
                try{stream.acceptWaveform(samples,RATE);local.decode(stream);result=local.getResult(stream).getText();}
                finally{stream.release();}
                if(token!=listenGeneration.get()){call.reject("Listening cancelled.");return;}
                if(result==null||result.trim().isEmpty()){call.reject("No speech recognized. Try a short command.");return;}
                JSObject out=new JSObject();out.put("text",result.trim());call.resolve(out);
            }catch(Throwable error){call.reject("Local speech model failed ("+error.getClass().getSimpleName()+"). Type a command or send this error.");}
            finally{recordingBusy=false;}
        });
    }
    private float[] record(int token) throws Exception {
        int min=AudioRecord.getMinBufferSize(RATE,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
        if(min<=0)throw new IllegalStateException("Audio recording unsupported");
        AudioRecord mic=new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,RATE,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(min,4096));
        float[] samples=new float[MAX_SAMPLES];short[] tmp=new short[1024];int count=0,quiet=0,voicedChunks=0;
        try{
            if(mic.getState()!=AudioRecord.STATE_INITIALIZED)throw new IllegalStateException("AudioRecord init failed");
            mic.startRecording();if(mic.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IllegalStateException("Mic failed to start");
            while(count<samples.length&&token==listenGeneration.get()){
                int n=mic.read(tmp,0,Math.min(tmp.length,samples.length-count));if(n<0)throw new IllegalStateException("Mic read failed");
                if(n==0)continue;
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
        String text=call.getString("text","").trim();
        if(text.isEmpty()||text.length()>800){call.reject("Enter a short reply.");return;}
        int speaker=Math.max(0,Math.min(17,call.getInt("speaker",0)));
        int token=speakGeneration.incrementAndGet();stopPlayback();
        worker.execute(()->{
            try{
                OfflineTts local=ttsEngine();
                if(token!=speakGeneration.get()) {call.reject("Speech cancelled.");return;}
                GeneratedAudio generated=local.generate(text,Math.min(speaker,Math.max(0,local.numSpeakers()-1)),1.0f);
                if(token!=speakGeneration.get()) {call.reject("Speech cancelled.");return;}
                float[] audio=generated.getSamples();short[] pcm=new short[audio.length];
                for(int i=0;i<audio.length;i++)pcm[i]=(short)(Math.max(-1f,Math.min(1f,audio[i]))*32767);
                if(pcm.length==0){call.reject("Local voice returned no audio.");return;}
                AudioTrack track=new AudioTrack.Builder().setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(generated.getSampleRate()).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()).setBufferSizeInBytes(pcm.length*2).setTransferMode(AudioTrack.MODE_STATIC).build();
                synchronized(playbackLock){
                    if(token!=speakGeneration.get()){track.release();call.reject("Speech cancelled.");return;}
                    if(track.getState()!=AudioTrack.STATE_INITIALIZED){track.release();throw new IllegalStateException("AudioTrack unavailable");}
                    int wrote=track.write(pcm,0,pcm.length,AudioTrack.WRITE_BLOCKING);
                    if(wrote<=0){track.release();throw new IllegalStateException("Playback buffer unavailable");}
                    playback=track;track.play();
                }
                long duration=(long)pcm.length*1000/generated.getSampleRate()+350;
                main.postDelayed(()->{synchronized(playbackLock){if(playback==track)stopPlaybackLocked();}},duration);
                call.resolve();
            }catch(Throwable error){call.reject("Local Nepali voice failed ("+error.getClass().getSimpleName()+").");}
        });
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
