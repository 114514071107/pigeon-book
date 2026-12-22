package cn.guiyu.pigeonbook;

import android.app.Activity;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.*;
import android.os.Bundle;
import android.webkit.*;
import java.time.LocalDate;
import java.util.Locale;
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
    view = new WebView(this);
    view.getSettings().setJavaScriptEnabled(true);
    view.getSettings().setAllowFileAccess(false);
    view.getSettings().setAllowContentAccess(false);
    view.getSettings().setBlockNetworkLoads(true);
    view.setWebChromeClient(new WebChromeClient());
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
        "(function(){var d=document.querySelector('dialog"
            + " button[aria-label]');if(d){d.click();return true}return false})()",
        s -> {
          if (!"true".equals(s)) moveTaskToBack(true);
        });
  }

  @Override
  protected void onDestroy() {
    view.destroy();
    db.close();
    super.onDestroy();
  }

  public class Store {
    @JavascriptInterface
    public synchronized String request(String method, String path, String body) {
      try {
        if ("GET".equals(method)) {
          JSONArray data = new JSONArray();
          try (Cursor c = db.rawQuery("SELECT * FROM birds ORDER BY id DESC", null)) {
            while (c.moveToNext()) {
              JSONObject row = new JSONObject();
              row.put("id", c.getLong(0));
              for (int j = 1; j < c.getColumnCount(); j++)
                row.put(c.getColumnName(j), c.getString(j));
              data.put(row);
            }
          }
          return new JSONObject().put("data", data).toString();
        }
        boolean insert = "POST".equals(method);
        if (!insert && !path.matches("/[1-9][0-9]*")) return error("档案编号无效");
        String[] args = {insert ? "" : path.substring(1)};
        if ("DELETE".equals(method)) {
          if (db.delete("birds", "id=?", args) == 0) return error("档案不存在");
        } else {
          JSONObject b = new JSONObject(body);
          ContentValues values = new ContentValues();
          for (String key :
              new String[] {
                "name", "ring", "sex", "born", "father", "mother", "color", "eye", "notes"
              }) {
            String v = b.optString(key, "").trim();
            if (key.equals("ring") || key.equals("father") || key.equals("mother"))
              v = v.replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
            if (v.length() > (key.equals("notes") ? 2000 : 64)) return error("内容过长");
            values.put(key, v);
          }
          String ring = values.getAsString("ring"),
              father = values.getAsString("father"),
              mother = values.getAsString("mother"),
              born = values.getAsString("born");
          if (ring.isEmpty()) return error("请填写足环号");
          if (ring.equals(father)
              || ring.equals(mother)
              || !father.isEmpty() && father.equals(mother)) return error("本鸽和父母鸽的足环号不能相同");
          if (!born.isEmpty()
              && (LocalDate.parse(born).isAfter(LocalDate.now())
                  || born.compareTo("1000-01-01") < 0)) return error("请检查出壳日期");
          if (insert) db.insertOrThrow("birds", null, values);
          else if (!"PUT".equals(method) || db.update("birds", values, "id=?", args) == 0)
            return error("档案不存在");
        }
        return "{\"data\":true}";
      } catch (SQLiteConstraintException e) {
        return error("该足环号已有档案");
      } catch (Exception e) {
        return error("读写失败，请检查输入或手机存储空间");
      }
    }

    String error(String s) {
      return "{\"error\":" + JSONObject.quote(s) + "}";
    }
  }
}
