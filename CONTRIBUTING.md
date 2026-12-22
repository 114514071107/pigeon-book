# 参与开发

在 Windows 上安装 Node.js 22.20 或更新的 22.x、JDK 25、PowerShell 7、Chrome。克隆后运行 npm.cmd ci 和 npm.cmd test。测试服务使用临时目录与随机端口，包含一万羽模拟数据和旧库迁移。界面改动再运行 npm.cmd run test:performance。打包步骤见 [README](README.md)。

提交前检查 git diff --cached，排除数据库、真实照片、签名密钥与构建目录。PR 请写明对应 Issue、测试结果、数据兼容性和未测试的平台。新依赖需更新第三方说明与随包许可。自动构建的 APK 使用一次性签名，不能覆盖正式版。
