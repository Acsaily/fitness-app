# 训练工作台 · 公开单机版

Android 8.0+。可离线排课、逐组记训练、查看统计，以及导出和恢复训练档案。

- 单机版使用 `com.zhiwo.fitness.offline`，与早期公开预览和家庭同步版独立安装。早期公开预览用户先在旧 App 的「记录」导出全量 JSON，再在新版导入并核对档案。后续单机版沿用同一应用 ID 和签名并提高 versionCode。
- 公开版自带动作目录和操作说明。第三方离线图片、视频和原训练手册未随源码或 APK 分发。
- 单机安装包移除了联网权限和知我配对入口。训练历史更正与备份恢复照常在本机使用。
- GitHub Releases 中的 APK 是安装入口。卸载或清除数据前，先在「记录」导出一份 JSON 到应用外。

## 本地构建

需要 JDK 17 或 21、Android SDK Platform 36 和 Build Tools 35.0.0。设置 `JAVA_HOME` 与 `ANDROID_HOME` 后在 Windows 运行：

```powershell
node '测试/共享规则验证.mjs'
.\android\gradlew.bat -p android :app:assembleDebug
```

调试包带 `.qa` 后缀。正式发布需要通过 `FITNESS_KEY_DIR` 指定维护者独立管理的签名材料。

欢迎提交 Issue 或 PR。请使用合成样例复现问题，并注明受影响功能、版本及验证方法。
通过测试的修改先在本地提交，再推送到公开仓的工作分支并核对远端提交。公共逻辑通过公开 PR 审核后可由维护者同步到家庭版，家庭同步与签名配置保存在对应私有仓或本机。
