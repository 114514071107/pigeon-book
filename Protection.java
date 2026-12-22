package cn.guiyu.pigeonbook;

import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.time.*;
import java.time.temporal.*;
import java.util.*;

public final class Protection {
  public static final String BIN = "SELECT batch,stamp,doc FROM recycle ORDER BY batch DESC";
  public static final String SIZE = "SELECT coalesce(sum(length(image)),0) FROM photos";

  public static void init(Restore.Sql db) throws Exception {
    db.run(
        "CREATE TABLE IF NOT EXISTS recycle(batch INTEGER,stamp INTEGER,id INTEGER,doc TEXT,PRIMARY"
            + " KEY(batch,id))");
    db.run("CREATE TABLE IF NOT EXISTS recycle_images(batch INTEGER,keyname TEXT,image TEXT)");
    purge(db);
  }

  public static void purge(Restore.Sql db) throws Exception {
    db.run("DELETE FROM recycle WHERE stamp <= " + (System.currentTimeMillis() - 30L * 86400000));
    db.run("DELETE FROM recycle_images WHERE batch NOT IN (SELECT batch FROM recycle)");
  }

  public static void keep(Restore.Sql db, int rev, long id) throws Exception {
    db.run(
        "INSERT INTO recycle SELECT "
            + rev
            + ","
            + System.currentTimeMillis()
            + ",id,doc FROM archive WHERE id="
            + id);
    db.run(
        "INSERT INTO recycle_images SELECT "
            + rev
            + ",keyname,image FROM photos WHERE keyname LIKE '"
            + id
            + "/%'");
  }

  public static void recover(Restore.Sql db, long batch) throws Exception {
    purge(db);
    String where = " WHERE batch=" + batch;
    if (db.number("SELECT count(*) FROM recycle" + where) == 0)
      throw new IllegalArgumentException("回收记录已过期");
    db.run("INSERT INTO archive SELECT id,doc FROM recycle" + where);
    db.run("INSERT INTO photos SELECT keyname,image FROM recycle_images" + where);
    db.run("DELETE FROM recycle" + where);
    db.run("DELETE FROM recycle_images" + where);
  }

  public interface Export {
    void write(OutputStream out) throws Exception;
  }

  public interface Mirror {
    void copy(Path file) throws Exception;
  }

  private final Path dir;
  private final Export export;
  private final Mirror mirror;
  public volatile String error = "";
  public volatile boolean running;
  private boolean queued;

  public Protection(Path dir, Export export, Mirror mirror) {
    this.dir = dir;
    this.export = export;
    this.mirror = mirror;
  }

  public List<String> files() {
    List<String> names = new ArrayList<>();
    String[] all = dir.toFile().list();
    if (all != null)
      for (String name : all)
        if (name.matches("Guiyu-\\d{4}-\\d{2}-\\d{2}-\\d{6}\\.json")) names.add(name);
    names.sort(Collections.reverseOrder());
    return names;
  }

  public Path file(String name) throws IOException {
    if (!files().contains(name)) throw new IOException();
    return dir.resolve(name);
  }

  public synchronized void schedule(boolean manual) {
    if (running) {
      queued |= manual;
      return;
    }
    if (!manual
        && error.isEmpty()
        && files().stream().anyMatch(n -> n.startsWith("Guiyu-" + LocalDate.now()))) return;
    running = true;
    new Thread(
            () -> {
              try {
                backup();
              } catch (EOFException e) {
                error = "没有在册信鸽，已保留原备份";
              } catch (Exception e) {
                error = "备份未完成，请检查空间和目录权限后重试";
              } finally {
                synchronized (this) {
                  running = false;
                  if (queued) {
                    queued = false;
                    schedule(true);
                  }
                }
              }
            },
            "daily-backup")
        .start();
  }

  public static byte[] verify(InputStream in) throws Exception {
    MessageDigest hash = MessageDigest.getInstance("SHA-256");
    try (InputStream src = in) {
      byte[] buf = new byte[65536];
      int n;
      while ((n = src.read(buf)) != -1) hash.update(buf, 0, n);
    }
    return hash.digest();
  }

  private void backup() throws Exception {
    Files.createDirectories(dir);
    Path tmp = Files.createTempFile(dir, "backup-", ".tmp");
    try {
      MessageDigest hash = MessageDigest.getInstance("SHA-256");
      try (OutputStream out = new DigestOutputStream(Files.newOutputStream(tmp), hash)) {
        export.write(out);
      }
      if (Files.size(tmp) < 40 || !Arrays.equals(hash.digest(), verify(Files.newInputStream(tmp))))
        throw new IOException();
      LocalDateTime now = LocalDateTime.now();
      Path dest =
          dir.resolve(
              now.format(
                  java.time.format.DateTimeFormatter.ofPattern(
                      "'Guiyu-'yyyy-MM-dd-HHmmss'.json'", Locale.ROOT)));
      Files.move(tmp, dest, StandardCopyOption.REPLACE_EXISTING);
      error = "";
      try {
        mirror.copy(dest);
      } catch (Exception e) {
        error = "本机已备份，外部复制失败，请重新选择目录";
      }
      rotate(now.toLocalDate());
    } finally {
      Files.deleteIfExists(tmp);
    }
  }

  void rotate(LocalDate today) throws IOException {
    Set<LocalDate> days = new HashSet<>(), weeks = new HashSet<>();
    LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    for (String name : files()) {
      LocalDate date = LocalDate.parse(name.substring(6, 16));
      if (date.isAfter(today)) continue;
      LocalDate week = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
      boolean daily = date.isAfter(today.minusDays(7)) && days.add(date);
      boolean weekly = !week.isBefore(monday.minusWeeks(3)) && weeks.add(week);
      if (!daily && !weekly) Files.deleteIfExists(dir.resolve(name));
    }
  }
}
