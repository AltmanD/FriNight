# 本地 MP4 封装

`mp4-muxer.mjs` 是 `mp4-muxer@5.2.2` 发布包中未经修改的 `build/mp4-muxer.mjs`，仅在浏览器本地封装 WebCodecs 编码的 H.264/AAC 数据。作者 Vanilagy，MIT 许可见 [mp4-muxer-LICENSE.txt](mp4-muxer-LICENSE.txt)。不从 CDN 加载代码，不需要安装依赖。

- [来源](https://registry.npmjs.org/mp4-muxer/-/mp4-muxer-5.2.2.tgz) · [上游仓库](https://github.com/Vanilagy/mp4-muxer)
- npm 发布包完整性：`sha512-dhozjTywI0h2qFzeShagt8YYw811fh1XlwiDCE2f6Aeqf6xG2CyuShoSa5E0AZDO8pPF0JOZ3wOmWBNWIGdSpQ==`
- 模块 SHA-256（LF）：`d2c4c782f180c86ed30b1f5d9487a34a0d370bf9b4535285734ea187d38f9bb5`

上游已停止维护此独立模块，后继项目为 Mediabunny。此处固定版本以保持免构建运行；若更换封装器，需要重新验证有声、静音、首尾帧与固定帧率。
