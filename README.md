## 绿狐（原 Web Manager）

> 从 0.9.7 起，Web Manager（网页管理器）正式改名为**绿狐**。从旧版自动更新过来的话，菜单栏、程序坞和窗口里都会显示「绿狐」，但「应用程序」文件夹里的文件名还是「Web Manager」，想改的话退出 app 后在访达里直接重命名为「绿狐」即可；网站、账号、登录状态和保存的密码都不受影响。

一个 Mac 桌面端的多网站、多账号管理器。左侧管理网站和账号，右侧用**每个账号独立的浏览器环境**打开网站：同一个网站可以同时登录好几个号，Cookie 和登录状态互不影响，切换账号不用退出重登，关掉 app 再打开也还是登录状态。

![](docs/2-account-b-bob.png)

📖 **[详细使用说明（图文版）](docs/使用说明.md)**：安装、界面介绍、每个功能怎么用、更新卸载、数据位置、常见问题。

## 下载

到 [Releases](https://github.com/mozm-ctrl/web-manager/releases/latest) 页面下载：

| 电脑 | 下载哪个 | 系统要求 |
| --- | --- | --- |
| Mac（Apple 芯片和 Intel 芯片都可以） | `LvHu_x.x.x_universal.dmg`（0.9.6 及以前叫 `Web.Manager_x.x.x_universal.dmg`） | macOS 14 及以上 |

> 目前只提供 Mac 版。代码本身支持 Windows，但还没有在真机上测试，暂不提供 Windows 安装包。

## 安装

### Mac
1. 双击 `.dmg`，在弹出的窗口里把 **绿狐** 拖进「应用程序」。
2. 在访达侧栏点安装盘旁边的 ⏏ 推出安装盘（不推出的话启动台里会出现两个图标）。
3. 第一次打开时，系统会提示「无法验证开发者」或「已损坏」。这是因为安装包没有花钱做 Apple 签名，app 本身没有问题。放行方法二选一：
   - 「系统设置 → 隐私与安全性」拉到底部，点 **仍要打开**；
   - 或者在终端执行：`xattr -dr com.apple.quarantine "/Applications/绿狐.app"`
4. 第一次保存或查看账号密码时，系统可能会问是否允许访问钥匙串，输入电脑密码后点「始终允许」。每次打开 app 最多问两次（第一次查看时一次、第一次保存时一次），之后所有账号的查看、复制、编辑都不再问。

### 更新

从 0.8.0 开始，app 每次启动会检查一次新版本；从 0.8.6 开始，app 一直开着时也会每 4 小时检查一次，发现新版本时左下角「检查更新」旁边版本号的右上角会出现小红点（也可以随时点它手动检查，检查时会显示转圈）。有新版本时会弹窗显示版本号和更新说明，点「立即更新」后自动下载、校验签名、安装并重启。网站、账号、登录状态和保存的密码都会保留。

0.7.x 及更早的版本没有自动更新，需要手动下载最新版的 `.dmg` 覆盖安装一次，之后就能自动更新了。

## 使用说明

下面是简要步骤，完整说明见 [docs/使用说明.md](docs/使用说明.md)。

1. **添加网站**：点左上角 ＋，填名称和网址（比如 `GitHub`、`https://github.com`）。
2. **添加账号**：鼠标移到网站那一行，点右侧的 ＋，给账号起个备注名（比如「工作号」「生活号」）。一个网站可以加任意多个账号。
3. **登录**：点左侧某个账号，右边就会打开网站，在里面正常登录一次。之后点哪个账号就是哪个号，登录状态一直保留。
4. **多标签页**：打开账号后，网页上方有标签栏，＋ 新建标签，× 关闭。同一账号的标签页共享登录状态；网页里「在新窗口打开」的链接会变成这个账号的新标签页。
5. **浏览**：顶部有后退、前进、刷新、回首页按钮和地址栏，可以直接输入网址跳转。
   **检查元素**：在网页上点右键选「Inspect」，会打开网页检查器（Mac 自带的 Safari 网页检查器），可以看元素、样式、控制台、网络请求等；可以停靠在网页旁边，也可以放到单独的窗口里。
6. **记住账号密码**：鼠标移到账号上点 🔑（或打开网页后点工具栏上的 🔑），填写账号、密码、备注后保存。之后可以随时查看，点「显示」看密码，点「复制」粘贴到登录框。
   **小窗复制**：鼠标移到账号上点 👁，会弹出一个置顶的小窗口，显示账号和密码，各带一个「复制」按钮。小窗可以拖到登录框旁边，边看网页边复制粘贴。
7. **改名 / 删除**：网站点 ✎ 修改；账号的备注名在 🔑 里点「编辑」修改。点 ✕ 删除。删除账号会同时清除它的登录数据和保存的密码。
8. **下载文件**：网页里的下载（附件、导出报表等）直接存到「下载」文件夹，重名时自动加 ` (1)`、` (2)`，不会覆盖已有文件。工具栏右侧常驻一个 ⬇ 按钮（下载中会转圈，下载完成后显示红点），点开可以看到下载列表：点文件名用默认程序打开，点 🔍 在访达中显示。「清除记录」只清空列表，不删除文件。
9. **工具箱**：侧栏底部「检查更新」上方的「工具箱」点开会打开一个独立窗口（可拖到 app 窗口外面、随意拉大拉小），里面有：
   - **ENC 加解密**：与 `r2-body-crypto` 的 `main.go` 完全兼容（AES-256-GCM，12 字节随机 nonce 拼在密文前，输出 `ENC(base64(nonce ‖ 密文 ‖ 认证标签))`，不使用 AAD）。密钥支持 64 位 hex 或 base64（Std / RawStd / URL / RawURL），在任意一边输入，结果出现在另一边；默认是解密（左边密文、右边明文），点「解密 / 加密」或 ⇄ 可互换方向，结果可一键复制。密钥框默认显示为黑圈，点右边的小眼睛查看；「保存」可把当前密钥存进密钥库；填过的密钥会记在本机 app 本地存储里（加密保存），下次自动填上。加解密在界面里用 Web Crypto 完成，不经过网络。
   - **JSON 格式化**：粘贴 JSON 后可一键「格式化」（2 空格缩进）或「压缩」（单行），非法 JSON 会给出错误提示，结果可复制。左右两边都能直接编辑，支持颜色高亮、折叠和搜索（⌘F），几 MB 的大文件也可以。
   - **密钥库**：保存常用的 32 字节密钥，可新增、重命名、删除、复制，也可以在 ENC 工具里直接选一条已存的 key。保存时按粘贴的原样保存（hex 就显示 hex，base64 就显示 base64），不会改写成别的格式。密钥保存在 app 自己的本地存储里（localStorage，键名 `toolboxKeys`），不存系统钥匙串（所以不会弹密码框），与账号密码的 `vault` 分开，不写入 `sites.json`。列表默认遮蔽显示（`••••`），点「显示明文」才可查看和复制；写入本地存储时会加密（应用内置密钥的 AES-GCM，在终端或数据文件里看不到明文）。

![](docs/5-tabs.png)

![](docs/4-credential.png)

## 主要用到的技术

| 部分 | 用了什么 | 作用 |
| --- | --- | --- |
| 应用框架 | [Tauri 2](https://tauri.app/)（Rust） | 创建窗口、把网页嵌进窗口、调用系统功能 |
| 界面 | React + TypeScript + Vite | 左侧网站/账号列表、标签栏、对话框 |
| 网页引擎 | 系统自带的 WebKit（Safari 的引擎） | 显示网页、保存 Cookie |
| 账号隔离 | `WKWebsiteDataStore` 独立数据仓库（macOS 14+） | 每个账号一份 Cookie / LocalStorage，互不干扰 |
| 密码保存 | [keyring](https://crates.io/crates/keyring)：macOS 钥匙串 | 由系统加密保存账号密码 |

因为网页引擎用的是系统自带的，安装包只有几 MB。

### 账号隔离原理

网站靠浏览器里存的 Cookie 认出「你是谁」。普通浏览器里一个网站只有一份 Cookie，所以登录第二个号会把第一个顶掉。这个 app 给每个账号分配一个固定编号（UUID），再用这个编号向系统网页引擎申请一个独立的数据仓库。每个账号的网页只能读写自己的仓库，所以对网站来说，就像是几台不同电脑上的浏览器。

### 数据存在哪里

所有数据只在本机，不会上传：

| 内容 | 位置 |
| --- | --- |
| 网站和账号列表（不含密码） | `~/Library/Application Support/com.mozm.webmanager/sites.json` |
| 每个账号的 Cookie 和网页缓存 | `~/Library/WebKit/com.mozm.webmanager/` |
| 保存的账号密码 | 钥匙串（服务 `com.mozm.webmanager`，账户 `vault`） |
| 工具箱密钥库 | 应用本地存储 `~/Library/WebKit/com.mozm.webmanager/WebsiteData/Default/…/LocalStorage/localstorage.sqlite3`（键名 `toolboxKeys`，加密保存，不存钥匙串） |
| 工具箱记住的当前 ENC 密钥 | 应用本地存储（同上文件，键名 `toolboxAesKey`，加密保存） |
| 网页里下载的文件 | `~/Downloads`（「下载」文件夹） |

直接删除 app 不会删除这些数据。想彻底清理，先在 app 里把网站逐个删除（✕，会连同账号的登录数据和密码一起删除），再把 app 删掉即可。

## 已知限制

- 只隔离登录状态，**不隔离 IP 和设备特征**。风控严格的平台（电商、社交媒体等）仍可能识别出多个账号属于同一个人。
- Mac 需要 macOS 14 及以上，更低版本无法隔离账号。
- 依赖弹窗回传结果的第三方登录（部分「用 Google / 微信登录」）可能无法完成，可以改用账号密码登录。
- 标签页不会在重启后恢复（登录状态会保留）；打开的标签页都常驻内存，开很多会变卡。
- 账号密码只能查看和复制，不会自动填写；查看前不需要额外验证。
- 安装包未签名，首次打开需要手动放行（自动更新下载的新版本不需要再放行）。
- 下载不显示进度百分比，也不能暂停或取消；下载列表在 app 退出后清空。

## 从源码构建

需要 [Rust](https://rustup.rs/)、Node.js 20+、pnpm 9+，以及 [Tauri 的系统依赖](https://tauri.app/start/prerequisites/)（Mac 只需 Xcode Command Line Tools）。

```bash
pnpm install
pnpm tauri dev      # 开发模式运行
pnpm tauri build    # 打包当前平台的安装包
```

Mac 通用包（Intel + Apple 芯片）：

```bash
rustup target add x86_64-apple-darwin aarch64-apple-darwin
pnpm tauri build --target universal-apple-darwin
```

代码也能在 Mac 上交叉编译 Windows 版（未在真机测试，不随 Release 发布）：需要 `cargo install cargo-xwin`，以及 PATH 里有 `clang-cl`、`lld-link`、`llvm-lib`、`llvm-rc`。

```bash
rustup target add x86_64-pc-windows-msvc
pnpm tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --no-bundle
```

### 发布新版本（带自动更新）

> ⚠️ **不要修改 `tauri.conf.json` 里的 `identifier`（`com.mozm.webmanager`）。** 网站和账号列表（`~/Library/Application Support/com.mozm.webmanager/sites.json`）、每个账号的登录数据（`~/Library/WebKit/com.mozm.webmanager/`）和钥匙串里的密码都按这个标识存放，改了之后新版本会读不到用户原来的数据，看起来就像全部丢失。
>
> 同样不要更换 `plugins.updater.pubkey`：已安装的 app 只接受用对应私钥签名的更新包，换了公钥（或丢了私钥）之后，老用户就收不到自动更新，只能手动下载安装。

1. 把 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json` 里的版本号改成新版本（必须比已发布的大）。
2. 运行 `scripts/release-mac.sh "这次的更新说明"`。它会打包通用版，用 `~/.tauri/web-manager.key` 签名（私钥密码从钥匙串条目 `web-manager-updater-key` 读取），并在 `release/v版本号/` 生成 4 个文件：`.dmg`、`.app.tar.gz`、`.app.tar.gz.sig`、`latest.json`。
3. 在 GitHub 新建 Release，标签 `v版本号`，把这 4 个文件全部上传，直接发布（不要选草稿或预发布）。已安装的 app 检查的是 `releases/latest/download/latest.json`，也就是最新正式 Release 里的 `latest.json`。

签名私钥和密码只保存在发布用的电脑上，不在仓库里；丢了就无法再发布自动更新，务必备份到密码管理器。

`ci/release.yml` 是 GitHub Actions 工作流，可以在 GitHub 的 Mac 机器上打包并挂到 Release。启用方法：把它复制到 `.github/workflows/release.yml`，并在仓库 Secrets 里添加 `TAURI_SIGNING_PRIVATE_KEY`（私钥文件内容）和 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`，然后在 Actions 页面手动运行或推送 `v*` 标签。（目前本机的 GitHub 令牌没有 `workflow` 权限，所以还没有启用，发布走上面的本机脚本。）

### 代码结构

| 文件 | 内容 |
| --- | --- |
| `src-tauri/src/lib.rs` | 后端：账号 WebView、标签页、账号隔离、删除清理 |
| `src-tauri/src/store.rs` | 网站和账号列表的读写（`sites.json`） |
| `src-tauri/src/credentials.rs` | 账号密码读写系统钥匙串 |
| `src/keyStore.ts` | 工具箱密钥库（存在 app 本地存储里，不经过钥匙串） |
| `src/App.tsx`、`src/App.css` | 界面 |
| `src/Toolbox.tsx` | 工具箱界面（ENC 加解密、JSON 格式化、密钥库；在独立窗口中打开，可调整大小、拖到 app 外面） |
| `src/ToolText.tsx` | 工具箱的文本框（CodeMirror 编辑器，几 MB 的内容也能编辑；超长行滚出视野后只保留光标附近的文字，避免卡死；`patches/` 里给 `@codemirror/view` 打了补丁，修正超长行滚动时空白和卡死，升级该包时要一起检查） |
| `src/crypto.ts` | AES-256-GCM 加解密（与 `r2-body-crypto` 的 `main.go` 兼容） |
| `src/api.ts` | 界面调用后端的接口 |
| `scripts/release-mac.sh` | 本机打包发布（含自动更新文件） |
