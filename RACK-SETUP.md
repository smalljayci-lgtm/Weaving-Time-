# 网页交互声音连接 VCV Rack

已配置的音架：`weaving-time-sound.vcv`。打开它，再启动 `node rack-bridge.cjs`，网页点击“连接 Rack”。音架使用已安装的 trowaSoft 和 Fundamental，自动接收 7000 端口，并通过 7002 端口回传混音信号供桥接验证。原音架备份在 `rack-original-backup.json`。

背景音乐仍在网页中播放。本机 Rack 负责交互音效；Cloudflare 普通访客仍使用网页音效。

1. Rack 安装 trowaSoft cvOSCcv，并添加到音架；设置接收 UDP 端口为 `7000`。
2. 在本目录执行 `node rack-bridge.cjs`。桥接仅监听本机 `127.0.0.1:8787`。
3. 在网页控制台执行 `SilkAudio.connectRack()`。浏览器如询问本地网络访问，请允许。桥接连接成功后才会关闭网页交互音效，背景音乐保持原样。
4. cvOSCcv 配置以下 OSC 地址，连接相应 CV 输出至音源。桥接成功只代表数据能发送，需在 Rack 内接线和选择音频输出后才能出声。

| 地址 | 数值 | 用途 |
| --- | --- | --- |
| `/silk/pitch` | V/oct，以 C4 为零 | 触丝音高 |
| `/silk/velocity` | 0–10，80ms 后归零 | 触丝触发及力度 |
| `/silk/position` | 0–10 | 左右位置调制 |
| `/silk/weave` | 0–10 短脉冲 | 编织触发 |
| `/silk/tear` | 0–10 短脉冲 | 断丝触发 |
| `/silk/wind` | 0–10 短脉冲 | 风声包络触发 |

音源接法：音高 → VCO V/oct，触丝力度 → ADSR gate，VCO → VCF → VCA → AUDIO；ADSR → VCA CV。编织和断丝建议使用独立短包络的滤波噪声声部。最终音色需结合视频参考试听调整。

停止 Rack 模式：`SilkAudio.disconnectRack()`。请求失败时自动恢复网页交互音效。桥接不接收或上传摄像头和麦克风数据。
