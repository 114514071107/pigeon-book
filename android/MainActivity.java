package cn.guiyu.pigeonbook;

import android.app.Activity;
import android.database.Cursor;
import android.database.sqlite.*;
import android.os.Bundle;
import android.webkit.*;
import org.json.*;

public class MainActivity extends Activity {
  WebView view;
  SQLiteDatabase db;

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    db = openOrCreateDatabase("pigeons.db", MODE_PRIVATE, null);
    db.execSQL(
        "CREATE TABLE IF NOT EXISTS birds(id INTEGER PRIMARY KEY AUTOINCREMENT,ring TEXT UNIQUE NOT"
            + " NULL,name TEXT,sex TEXT,color TEXT,eye TEXT,born TEXT,father TEXT,mother TEXT,notes"
            + " TEXT)");
    db.execSQL("CREATE TABLE IF NOT EXISTS archive(id INTEGER PRIMARY KEY,doc TEXT NOT NULL)");
    db.execSQL("CREATE TABLE IF NOT EXISTS photos(keyname TEXT PRIMARY KEY,image TEXT NOT NULL)");
    view = new WebView(this);
    view.getSettings().setJavaScriptEnabled(true);
    view.getSettings().setAllowFileAccess(false);
    view.getSettings().setAllowContentAccess(false);
    view.getSettings().setBlockNetworkLoads(true);
    view.setWebChromeClient(
        new WebChromeClient() {
          @Override
          public boolean onShowFileChooser(
              WebView v, ValueCallback<android.net.Uri[]> cb, FileChooserParams params) {
            if (pick != null) pick.onReceiveValue(null);
            pick = cb;
            android.content.Intent i =
                new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);
            i.setType("image/*");
            i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
            try {
              startActivityForResult(i, 41);
            } catch (Exception ex) {
              pick.onReceiveValue(null);
              pick = null;
              toast("无法打开相册");
            }
            return true;
          }
        });
    view.setWebViewClient(
        new WebViewClient() {
          @Override
          public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return true;
          }

          @Override
          public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
            String path = req.getUrl().getPath();
            if ("app.local".equals(req.getUrl().getHost())
                && ("/index.html".equals(path)
                    || "/app.js".equals(path)
                    || "/app.css".equals(path))) {
              try {
                return new WebResourceResponse(
                    path.endsWith("html")
                        ? "text/html"
                        : path.endsWith("js") ? "application/javascript" : "text/css",
                    "utf-8",
                    getAssets().open(path.substring(1)));
              } catch (Exception ignored) {
              }
            }
            return new WebResourceResponse("text/plain", "utf-8", null);
          }
        });
    view.addJavascriptInterface(new Store(), "PigeonStore");
    if (android.os.Build.VERSION.SDK_INT >= 35)
      view.setOnApplyWindowInsetsListener(
          (v, w) -> {
            android.graphics.Insets i =
                w.getInsets(
                    android.view.WindowInsets.Type.systemBars()
                        | android.view.WindowInsets.Type.displayCutout()
                        | android.view.WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return w;
          });
    setContentView(view);
    view.loadUrl("https://app.local/index.html");
  }

  @Override
  public void onBackPressed() {
    view.evaluateJavascript(
        "window.goBack && window.goBack()",
        s -> {
          if (!"true".equals(s)) moveTaskToBack(true);
        });
  }

  ValueCallback<android.net.Uri[]> pick;
  volatile byte[] pending;

  void toast(String text) {
    android.widget.Toast.makeText(this, text, android.widget.Toast.LENGTH_SHORT).show();
  }

  @Override
  protected void onActivityResult(int code, int result, android.content.Intent data) {
    super.onActivityResult(code, result, data);
    if (code == 41 && pick != null) {
      pick.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
      pick = null;
    }
    if (code == 42) {
      byte[] bytes = pending;
      pending = null;
      if (result == RESULT_OK && data != null && bytes != null) {
        try (java.io.OutputStream out =
            getContentResolver().openOutputStream(data.getData(), "wt")) {
          out.write(bytes);
          toast("血统书已保存");
        } catch (Exception e) {
          toast("保存失败，请重新选择位置");
        }
      }
    }
  }

  @Override
  protected void onDestroy() {
    view.destroy();
    db.close();
    super.onDestroy();
  }

  public class Store {
    @JavascriptInterface
    public void pdf(String content) {
      pending = android.util.Base64.decode(content, android.util.Base64.DEFAULT);
      runOnUiThread(
          () -> {
            android.content.Intent i =
                new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
            i.setType("application/pdf");
            i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
            i.putExtra(android.content.Intent.EXTRA_TITLE, "归羽血统书.pdf");
            try {
              startActivityForResult(i, 42);
            } catch (Exception e) {
              pending = null;
              toast("无法打开保存位置");
            }
          });
    }

    @JavascriptInterface
    public synchronized String request(String path, String body) {
      try {
        if (path.startsWith("photo/")) {
          try (Cursor c =
              db.rawQuery(
                  "SELECT image FROM photos WHERE keyname=?", new String[] {path.substring(6)})) {
            return new JSONObject().put("data", c.moveToFirst() ? c.getString(0) : "").toString();
          }
        }
        db.beginTransaction();
        try {
          int rev = db.getVersion();
          if (path.equals("load")) {
            JSONArray rows = new JSONArray();
            try (Cursor c =
                db.rawQuery(
                    rev == 0 ? "SELECT * FROM birds" : "SELECT doc FROM archive ORDER BY id",
                    null)) {
              while (c.moveToNext()) {
                if (rev != 0) {
                  rows.put(new JSONObject(c.getString(0)));
                  continue;
                }
                JSONObject b = new JSONObject();
                b.put("id", c.getLong(0));
                for (int j = 1; j < c.getColumnCount(); j++)
                  b.put(c.getColumnName(j), c.getString(j));
                rows.put(b);
              }
            }
            return new JSONObject()
                .put("data", new JSONObject().put("rev", rev).put("rows", rows))
                .toString();
          }
          JSONObject change = new JSONObject(body);
          if (change.getInt("rev") != rev) return error("资料已更新，请重启后重试");
          JSONArray rows = change.getJSONArray("rows");
          for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.getJSONObject(i);
            String doc = row.toString();
            if (doc.getBytes("UTF-8").length > 1500000) return error("单鸽记录过多");
            db.execSQL(
                "INSERT OR REPLACE INTO archive(id,doc) VALUES(?,?)",
                new Object[] {row.getLong("id"), doc});
          }
          JSONObject images = change.getJSONObject("images");
          java.util.Iterator<String> keys = images.keys();
          while (keys.hasNext()) {
            String key = keys.next();
            db.execSQL(
                "INSERT OR REPLACE INTO photos(keyname,image) VALUES(?,?)",
                new Object[] {key, images.getString(key)});
          }
          JSONArray deleted = change.getJSONArray("deleted");
          for (int i = 0; i < deleted.length(); i++) {
            String id = deleted.getString(i);
            db.delete("archive", "id=?", new String[] {id});
            db.delete("photos", "keyname LIKE ?", new String[] {id + "/%"});
          }
          ArchiveRules rules = new ArchiveRules();
          try (Cursor cursor = db.rawQuery("SELECT id,doc FROM archive ORDER BY id", null)) {
            while (cursor.moveToNext()) {
              JSONObject row = new JSONObject(cursor.getString(1));
              rules.add(
                  cursor.getLong(0),
                  row.optString("country"),
                  row.optString("ring"),
                  row.optString("category"),
                  row.optBoolean("legacy"),
                  row.optBoolean("stub"),
                  row.optBoolean("unringed"),
                  row.optLong("f"),
                  row.optLong("m"),
                  row.optString("born"));
            }
            rules.verify();
          } catch (IllegalArgumentException bad) {
            return error(bad.getMessage());
          }
          db.setVersion(rev + 1);
          db.setTransactionSuccessful();
          return new JSONObject().put("data", rev + 1).toString();
        } finally {
          db.endTransaction();
        }
      } catch (Exception e) {
        return error("存储失败，请检查剩余空间");
      }
    }

    String error(String msg) {
      return "{\"error\":" + JSONObject.quote(msg) + "}";
    }
  }
}
