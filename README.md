# 训练工作台 · 公开预览

Android 8.0+。可离线排课、逐组记训练、查看统计，以及导出和恢复训练档案。

- 公开版包名为 `com.zhiwo.fitness.share`，与个人服务版独立安装，使用自己的存档和签名。升级公开版时保留原签名并提高 versionCode。
- 公开版自带动作目录和操作说明。第三方离线图片、视频和原训练手册未随源码或 APK 分发。
- 「知我同步」是可选功能，需要兼容的个人服务器与单独配对。无需配对即可使用离线记录。
- GitHub Releases 中的 APK 是安装入口。卸载或清除数据前，先在「记录」导出一份 JSON 到应用外。

## 本地构建

需要 JDK 17 或 21、Android SDK Platform 36 和 Build Tools 35.0.0。设置 `JAVA_HOME` 与 `ANDROID_HOME` 后在 Windows 运行：

```powershell
node '测试/共享规则验证.mjs'
.\android\gradlew.bat -p android :app:assembleDebug
```

调试包带 `.qa` 后缀。正式发布需要通过 `FITNESS_KEY_DIR` 指定维护者独立管理的签名材料。

欢迎提交 Issue 或 PR。请使用合成样例复现问题，并注明受影响功能、版本及验证方法。
