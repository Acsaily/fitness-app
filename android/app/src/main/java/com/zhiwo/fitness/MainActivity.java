package com.zhiwo.fitness;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

public class MainActivity extends Activity {
    private static final String PAGE = "https://workout.invalid/index.html";
    private static final int EXPORT = 11, IMPORT = 12, PAIR = 13;
    private static final int MAX_BYTES = 32 * 1024 * 1024;
    private WebView web;
    private FitnessSync fitnessSync;
    private AtomicFile storage;
    private File pendingExport;
    private String pendingImport;
    private boolean ready;
    private boolean daily;
    private boolean pairing;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        storage = new AtomicFile(new File(getFilesDir(), "training-v1.json"));
        pendingExport = new File(getCacheDir(), "pending-export.json");
        web = new WebView(this);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(244,246,249));
        frame.addView(web);
        frame.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(frame);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR |
                View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsAlert(WebView view,String url,String text,JsResult result){
                new AlertDialog.Builder(MainActivity.this).setTitle("训练工作台").setMessage(text)
                    .setPositiveButton("知道了",(d,w)->result.confirm()).setOnCancelListener(d->result.cancel()).show();
                return true;
            }
            @Override public boolean onJsConfirm(WebView view,String url,String text,JsResult result){
                new AlertDialog.Builder(MainActivity.this).setTitle("训练工作台").setMessage(text)
                    .setPositiveButton("确定",(d,w)->result.confirm()).setNegativeButton("取消",(d,w)->result.cancel())
                    .setOnCancelListener(d->result.cancel()).show();
                return true;
            }
        });
        boolean debug = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        daily = !debug;
        WebView.setWebContentsDebuggingEnabled(debug);
        fitnessSync = FitnessSync.fromConfig(this, web, daily);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                try {
                    if (PAGE.equals(req.getUrl().toString()))
                        return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
                    for (String script : new String[]{"fitness-sync.js", "fitness-catalog.js", "fitness-training.js"}) {
                        if (("https://workout.invalid/" + script).equals(req.getUrl().toString()))
                            return new WebResourceResponse("application/javascript", "UTF-8", getAssets().open(script));
                    }
                } catch(IOException ignored) {}
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri uri=req.getUrl();
                if(PAGE.equals(uri.toString())) return false;
                if(!req.hasGesture() || !req.isForMainFrame()) return true;
                if("workout.invalid".equals(uri.getHost())) {
                    try(InputStream in=getAssets().open("movements.txt")) {
                        new AlertDialog.Builder(MainActivity.this).setTitle("动作与变式").setMessage(readText(in))
                            .setPositiveButton("关闭",null).show();
                    } catch(IOException e) {message("无法打开动作说明");}
                } else if("https".equals(uri.getScheme())) {
                    try {startActivity(new Intent(Intent.ACTION_VIEW,uri));}
                    catch(android.content.ActivityNotFoundException e){message("未找到浏览器");}
                }
                return true;
            }
            @Override public void onPageFinished(WebView view,String url) { ready=PAGE.equals(url); deliverImport(); }
        });
        web.addJavascriptInterface(new DataBridge(),"WorkoutDevice");
        if (fitnessSync != null) web.addJavascriptInterface(fitnessSync, "WorkoutSync");
        web.loadUrl(PAGE);
    }

    private static String readText(InputStream in) throws IOException {
        if(in==null)throw new IOException("missing stream");
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        byte[] buf=new byte[16384];
        int n;
        while((n=in.read(buf))!=-1){
            if(out.size()+n>MAX_BYTES) throw new IOException("file too large");
            out.write(buf,0,n);
        }
        return out.toString("UTF-8");
    }
    private void message(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}

    private void openKnowledge(String kind, String anchor) {
        String asset = "handbook".equals(kind) ? "handbook.html" : "movements".equals(kind) ? "movements.html" : null;
        if (asset == null) return;
        WebView reader = new WebView(this);
        reader.getSettings().setJavaScriptEnabled(true);
        reader.getSettings().setAllowFileAccess(false);
        reader.getSettings().setAllowContentAccess(false);
        if (anchor == null || !(anchor.matches("move-[0-9]{3}") || anchor.matches("power|hypertrophy|endurance|index"))) anchor = "";
        String address = "https://knowledge.invalid/" + asset;
        reader.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                try {
                    if ("knowledge.invalid".equals(req.getUrl().getHost()) && "/fitness-catalog.js".equals(req.getUrl().getPath()))
                        return new WebResourceResponse("text/javascript", "UTF-8", getAssets().open("fitness-catalog.js"));
                    if ("knowledge.invalid".equals(req.getUrl().getHost()) && ("/" + asset).equals(req.getUrl().getPath())) return new WebResourceResponse("text/html", "UTF-8", getAssets().open(asset));
                    if ("knowledge.invalid".equals(req.getUrl().getHost()) && ("/movements.html".equals(req.getUrl().getPath()) || "/视频演示/动作离线手册.html".equals(req.getUrl().getPath())))
                        return new WebResourceResponse("text/html", "UTF-8", getAssets().open("movements.html"));
                } catch (IOException ignored) {}
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !"knowledge.invalid".equals(req.getUrl().getHost());
            }
        });
        AlertDialog dialog = new AlertDialog.Builder(this).setView(reader)
                .setPositiveButton("返回训练", null).create();
        dialog.setOnDismissListener(d -> reader.destroy());
        dialog.show();
        dialog.getWindow().setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT);
        reader.loadUrl(address + (anchor.isEmpty() ? "" : "#" + anchor));
    }

    public final class DataBridge {
        @JavascriptInterface public void openKnowledge(String kind, String anchor) { runOnUiThread(() -> MainActivity.this.openKnowledge(kind, anchor)); }
        @JavascriptInterface public synchronized String load(){
            try(InputStream in=storage.openRead()){return readText(in);}
            catch(FileNotFoundException e){return storage.getBaseFile().exists()?"!unreadable":"";}
            catch(IOException e){return "!unreadable";}
        }
        @JavascriptInterface public synchronized boolean save(String json){
            FileOutputStream stream=null;
            try {
                byte[] bytes=json.getBytes(StandardCharsets.UTF_8);
                if(bytes.length>MAX_BYTES) return false;
                stream=storage.startWrite();stream.write(bytes);storage.finishWrite(stream);return true;
            }catch(IOException e){if(stream!=null)storage.failWrite(stream);return false;}
        }
        @JavascriptInterface public void exportArchive(String contents){
            try(FileOutputStream out=new FileOutputStream(pendingExport)){
                out.write(contents.getBytes(StandardCharsets.UTF_8));
            }catch(IOException e){runOnUiThread(()->message("准备备份失败"));return;}
            runOnUiThread(()->{
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE,"训练存档-"+LocalDate.now()+".json");
                startActivityForResult(i,EXPORT);
            });
        }
        @JavascriptInterface public void importArchive(){
            runOnUiThread(()->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),IMPORT));
        }
        @JavascriptInterface public boolean offersFitnessPairing(){return daily;}
        @JavascriptInterface public void pairFitness(){
            runOnUiThread(()->{
                if (pairing || isFinishing()) return;
                pairing = true;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json"),PAIR);
            });
        }
    }
    @Override public void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==PAIR){
            pairing = false;
            if(result!=RESULT_OK||data==null||data.getData()==null)return;
            try(InputStream in=getContentResolver().openInputStream(data.getData())){
                String json=FitnessSync.read(in,32*1024);
                new AlertDialog.Builder(this).setTitle("连接家里的知我")
                    .setMessage("请确认这个连接文件来自你自己的电脑。以后打开 App 或保存训练时，会自动检查家中的电脑。")
                    .setNegativeButton("取消",null).setPositiveButton("连接",(dialog,which)->{
                        if(pairing)return;
                        pairing=true;
                        FitnessSync.pair(this,web,json,daily,()->{
                            if(!isFinishing()&&!isDestroyed())recreate();
                        },()->{
                            pairing=false;
                            if(!isFinishing()&&!isDestroyed())message("连接失败。请让手机和电脑连在家中网络，并检查连接文件。");
                        });
                    }).show();
            }catch(Exception error){message("无法读取知我连接文件。");}
            return;
        }
        if(result!=RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();
        try{
            if(request==EXPORT){
                try(InputStream in=new java.io.FileInputStream(pendingExport);
                    OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null)throw new IOException("cannot write");
                    byte[] buf=new byte[16384];int n;
                    while((n=in.read(buf))!=-1)out.write(buf,0,n);
                }
                pendingExport.delete();message("存档已备份");
            }else if(request==IMPORT){
                try(InputStream in=getContentResolver().openInputStream(uri)){pendingImport=readText(in);}
                deliverImport();
            }
        }catch(IOException|SecurityException e){message("文件读写失败，请重新选择文件（最大 32 MB）。");}
    }
    private void deliverImport(){
        if(!ready||pendingImport==null)return;
        String json=pendingImport;pendingImport=null;
        web.evaluateJavascript("restoreArchive("+JSONObject.quote(json)+")",null);
    }
    @Override protected void onResume(){
        super.onResume();
        if(ready)web.evaluateJavascript("if(dateKey(new Date())!==day)location.reload();else tick();",null);
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(function(){const ds=document.querySelectorAll('dialog[open]');if(ds.length){ds[ds.length-1].close();return true}if(document.getElementById('gym').hidden){tab('gym');return true}return false})()",r->{if(!"true".equals(r))moveTaskToBack(true);});
    }
    @Override protected void onDestroy(){
        if(fitnessSync!=null){fitnessSync.close();web.removeJavascriptInterface("WorkoutSync");}
        web.removeJavascriptInterface("WorkoutDevice");web.destroy();super.onDestroy();
    }
}
