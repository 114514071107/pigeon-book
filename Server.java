import static java.nio.charset.StandardCharsets.UTF_8;

import cn.guiyu.pigeonbook.ArchiveRules;
import cn.guiyu.pigeonbook.Restore;
import com.google.gson.*;
import com.sun.net.httpserver.*;
import java.net.*;
import java.nio.file.*;
import java.sql.*;
import java.time.*;
import java.util.*;

public class Server {
  static final boolean installed = System.getProperty("jpackage.app-path") != null;
  static final Path root =
      installed
          ? Path.of(System.getProperty("jpackage.app-path")).getParent().resolve("app")
          : Path.of(".");
  static final Path dataDir =
      installed
          ? Path.of(env("LOCALAPPDATA", System.getProperty("user.home")), "Guiyu", "data")
          : Path.of("data");
  static final Gson json = new Gson();

  static String env(String key, String fallback) {
    return System.getenv().getOrDefault(key, fallback);
  }

  static Connection db() throws SQLException {
    return DriverManager.getConnection("jdbc:sqlite:" + dataDir.resolve("pigeons.db"));
  }

  static void send(HttpExchange x, int code, Object data) throws Exception {
    byte[] bytes = json.toJson(data).getBytes(UTF_8);
    x.getResponseHeaders().set("Content-Type", "application/json;charset=utf-8");
    x.getResponseHeaders().set("Cache-Control", "no-store");
    x.sendResponseHeaders(code, bytes.length);
    x.getResponseBody().write(bytes);
  }

  static String field(JsonObject row, String key) {
    return row.has(key) && !row.get(key).isJsonNull() ? row.get(key).getAsString() : "";
  }

  static long ref(JsonObject row, String k) {
    return row.has(k) ? row.get(k).getAsLong() : 0;
  }

  // Stream one document or image at a time within a single SQLite snapshot.
  static void exportJson(HttpExchange x, Connection c) throws Exception {
    c.setAutoCommit(false);
    try (var st = c.createStatement()) {
      int rev = st.executeQuery("PRAGMA user_version").getInt(1);
      if (rev == 0) {
        send(x, 409, "请等待档案加载完成");
        return;
      }
      var headers = x.getResponseHeaders();
      headers.set("Content-Type", "application/json; charset=utf-8");
      headers.set("Content-Disposition", "attachment; filename=\"Guiyu-" + LocalDate.now() + ".json\"");
      headers.set("Cache-Control", "no-store");
      x.sendResponseHeaders(200, 0);
      try (var out = new com.google.gson.stream.JsonWriter(
          new java.io.BufferedWriter(new java.io.OutputStreamWriter(x.getResponseBody(), UTF_8)))) {
        out.beginObject().name("formatVersion").value(1).name("rev").value(rev);
        out.name("rows").beginArray();
        try (var r = st.executeQuery("SELECT doc FROM archive ORDER BY id")) {
          while (r.next()) out.jsonValue(r.getString(1));
        }
        out.endArray().name("images").beginObject();
        try (var r = st.executeQuery("SELECT keyname,image FROM photos WHERE image <> ''")) {
          while (r.next()) out.name(r.getString(1)).value(r.getString(2));
        }
        out.endObject().endObject();
      }
    }
  }

  static void api(HttpExchange x) throws Exception {
    String path = x.getRequestURI().getPath();
    try (var c = db();
        var st = c.createStatement()) {
      Restore.Sql sql = new Restore.Sql() {
        public void run(String query) throws SQLException { st.execute(query); }
        public long number(String query) throws SQLException {
          try (var result = st.executeQuery(query)) {
            if (!result.next()) throw new IllegalArgumentException("导入会话已失效");
            return result.getLong(1);
          }
        }
      };
      if (x.getRequestMethod().equals("GET")) {
        if (path.equals("/api/export")) {
          exportJson(x, c);
          return;
        }
        if (path.matches("/api/photo/[0-9]+/[0-3]")) {
          try (var q = c.prepareStatement("SELECT image FROM photos WHERE keyname=?")) {
            q.setString(1, path.substring(11));
            var r = q.executeQuery();
            send(x, 200, r.next() ? r.getString(1) : "");
            return;
          }
        }
        if (!path.equals("/api/archive")) {
          send(x, 404, "未找到");
          return;
        }
        c.setAutoCommit(false);
        int rev = st.executeQuery("PRAGMA user_version").getInt(1);
        var rows = new JsonArray();
        if (rev == 0) {
          var r =
              st.executeQuery(
                  "SELECT id,ring,nickname AS name,sex,color,eye,born,father,mother,notes FROM"
                      + " birds");
          while (r.next()) {
            var b = new JsonObject();
            b.addProperty("id", r.getLong(1));
            for (int i = 2; i <= 10; i++)
              b.addProperty(r.getMetaData().getColumnLabel(i), r.getString(i));
            rows.add(b);
          }
        } else {
          var r = st.executeQuery("SELECT doc FROM archive ORDER BY id");
          while (r.next()) rows.add(JsonParser.parseString(r.getString(1)));
        }
        send(x, 200, Map.of("rev", rev, "rows", rows, "undo", Restore.available(sql)));
        return;
      }
      if (!path.equals("/api/archive")
          || !x.getRequestMethod().equals("POST")
          || !"application/json".equals(x.getRequestHeaders().getFirst("Content-Type"))) {
        send(x, 400, "请求无效");
        return;
      }
      byte[] raw = x.getRequestBody().readNBytes(16777217);
      if (raw.length > 16777216) {
        send(x, 413, "内容过大");
        return;
      }
      var data = JsonParser.parseString(new String(raw, UTF_8)).getAsJsonObject();
      c.setAutoCommit(false);
      int rev = st.executeQuery("PRAGMA user_version").getInt(1);
      if (rev != data.get("rev").getAsInt()) {
        send(x, 409, "资料已更新，请刷新后重试");
        return;
      }
      String action = field(data, "restore");
      if (!action.isEmpty()) {
        boolean changed = Restore.prepare(sql, action, ref(data, "token"),
            (int) ref(data, "count"), (int) ref(data, "photos"));
        if ("append".equals(action)) {
          try (var row = c.prepareStatement("INSERT INTO incoming_archive VALUES(?,?)");
               var image = c.prepareStatement("INSERT INTO incoming_photos VALUES(?,?)")) {
            for (var v : data.getAsJsonArray("rows")) {
              row.setLong(1, v.getAsJsonObject().get("id").getAsLong());
              row.setString(2, v.toString());
              row.executeUpdate();
            }
            for (var e : data.getAsJsonObject("images").entrySet()) {
              image.setString(1, e.getKey());
              image.setString(2, e.getValue().getAsString());
              image.executeUpdate();
            }
          }
        }
        if (!changed) {
          c.commit();
          send(x, 200, rev);
          return;
        }
      } else try (var put = c.prepareStatement("INSERT OR REPLACE INTO archive(id,doc) VALUES(?,?)");
          var img =
              c.prepareStatement("INSERT OR REPLACE INTO photos(keyname,image) VALUES(?,?)")) {
        for (var v : data.getAsJsonArray("rows")) {
          var row = v.getAsJsonObject();
          put.setLong(1, row.get("id").getAsLong());
          put.setString(2, row.toString());
          put.executeUpdate();
        }
        for (var e : data.getAsJsonObject("images").entrySet()) {
          if (!e.getKey().matches("[0-9]+/[0-3]")) throw new IllegalArgumentException();
          img.setString(1, e.getKey());
          img.setString(2, e.getValue().getAsString());
          img.executeUpdate();
        }
        for (var v : data.getAsJsonArray("deleted")) {
          long id = v.getAsLong();
          st.executeUpdate("DELETE FROM archive WHERE id=" + id);
          st.executeUpdate("DELETE FROM photos WHERE keyname LIKE '" + id + "/%'");
        }
      }
      try {
        ArchiveRules rules = new ArchiveRules();
        try (var cursor = st.executeQuery("SELECT id,doc FROM archive ORDER BY id")) {
          while (cursor.next()) {
            JsonObject row = JsonParser.parseString(cursor.getString(2)).getAsJsonObject();
            rules.add(
                cursor.getLong(1),
                field(row, "country"),
                field(row, "ring"),
                field(row, "category"),
                Boolean.parseBoolean(field(row, "legacy")),
                Boolean.parseBoolean(field(row, "stub")),
                Boolean.parseBoolean(field(row, "unringed")),
                ref(row, "f"),
                ref(row, "m"),
                field(row, "born"));
          }
        }
        rules.verify();
      } catch (IllegalArgumentException e) {
        send(x, 409, e.getMessage());
        return;
      }
      st.execute("PRAGMA user_version=" + (rev + 1));
      c.commit();
      send(x, 200, rev + 1);
    }
  }

  public static void main(String[] args) throws Exception {
    Files.createDirectories(dataDir);
    if (installed)
      System.setProperty(
          "org.sqlite.tmpdir", Files.createDirectories(dataDir.resolveSibling("temp")).toString());
    try (var c = db();
        var st = c.createStatement()) {
      st.execute("CREATE TABLE IF NOT EXISTS archive(id INTEGER PRIMARY KEY,doc TEXT NOT NULL)");
      st.execute("CREATE TABLE IF NOT EXISTS photos(keyname TEXT PRIMARY KEY,image TEXT NOT NULL)");
      st.execute(
          "create table if not exists birds(id integer primary key autoincrement,ring varchar(64)"
              + " not null unique,nickname varchar(64),sex varchar(4),color varchar(64),eye"
              + " varchar(64),born text,father varchar(64),mother varchar(64),notes"
              + " varchar(2000))");
    }
    int requestedPort = installed ? 0 : Integer.parseInt(env("PORT", "8788"));
    var server = HttpServer.create(new InetSocketAddress("127.0.0.1", requestedPort), 0);
    int port = server.getAddress().getPort();
    server.createContext(
        "/",
        x -> {
          try {
            try {
              if (!("127.0.0.1:" + port).equals(x.getRequestHeaders().getFirst("Host"))) {
                send(x, 403, "请使用本机地址");
                return;
              }
              String path = x.getRequestURI().getPath();
              if (path.startsWith("/api/")) {
                api(x);
                return;
              }
              String type =
                  switch (path) {
                    case "/" -> "text/html";
                    case "/app.js" -> "text/javascript";
                    case "/app.css" -> "text/css";
                    default -> null;
                  };
              if (type == null) {
                send(x, 404, "未找到");
                return;
              }
              byte[] file =
                  Files.readAllBytes(root.resolve(path.equals("/") ? "index.html" : "dist" + path));
              x.getResponseHeaders().set("Content-Type", type + ";charset=utf-8");
              x.sendResponseHeaders(200, file.length);
              x.getResponseBody().write(file);
            } catch (SQLException e) {
              if (e.getErrorCode() != 19) {
                e.printStackTrace();
                send(x, 500, "数据库读写失败，请检查文件权限");
                return;
              }
              send(x, 409, "该足环号已有档案");
            } catch (IllegalArgumentException | JsonParseException | DateTimeException e) {
              send(x, 400, "请检查字段长度和日期格式");
            } catch (Exception e) {
              e.printStackTrace();
              send(x, 500, "服务异常，请检查数据库连接");
            }
          } catch (Exception e) {
            e.printStackTrace();
          } finally {
            x.close();
          }
        });
    server.start();
    if (installed) {
      try {
        new ProcessBuilder(
                root.resolve("GuiyuWindow.exe").toString(),
                "http://127.0.0.1:" + port + "/",
                Long.toString(ProcessHandle.current().pid()))
            .start()
            .waitFor();
      } finally {
        server.stop(1);
      }
      return;
    }
    if (args.length > 0 && args[0].equals("--open")) {
      new ProcessBuilder(
              "rundll32.exe", "url.dll,FileProtocolHandler", "http://127.0.0.1:" + port + "/")
          .start();
    }
    System.out.println("http://127.0.0.1:" + port);
  }
}
