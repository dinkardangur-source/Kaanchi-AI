package com.dinkar.kaanchiai.models;

import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.graphics.Color;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(OfflineSpeechPlugin.class);
        super.onCreate(savedInstanceState);
        // Native entry point remains tappable even if page scripts fail.
        Button voice = new Button(this);
        voice.setText("VOICE TEST");
        voice.setTextColor(Color.WHITE);
        voice.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(20,91,70)));
        voice.setContentDescription("Native offline voice test");
        int padding=(int)(14*getResources().getDisplayMetrics().density);
        FrameLayout.LayoutParams pos=new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT,FrameLayout.LayoutParams.WRAP_CONTENT,Gravity.END|Gravity.BOTTOM);
        pos.setMargins(padding,padding,padding,padding*3);
        addContentView(voice,pos);
        voice.setOnClickListener(v->{
            try {
                PluginHandle handle=getBridge().getPlugin("OfflineSpeech");
                if(handle==null||!(handle.getInstance() instanceof OfflineSpeechPlugin))throw new IllegalStateException("Native voice plugin unavailable");
                ((OfflineSpeechPlugin)handle.getInstance()).showNativePanel();
            }catch(Throwable error){new android.app.AlertDialog.Builder(this).setTitle("Voice startup failed").setMessage(error.toString()).setPositiveButton("OK",null).show();}
        });
    }
}
