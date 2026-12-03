# iOS App（跟读使用系统语音识别）

网站 [wortweg.pages.dev](https://wortweg.pages.dev/) 的用法不变：iPhone 浏览器里仍走 Web Speech API（`de-DE`）。把应用打成 iOS App 后，「跟读」会改用系统的 `SFSpeechRecognizer`（德语 `de-DE`），识别结果以「系统听成了：Zug」的形式显示在页面上。

在 iPhone 上安装还需要一台装了 Xcode 的 Mac。这次仓库只提供工程和插件，不包含 App Store 上架包。

## 在 Mac 上构建

```bash
npm install
npm run cap:sync
npx cap add ios   # 只需第一次；若 ios/ 目录已存在则跳过
npm run cap:sync  # 再次同步网页资源和 Info.plist 权限说明
npm run cap:open  # 用 Xcode 打开工程
```

在 Xcode 里：

1. 用你的 Apple ID 选择 Team，以便在自己的 iPhone 上做开发者安装。
2. 确认 `Info.plist` 已有麦克风和语音识别用途说明（`npm run cap:sync` 会写入）。
3. 连接 iPhone，选择设备后 Build / Run。

首次跟读时，系统会询问麦克风和语音识别权限。请允许，否则页面无法显示听到的内容。

## 说明

- 网页部署流程（推 `master` 到 Cloudflare Pages）不需要改。
- `ios/` 目录由 Capacitor 在 Mac 上生成，不进 git。
- 识别给出的是转写文本，不是音素评分；用来对照「系统听成了什么」已经够用。
