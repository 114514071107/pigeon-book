# 归羽鸽档

只需足环号即可建档。点列表中的档案可查看、修改或删除。支持用鸽名、本鸽或父母鸽足环号检索，按性别筛选。父母足环号是独立记录的文本，修改本鸽号码不会联动修改其他档案。

## 安卓使用

在 Android 8.0 或更高版本的手机上安装 Guiyu.apk，需要支持现代网页功能的 Android System WebView。应用离线运行，未声明联网权限。SQLite 数据保存在应用私有目录。卸载或清除应用数据会丢失档案，本版没有导出或云端恢复功能。更新请使用同一签名覆盖安装。已在 Android 11 模拟器验证。

## Windows 使用

完整解压 Windows 便携包到可写文件夹，双击 start.cmd。请保留运行窗口，浏览器访问 http://127.0.0.1:8788/ 。若已启动，直接打开该地址。关闭窗口可停止服务。程序只监听本机。退出后复制 data/pigeons.db 到安全位置即可备份。升级时请保留 data 文件夹。
手机与电脑各自存储，不会同步。

## 开发

前端使用 React、Lucide 和 esbuild。Node 22 下运行 npm ci 和 npm run build。Windows 使用 OpenJDK 25、Gson 2.12.1 和 Xerial SQLite JDBC 3.50.3.0。源码包在项目根目录运行 build-windows.ps1 生成 portable 目录。启动后可用本机 Chrome 和 npm test 验证新增、重复号、修改、查询、删除等流程，测试会写入再删除一条随机编号记录。

安卓使用 Java Activity、系统 WebView 和系统 SQLite。将 Android SDK Build Tools 35 的内容放在 sdk/android-15，将 API 35 的 android.jar 放在 sdk/android-35，运行 build-android.ps1。首次构建自动生成签名，请妥善保管 keys 目录，避免对外分享。源码压缩包不包含签名密钥，使用新密钥无法直接覆盖原签名安装包。

## 从 Git 构建

使用 Windows、Node.js 22、JDK 25 和 PowerShell。在仓库根目录执行以下命令。Windows 脚本会从 Maven Central 下载缺少的依赖并检查 SHA-256。

~~~powershell
npm.cmd ci
npm.cmd run build
.\build-windows.ps1
.\start.cmd
~~~

构建安卓包时，先完成上面的前两条命令并按开发说明配置 SDK，再执行 Windows PowerShell 脚本 build-android.ps1。生成文件为 Guiyu.apk。私钥和签名密码仅保存在本机 keys 目录，请单独安全备份，避免上传到 Git。

## 版本与来源

首版标签为 v1.0.0。请参阅[开源组件、用途及许可](THIRD_PARTY.md)。

<img src="Android-preview.png" width="300" alt="安卓档案首页">
