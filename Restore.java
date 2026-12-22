package cn.guiyu.pigeonbook;

/** Both SQLite implementations run these steps inside their existing transaction. */
public final class Restore {
  public interface Sql {
    void run(String sql) throws Exception;

    long number(String query) throws Exception;
  }

  public static boolean available(Sql db) throws Exception {
    return db.number(
            "SELECT count(*) FROM sqlite_master WHERE type='table' AND name='previous_archive'")
        == 1;
  }

  private static final String[] TABLES = {"archive", "photos"};

  private static void clear(Sql db) throws Exception {
    for (String table : TABLES) db.run("DROP TABLE IF EXISTS incoming_" + table);
    db.run("DROP TABLE IF EXISTS incoming_session");
  }

  // Returns true only when the live tables changed and require graph validation.
  public static boolean prepare(Sql db, String action, long token, int rows, int images)
      throws Exception {
    if ("undo".equals(action)) {
      db.run("DELETE FROM thumbnails");
      if (!available(db)) throw new IllegalArgumentException("暂无可撤销的恢复");
      for (String table : TABLES) {
        db.run("DROP TABLE " + table);
        db.run("ALTER TABLE previous_" + table + " RENAME TO " + table);
      }
      return true;
    }
    if (token <= 0) throw new IllegalArgumentException("导入会话无效");
    if ("start".equals(action)) {
      clear(db);
      db.run("CREATE TABLE incoming_session(token INTEGER)");
      db.run("INSERT INTO incoming_session VALUES(" + token + ")");
      db.run("CREATE TABLE incoming_archive(id INTEGER PRIMARY KEY,doc TEXT NOT NULL)");
      db.run("CREATE TABLE incoming_photos(keyname TEXT PRIMARY KEY,image BLOB NOT NULL)");
      return false;
    }
    if (db.number("SELECT token FROM incoming_session") != token)
      throw new IllegalArgumentException("请重新选择备份文件");
    if ("append".equals(action)) return false;
    if ("cancel".equals(action)) {
      clear(db);
      return false;
    }
    if (!"apply".equals(action)
        || rows <= 0
        || db.number("SELECT count(*) FROM incoming_archive") != rows
        || db.number("SELECT count(*) FROM incoming_photos") != images)
      throw new IllegalArgumentException("备份不完整，请重新选择文件");
    db.run("DELETE FROM thumbnails");
    for (String table : TABLES) {
      db.run("DROP TABLE IF EXISTS previous_" + table);
      db.run("ALTER TABLE " + table + " RENAME TO previous_" + table);
      db.run("ALTER TABLE incoming_" + table + " RENAME TO " + table);
    }
    db.run("DROP TABLE incoming_session");
    return true;
  }
}
