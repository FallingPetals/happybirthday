# 生日星河 · 粉金浪漫生日网页

> 一封写给你的玫瑰金信封，拆开后是只为你点亮的粉金星河：3D 粒子爱心、八音盒生日歌、照片回忆相册、定制烟花文字。
>
> 专为车机自带浏览器与展厅大屏优化，同时也适配手机竖屏与桌面浏览器。
>
> 默认祝福对象：**TO · 亲爱的媛媛**；默认落款：**爱你的天天**。

<p align="center">
  <img src="./docs/preview.jpg" alt="生日星河主画面预览" width="860" />
</p>

<p align="center">
  <img src="./docs/preview-gate.jpg" alt="信封开场预览" width="420" />
  &nbsp;&nbsp;
  <img src="./docs/preview-letter.jpg" alt="拆开信封后的信纸界面预览" width="420" />
</p>

<p align="center">
  <img src="./docs/preview-fireworks.jpg" alt="生日烟花秀预览" width="420" />
</p>

<p align="center">
  <img src="./docs/preview-memory.jpg" alt="照片回忆相册预览（示意照片）" width="860" />
</p>

<p align="center"><sub>照片相册预览中的图片为自动生成的示意色块，不是真实照片。</sub></p>

## 功能亮点

- **3D 星河爱心**：精细画质下由 3 万颗粉金粒子组成，采用「单层明亮金色轮廓 + 通透的平滑粒子表面」的清爽结构，内部去掉实心粉色渐变填充，正反两面都保持通透干净，不再有同心嵌套线条；同时保留立体厚度、心跳律动和闪烁星尘。周围有更丰盛的星云、五旋臂银河、星尘光环和不断升腾的 3D 爱心。
- **点击水波纹联动**：鼠标或触屏点击时，除了迸发星光粒子，还会从落点扩散出一圈光波，沿爱心、轨道光环、星尘银河、背景星与 3D 升腾爱心一路传导，被扫过的粒子会向外推涌、起伏并瞬间变亮；可连续点击叠加多圈波纹。
- **更浪漫的爱的元素**：画面中有 52 颗 3D 升腾爱心、42 颗 CSS 漂浮爱心与 28 颗星光、每行祝福前的小爱心，以及签名旁的跳动脉搏心。
- **模拟手写**：祝福文案会按「抬头 → Happy Birthday → 生日快乐 → 每行祝福 → 落款 → 尾注」的顺序逐字出现，并带有流动的笔尖光标。
- **Three.js 3D 信封开场**：初始画面由 Three.js 实时渲染——深酒红与玫瑰金纸面、金箔描边、立体火漆爱心印章、浮雕金心、纸张纹理与柔和悬浮视差。轻触后火漆弹落并闪光，立体封盖沿顶部折线翻开，信纸（当前开场界面）从信封口向上滑出展开；随后轻触「轻触开启」进入星河。整体支持键盘回车开启；`prefers-reduced-motion` 或 WebGL2 不可用时会自动使用轻量 CSS 信封降级方案。
- **开场仪式**：信纸上轻触「轻触开启」，自动请求全屏并解锁生日音乐，粒子从星河旋涡聚成爱心，随后右侧文案像手写一样逐个浮现。
- **一键切换形态**：爱心可以散成旋转星河，再聚回爱心；也可以拖拽旋转、双指/滚轮缩放。
- **八音盒版《生日快乐》**：使用 Web Audio 实时合成旋律、暖色和弦与琶音，不依赖任何音频文件；支持一键静音。
- **照片回忆相册**：在页面里上传照片即可生成拍立得风格封面流；可以在本机浏览器持久保存，也可以把照片放进 `public/photos/` 随网页预置部署。
- **生日烟花秀**：3 → 2 → 1 倒计时后，烟花与星火在夜空中拼出你定制的文字（默认「生日快乐」），再配上英文题字与落款。
- **祝福随时可改**：页面右上角「祝福」可以修改抬头、标题、祝福正文、落款、烟花文字、尾注与相册标题，保存后立刻生效并自动记忆。
- **车机全屏友好**：大字号排版、大触控按钮、控制栏默认收起、全屏按钮、横竖屏两种构图、自动申请屏幕常亮（Wake Lock）。
- **离线自包含**：字体、脚本、样式全部打包在站点内，不引用任何 CDN、在线字体或外部音频。
- **兼容性兜底**：WebGL2 不可用或图形上下文丢失时，自动切换到 Canvas 2D 轻量画面，其它功能照常工作。

## 技术框架

| 模块 | 实现 |
| --- | --- |
| 构建 | Vite 6，`base: './'`，产物相对路径，可部署在任意子目录 |
| 3D 场景 | Three.js 0.170 + 自定义 GLSL 点精灵粒子 + 四分之一分辨率轻量 Bloom + 程序化夜空合成 |
| 2D 兜底 | 原生 Canvas 2D 粒子爱心，保留全部主流程与交互 |
| 音乐 | Web Audio 实时合成八音盒音色与暖色垫底，无音频文件依赖 |
| 烟花秀 | 独立 Canvas 2D：倒计时、火箭、牡丹/圆环/垂柳/爱心烟花、粒子文字汇聚 |
| 照片 | 本地选图 → Canvas 裁切为 4:5 JPEG → IndexedDB 持久化；DOM 封面流 + 3D CSS 变换 |
| 字体 | Fontsource 本地打包 Great Vibes 与站酷小薇（ZCOOL XiaoWei） |
| 部署 | GitHub Actions → GitHub Pages 自动构建部署 |

> 技术思路参考了开源作品 [zwxll/galaxy-christmas-tree](https://github.com/zwxll/galaxy-christmas-tree) 的 Vite + Three.js 粒子场景与车机全屏方向。本项目为独立的生日主题实现：场景、着色器、音乐合成、照片相册、烟花秀与文案均为重新编写，未使用原项目的图片、音频或代码素材。

## 本地运行

需要 Node.js 20（或 18+，推荐 20）。

```bash
# 项目已带 .npmrc，默认使用 npmmirror 国内源
npm install

# 本地开发：http://127.0.0.1:5173
npm run dev

# 生产构建与本地预览：http://127.0.0.1:4173
npm run build
npm run preview
```

如果你不在国内网络环境，或 npmmirror 无法访问，可以临时切换回官方源：

```bash
npm install --registry=https://registry.npmjs.org/
```

### 在手机上预览本地页面

手机与电脑连同一个 Wi-Fi，然后让开发服务器监听局域网：

```bash
npm run dev -- --host 0.0.0.0
```

用手机浏览器打开终端里显示的 `http://<电脑局域网 IP>:5173/`。若无法访问，请检查电脑防火墙是否放行 5173 端口。

## 个性化：换成你们的专属内容

### 方式一：在页面里直接改（推荐，最省事）

1. 打开页面，点击信封拆开，再点击信纸上的「轻触开启」进入主画面。
2. 点击右上角「设置」展开控制栏，再点击「祝福」。
3. 修改抬头称呼、落款、祝福正文、烟花文字等，点击「保存并预览」。
4. 内容会保存在当前浏览器的 `localStorage` 中，下次打开自动恢复。

> 注意：这种保存只对当前设备、当前浏览器有效。如果你希望所有设备（尤其是车机）打开都是新内容，请使用方式二，改默认值后重新部署。

### 方式二：修改默认内容（随网页发布）

打开 [`src/config.js`](./src/config.js)，修改 `DEFAULT_CONTENT`：

```js
export const DEFAULT_CONTENT = {
  to: 'TO · 亲爱的媛媛',
  enTitle: 'Happy Birthday',
  title: '生日快乐',
  lines: [
    '愿你眼里有星辰，心中有暖阳',
    '愿所有美好，都如约而至',
    '往后的每一个生日，我都想陪你过',
  ],
  signature: '爱你的天天',
  note: '今天，只为你闪耀',
  fireworkText: '生日快乐',
  memoryTitle: '我们的时光',
};
```

修改后重新 `npm run build` 并部署即可。`lines` 最多四行，每行会在页面上单独成段。

> 小提示：如果当前浏览器之前用「祝福」保存过内容，它会优先于 `src/config.js` 的默认值。想看到新默认值，请在页面里打开「祝福」→「恢复默认」→「保存并预览」，或清除该站点的浏览器数据。

## 照片回忆

照片有两种加入方式，可以混合使用：

### A. 在页面里添加（只保存在这台设备）

进入「回忆」，点击「＋ 添加照片」，选择图片即可。照片会被压缩、裁切成 4:5 后存入当前浏览器的 IndexedDB，不会上传到服务器。

- 每台设备最多保存 12 张本机照片。
- 支持常见图片格式；HEIC 需要先转成 JPG/PNG。
- 「清空本机照片」需要点两次确认，不会删除预置照片。
- 因为数据只在本机，**在电脑上传的照片不会自动出现在车机上**。如果要在车机直接展示同一批照片，请用下面的预置方式。

### B. 预置照片（随网页部署，所有设备一致）

1. 把照片放进 `public/photos/`，例如 `public/photos/1.jpg`、`public/photos/2.jpg`。
2. 在 [`src/config.js`](./src/config.js) 中设置：

```js
export const PRESET_PHOTOS = [
  'photos/1.jpg',
  'photos/2.jpg',
  'photos/3.jpg',
];
```

3. 重新构建并部署。

建议：

- 使用 4:5 竖图（如 1200 × 1500），页面会自动裁切居中。
- 单张尽量控制在 1MB 以内，网页会加载更快。
- 路径使用相对路径（详见 [`public/photos/README.md`](./public/photos/README.md)），不要写成 `C:\...` 或外链。

## 部署到 GitHub Pages（自动构建）

项目已内置 GitHub Actions 工作流：[`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)。

当前部署仓库：[FallingPetals/happybirthday](https://github.com/FallingPetals/happybirthday)  
部署地址：<https://fallingpetals.github.io/happybirthday/>

### 第 1 步：推送代码到仓库

仓库已准备好，之后在项目目录更新并推送即可：

```bash
git add .
git commit -m "update birthday page"
git push -u origin main
```

### 第 2 步：开启 GitHub Pages

打开仓库的 **Settings → Pages → Build and deployment**：

- **Source** 选择 **GitHub Actions**。
- 不需要选分支，也不需要手动运行构建；之后每次推送到 `main`，工作流会自动构建并部署。

保存后，推送代码或手动在 **Actions** 里运行一次 `Deploy to GitHub Pages`。等待工作流变绿，页面就会出现在：

```text
https://fallingpetals.github.io/happybirthday/
```

后续如果绑定自定义域名，在 **Settings → Pages → Custom domain** 中填写即可，Vite 的相对资源路径无需修改。

### 常见部署问题

- **Actions 报错 `npm ci` 失败**：确认 `package-lock.json` 已一起提交。工作流会用官方 npm 源安装依赖。
- **Pages 404**：确认仓库 Settings → Pages 的 Source 已设为 GitHub Actions，并且 `deploy` job 已成功。
- **资源路径错误**：项目使用 `base: './'`，不需要修改仓库名或子路径；请确认没有把 `index.html` 里的资源改成以 `/` 开头的绝对路径。
- **页面无法在车机上访问**：GitHub Pages 在国内网络 / 车机网络下可能有访问波动。可以换一个网络重试，或把 `dist/` 部署到国内可访问的静态托管 / Gitee Pages。Gitee Pages 的开通条件与可用性以平台当前政策为准，可能需要实名认证，建议先在 Gitee 仓库确认 Pages 服务入口。

### 手动部署 / 其他静态托管

```bash
npm run build
```

把生成的 `dist/` 目录整体上传到任意静态站点根目录（GitHub Pages 分支部署、对象存储、Nginx 等）即可。`dist/` 内全部是相对路径，部署在子目录也能正常工作。

## 车机（理想 i6）使用说明

1. 在车机浏览器打开部署后的网址。
2. 点击信封拆开，再点击「轻触开启」——页面会同时尝试进入全屏并开启生日音乐。如果车机浏览器弹出全屏/音频权限提示，请允许。
3. 打开后默认是粉金粒子爱心；控制栏默认收起，点击右上角「设置」展开后可以：
   - 暂停/继续自动摆动
   - 重播开场动画
   - 让爱心散成星河 / 重新聚成爱心
   - 打开照片回忆
   - 播放烟花秀
   - 切换画质（流畅 / 标准 / 精细）
   - 全屏 / 退出全屏
   - 编辑祝福
   - 收起控制栏（点「收起」或按 `H` 可再次收起）
4. 音乐图标始终保留在右上角，可随时静音/恢复。
5. 建议横屏观看。如果浏览器没有自动进入全屏，右上角「全屏」按钮仍可手动切换。

- 拖拽画面：旋转视角
- 双指捏合 / 滚轮：缩放
- 轻点 / 触摸画面：撒落星光，并激起沿爱心与银河传播的水波纹
- 进入全屏后的隐藏彩蛋：右上角「回忆」和「烟花秀」最出片

如果在某些老旧浏览器中 3D 初始化失败，页面会自动切到轻量 2D 画面。也可以手动强制体验 2D：

```text
https://<你的网址>/?fallback=1
```

其它可用参数：

| 参数 | 作用 |
| --- | --- |
| `?fallback=1` | 强制使用 Canvas 2D 轻量场景 |
| `?quality=low` / `medium` / `high` | 临时指定开场画质（不覆盖已保存的画质设置） |
| `?debug=1` | 在控制台输出帧率日志，并暴露 `window.__birthdayDebug` 方便调试 |

## 画质与性能

| 画质 | 爱心粒子 | 星尘 | 背景星 | 轨道光环 | 3D 升腾爱心 | Bloom |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 流畅 | 8,000 | 2,000 | 700 | 500 | 20 | 关闭 |
| 标准 | 16,000 | 3,400 | 1,100 | 900 | 36 | 开启 |
| 精细（默认） | 30,000 | 6,000 | 1,900 | 1,500 | 52 | 开启 |

默认画质已设为「精细」；画质选择会记忆在当前浏览器中。3D 画布会根据设备像素比和画质限制内部渲染分辨率，避免车机 GPU 过载。若车机性能较弱，建议先切到「流畅」。

## 键盘快捷键

| 按键 | 功能 |
| --- | --- |
| `Space` | 暂停 / 继续自动摆动 |
| `R` | 重置视角 |
| `X` | 爱心 ↔ 星河 |
| `G` | 打开照片回忆 |
| `B` | 播放烟花秀 |
| `F` | 切换全屏 |
| `M` | 音乐开 / 关 |
| `H` | 展开 / 收起控制栏 |
| `Esc` | 退出弹窗、照片预览、回忆或烟花秀 |

## 兼容性说明

- **3D**：需要 WebGL2；若不支持或上下文丢失，会自动降级到 Canvas 2D。
- **全屏**：兼容标准 Fullscreen API 与 `webkit` / `ms` 前缀；iOS Safari 不支持网页元素全屏时会优雅降级并给出提示。
- **车机适配**：`100dvh` + 回退高度、安全区 `env(safe-area-inset-*)`、触控友好的 44px 左右按钮、自动保持屏幕常亮（浏览器支持 Wake Lock 时）。
- **构建目标**：Vite 构建降级到 ES2018 / Chrome 70，尽量兼容较旧车机 Chromium。
- **资源自包含**：无任何外链脚本、字体、音频；照片全部本地处理。
- **响应式**：宽屏为左爱心、右文案构图；竖屏或接近方形时为上文下爱心构图；矮屏自动收起按钮文字和次要文案。

> 实际车机浏览器版本、屏幕比例与性能各有差异。本页已在桌面 Edge/Chromium 与移动端视口下完成自动化检查；上线后建议在目标车机上再做一次「全屏 + 音乐 + 回忆 + 烟花」完整走查。

## 自动化测试

```bash
npm test
```

当前包含 13 个纯函数单元测试：

- 内容清洗、空值回退、敏感长度截断、本地存储损坏恢复
- 祝福分行与默认值恢复
- 音频乐谱结构、循环长度、音高与频率换算
- 照片 4:5 居中裁切几何计算

## 项目结构

```text
.
├─ .github/workflows/deploy.yml   # GitHub Pages 自动部署
├─ docs/                          # README 预览图
├─ public/
│  ├─ .nojekyll                   # 关闭 GitHub Pages 的 Jekyll 处理
│  ├─ favicon.svg
│  └─ photos/README.md            # 预置照片目录说明
├─ src/
│  ├─ main.js                     # 应用入口、UI 状态与事件
│  ├─ config.js                   # 默认祝福词、画质、主题色、预置照片
│  ├─ content.js                  # 祝福内容清洗/持久化
│  ├─ scene3d.js                  # Three.js 场景、粒子着色器与 Bloom
│  ├─ envelope3d.js               # Three.js 立体信封、火漆印与拆封动画
│  ├─ scene2d.js                  # Canvas 2D 兼容降级
│  ├─ audio.js                    # Web Audio 生日歌与音效
│  ├─ memory.js                   # 照片回忆覆盖层与封面流
│  ├─ photos.js                   # 照片裁切、压缩与 IndexedDB
│  ├─ finale.js                   # 2D 烟花秀与粒子文字
│  └─ style.css                   # 全部界面样式
├─ tests/                         # Node 内置测试运行器的单元测试
├─ index.html
├─ package.json
├─ package-lock.json
├─ vite.config.js
└─ README.md
```

## 隐私

这个页面没有后端、没有统计、没有外部请求。你在页面里上传的照片只保存在当前设备的浏览器（IndexedDB）中；你编辑的祝福文字只保存在当前浏览器的 `localStorage` 中。部署到 GitHub Pages 时，代码和预置资源会公开在仓库中，请不要把不想公开的私密照片直接提交到公开仓库。

## 版权与许可

- 代码采用 [MIT License](./LICENSE)。
- 字体 [Great Vibes](https://fontsource.org/fonts/great-vibes) 与 [ZCOOL XiaoWei](https://fontsource.org/fonts/zcool-xiaowei) 通过 Fontsource 打包，遵循各自 SIL Open Font License。
- 参考作品 [zwxll/galaxy-christmas-tree](https://github.com/zwxll/galaxy-christmas-tree) 仅作为技术方向参考，未复制其代码与素材。
