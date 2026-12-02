# 把「浪花抓抓」嵌入另一个网页

推荐用 **iframe** 嵌入。游戏是完整独立的前端应用，带全屏固定布局、ES Module import map、WebGL 场景和本地存储，用 iframe 可以避免和父页面的 CSS/JS 互相影响。

项目里已经带了一个可直接打开的示例：  
`http://127.0.0.1:4173/embed-demo.html`

---

## 1. 先让游戏能通过 URL 访问

游戏需要从 HTTP/HTTPS 访问，不能直接双击 HTML 文件。

### 本地调试

```bash
cd 娃娃机
npm start
# 游戏：     http://127.0.0.1:4173/
# 嵌入示例： http://127.0.0.1:4173/embed-demo.html
```

### 放到你的网站里

把整个 `娃娃机/` 文件夹复制到你的网站静态目录，例如：

```text
public/
└─ games/
   └─ wave-catch/
      ├─ index.html
      ├─ styles.css
      ├─ config.js
      ├─ src/
      ├─ vendor/
      └─ assets/
```

然后游戏地址就是：

```text
https://your-site.com/games/wave-catch/
```

`index.html` 内部的资源路径都是相对路径，所以放在子目录也能正常工作。

> 如果你的网站是 HTTPS，游戏也必须是 HTTPS，否则浏览器会因为 mixed content 拒绝加载。  
> 静态托管时不会动态生成局域网二维码；二维码功能需要运行项目自带的 `serve.mjs`，或手动把 `config.js` 改成你的公开地址。

---

## 2. 最小 iframe 代码

```html
<iframe
  src="https://your-site.com/games/wave-catch/"
  title="浪花抓抓 WAVE CATCH"
  allow="fullscreen; autoplay; gamepad"
  allowfullscreen
  loading="lazy"
  style="width:100%; aspect-ratio:16/10; border:0; border-radius:24px;"
></iframe>
```

如果父页面和游戏在同一个域名下，也可以用相对路径：

```html
<iframe src="/games/wave-catch/" ...></iframe>
```

### 推荐的外层容器

```html
<div class="game-embed">
  <iframe
    src="https://your-site.com/games/wave-catch/"
    title="浪花抓抓 WAVE CATCH"
    allow="fullscreen; autoplay; gamepad"
    allowfullscreen
    loading="lazy"
  ></iframe>
</div>

<style>
  .game-embed {
    width: 100%;
    aspect-ratio: 16 / 10;
    min-height: 460px;
    overflow: hidden;
    border: 3px solid rgba(255, 255, 255, .9);
    border-radius: 24px;
    box-shadow: 0 24px 70px rgba(37, 90, 99, .22);
  }
  .game-embed iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }
  @media (max-width: 700px) {
    .game-embed {
      aspect-ratio: 9 / 16;
      min-height: 620px;
      border-radius: 18px;
    }
  }
</style>
```

不要在 iframe 上固定 `width="1200" height="800"`，否则在手机上会溢出。

---

## 3. 全屏按钮

```html
<button id="gameFullscreen" type="button">全屏试玩</button>
<iframe id="gameFrame" src="/games/wave-catch/" allow="fullscreen" allowfullscreen></iframe>

<script>
  document.getElementById('gameFullscreen').addEventListener('click', async () => {
    const frame = document.getElementById('gameFrame');
    try {
      await frame.requestFullscreen();
    } catch (e) {
      window.open('/games/wave-catch/', '_blank', 'noopener');
    }
  });
</script>
```

iframe 必须同时有 `allow="fullscreen"` 和 `allowfullscreen`。部分 iOS 浏览器对 iframe 全屏支持有限，建议保留“新窗口打开”作为兜底。

---

## 4. 和父页面通信（可选）

游戏会向父页面发送三个事件：

| 事件 | 触发时机 | 数据 |
| --- | --- | --- |
| `wave-catch:ready` | 游戏加载完成 | `name` |
| `wave-catch:started` | 玩家点“开始抓娃娃” | `coins` |
| `wave-catch:win` | 抓到娃娃 | `id`、`name`、`series`、`total` |

父页面监听示例：

```js
window.addEventListener('message', (event) => {
  // 建议校验来源，避免接收其他 iframe 的消息
  if (event.origin !== 'https://your-site.com') return;
  const data = event.data;
  if (!data || typeof data.type !== 'string') return;

  if (data.type === 'wave-catch:win') {
    console.log('抓到娃娃：', data.name, '累计：', data.total);
    // 例如：给你自己的积分系统加一笔、弹一个站内提示
  }
});
```

注意：消息以 `postMessage(..., '*')` 发送，父页面收到后应校验 `event.origin`。游戏目前不提供从父页面反向控制游戏的命令 API；如果要“父页面控制开始/投币”，需要再补一个命令通道。

---

## 5. React / Next.js 写法

```jsx
export function WaveCatchGame() {
  return (
    <div style={{ width: '100%', aspectRatio: '16 / 10', overflow: 'hidden', borderRadius: 24 }}>
      <iframe
        src="https://your-site.com/games/wave-catch/"
        title="浪花抓抓 WAVE CATCH"
        allow="fullscreen; autoplay; gamepad"
        allowFullScreen
        loading="lazy"
        style={{ display: 'block', width: '100%', height: '100%', border: 0 }}
      />
    </div>
  );
}
```

如果是 Next.js 把游戏放在 `public/games/wave-catch/`，iframe 地址可以直接用 `/games/wave-catch/`。

WordPress / Wix / Webflow 这类站点，用「自定义 HTML / Embed / Code」区块粘贴最小 iframe 代码即可。

---

## 6. 常见问题

### iframe 是空白 / 404
- 确认地址真的能单独打开，而不是只有 `index.html` 文件路径。
- 确认游戏和父页面都通过 HTTP/HTTPS 访问。
- 检查控制台是否有 `Mixed Content`、`X-Frame-Options`、`frame-ancestors` 报错。

### 父页面有 CSP
需要让游戏来源出现在：
- `frame-src`
- 以及游戏响应头里的 `Content-Security-Policy: frame-ancestors ...`（如果游戏被放在你自己的服务器上，检查服务器配置）。

当前项目自带的 `serve.mjs` 没有设置 `X-Frame-Options`，所以可以被 iframe 嵌入。

### 游戏能显示但摇杆/按钮没反应
- 检查 iframe 上面是否盖了父页面的透明元素。
- 不要给 iframe 设置 `pointer-events: none`。
- 尽量不要使用 `sandbox`；如果必须用，需要至少包含 `allow-scripts allow-same-origin allow-forms`，否则游戏模块和本地存储会失效。

### 没有声音
浏览器要求用户先交互。玩家在 iframe 内点击「开始抓娃娃」后才会初始化音频。

### 手机二维码扫不了
- 必须用 `npm start` 启动 Node 服务，才能把局域网地址写进 `config.js`。
- 手机和电脑必须在同一个 Wi-Fi。
- 如果嵌入在公网 HTTPS 页面里，二维码仍指向游戏服务器的局域网地址，适合同局域网演示；线上正式环境建议把二维码替换成你的公网游戏地址。

### 为什么不能只贴 `<script>` 和样式？
这个游戏使用了 ES Module import map、WebGL、全局全屏 CSS 和大量相对资源。直接塞进别的页面容易和父页面样式/脚本冲突。iframe 是最稳的集成方式；如果一定要在同一个 DOM 里无缝嵌入，需要把游戏重构成 Web Component / 独立根节点方案。

---

## 7. 本地验证

打开 `http://127.0.0.1:4173/embed-demo.html`，能正常开始、摇杆、下爪、连点、扫码，就说明嵌入方式可用。把示例中的 iframe `src` 换成你的真实游戏 URL 即可。
