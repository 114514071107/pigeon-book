import static java.nio.charset.StandardCharsets.UTF_8;

import com.google.gson.*;
import com.sun.net.httpserver.*;
import java.net.*;
import java.nio.file.*;
import java.sql.*;
import java.time.*;
import java.util.*;

public class Server {
  static final Gson json = new Gson();

  record Bird(
      Long id,
      String ring,
      String name,
      String sex,
      String color,
      String eye,
      String born,
      String father,
      String mother,
      String notes) {}

  static String env(String key, String fallback) {
    return System.getenv().getOrDefault(key, fallback);
  }

  static Connection db() throws SQLException {
    return DriverManager.getConnection("jdbc:sqlite:data/pigeons.db");
  }

  static void send(HttpExchange x, int code, Object data) throws Exception {
    byte[] bytes = json.toJson(data).getBytes(UTF_8);
    x.getResponseHeaders().set("Content-Type", "application/json;charset=utf-8");
    x.getResponseHeaders().set("Cache-Control", "no-store");
    x.sendResponseHeaders(code, bytes.length);
    x.getResponseBody().write(bytes);
  }

  static String clean(String s, int max) {
    s = s == null ? "" : s.strip();
    if (s.length() > max) throw new IllegalArgumentException();
    return s;
  }

  static String ring(String s) {
    return clean(s, 64).toUpperCase(Locale.ROOT).replaceAll("\\s+", "");
  }

  static void api(HttpExchange x) throws Exception {
    String path = x.getRequestURI().getPath();
    String method = x.getRequestMethod();
    boolean item = path.matches("/api/birds/[1-9][0-9]*");
    boolean list = path.equals("/api/birds");
    if (!(list && Set.of("GET", "POST").contains(method)
        || item && Set.of("PUT", "DELETE").contains(method))) {
      send(x, 404, "地址无效");
      return;
    }
    if (!method.equals("GET")
        && !"application/json".equalsIgnoreCase(x.getRequestHeaders().getFirst("Content-Type"))) {
      send(x, 415, "需要 JSON");
      return;
    }
    try (Connection c = db()) {
      if (method.equals("GET")) {
        List<Bird> result = new ArrayList<>();
        try (var st = c.createStatement();
            var r = st.executeQuery("select * from birds order by id desc")) {
          while (r.next())
            result.add(
                new Bird(
                    r.getLong("id"),
                    r.getString("ring"),
                    r.getString("nickname"),
                    r.getString("sex"),
                    r.getString("color"),
                    r.getString("eye"),
                    r.getString("born"),
                    r.getString("father"),
                    r.getString("mother"),
                    r.getString("notes")));
        }
        send(x, 200, result);
        return;
      }
      long id = item ? Long.parseLong(path.substring(path.lastIndexOf('/') + 1)) : 0;
      String cols = "ring,nickname,sex,color,eye,born,father,mother,notes";
      boolean delete = method.equals("DELETE");
      String sql =
          delete
              ? "delete from birds where id=?"
              : item
                  ? "update birds set " + cols.replace(",", "=?,") + "=? where id=?"
                  : "insert into birds (" + cols + ") values (?,?,?,?,?,?,?,?,?)";
      try (var st = c.prepareStatement(sql)) {
        int i = 1;
        if (!delete) {
          byte[] body = x.getRequestBody().readNBytes(32769);
          if (body.length > 32768) {
            send(x, 413, "内容过长");
            return;
          }
          Bird b = json.fromJson(new String(body, UTF_8), Bird.class);
          if (b == null) throw new IllegalArgumentException();
          String number = ring(b.ring),
              father = ring(b.father),
              mother = ring(b.mother),
              sex = clean(b.sex, 4),
              born = clean(b.born, 10);
          if (number.isBlank() || number.length() > 64) {
            send(x, 400, "请填写有效足环号");
            return;
          }
          if (number.equals(father)
              || number.equals(mother)
              || !father.isEmpty() && father.equals(mother)) {
            send(x, 400, "本鸽和父母鸽的足环号不能相同");
            return;
          }
          if (!Set.of("", "雄", "雌", "未定").contains(sex)) throw new IllegalArgumentException();
          if (!born.isEmpty()
              && (LocalDate.parse(born).isAfter(LocalDate.now())
                  || born.compareTo("1000-01-01") < 0)) {
            send(x, 400, "请检查出壳日期");
            return;
          }
          for (String v :
              new String[] {
                number,
                clean(b.name, 64),
                sex,
                clean(b.color, 64),
                clean(b.eye, 64),
                born.isEmpty() ? null : born,
                father,
                mother,
                clean(b.notes, 2000)
              }) st.setString(i++, v);
        }
        if (item) st.setLong(i, id);
        if (st.executeUpdate() == 0) {
          send(x, 404, "档案已不存在");
          return;
        }
        send(x, 200, true);
      }
    }
  }

  public static void main(String[] args) throws Exception {
    Files.createDirectories(Path.of("data"));
    try (var c = db();
        var st = c.createStatement()) {
      st.execute(
          "create table if not exists birds(id integer primary key autoincrement,ring varchar(64)"
              + " not null unique,nickname varchar(64),sex varchar(4),color varchar(64),eye"
              + " varchar(64),born text,father varchar(64),mother varchar(64),notes"
              + " varchar(2000))");
    }
    int port = Integer.parseInt(env("PORT", "8788"));
    var server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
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
                  Files.readAllBytes(Path.of(path.equals("/") ? "index.html" : "dist" + path));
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
    if (args.length > 0 && args[0].equals("--open")) {
      new ProcessBuilder(
              "rundll32.exe", "url.dll,FileProtocolHandler", "http://127.0.0.1:" + port + "/")
          .start();
    }
    System.out.println("http://127.0.0.1:" + port);
  }
}

