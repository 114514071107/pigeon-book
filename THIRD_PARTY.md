# 开源组件与许可

归羽鸽档的业务代码和界面独立编写。开发前调研过 [Pigeon Planner](https://pigeonplanner.com/)，没有引入其代码或素材。没有使用参考 APK 的代码、图标或数据。

## 应用运行时

| 项目 | 版本 | 用途 | 许可 |
| --- | --- | --- | --- |
| [React、React DOM](https://github.com/facebook/react) | 19.3.1 | 两端界面 | MIT |
| [Scheduler](https://github.com/facebook/react/tree/main/packages/scheduler) | 0.28.0 | React 调度 | MIT |
| [Lucide React](https://github.com/lucide-icons/lucide) | 0.525.0 | 界面图标，含 Feather 来源说明 | ISC，部分 MIT |
| [@streamparser/json](https://github.com/juanjoDiaz/streamparser-json) | 0.0.26 | 分块读取 JSON 备份 | MIT，见 licenses/streamparser-json.txt |
| [Papa Parse](https://github.com/mholt/PapaParse) | 5.7.2 | CSV 读取和导出 | MIT，见 licenses/papaparse.txt |
| [Gson](https://github.com/google/gson) | 2.12.1 | Windows JSON 处理 | Apache-2.0 |
| [Xerial SQLite JDBC](https://github.com/xerial/sqlite-jdbc) | 3.50.3.0 | Windows 数据库驱动 | Apache-2.0，另附 Zentus 声明 |
| [SQLite](https://www.sqlite.org/copyright.html) | 随驱动或 Android 系统提供 | 两端本地数据库 | 公有领域 |
| [OpenJDK](https://openjdk.org/projects/jdk/25/) | 25 | Windows 精简运行时 | GPL-2.0 + Classpath Exception，详见运行时 legal 目录 |

Android 通过系统 WebView 渲染本地资源，直接调用系统 SQLite。Android SDK 和构建工具不随源码分发。

## 构建和测试

| 项目 | 版本 | 用途 | 许可 |
| --- | --- | --- | --- |
| [esbuild](https://github.com/evanw/esbuild) | 0.28.2 | 前端打包 | MIT |
| [Prettier](https://github.com/prettier/prettier) | 3.10.3 | 代码格式化 | MIT |
| [Playwright Core](https://github.com/microsoft/playwright) | 1.66.1 | Chrome 自动化测试 | Apache-2.0 |
| [google-java-format](https://github.com/google/google-java-format) | 1.27.0 | 开发期间格式化 Java 源码 | Apache-2.0 |

[许可证目录](licenses/)保留上游许可文本和版权声明。[Apache 2.0 全文](licenses/sqlite-LICENSE.txt)也适用于 Gson。Node 依赖的详细版本和校验值见 package-lock.json。上述许可各自适用于对应组件，项目自有代码采用 [GNU GPL 第 3 版](LICENSE)（GPL-3.0-only）。

Windows 安装包通过 JDK jpackage 和 [WiX Toolset 3.14.1](https://github.com/wixtoolset/wix3)（MS-RL）构建。WiX 用于打包，应用运行时无需另行安装。

Windows MSI 从 3.0.1 起使用 [Microsoft.Web.WebView2 SDK 1.0.3537.50](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3537.50) 的 WinForms、Core 和 x64 Loader。安装包附带微软许可文件 app/licenses/WebView2.txt。WebView2 Runtime 由系统提供。
