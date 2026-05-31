# 群雄逐鹿

一个可直接托管在 GitHub Pages 的原创三国题材卡牌对决小游戏。

## 本地运行

```bash
python3 -m http.server 4173
```

然后打开 `http://localhost:4173`。

## 发布到 GitHub Pages

把本目录作为仓库根目录，推送到 GitHub 后，在仓库设置里启用 Pages：

- Source: `Deploy from a branch`
- Branch: `main`
- Folder: `/ (root)`

如果你已有 Pages 仓库，也可以直接把 `index.html`、`style.css`、`script.js` 放到该仓库根目录。
