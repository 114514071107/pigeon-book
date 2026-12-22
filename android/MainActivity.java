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
            boolean json = java.util.Arrays.asList(params.getAcceptTypes()).contains("application/json");
            i.setType(json ? "*/*" : "image/*");
            i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
            try {
              startActivityForResult(i, 41);
            } catch (Exception ex) {
              pick.onReceiveValue(null);
              pick = null;
              toast("无法打开文件选择器");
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
    if (code == 43 && result == RESULT_OK && data != null && data.getData() != null) {
      android.net.Uri uri = data.getData();
      toast("正在导出全部档案和照片");
      new Thread(() -> {
        try {
          writeArchive(uri);
          runOnUiThread(() -> toast("JSON 文件已保存"));
        } catch (Exception e) {
          runOnUiThread(() -> toast("导出失败，请检查剩余空间并重新保存"));
        }
      }, "archive-export").start();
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

  // Use a separate connection so closing the activity cannot close the export cursor.
  void writeArchive(android.net.Uri uri) throws Exception {
    try (SQLiteDatabase source = SQLiteDatabase.openDatabase(
            getDatabasePath("pigeons.db").getPath(), null, SQLiteDatabase.OPEN_READWRITE);
        java.io.OutputStream stream = getContentResolver().openOutputStream(uri, "wt");
        java.io.BufferedWriter out = new java.io.BufferedWriter(
            new java.io.OutputStreamWriter(stream, "UTF-8"))) {
      source.beginTransactionNonExclusive();
      try {
        out.write("{\"formatVersion\":1,\"rev\":" + source.getVersion() + ",\"rows\":[");
        try (Cursor rows = source.rawQuery("SELECT doc FROM archive ORDER BY id", null)) {
          while (rows.moveToNext()) {
            if (!rows.isFirst()) out.write(',');
            out.write(rows.getString(0));
          }
        }
        out.write("],\"images\":{");
        try (Cursor images = source.rawQuery(
            "SELECT keyname,image FROM photos WHERE image <> ''", null)) {
          while (images.moveToNext()) {
            if (!images.isFirst()) out.write(',');
            out.write(JSONObject.quote(images.getString(0)));
            out.write(':');
            out.write(JSONObject.quote(images.getString(1)));
          }
        }
        out.write("}}");
      } finally {
        source.endTransaction();
      }
    }
  }

  final Restore.Sql sql = new Restore.Sql() {
    public void run(String query) { db.execSQL(query); }
    public long number(String query) {
      return android.database.DatabaseUtils.longForQuery(db, query, null);
    }
  };

  public class Store {
    @JavascriptInterface
    public void exportJson() {
      runOnUiThread(() -> {
        android.content.Intent i =
            new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
        i.setType("application/json");
        i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
        i.putExtra(android.content.Intent.EXTRA_TITLE, "Guiyu-" + java.time.LocalDate.now() + ".json");
        try {
          startActivityForResult(i, 43);
        } catch (Exception e) {
          toast("无法打开保存位置");
        }
      });
    }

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
                .put("data", new JSONObject().put("rev", rev).put("rows", rows).put("undo", Restore.available(sql)))
                .toString();
          }
          JSONObject change = new JSONObject(body);
          if (change.getInt("rev") != rev) return error("资料已更新，请重启后重试");
          String action = change.optString("restore");
          if (!action.isEmpty()) {
            boolean changed = Restore.prepare(sql, action, change.optLong("token"),
                change.optInt("count"), change.optInt("photos"));
            if ("append".equals(action)) {
              JSONArray list = change.getJSONArray("rows");
              for (int i = 0; i < list.length(); i++) {
                JSONObject row = list.getJSONObject(i);
                String doc = row.toString();
                if (doc.getBytes("UTF-8").length > 1500000) return error("单鸽记录过多");
                db.execSQL("INSERT INTO incoming_archive VALUES(?,?)",
                    new Object[] {row.getLong("id"), doc});
              }
              JSONObject images = change.getJSONObject("images");
              java.util.Iterator<String> keys = images.keys();
              while (keys.hasNext()) {
                String key = keys.next();
                db.execSQL("INSERT INTO incoming_photos VALUES(?,?)",
                    new Object[] {key, images.getString(key)});
              }
            }
            if (!changed) {
              db.setTransactionSuccessful();
              return new JSONObject().put("data", rev).toString();
            }
          } else {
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
