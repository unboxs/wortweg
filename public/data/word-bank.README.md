# word-bank.json 说明 / Word Bank Notes

本文件由 `scripts/build-word-bank.mjs` 生成，是应用离线词库的唯一数据源。

## 以后怎么加词 / How to add words

- **直接编辑 `public/data/word-bank.json`**。以后加词只改这个 JSON 文件。
- **不要在应用启动时自动运行脚本覆盖手工编辑**。脚本只是一次性生成器，不会也不应接入启动流程。
- 英文短说明: Edit `public/data/word-bank.json` directly to add words. Do **not** re-run the generator on app startup; it would overwrite manual edits.

## 如果需要重新生成 / Re-running the script

仅在需要从 TS 词库 + 走遍德国笔记重新全量生成时运行：

```bash
node scripts/build-word-bank.mjs
```

运行后会覆盖 `public/data/word-bank.json`，请先备份手工修改。

## 匹配规则 / Matching key

- 归一化 key：trim + 转小写。
- 同时尝试「带冠词」和「去掉开头 der/die/das/ein/eine 等冠词」两种形式进行比对。
- 命中已有内置词条时：不重复添加，标记 `source: "builtin+garden"`，合并 `lessonIds`，缺失时补 `level`。
- 未命中时按主级别（`levels[0]`，默认 A1）加入 `garden-a1` / `garden-a2` / `garden-b1`。

## 学习进度 key / Learned key

- 学习状态以 `categoryId::german` 作为 key 保存。
- 内置分类 id 保持不变，因此已学记录对内置 id 仍然有效。
- 英文: Learned keys use `categoryId::german`; builtin category ids are stable so progress is preserved.
