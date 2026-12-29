package cn.guiyu.pigeonbook;

import android.app.Activity;
import android.database.Cursor;
import android.database.sqlite.*;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.webkit.*;
import java.io.*;
import java.nio.file.*;
import org.json.*;

public class MainActivity extends Activity {
  WebView view;
  private boolean keyboardVisible;
  SQLiteDatabase db;
  Protection backups;
  String selectedBackup;

  String folder() {
    return getPreferences(0).getString("folder", "");
  }

  boolean mirror(Path file) throws Exception {
    if (folder().isEmpty()) return false;
    Uri tree = Uri.parse(folder());
    Uri parent =
        DocumentsContract.buildDocumentUriUsingTree(
            tree, DocumentsContract.getTreeDocumentId(tree));
    Uri dest =
        DocumentsContract.createDocument(
            getContentResolver(), parent, "application/json", file.getFileName().toString());
    try (OutputStream out = getContentResolver().openOutputStream(dest, "wt")) {
      Files.copy(file, out);
    }
    if (!java.util.Arrays.equals(
        Protection.verify(Files.newInputStream(file)),
        Protection.verify(getContentResolver().openInputStream(dest)))) throw new IOException();
    return true;
  }

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    db = openOrCreateDatabase("pigeons.db", MODE_PRIVATE, null);
    db.execSQL(
        "CREATE TABLE IF NOT EXISTS birds(id INTEGER PRIMARY KEY AUTOINCREMENT,ring TEXT UNIQUE NOT"
            + " NULL,name TEXT,sex TEXT,color TEXT,eye TEXT,born TEXT,father TEXT,mother TEXT,notes"
            + " TEXT)");
    db.execSQL("CREATE TABLE IF NOT EXISTS archive(id INTEGER PRIMARY KEY,doc TEXT NOT NULL)");
    db.execSQL("CREATE TABLE IF NOT EXISTS photos(keyname TEXT PRIMARY KEY,image BLOB NOT NULL)");
    try {
      db.beginTransaction();
      try {
        Protection.init(sql);
        Photos.migrate(
            sql,
            table -> {
              long key = 0;
              while (true) {
                byte[] bytes;
                try (Cursor row = db.rawQuery(Photos.next(table, key), null)) {
                  if (!row.moveToFirst()) break;
                  key = row.getLong(0);
                  bytes = Photos.decode(row.getString(1));
                }
                db.execSQL(
                    "UPDATE " + table + " SET image=? WHERE rowid=?", new Object[] {bytes, key});
              }
            });
        db.setTransactionSuccessful();
      } finally {
        db.endTransaction();
      }
    } catch (Exception bad) {
      throw new IllegalStateException(bad);
    }
    backups =
        new Protection(
            getFilesDir().toPath().resolve("Backups"),
            out -> writeArchive(out, true),
            this::mirror);
    if (android.database.DatabaseUtils.queryNumEntries(db, "archive") > 0)
      backups.changed(db.getVersion(), true);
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
            boolean image = java.util.Arrays.asList(params.getAcceptTypes()).contains("image/*");
            i.setType(image ? "image/*" : "*/*");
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
    // Keep Chromium’s layout viewport inside the system bars and IME.
    android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
    frame.addView(view);
    if (android.os.Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      frame.setBackgroundColor(0xff103e40);
      frame.setOnApplyWindowInsetsListener(
          (v, w) -> {
            android.graphics.Insets i =
                w.getInsets(
                    android.view.WindowInsets.Type.systemBars()
                        | android.view.WindowInsets.Type.displayCutout()
                        | android.view.WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            boolean visible = w.isVisible(android.view.WindowInsets.Type.ime());
            if (visible != keyboardVisible) {
              keyboardVisible = visible;
              view.evaluateJavascript(
                  "document.documentElement.classList.toggle('ime-visible'," + visible + ")", null);
            }
            return android.view.WindowInsets.CONSUMED;
          });
    }
    setContentView(frame);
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
  volatile byte[] pending, csvBytes;

  void toast(String text) {
    view.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('guiyu-notice',{detail:{text:"
            + JSONObject.quote(text)
            + ",error:" + (text.contains("失败") || text.startsWith("无法"))
            + ",pending:" + text.startsWith("正在") + "}}))", null);
  }

  @Override
  protected void onActivityResult(int code, int result, android.content.Intent data) {
    super.onActivityResult(code, result, data);
    if (code == 41 && pick != null) {
      pick.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
      pick = null;
    }
    if (code == 44 && result == RESULT_OK && data != null) {
      try {
        Uri uri = data.getData();
        getContentResolver().takePersistableUriPermission(uri, 3);
        getPreferences(0).edit().putString("folder", uri.toString()).apply();
        view.evaluateJavascript("window.dispatchEvent(new Event('backup-folder'))", null);
      } catch (Exception e) {
        toast("无法使用该目录，请重新选择");
      }
    }
    if (code == 45 && result == RESULT_OK && data != null && selectedBackup != null) {
      String name = selectedBackup;
      new Thread(
              () -> {
                try (OutputStream out =
                    getContentResolver().openOutputStream(data.getData(), "wt")) {
                  Files.copy(backups.file(name), out);
                  runOnUiThread(() -> toast("已另存备份"));
                } catch (Exception e) {
                  runOnUiThread(() -> toast("复制失败，请检查空间和权限"));
                }
              })
          .start();
    }
    if (code == 43 && result == RESULT_OK && data != null && data.getData() != null) {
      android.net.Uri uri = data.getData();
      toast("正在导出全部档案和照片");
      new Thread(
              () -> {
                try {
                  writeArchive(getContentResolver().openOutputStream(uri, "wt"), false);
                  runOnUiThread(() -> toast("JSON 文件已保存"));
                } catch (Exception e) {
                  runOnUiThread(() -> toast("导出失败，请检查剩余空间并重新保存"));
                }
              },
              "archive-export")
          .start();
    }
    if (code == 46) {
      byte[] csv = csvBytes;
      csvBytes = null;
      if (result == RESULT_OK && data != null && csv != null) {
        new Thread(
                () -> {
                  try {
                    try (OutputStream out =
                        getContentResolver().openOutputStream(data.getData(), "wt")) {
                      out.write(csv);
                    }
                    runOnUiThread(() -> toast("CSV 文件已保存"));
                  } catch (Exception e) {
                    runOnUiThread(() -> toast("保存失败，请重新选择位置"));
                  }
                },
                "csv-export")
            .start();
      }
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
    backups.close();
    view.destroy();
    db.close();
    super.onDestroy();
  }

  // Use a separate connection so closing the activity cannot close the export cursor.
  int writeArchive(OutputStream stream, boolean auto) throws Exception {
    try (SQLiteDatabase source =
            SQLiteDatabase.openDatabase(
                getDatabasePath("pigeons.db").getPath(), null, SQLiteDatabase.OPEN_READWRITE);
        java.io.BufferedWriter out =
            new java.io.BufferedWriter(new java.io.OutputStreamWriter(stream, "UTF-8"))) {
      source.beginTransactionNonExclusive();
      try {
        out.write("{\"formatVersion\":1,\"rev\":" + source.getVersion() + ",\"rows\":[");
        try (Cursor rows = source.rawQuery("SELECT doc FROM archive ORDER BY id", null)) {
          if (auto && rows.getCount() == 0) throw new EOFException();
          while (rows.moveToNext()) {
            if (!rows.isFirst()) out.write(',');
            out.write(rows.getString(0));
          }
        }
        out.write("],\"images\":{");
        try (Cursor images =
            source.rawQuery("SELECT keyname,image FROM photos WHERE length(image)>0", null)) {
          while (images.moveToNext()) {
            if (!images.isFirst()) out.write(',');
            out.write(JSONObject.quote(images.getString(0)));
            out.write(':');
            out.write(JSONObject.quote(Photos.url(images.getBlob(1))));
          }
        }
        out.write("}}");
        return source.getVersion();
      } finally {
        source.endTransaction();
      }
    }
  }

  final Restore.Sql sql =
      new Restore.Sql() {
        public void run(String query) {
          db.execSQL(query);
        }

        public long number(String query) {
          return android.database.DatabaseUtils.longForQuery(db, query, null);
        }
      };

  public class Store {
    @JavascriptInterface
    public void backupPicker(String name) {
      runOnUiThread(
          () -> {
            try {
              if (name.isEmpty()) {
                startActivityForResult(
                    new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT_TREE),
                    44);
              } else {
                selectedBackup = name;
                android.content.Intent i =
                    new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
                i.setType("application/json");
                i.putExtra(android.content.Intent.EXTRA_TITLE, name);
                startActivityForResult(i, 45);
              }
            } catch (Exception e) {
              toast("无法打开保存位置");
            }
          });
    }

    @JavascriptInterface
    public void exportJson() {
      runOnUiThread(
          () -> {
            android.content.Intent i =
                new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
            i.setType("application/json");
            i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
            i.putExtra(
                android.content.Intent.EXTRA_TITLE, "Guiyu-" + java.time.LocalDate.now() + ".json");
            try {
              startActivityForResult(i, 43);
            } catch (Exception e) {
              toast("无法打开保存位置");
            }
          });
    }

    @JavascriptInterface
    public void csv(String content) {
      csvBytes = content.getBytes(java.nio.charset.StandardCharsets.UTF_8);
      runOnUiThread(
          () -> {
            android.content.Intent intent =
                new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
            intent.setType("text/csv");
            intent.addCategory(android.content.Intent.CATEGORY_OPENABLE);
            intent.putExtra(
                android.content.Intent.EXTRA_TITLE, "Guiyu-" + java.time.LocalDate.now() + ".csv");
            try {
              startActivityForResult(intent, 46);
            } catch (Exception e) {
              csvBytes = null;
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
        if (path.startsWith("protection?")) {
          String op = path.substring(11);
          if (op.equals("before")) backups.beforeImport();
          if (op.equals("backup")) backups.schedule(true);
          if (op.equals("reset")) getPreferences(0).edit().remove("folder").apply();
          JSONObject info =
              new JSONObject()
                  .put("pending", backups.pending())
                  .put("mirrored", backups.mirrored())
                  .put("files", new JSONArray(backups.files()))
                  .put("running", backups.running)
                  .put("error", Photos.warning.isEmpty() ? backups.error : Photos.warning)
                  .put("local", "应用私有目录，卸载时会删除")
                  .put("external", Uri.decode(folder()));
          if (op.equals("details")) {
            Protection.purge(sql);
            JSONArray bin = new JSONArray();
            try (Cursor cursor = db.rawQuery(Protection.BIN, null)) {
              while (cursor.moveToNext()) {
                JSONObject row = new JSONObject(cursor.getString(2));
                if (!row.optBoolean("stub"))
                  bin.put(
                      new JSONObject()
                          .put("row", row)
                          .put("batch", cursor.getLong(0))
                          .put("stamp", cursor.getLong(1)));
              }
            }
            info.put("bin", bin)
                .put("size", sql.number(Protection.SIZE))
                .put("free", getFilesDir().getUsableSpace());
          }
          if (op.equals("audit")) info.put("audit", backups.audit());
          if (op.equals("check")) info.put("ok", db.isDatabaseIntegrityOk());
          return new JSONObject().put("data", info).toString();
        }
        if (path.startsWith("photo/") || path.startsWith("thumb/")) {
          try (Cursor c =
              db.rawQuery(
                  "SELECT image FROM "
                      + (path.startsWith("thumb/") ? "thumbnails" : "photos")
                      + " WHERE keyname=?",
                  new String[] {path.substring(6)})) {
            return new JSONObject()
                .put("data", c.moveToFirst() ? Photos.url(c.getBlob(0)) : "")
                .toString();
          }
        }
        db.beginTransaction();
        try {
          int rev = db.getVersion();
          if (path.equals("load") || path.startsWith("load?")) {
            JSONArray rows = new JSONArray();
            try (Cursor c =
                db.rawQuery(
                    rev == 0
                        ? "SELECT * FROM birds"
                        : Photos.page(path.equals("load") ? null : path.substring(5)),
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
                .put(
                    "data",
                    new JSONObject()
                        .put("rev", rev)
                        .put("rows", rows)
                        .put("undo", Restore.available(sql)))
                .toString();
          }
          JSONObject change = new JSONObject(body);
          if (change.getInt("rev") != rev) return error("资料已更新，请重启后重试");
          if (change.has("thumbnail")) {
            db.execSQL(
                "INSERT OR REPLACE INTO thumbnails VALUES(?,?)",
                new Object[] {
                  change.getString("thumbnail"), Photos.decode(change.getString("value"))
                });
            db.setTransactionSuccessful();
            return new JSONObject().put("data", rev).toString();
          }
          String action = change.optString("restore");
          if (change.has("recover")) {
            Protection.recover(sql, change.getLong("recover"));
          } else if (!action.isEmpty()) {
            boolean changed =
                Restore.prepare(
                    sql,
                    action,
                    change.optLong("token"),
                    change.optInt("count"),
                    change.optInt("photos"));
            if ("append".equals(action)) {
              JSONArray list = change.getJSONArray("rows");
              for (int i = 0; i < list.length(); i++) {
                JSONObject row = list.getJSONObject(i);
                String doc = row.toString();
                if (doc.getBytes("UTF-8").length > 1500000) return error("单鸽记录过多");
                db.execSQL(
                    "INSERT INTO incoming_archive VALUES(?,?)",
                    new Object[] {row.getLong("id"), doc});
              }
              JSONObject images = change.getJSONObject("images");
              java.util.Iterator<String> keys = images.keys();
              while (keys.hasNext()) {
                String key = keys.next();
                db.execSQL(
                    "INSERT INTO incoming_photos VALUES(?,?)",
                    new Object[] {key, Photos.decode(images.getString(key))});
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
              db.delete("thumbnails", "keyname=?", new String[] {key});
              db.execSQL(
                  "INSERT OR REPLACE INTO photos(keyname,image) VALUES(?,?)",
                  new Object[] {key, Photos.decode(images.getString(key))});
            }
            JSONArray deleted = change.getJSONArray("deleted");
            for (int i = 0; i < deleted.length(); i++) {
              String id = deleted.getString(i);
              if (change.has("trash")) Protection.keep(sql, rev, Long.parseLong(id));
              db.delete("archive", "id=?", new String[] {id});
              db.delete("thumbnails", "keyname LIKE ?", new String[] {id + "/%"});
              db.delete("photos", "keyname LIKE ?", new String[] {id + "/%"});
            }
          }
          ArchiveRules rules = new ArchiveRules();
          try (Cursor cursor = db.rawQuery("SELECT id,doc FROM archive ORDER BY id", null)) {
            while (cursor.moveToNext()) {
              JSONObject row = new JSONObject(cursor.getString(1));
              JSONArray events = row.optJSONArray("作育");
              if (events != null)
                for (int i = 0; i < events.length(); i++)
                  rules.mate(cursor.getLong(0), events.getJSONObject(i).optString("mateId"));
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
          boolean backup = sql.number("SELECT count(*) FROM archive") > 0;
          db.setVersion(rev + 1);
          db.setTransactionSuccessful();
          if (backup) view.post(() -> backups.changed(rev + 1, false));
          return new JSONObject().put("data", rev + 1).toString();
        } finally {
          db.endTransaction();
        }
      } catch (SQLiteConstraintException conflict) {
        return error("档案编号或足环已存在，未覆盖原资料");
      } catch (Exception e) {
        return error("存储失败，请检查剩余空间");
      }
    }

    String error(String msg) {
      return "{\"error\":" + JSONObject.quote(msg) + "}";
    }
  }
}
