package cn.guiyu.pigeonbook;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

public final class Photos {
  public static volatile String warning = "";
  private static final String PREFIX = "data:image/jpeg;base64,";

  public static byte[] decode(String url) {
    if (url.isEmpty()) return new byte[0];
    if (!url.startsWith(PREFIX)) throw new IllegalArgumentException("照片格式错误");
    byte[] bytes = Base64.getDecoder().decode(url.substring(PREFIX.length()));
    if (bytes.length < 4
        || bytes[bytes.length - 2] != -1
        || bytes[bytes.length - 1] != (byte) 0xd9
        || bytes[0] != -1
        || bytes[1] != (byte) 0xd8) throw new IllegalArgumentException("照片不是 JPEG");
    return bytes;
  }

  public static String url(byte[] bytes) {
    if (bytes.length == 0) return "";
    if (bytes[0] != -1) {
      String text = new String(bytes, StandardCharsets.UTF_8);
      decode(text);
      return text;
    }
    return PREFIX + Base64.getEncoder().encodeToString(bytes);
  }

  public interface Convert {
    void table(String table) throws Exception;
  }

  // The caller holds a single transaction across all three tables.
  public static void migrate(Restore.Sql db, Convert convert) throws Exception {
    db.run("CREATE TABLE IF NOT EXISTS thumbnails(keyname TEXT PRIMARY KEY,image BLOB NOT NULL)");
    db.run("SAVEPOINT photo_upgrade");
    try {
      for (String name : new String[] {"photos", "previous_photos", "recycle_images"}) {
        if (db.number(
                "SELECT count(*) FROM sqlite_master WHERE type='table' AND name='" + name + "'")
            > 0) convert.table(name);
      }
    } catch (IllegalArgumentException invalid) {
      db.run("ROLLBACK TO photo_upgrade");
      warning = "旧照片格式异常，已回滚照片升级。请检查并替换异常照片后重新启动。";
    } finally {
      db.run("RELEASE photo_upgrade");
    }
  }

  public static String next(String table, long after) {
    return "SELECT rowid,image FROM "
        + table
        + " WHERE rowid > "
        + after
        + " AND typeof(image)='text' LIMIT 1";
  }

  public static String page(String cursor) {
    if (cursor == null) return "SELECT doc FROM archive ORDER BY id";
    long after = Long.parseLong(cursor);
    if (after < 0) throw new IllegalArgumentException();
    return "SELECT doc FROM archive WHERE id > " + after + " ORDER BY id LIMIT 256";
  }
}
