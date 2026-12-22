package cn.guiyu.pigeonbook;

import java.time.LocalDate;
import java.util.*;

/** Validate the final graph inside the write transaction on both platforms. */
public final class ArchiveRules {
  private final Map<Long, long[]> parents = new HashMap<>();
  private final Set<String> rings = new HashSet<>();
  private final Set<Long> visiting = new HashSet<>(), done = new HashSet<>();

  private static String normalize(String s) {
    return s.replaceAll("[-\\s－—]", "").toUpperCase(Locale.ROOT);
  }

  public void add(
      long id,
      String country,
      String ring,
      String category,
      boolean legacy,
      boolean stub,
      boolean noRing,
      long father,
      long mother,
      String born) {
    if (id <= 0 || parents.containsKey(id) || father != 0 && father == mother)
      throw new IllegalArgumentException("档案编号或父母关联无效");
    parents.put(id, new long[] {father, mother});
    if (stub) return;
    String key = normalize(country.isEmpty() ? "中国" : country) + "\n" + normalize(ring);
    if (!legacy) {
      if (normalize(country).isEmpty() || !Arrays.asList("留种", "普赛", "特比", "公棚").contains(category))
        throw new IllegalArgumentException("请填写国家或地区和类别");
      if (noRing != normalize(ring).isEmpty()) throw new IllegalArgumentException("请检查标准环");
      if (!born.isEmpty() && LocalDate.parse(born).isAfter(LocalDate.now()))
        throw new IllegalArgumentException("出壳日期不能晚于今天");
    }
    if (!normalize(ring).isEmpty() && !rings.add(key) && !legacy)
      throw new IllegalArgumentException("该足环号已有档案");
  }

  private final Set<Long> mates = new HashSet<>();

  public void mate(long owner, String value) {
    if (value.isEmpty()) return;
    long id = Long.parseLong(value);
    if (id == owner) throw new IllegalArgumentException("不能与自身配对");
    mates.add(id);
  }

  public void verify() {
    if (!parents.keySet().containsAll(mates)) throw new IllegalArgumentException("配偶档案缺失，请先恢复配偶档案");
    for (Long id : parents.keySet()) visit(id);
  }

  private void visit(long id) {
    if (id == 0 || done.contains(id)) return;
    if (!parents.containsKey(id)) throw new IllegalArgumentException("请先解除相关血统引用");
    if (!visiting.add(id)) throw new IllegalArgumentException("血统不能循环引用");
    for (long p : parents.get(id)) visit(p);
    visiting.remove(id);
    done.add(id);
  }
}
