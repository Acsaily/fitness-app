# 训练工作台 · 公开单机版

Android 8.0+。可离线排课、逐组记训练、查看统计，以及导出和恢复训练档案。

- **1.5.7 首次使用独立公开签名**，包名仍为 `com.zhiwo.fitness.offline`。旧单机版无法直接覆盖。请先在旧版「记录」导出全量 JSON 到应用外，确认文件可读后再卸载旧版。安装新版，导入并核对档案。未确认备份前请勿卸载。
- 可分级换动作、整项加练或移除、按动作查看堆叠记录、当场更正，按健身房管理器械。支持 5、10、15 秒准备倒数、蜂鸣或静音、两位小数、跨天续练和整场撤回恢复。
- 公开版自带动作目录和操作说明。第三方离线图片、视频和原训练手册未随源码或 APK 分发。
- 训练记录仅保存在本机，可通过 JSON 备份和恢复。
- GitHub Releases 中的 APK 是安装入口。卸载或清除数据前，先在「记录」导出一份 JSON 到应用外。

## 本地构建

需要 JDK 17 或 21、Android SDK Platform 36 和 Build Tools 35.0.0。设置 `JAVA_HOME` 与 `ANDROID_HOME` 后在 Windows 运行：

```powershell
node '测试/共享规则验证.mjs'
node --test '测试/bl17.test.mjs'
.\android\gradlew.bat -p android :app:assembleDebug
```

调试包带 `.qa` 后缀。正式发布需要通过 `FITNESS_KEY_DIR` 指定维护者独立管理的签名材料。

欢迎提交 Issue 或 PR。请使用合成样例复现问题，并注明受影响功能、版本及验证方法。
浏览器测试需要 Playwright 和 Chrome，可用 `PLAYWRIGHT_PATH` 和 `FITNESS_BROWSER_PATH` 指定模块及浏览器路径，分别运行 `node 测试/mobile-session-browser.cjs` 和 `node 测试/bl17-browser.cjs`。
