# 归羽鸽档 3.1.0

用 Android 或 Windows 离线管理信鸽。每台设备独立保存档案和照片，无需账号和数据库服务，两端不会同步。

## 导出 JSON

在“我的信鸽”页面点击右上角“导出 JSON”。即使正在搜索或筛选，也会导出本机全部已保存的档案。Android 可选择保存位置，Windows 安装版默认保存到系统下载目录，若该目录不可写则自动尝试 %LOCALAPPDATA%\Guiyu\Exports，仍失败时可另选位置。

文件为 UTF-8 明文，请妥善保管。formatVersion 为 1，rev 是数据库修订号，rows 包含档案、血统节点、作育和训赛记录，images 按“档案 ID/照片序号”保存图片数据 URL。序号 0 至 3 分别对应全身、眼睛、翅膀、其他。照片多时文件可能较大。目前仅支持导出，无法在应用内直接导入，请保留原始数据库。

## 建档与查询

1. 点“添加信鸽”，选择国家或地区和类别。中国标准环可分三段输入，也可以粘贴完整号码。勾选“此鸽无环号”即可先建档，日后在原档案取消勾选后补环。
2. 补充副环、昵称、性别、出壳日期、羽色、眼砂、来源、鸽舍、父母环号及简介。全身、眼睛、翅膀、其他各存一张压缩副本，保留自己的原图。
3. 按环号、副环、昵称或父母环号查找，配合性别、类别、状态、鸽舍筛选。点入详情可更新鸽舍或切换存棚、转让、丢失、死亡、外借。
4. 血统页可在 14 个祖先位置关联已有鸽或新建档案。父母环号文本不会自动绑定。关联后按档案编号追踪，共享祖先的修改会影响所有相关分支。修改血统后点“生成血统书”另存一页 PDF。
5. 在作育页登记日期、配偶、子代和备注。在训赛页分别记录训练、比赛的日期、地点、距离、用时、名次和备注。点记录可更正或删除。记录里的名称为手工登记，不会改写血统关系。

## 幼鸽管理

在作育记录下点“登记幼鸽”，或建档时选择“幼鸽”并指定来源作育记录。可在首页按成长阶段筛选，旧档案默认显示为成鸽。幼鸽详情中可查看原始作育记录，设置幼鸽、丢失或死亡，也可以选择“成长为成鸽”。成长保留原编号、照片、血统、去向和作育关联。选择“幼鸽”会恢复存棚。解除来源关联后才能删除被引用的作育记录。

## 安装与升级

- **Windows x64 MSI** 内置 Java 25，从开始菜单或桌面启动 Guiyu。程序使用独立的 WebView2 窗口，无需命令行或外部浏览器。关闭窗口即可退出。若缺少运行时，请安装 [WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。数据位于 %LOCALAPPDATA%\Guiyu\data。便携版迁移请先退出程序并备份，将旧 data 文件夹复制到 %LOCALAPPDATA%\Guiyu 下，再启动安装版。若已存在数据库请勿直接覆盖。MSI 与便携版不会自动同步。

- **Android** 需要 Android 8.0 及以上和可用的现代 Android System WebView。直接安装 Guiyu.apk，旧版请使用相同签名覆盖安装。不要卸载旧版或清除应用数据。SQLite 位于应用私有目录，血统书 PDF 无法作为数据库备份。本版无整库导出或云恢复。
- **Windows x64** 将便携包完整解压到可写文件夹，双击 start.cmd，保留运行窗口。浏览器地址为 http://127.0.0.1:8788/ 。关闭窗口停止服务。升级前先关闭旧版并备份 data 文件夹。将旧 data 文件夹复制到新版 start.cmd 旁边，再启动新版。
- 首次打开时自动迁移旧档案，保留原环号、父母文本和备注。旧类别显示待补，修改时需选定类别并核对地区。升级后请勿交替运行新旧版本。

## 开发与验证

Windows 开发环境使用 Node.js 22、JDK 25 和 PowerShell。在仓库根目录执行以下命令。Windows 构建脚本从 Maven Central 下载缺少的驱动和 Gson，并校验 SHA-256。

~~~powershell
npm.cmd ci
npm.cmd run build
.\build-windows.ps1
.\start.cmd
~~~

构建安卓包时，将 Android SDK Build Tools 35 内容放在 sdk/android-15，将 API 35 的 android.jar 放在 sdk/android-35。先完成前端构建，再执行 build-android.ps1。首次构建自动生成签名，须单独安全备份 keys 目录。源码不含私钥，新签名无法直接覆盖现有安装。

在隔离的测试目录启动 Windows 程序后，另开终端执行 npm.cmd test。测试使用 Chrome，写入临时档案和图片，验证重复环、组合筛选、补全祖先、循环拦截、PDF、作育训赛和删除保护。可通过 PORT 环境变量指定测试服务端口。请勿在正式档案库上运行。

MSI 构建需要 PowerShell 7（STA）、.NET Framework 4.8、JDK 25 和 WiX Toolset 3.14.1。将 candle.exe 和 light.exe 加入 PATH，在完成 Windows 构建后运行 build-msi.ps1。若本机 Windows Installer 服务无法执行 ICE 校验，可显式使用 -AllowOfflineLink 重新链接，之后须单独验证安装包。

## 前端性能验证

运行 npm.cmd run build 后执行 npm.cmd run test:performance。测试在 Chrome 中模拟 4 倍 CPU 降速，默认生成 2,000 羽档案，可通过 BIRDS 环境变量调整。统计首屏、页面显示的档案数和三次环号查询耗时，并验证翻页、返回定位、跨页搜索和窄屏布局。使用模拟数据，不读写正式档案，不包含 Java、磁盘或 Android 桥接开销。

## 版本与来源

[需求规格及任务](https://github.com/114514071107/pigeon-book/issues/1) · [开源组件与许可](THIRD_PARTY.md)

<img src="Android-preview.png" width="300" alt="安卓档案首页">
