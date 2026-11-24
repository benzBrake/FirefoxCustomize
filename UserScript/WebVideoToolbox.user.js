// ==UserScript==
// @name               网页视频工具箱
// @name:zh-CN         网页视频工具箱
// @name:en            Web Video Toolbox
// @description        增强功能：按 Esc 键网页全屏播放视频，并提供截图、旋转、帧控制、去除播放限制等工具；手动打开嗅探面板后，可检测页面媒体资源（视频、音频、m3u8），支持预览、复制、下载。MSE 抓流与录屏为高级选项，可在面板中手动开启，默认关闭。
// @description:zh-CN  增强功能：按 Esc 键网页全屏播放视频，并提供截图、旋转、帧控制、去除播放限制等工具；手动打开嗅探面板后，可检测页面媒体资源（视频、音频、m3u8），支持预览、复制、下载。MSE 抓流与录屏为高级选项，可在面板中手动开启，默认关闭。
// @description:en     Enhanced Features: Press Esc to play videos in full-screen webpage mode, with tools for screenshotting, rotation, frame control and removal of playback restrictions. Open the media sniffer panel to detect media resources (video, audio, m3u8) with preview, copy and download. MSE capture and screen recording are advanced options, disabled by default and can be enabled from the panel.
// @namespace          https://github.com/benzBrake/FirefoxCustomize
// @author             Ryan
// @version            3.1.2
// @match              *://*/*
// @run-at             document-end
// @icon               data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNCAxNCI+Cgk8ZyBmaWxsPSJub25lIj4KCQk8cGF0aCBmaWxsPSIjZDdlMGZmIiBkPSJNMTIuODIgMy43NUwxMCA1VjMuNWExIDEgMCAwIDAtMS0xSDEuNWExIDEgMCAwIDAtMSAxdjdhMSAxIDAgMCAwIDEgMUg5YTEgMSAwIDAgMCAxLTFWOWwyLjgyIDEuMjVhLjUuNSAwIDAgMCAuNjgtLjQ3VjQuMjJhLjUuNSAwIDAgMC0uNjgtLjQ3IiAvPgoJCTxwYXRoIHN0cm9rZT0iIzQxNDdkNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBkPSJNMTIuODIgMy43NUwxMCA1VjMuNWExIDEgMCAwIDAtMS0xSDEuNWExIDEgMCAwIDAtMSAxdjdhMSAxIDAgMCAwIDEgMUg5YTEgMSAwIDAgMCAxLTFWOWwyLjgyIDEuMjVhLjUuNSAwIDAgMCAuNjgtLjQ3VjQuMjJhLjUuNSAwIDAgMC0uNjgtLjQ3IiAvPgoJPC9nPgo8L3N2Zz4K
// @license            MIT
// @grant              GM_xmlhttpRequest
// @grant              GM_registerMenuCommand
// @grant              GM_getValue
// @grant              GM_setValue
// @grant              unsafeWindow
// ==/UserScript==

// Ryan 修改并维护，基于《Web 视频浏览助手》。
// 原作者：冻猫、RyomaHan、YeSilin、RunningCheese
// 上游：https://greasyfork.org/scripts/584377


(function () {
  "use strict";

  const gv = {
    // 状态标记
    isFull: false,
    useCssFullscreen: false,
    autoCheckCount: 0,

    // 播放器相关
    player: null,
    playerChilds: [],
    playerParents: [],
    backControls: null,
    interceptor: null,
    videoOverlayContainer: null,
    videoOverlayOriginalParent: null,

    // 页面结构备份
    backHtmlId: "",
    backBodyId: "",

    // 滚动与交互状态
    scrollTop: 0,
    scrollLeft: 0,
    scrollFixTimer: null,

    // 按钮配置与元素
    btnText: {},
    btnFullscreenToggle: null,
    btnHelperToggle: null,
    btnWebFullscreen: null,
    leftBtn: null,
    rightBtn: null,
    buttonPlayer: null,

  };

  // 各站点播放器规则
  const html5Rules = {
    "www.bilibili.com": {
      player: ["#bilibiliPlayer"],
      fullscreen: [".bpx-player-ctrl-web"],
    },
    "v.qq.com": {
      player: ["#player-container"],
      fullscreen: [".txp_btn_fake"],
    },
    "www.youtube.com": {
      player: ["#ytd-player"],
    },
    "x.com": {
      player: ["video"],
    },
    "www.twitch.tv": {
      player: [".player"],
    },
    "www.huya.com": {
      player: ["#videoContainer"],
    },
    "www.douyu.com": {
      player: ["#js-player-video-case"],
    },
    "www.douyin.com": {
      player: [".xg-video-container video"],
    },
    "www.acfun.cn": {
      player: ["#ACPlayer"],
      fullscreen: [".fullscreen-web"],
    },
    "www.miguvideo.com": {
      player: ["#mod-player"],
    },
    "www.yy.com": {
      player: ["#player"],
    },
    "v.huya.com": {
      player: ["#video_embed_flash>div"],
    },
    "*weibo.com": {
      player: ["video"],
      fullscreen: ["#videoFull"],
    },
    "china.nba.cn": {
      player: ["video"],
    },
  };

  // 通用播放器选择器
  const generalPlayerRules = [
    ".dplayer",
    ".video-js",
    ".jwplayer",
    "[data-player]",
    ".art-video-player", // Artplayer.js
  ];

  // 视频常被站点放进 iframe 播放（如 123av.com 的跨域 player frame）：
  // 顶层文档里既没有 <video>，也收不到 iframe 内部的鼠标事件，
  // 所以不再在子框架里直接退出，改为让每个框架各自服务自己文档中的播放器。
  const isTopFrame = window.top === window.self;

  if (navigator.language.toLocaleLowerCase() == "zh-cn") {
    gv.btnText = {
      download: "下载视频",
      webFullscreen: "网页全屏",
      helper: "辅助工具",
      helperTooltip: "打开视频辅助工具（旋转/截图/帧控制/限制）",
    };
  } else {
    gv.btnText = {
      download: "Download",
      webFullscreen: "Web Fullscreen",
      helper: "Tools",
      helperTooltip: "Open video tools (rotate/capture/frame/limit)",
    };
  }

  // 工具函数
  const tool = {

    isNearFullscreen(element, tolerance = {}) {
      const { size = 20, top = 10, left = 20, bottom = 1, right = 1, center = 20 } = tolerance;
      const client = tool.getClient();
      const rect = element.getBoundingClientRect();
      const isWidthClose = Math.abs(client.width - rect.width) <= size;
      const isHeightClose = Math.abs(client.height - rect.height) <= size;
      const isTopAligned = rect.top <= top;
      const isLeftAligned = rect.left <= left;
      const isBottomVisible = rect.bottom <= client.height + bottom;
      const isRightVisible = rect.right <= client.width + right;
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const isCentered =
        Math.abs(centerX - client.width / 2) <= center && Math.abs(centerY - client.height / 2) <= center;
      return (
        (isWidthClose || isHeightClose) &&
        isTopAligned &&
        isLeftAligned &&
        isBottomVisible &&
        isRightVisible &&
        isCentered
      );
    },

    getScroll() {
      return {
        left: document.documentElement.scrollLeft || document.body.scrollLeft,
        top: document.documentElement.scrollTop || document.body.scrollTop,
      };
    },

    getClient() {
      return {
        width: document.compatMode == "CSS1Compat" ? document.documentElement.clientWidth : document.body.clientWidth,
        height:
          document.compatMode == "CSS1Compat" ? document.documentElement.clientHeight : document.body.clientHeight,
      };
    },

    addStyle(css) {
      const style = document.createElement("style");
      style.className = "maximize-video-style";
      style.appendChild(document.createTextNode(css));
      document.head.appendChild(style);
      return style;
    },

    matchRule(str, rule) {
      return new RegExp("^" + rule.split("*").join(".*") + "$").test(str);
    },

    createButton(id, title, clickHandler) {
      const btn = document.createElement("tbdiv");
      btn.id = id;
      btn.title = title;
      if (typeof clickHandler === "function") {
        btn.onclick = clickHandler;
      }
      document.body.appendChild(btn);
      return btn;
    },

    triggerNativeButton(type) {
      const hostname = document.location.hostname;
      for (let domain in html5Rules) {
        const ruleSet = html5Rules[domain];
        if (
          tool.matchRule(hostname, domain) &&
          ruleSet.hasOwnProperty(type) &&
          Array.isArray(ruleSet[type]) &&
          ruleSet[type].length > 0
        ) {
          for (let selector of ruleSet[type]) {
            const nativeBtn = document.querySelector(selector);
            if (nativeBtn) {
              nativeBtn.click();
              return true;
            }
          }
          break;
        }
      }
      return false;
    },
    debounce(fn, delay = 300) {
      let timer = null;
      return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => {
          fn.apply(this, args);
        }, delay);
      };
    },

    isFirefox() {
      return navigator.userAgent.toLowerCase().includes("firefox");
    },

    createVideoEventInterceptor() {
      let video = null;
      let isPlaying = null;
      const handlers = [];
      const onPlaying = () => {
        isPlaying = true;
      };
      const onPause = () => {
        isPlaying = false;
      };
      const blockClick = (e) => {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (isPlaying === null) {
          isPlaying = video.currentTime > 0 && video.readyState > 2;
        }
        isPlaying ? PLAY_LIMIT.rawPause(video) : video.play();
      };
      const onDoubleClick = (e) => {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (document.fullscreenElement) {
          document.exitFullscreen();
        } else {
          video.requestFullscreen();
        }
      };

      let toggleFlag = false;
      let cooling = false;
      const onMouseMove = (e) => {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (tool.isFirefox()) {
          if (cooling) return;
          if (toggleFlag) {
            if (video.volume === 0) {
              video.volume += 0.0000001;
            } else {
              video.volume -= 0.0000001;
            }
          } else {
            if (video.volume === 1) {
              video.volume -= 0.0000001;
            } else {
              video.volume += 0.0000001;
            }
          }
          toggleFlag = !toggleFlag;
          cooling = true;
          setTimeout(() => {
            cooling = false;
          }, 500);
        }
      };
      const adjustVolume = (e) => {
        e.stopImmediatePropagation();
        e.preventDefault();
        const delta = Math.sign(e.deltaY);
        const step = 0.1;
        video.volume = Math.max(0, Math.min(1, video.volume - delta * step));
      };
      const captureBlockedEvents = [
        "mouseenter",
        "mouseleave",
        "visibilitychange",
        "pointerdown",
      ];
      const registerBlockers = (events, useCapture) => {
        events.forEach((event) => {
          const handler = (e) => {
            e.stopImmediatePropagation();
            e.preventDefault();
          };
          document.addEventListener(event, handler, useCapture);
          handlers.push({ event, handler, useCapture });
        });
      };
      return {
        intercept(target) {
          if (!target || target.nodeName !== "VIDEO") return;
          if (video) this.restore();
          video = target;
          isPlaying = null;
          video.addEventListener("playing", onPlaying);
          video.addEventListener("pause", onPause);
          video.addEventListener("click", blockClick, true);
          video.addEventListener("dblclick", onDoubleClick, true);
          document.addEventListener("mousemove", onMouseMove, true);
          video.addEventListener("wheel", adjustVolume, { passive: false, capture: true });
          registerBlockers(captureBlockedEvents, true);
        },
        restore() {
          if (!video) return;
          video.removeEventListener("playing", onPlaying);
          video.removeEventListener("pause", onPause);
          video.removeEventListener("click", blockClick, true);
          video.removeEventListener("dblclick", onDoubleClick, true);
          document.removeEventListener("mousemove", onMouseMove, true);
          video.removeEventListener("wheel", adjustVolume, true);
          handlers.forEach(({ event, handler, useCapture }) => {
            document.removeEventListener(event, handler, useCapture);
          });
          handlers.length = 0;
          video = null;
          isPlaying = null;
        },
      };
    },


  };

  const setButton = {
    init() {
      if (!document.getElementById("btn-download-toggle")) {
        init();
      }
      if (tool.isNearFullscreen(gv.player)) {
        this.hide();
        return;
      }
      this.show();
    },

    show() {
      const needsLocate =
        gv.buttonPlayer !== gv.player ||
        !gv.btnFullscreenToggle.classList.contains("visible");

      gv.player.removeEventListener("mouseleave", handle.leavePlayer, false);
      gv.player.addEventListener("mouseleave", handle.leavePlayer, false);

      if (!gv.isFull) {
        document.removeEventListener("scroll", handle.scrollFix, false);
        document.addEventListener("scroll", handle.scrollFix, false);
      }
      gv.btnFullscreenToggle.classList.add("visible");
      gv.btnHelperToggle.classList.add("visible");
      gv.btnWebFullscreen.classList.add("visible");
      if (needsLocate) {
        this.locate();
        gv.buttonPlayer = gv.player;
      }
    },

    hide() {
      gv.btnFullscreenToggle.classList.remove("visible");
      gv.btnHelperToggle.classList.remove("visible");
      gv.btnWebFullscreen.classList.remove("visible");
    },

    locate() {
      const rect = gv.player.getBoundingClientRect();
      const top = rect.top === 0 ? "0px" : rect.top - gv.btnFullscreenToggle.offsetHeight + "px";
      let right = rect.left + gv.player.offsetWidth;

      for (const button of [gv.btnWebFullscreen, gv.btnHelperToggle, gv.btnFullscreenToggle]) {
        const left = right - button.offsetWidth;
        button.style.top = top;
        button.style.left = left + "px";
        right = left - 1;
      }
    },
  };

  const handle = {
    getPlayer(e) {
      if (gv.isFull) return;

      const ignoreIds = ["btn-download-toggle", "btn-helper-toggle", "btn-web-fullscreen"];
      if (ignoreIds.includes(e.target.id)) return;

      const hostname = document.location.hostname;
      const elements = document.elementsFromPoint(e.clientX, e.clientY);

      for (let i in html5Rules) {
        if (tool.matchRule(hostname, i)) {
          for (let playerSelector of html5Rules[i].player) {
            for (let el of elements) {
              if (el.matches(playerSelector)) {
                gv.player = el;
                setButton.init();
                return;
              }
            }
          }
          break;
        }
      }

      for (let generalPlayerRule of generalPlayerRules) {
        for (let el of elements) {
          if (el.matches(generalPlayerRule)) {
            gv.player = el;
            setButton.init();
            return;
          }
        }
      }

      // 通用 video 检测：兼容竖屏视频（如社交媒体嵌入），并允许横屏或竖屏其一达到阈值
      const isVideoSizeOK = (el) =>
        (el.offsetWidth > 399 && el.offsetHeight > 159) ||
        (el.offsetWidth > 159 && el.offsetHeight > 399) ||
        (el.offsetWidth > 279 && el.offsetHeight > 279);
      for (let el of elements) {
        if (el.nodeName === "VIDEO" && isVideoSizeOK(el)) {
          gv.player = handle.findClosestVideoContainer(el) || el;
          gv.autoCheckCount = 1;
          setButton.init();
          return;
        }
      }

      switch (e.target.nodeName) {
        case "VIDEO":
        case "OBJECT":
        case "EMBED":
          if (isVideoSizeOK(e.target)) {
            gv.player = e.target;
            setButton.init();
            return;
          }
          break;
      }

      handle.leavePlayer(e);
    },

    findClosestVideoContainer(video, tolerance = 15) {
      if (!video || video.nodeName !== "VIDEO") return null;
      const candidates = [video];
      let current = video;
      let bestMatch = null;
      while (current.parentElement) {
        current = current.parentElement;
        const dw = Math.abs(video.offsetWidth - current.offsetWidth);
        const dh = Math.abs(video.offsetHeight - current.offsetHeight);
        if (dw < tolerance && dh < tolerance) {
          candidates.push(current);
          bestMatch = current;
        } else {
          break;
        }
      }
      gv.playerChilds = candidates;
      return bestMatch;
    },

    leavePlayer(e) {
      const { clientX, clientY } = e;
      const hoveredElements = document.elementsFromPoint(clientX, clientY);
      const buttons = [gv.btnFullscreenToggle, gv.btnHelperToggle, gv.btnWebFullscreen];
      for (const button of buttons) {
        if (!hoveredElements.includes(button)) {
          button.classList.remove("visible");
        }
      }
      if (!buttons.some((button) => hoveredElements.includes(button))) {
        gv.player?.removeEventListener("mouseleave", handle.leavePlayer, false);
        document.removeEventListener("scroll", handle.scrollFix, false);
      }
    },

    scrollFix() {
      clearTimeout(gv.scrollFixTimer);
      gv.scrollFixTimer = setTimeout(() => {
        setButton.locate();
      }, 20);
    },

    hotKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleMediaSpy();
        return;
      }
      if (e.key === "Escape" && gv.player) {
        e.preventDefault();
        e.stopImmediatePropagation();
        maximize.playerControl();
      }
    },

    openHelperTools() {
      // 已存在则不再创建
      if (document.getElementById("video-enhance-toolbar")) return;

      // 注入样式
      const styleSheet = document.createElement("style");
      styleSheet.textContent = `
.video-enhance-toolbar {
  position: fixed;
  z-index: 2147483648;
  transform: translateX(-50%);
  background: #3F7FEA;
  color: #fff;
  border-radius: 13px;
  padding: 12px 20px;
  min-height: 20px;
  line-height: 1.2;
  font-size: 14px;
  font-family: sans-serif;
  box-shadow: 0 2px 8px rgba(0,122,255,0.25), 0 0 0 0.5px rgba(0,122,255,0.1);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: move;
  user-select: none;
}
.video-enhance-btn {
  color: #fff;
  cursor: pointer;
  margin: 0 8px;
  text-decoration: none;
}
.video-enhance-btn:hover {
  color: #fff;
  text-decoration: none;
}
.video-enhance-btn.active,
.video-enhance-btn.active:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.video-enhance-separator {
  color: #fff;
  margin: 0 4px;
}
.video-notification {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  background: #3F7FEA;
  color: #fff;
  padding: 12px 18px;
  min-height: 20px;
  min-width: 180px;
  line-height: 1.2;
  border-radius: 13px;
  font-size: 14px;
  font-family: sans-serif;
  z-index: 2147483649;
  box-shadow: 0 2px 8px rgba(0,122,255,0.25), 0 0 0 0.5px rgba(0,122,255,0.1);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  white-space: nowrap;
 }`;
      document.head.appendChild(styleSheet);

      // 创建工具栏容器
      const toolbar = document.createElement("div");
      toolbar.id = "video-enhance-toolbar";
      toolbar.className = "video-enhance-toolbar";
      document.body.appendChild(toolbar);

      // 定位到视频播放界面的中间
      const mainVideo = findMainVideo();
      if (mainVideo) {
        const rect = mainVideo.getBoundingClientRect();
        const videoCenter = rect.left + rect.width / 2;
        toolbar.style.left = videoCenter + 'px';
        toolbar.style.top = (rect.top + rect.height * 0.05) + 'px';
      }

      // —— 辅助函数 ——
      function createToolbarButton(id, text, clickHandler) {
        const button = document.createElement("a");
        button.id = id;
        button.className = "video-enhance-btn";
        button.textContent = text;
        button.tabIndex = -1;
        button.onmousedown = function(e) { e.stopPropagation(); };
        button.onclick = clickHandler;
        return button;
      }

      function createSeparator() {
        const separator = document.createElement("span");
        separator.className = "video-enhance-separator";
        separator.textContent = "|";
        return separator;
      }

      function showNotification(message, duration) {
        const notification = document.createElement("div");
        notification.className = "video-notification";
        notification.textContent = message;
        toolbar.appendChild(notification);
        setTimeout(function () {
          if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
          }
        }, duration || 600);
      }

      function findMainVideo() {
        const videos = document.getElementsByTagName("video");
        if (videos.length === 0) {
          showNotification("未找到视频", 1000);
          return null;
        }
        if (videos.length === 1) return videos[0];

        let largestVideo = null;
        let largestArea = 0;
        for (let i = 0; i < videos.length; i++) {
          const video = videos[i];
          const rect = video.getBoundingClientRect();
          if (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.top < window.innerHeight &&
            rect.left < window.innerWidth &&
            rect.bottom > 0 &&
            rect.right > 0
          ) {
            const area = rect.width * rect.height;
            if (area > largestArea) {
              largestArea = area;
              largestVideo = video;
            }
          }
        }
        if (!largestVideo) {
          showNotification("未找到可见视频", 1000);
        }
        return largestVideo;
      }

      // 恢复视频被旋转/改尺寸前的原始样式
      function restoreVideo(video) {
        video.style.transform = "";
        if (!video.hasAttribute("data-original-dimensions")) return;
        const dims = JSON.parse(video.getAttribute("data-original-dimensions"));
        video.style.width = dims.width;
        video.style.height = dims.height;
        const container = video.parentElement;
        if (container && container !== document.body) {
          container.style.width = dims.containerWidth;
          container.style.height = dims.containerHeight;
        }
        video.removeAttribute("data-original-dimensions");
      }

      // —— 截图（备用方式：直接绘制失败时，通过 GM_xmlhttpRequest 获取视频数据） ——
      function saveScreenshot(dataURL) {
        const link = document.createElement("a");
        link.href = dataURL;
        link.download =
          (document.title || "video-capture") +
          "-" +
          new Date().getTime() +
          ".png";
        link.style.display = "none";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showNotification("截图已保存");
      }

      function captureVideoFrame(video) {
        // 先尝试直接绘制（同源视频可用）
        try {
          const canvas = document.createElement("canvas");
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataURL = canvas.toDataURL("image/png");
          saveScreenshot(dataURL);
          return;
        } catch (e) {
          // 直接绘制失败（canvas 被污染，如跨域视频），改用备用方式：GM_xmlhttpRequest 获取视频数据
          captureCrossOriginFrame(video);
        }
      }

      function captureCrossOriginFrame(video) {
        const url = video.currentSrc || video.src;
        if (!url || /^blob:|^data:/i.test(url)) {
          showNotification("截图失败: 无法获取视频地址", 1000);
          return;
        }
        const targetTime = video.currentTime;
        showNotification("正在获取视频帧...", 2000);

        const fetchVideo = (range) =>
          new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
              method: "GET",
              url: url,
              headers: range
                ? { Range: range, Referer: location.origin + "/" }
                : { Referer: location.origin + "/" },
              responseType: "blob",
              timeout: 60000,
              onload: (res) => {
                if (res.response && res.status >= 200 && res.status < 300) {
                  resolve({ blob: res.response, partial: res.status === 206 });
                } else {
                  reject(new Error("HTTP " + res.status));
                }
              },
              onerror: () => reject(new Error("网络错误")),
              ontimeout: () => reject(new Error("下载超时")),
            });
          });

        const drawFromBlob = (blob) =>
          new Promise((resolve, reject) => {
            const blobUrl = URL.createObjectURL(blob);
            const v = document.createElement("video");
            v.crossOrigin = "anonymous";
            v.muted = true;
            v.preload = "auto";
            v.src = blobUrl;
            let settled = false;
            const cleanup = () => {
              URL.revokeObjectURL(blobUrl);
              v.remove();
            };
            const fail = (msg) => {
              if (settled) return;
              settled = true;
              cleanup();
              reject(new Error(msg));
            };
            v.addEventListener("loadedmetadata", () => {
              const t = Math.max(0, Math.min(targetTime, (v.duration || 0) - 0.1));
              v.currentTime = t;
            });
            v.addEventListener("seeked", () => {
              if (settled) return;
              try {
                const canvas = document.createElement("canvas");
                canvas.width = v.videoWidth;
                canvas.height = v.videoHeight;
                canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
                const dataURL = canvas.toDataURL("image/png");
                settled = true;
                cleanup();
                resolve(dataURL);
              } catch (e) {
                fail(e.message);
              }
            });
            v.addEventListener("error", () => fail("视频加载失败"));
            // 部分数据无法定位（moov 不在开头）时 seek 不会完成，超时后放弃
            setTimeout(() => fail("无法定位视频帧"), 10000);
          });

        (async () => {
          try {
            // 先尝试只下载前 3MB（faststart 的 MP4 可定位到任意时间）
            let data;
            try {
              data = await fetchVideo("bytes=0-3145727");
            } catch (e) {
              data = await fetchVideo();
            }
            try {
              const dataURL = await drawFromBlob(data.blob);
              saveScreenshot(dataURL);
            } catch (e) {
              // 前 3MB 无法定位（moov 在文件末尾），下载完整视频
              if (data.partial && data.blob.size >= 3145728) {
                showNotification("正在下载完整视频...", 2000);
                const full = await fetchVideo();
                const dataURL = await drawFromBlob(full.blob);
                saveScreenshot(dataURL);
              } else {
                throw e;
              }
            }
          } catch (e) {
            showNotification("截图失败: " + e.message, 1000);
          }
        })();
      }

      function enterFrameControlMode(video) {
        if (!video.hasAttribute("data-original-state")) {
          video.setAttribute(
            "data-original-state",
            JSON.stringify({
              playing: !video.paused,
              rate: video.playbackRate,
            })
          );
          if (!video.paused) {
            PLAY_LIMIT.rawPause(video);
          }
        }

        if (!window.frameNavigationEnabled) {
          window.frameNavigationEnabled = true;
          document.addEventListener("keydown", function frameNavHandler(e) {
            if (!document.getElementById("video-enhance-toolbar")) {
              document.removeEventListener("keydown", frameNavHandler);
              window.frameNavigationEnabled = false;
              return;
            }
            const video = findMainVideo();
            if (!video) return;
            const frameTime = 1 / 30;
            if (e.key === "ArrowRight") {
              video.currentTime += frameTime;
              showNotification("前进 1 帧");
              e.preventDefault();
            } else if (e.key === "ArrowLeft") {
              video.currentTime -= frameTime;
              showNotification("后退 1 帧");
              e.preventDefault();
            } else if (
              e.key === "Escape" &&
              video.hasAttribute("data-original-state")
            ) {
              const originalState = JSON.parse(
                video.getAttribute("data-original-state")
              );
              if (originalState.playing) {
                video.play();
              }
              video.playbackRate = originalState.rate;
              video.removeAttribute("data-original-state");
              window.frameNavigationEnabled = false;
              document.removeEventListener("keydown", frameNavHandler);
              showNotification("已退出帧控制模式");
            }
          });
        }
      }

      // —— 按钮：旋转 ——
      const rotateButton = createToolbarButton("rotate-btn", "旋转", function () {
        const video = findMainVideo();
        if (!video) return;

        const currentDeg =
          parseInt((video.style.transform || "").match(/\d+/)?.[0]) || 0;
        const nextDegMap = { 0: 90, 90: 180, 180: 270, 270: 0 };
        const nextDeg = nextDegMap[currentDeg % 360] ?? 90;

        if (nextDeg === 0) {
          restoreVideo(video);
          showNotification("视频已恢复");
        } else {
          video.style.transform = "rotate(" + nextDeg + "deg)";
          if (nextDeg % 180 !== 0) {
            const videoWidth = video.offsetWidth;
            const videoHeight = video.offsetHeight;
            const container = video.parentElement;
            if (!video.hasAttribute("data-original-dimensions")) {
              video.setAttribute(
                "data-original-dimensions",
                JSON.stringify({
                  width: video.style.width,
                  height: video.style.height,
                  containerWidth: container.style.width,
                  containerHeight: container.style.height,
                })
              );
            }
            if (container && container !== document.body) {
              container.style.height = videoWidth + "px";
              container.style.width = videoHeight + "px";
            }
          }
          showNotification("视频已旋转 " + nextDeg + "°");
        }
      });

      // —— 按钮：帧退 / 帧进（单击 1 帧，双击 5 帧） ——
      function createFrameButton(id, text, dir) {
        const step = (frames) => {
          const video = findMainVideo();
          if (!video) return;
          enterFrameControlMode(video);
          video.currentTime += (dir * frames) / 30;
          showNotification((dir > 0 ? "前进" : "后退") + " " + frames + " 帧");
        };
        const btn = createToolbarButton(id, text, () => step(1));
        btn.addEventListener("dblclick", () => step(5));
        return btn;
      }
      const frameBackButton = createFrameButton("frame-back-btn", "帧退", -1);
      const frameForwardButton = createFrameButton("frame-forward-btn", "帧进", 1);

      // —— 按钮：截图 ——
      const captureButton = createToolbarButton(
        "capture-btn",
        "截图",
        function () {
          const video = findMainVideo();
          if (!video) return;
          captureVideoFrame(video);
        }
      );

      // —— 按钮：限制（切换解除播放限制） ——
      const limitButton = createToolbarButton("limit-btn", "限制", function () {
        PLAY_LIMIT.toggle(!PLAY_LIMIT.enabled);
        limitButton.classList.toggle("active", PLAY_LIMIT.enabled);
      });
      if (PLAY_LIMIT.enabled) limitButton.classList.add("active");

      // —— 按钮：面板（打开资源嗅探面板，等同 Ctrl+Esc） ——
      const menuButton = createToolbarButton("menu-btn", "面板", toggleMediaSpy);

      // —— 按钮：退出 ——
      const exitButton = createToolbarButton("exit-btn", "退出", function () {
        if (toolbar && toolbar.parentNode) {
          toolbar.parentNode.removeChild(toolbar);
        }
        if (styleSheet && styleSheet.parentNode) {
          styleSheet.parentNode.removeChild(styleSheet);
        }
        const videos = document.getElementsByTagName("video");
        for (let i = 0; i < videos.length; i++) {
          restoreVideo(videos[i]);
          if (videos[i].hasAttribute("data-original-state")) {
            const originalState = JSON.parse(
              videos[i].getAttribute("data-original-state")
            );
            if (originalState.playing) {
              videos[i].play();
            }
            videos[i].removeAttribute("data-original-state");
          }
        }
        window.frameNavigationEnabled = false;
        document.removeEventListener("keydown", escKeyHandler);
      });

      // 组装工具栏
      toolbar.appendChild(frameBackButton);
      toolbar.appendChild(createSeparator());
      toolbar.appendChild(captureButton);
      toolbar.appendChild(createSeparator());
      toolbar.appendChild(frameForwardButton);
      toolbar.appendChild(createSeparator());
      toolbar.appendChild(rotateButton);
      toolbar.appendChild(createSeparator());
      toolbar.appendChild(limitButton);
      toolbar.appendChild(createSeparator());
      toolbar.appendChild(menuButton);
      toolbar.appendChild(createSeparator());
      toolbar.appendChild(exitButton);

      // —— 拖拽 ——
      let isDragging = false;
      let dragOffsetX = 0;
      let dragOffsetY = 0;
      toolbar.addEventListener("mousedown", function (e) {
        isDragging = true;
        const rect = toolbar.getBoundingClientRect();
        dragOffsetX = e.clientX - rect.left;
        dragOffsetY = e.clientY - rect.top;
        toolbar.style.transform = "none";
        toolbar.style.left = rect.left + "px";
        toolbar.style.top = rect.top + "px";
        e.preventDefault();
      });
      document.addEventListener("mousemove", function (e) {
        if (isDragging && document.getElementById("video-enhance-toolbar")) {
          toolbar.style.left = e.clientX - dragOffsetX + "px";
          toolbar.style.top = e.clientY - dragOffsetY + "px";
        }
      });
      document.addEventListener("mouseup", function () {
        isDragging = false;
      });

      // —— ESC 双击退出 ——
      let escKeyPressTime = 0;
      let escKeyPressTimeout;
      function escKeyHandler(e) {
        if (e.key === "Escape" && !window.frameNavigationEnabled) {
          const currentTime = new Date().getTime();
          if (currentTime - escKeyPressTime < 500) {
            clearTimeout(escKeyPressTimeout);
            exitButton.onclick();
          } else {
            escKeyPressTime = currentTime;
            escKeyPressTimeout = setTimeout(function () {
              escKeyPressTime = 0;
            }, 500);
          }
        }
      }
      document.addEventListener("keydown", escKeyHandler);
    },


  };

  // ── 解除播放限制（面板开关，默认关闭）──
  const PLAY_LIMIT = {
    enabled: false,
    origPause: null,
    origHasFocus: null,
    handlers: null,
    timer: null,
    lastUserAction: 0,
    onUserAction: null,
    onPlay: null,
    onPauseEvent: null,

    toggle(on) {
      if (on === this.enabled) return;
      if (on) this.enable();
      else this.disable();
    },

    // 绕过拦截的原生暂停，供脚本自身的操作（工具栏暂停、逐帧播放等）使用
    rawPause(video) {
      const pause = this.origPause || HTMLMediaElement.prototype.pause;
      if (video) video.__playLimitUserPaused = true;
      return pause.apply(video, Array.prototype.slice.call(arguments, 1));
    },

    enable() {
      if (this.enabled) return;
      this.origPause = HTMLMediaElement.prototype.pause;
      this.origHasFocus = document.hasFocus;
      const origPause = this.origPause;
      const self = this;
      const noop = (e) => e.stopImmediatePropagation();
      this.handlers = { visibility: noop, pagehide: noop, blur: noop };

      const isMedia = (el) => !!el && (el.nodeName === "VIDEO" || el.nodeName === "AUDIO");
      // 原生控件栏的点击不会派发到页面，用「用户激活 + 指针悬停在媒体上」补充判断
      const userActivating = () => {
        try {
          return !!(navigator.userActivation && navigator.userActivation.isActive);
        } catch (err) {
          return false;
        }
      };
      const isUserPause = (media) => {
        if (Date.now() - self.lastUserAction < 800) return true;
        try {
          return userActivating() && media.matches(":hover");
        } catch (err) {
          return false;
        }
      };

      // 记录用户主动操作的时间，用于区分「用户想暂停」和「页面强制暂停」
      this.onUserAction = (e) => {
        if (e.type === "keydown") {
          const k = e.key;
          if (k !== " " && k !== "Spacebar" && k !== "Enter" && k !== "MediaPlayPause" && String(k).toLowerCase() !== "k") return;
        }
        self.lastUserAction = Date.now();
      };
      // 用户主动恢复播放时，清除「用户暂停」标记
      this.onPlay = (e) => {
        if (isMedia(e.target)) e.target.__playLimitUserPaused = false;
      };
      // 用户主动暂停（含原生控件）：标记该媒体，定时器不再强行播放
      this.onPauseEvent = (e) => {
        if (isMedia(e.target) && isUserPause(e.target)) e.target.__playLimitUserPaused = true;
      };

      const forceVisible = () => {
        Object.defineProperty(document, "hidden", {
          get: function () { return false; },
          configurable: true,
        });
        Object.defineProperty(document, "visibilityState", {
          get: function () { return "visible"; },
          configurable: true,
        });
        document.hasFocus = function () { return true; };
        document.dispatchEvent(new Event("visibilitychange"));
      };

      HTMLMediaElement.prototype.pause = function () {
        // 用户主动暂停（点击播放器、按空格等）：放行并标记
        if (isUserPause(this)) {
          this.__playLimitUserPaused = true;
          return origPause.apply(this, arguments);
        }
        // 页面因切后台、失焦等原因触发的暂停：拦截
      };
      document.addEventListener("pointerdown", this.onUserAction, true);
      document.addEventListener("keydown", this.onUserAction, true);
      document.addEventListener("play", this.onPlay, true);
      document.addEventListener("pause", this.onPauseEvent, true);
      document.addEventListener("visibilitychange", this.handlers.visibility, true);
      window.addEventListener("pagehide", this.handlers.pagehide, true);
      window.addEventListener("blur", this.handlers.blur, true);
      forceVisible();

      // 清除旧的用户暂停标记，避免重新开启后不再自动续播
      const olds = document.getElementsByTagName("video");
      for (let i = 0; i < olds.length; i++) olds[i].__playLimitUserPaused = false;

      this.timer = setInterval(() => {
        const vs = document.getElementsByTagName("video");
        for (let i = 0; i < vs.length; i++) {
          vs[i].style.willChange = "auto";
          // 只恢复非用户主动暂停的视频
          if (vs[i].paused && !vs[i].__playLimitUserPaused) vs[i].play().catch(function () {});
        }
      }, 2000);

      this.enabled = true;
      showToast("已解除视频播放限制");
    },

    disable() {
      if (!this.enabled) return;
      HTMLMediaElement.prototype.pause = this.origPause;
      delete document.hidden;
      delete document.visibilityState;
      document.hasFocus = this.origHasFocus;
      clearInterval(this.timer);
      this.timer = null;
      document.removeEventListener("pointerdown", this.onUserAction, true);
      document.removeEventListener("keydown", this.onUserAction, true);
      document.removeEventListener("play", this.onPlay, true);
      document.removeEventListener("pause", this.onPauseEvent, true);
      this.onUserAction = null;
      this.onPlay = null;
      this.onPauseEvent = null;
      const h = this.handlers;
      if (h) {
        document.removeEventListener("visibilitychange", h.visibility, true);
        window.removeEventListener("pagehide", h.pagehide, true);
        window.removeEventListener("blur", h.blur, true);
        this.handlers = null;
      }
      this.enabled = false;
      showToast("已恢复原始视频播放");
    },
  };

  const maximize = {
    playerControl() {
      if (!gv.player) {
        return;
      }

      if (!gv.useCssFullscreen && tool.triggerNativeButton("fullscreen")) {
        gv.isFull = !gv.isFull;
        this.edgeButtons(gv.isFull);
        return;
      }

      this.checkParent();
      if (!gv.isFull) {
        this.fullWin();

        if (gv.autoCheckCount > 0 && !tool.isNearFullscreen(gv.playerChilds[0])) {
          if (gv.autoCheckCount > 10) {
            for (let v of gv.playerChilds) {
              v.classList.add("videoToothbrush");
            }
            return;
          }
          const tempPlayer = handle.findClosestVideoContainer(gv.playerChilds[0]);
          gv.autoCheckCount++;
          maximize.playerControl();
          gv.player = tempPlayer;
          maximize.playerControl();
        } else {
          gv.autoCheckCount = 0;
        }
      } else {
        this.smallWin();
      }
    },

    edgeButtons(visible) {
      gv.leftBtn.style.display = visible ? "block" : "none";
      gv.rightBtn.style.display = visible ? "block" : "none";
    },

    checkParent() {
      if (gv.isFull) {
        return;
      }
      gv.playerParents = [];
      let full = gv.player;
      while ((full = full.parentNode)) {
        if (full.nodeName == "BODY") {
          break;
        }
        if (full.getAttribute) {
          gv.playerParents.push(full);
        }
      }
    },

    fullWin() {
      if (!gv.isFull) {
        document.removeEventListener("mouseover", handle.getPlayer, false);
        gv.backHtmlId = document.body.parentNode.id;
        gv.backBodyId = document.body.id;
        document.body.parentNode.id = "htmlToothbrush";
        document.body.id = "bodyToothbrush";

        if (gv.player.nodeName == "VIDEO") {
          gv.interceptor.intercept(gv.player);
          gv.videoOverlayOriginalParent = gv.player.parentNode;
          gv.videoOverlayContainer = document.createElement("div");
          gv.videoOverlayContainer.style.position = "fixed";
          gv.videoOverlayContainer.style.top = "0";
          gv.videoOverlayContainer.style.left = "0";
          gv.videoOverlayContainer.style.width = "100vw";
          gv.videoOverlayContainer.style.height = "100vh";
          gv.videoOverlayContainer.style.zIndex = "2147483646";
          gv.videoOverlayContainer.style.background = "black";
          gv.videoOverlayContainer.style.display = "flex";
          gv.videoOverlayContainer.style.alignItems = "center";
          gv.videoOverlayContainer.style.justifyContent = "center";
          gv.backControls = gv.player.controls;
          gv.player.controls = true;
          gv.player.classList.add("videoMigratorToothbrush");
          gv.videoOverlayContainer.appendChild(gv.player);
          document.body.appendChild(gv.videoOverlayContainer);
        } else {
          this.addClass();
        }

        gv.scrollTop = tool.getScroll().top;
        gv.scrollLeft = tool.getScroll().left;
        this.edgeButtons(true);
        setButton.hide();
      }
      gv.isFull = true;
      gv.useCssFullscreen = true;
    },

    addClass() {
      for (let v of gv.playerParents) {
        v.classList.add("parentToothbrush");
        if (getComputedStyle(v).position == "fixed") {
          v.classList.add("absoluteToothbrush");
        }
      }
      gv.player.classList.add("playerToothbrush");
      window.dispatchEvent(new Event("resize"));
    },

    smallWin() {
      document.body.parentNode.id = gv.backHtmlId;
      document.body.id = gv.backBodyId;
      if (gv.player.nodeName == "VIDEO") {
        gv.videoOverlayOriginalParent.appendChild(gv.player);
        gv.videoOverlayContainer.remove();
        gv.player.classList.remove("videoMigratorToothbrush");
        gv.player.controls = gv.backControls;
        gv.interceptor.restore();
      } else {
        for (let v of gv.playerParents) {
          v.classList.remove("parentToothbrush");
          v.classList.remove("absoluteToothbrush");
        }
        gv.player.classList.remove("playerToothbrush");
      }

      this.edgeButtons(false);

      document.addEventListener("mouseover", handle.getPlayer, false);
      window.dispatchEvent(new Event("resize"));
      gv.isFull = false;
      gv.useCssFullscreen = false;
      setTimeout(() => {
        window.scrollTo(gv.scrollLeft, gv.scrollTop);
      }, 0);
    },
  };

  // ── 媒体嗅探模块 ──
  let _mediaSpyPanel = null;
  const CFG = {
    scanInterval: 2000,
    uiId: "vmspy-panel",
    maxThreads: 16,
    maxRetries: 3,
    retryDelay: 1000,
  };

  // ── 高级选项持久化 ──
  // 跨页面记住 MSE 抓流选项，首次打开嗅探面板时应用
  const STORE = {
    get(key, def) {
      try {
        if (typeof GM_getValue === "function") return GM_getValue(key, def);
      } catch (e) {}
      try {
        const v = localStorage.getItem(key);
        return v === null ? def : v;
      } catch (e) {}
      return def;
    },
    set(key, val) {
      try {
        if (typeof GM_setValue === "function") {
          GM_setValue(key, val);
          return;
        }
      } catch (e) {}
      try {
        localStorage.setItem(key, String(val));
      } catch (e) {}
    },
  };

  function readFlag(key) {
    const v = STORE.get(key, false);
    return v === true || v === "true" || v === 1 || v === "1";
  }

  // ── Toast ──
  let toastEl = null;
  function showToast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "vmspy-toast";
      toastEl.style.cssText =
        "position:fixed;top:5%;left:50%;transform:translateX(-50%);background:#3F7FEA;color:#fff;padding:16px 18px;min-height:20px;min-width:180px;line-height:1.2;border-radius:13px;font-size:14px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity 0.25s ease;box-shadow:0 2px 8px rgba(0,122,255,0.25),0 0 0 0.5px rgba(0,122,255,0.1);box-sizing:border-box;display:flex;align-items:center;justify-content:center;";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.opacity = "1";
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => {
      toastEl.style.opacity = "0";
    }, 1200);
  }

  // ── 工具函数 ──
  const $ = {
    xhr(url, binary) {
      return new Promise((ok, fail) => {
        GM_xmlhttpRequest({
          method: "GET",
          url,
          headers: { "Referer": location.origin + "/" },
          responseType: binary ? "arraybuffer" : "text",
          timeout: 60000,
          onload: (r) => (r.status >= 200 && r.status < 300 ? ok(r.response) : fail(Error(`HTTP ${r.status}`))),
          onerror: fail,
          ontimeout: () => fail(Error("Timeout")),
        });
      });
    },

    wait(ms) {
      return new Promise((r) => setTimeout(r, ms));
    },

    el(tag, attrs, kids) {
      const e = document.createElement(tag);
      if (attrs)
        for (const [k, v] of Object.entries(attrs)) {
          if (k === "style" && typeof v === "object") Object.assign(e.style, v);
          else e.setAttribute(k, v);
        }
      if (kids) {
        (Array.isArray(kids) ? kids : [kids]).forEach((c) => {
          if (c instanceof Node) e.appendChild(c);
          else if (c != null) e.appendChild(document.createTextNode(String(c)));
        });
      }
      return e;
    },

    save(blob, fname) {
      if (!blob.size) return showToast("下载失败：文件大小为 0B");
      const u = URL.createObjectURL(blob);
      const a = $.el("a", { href: u, download: fname, style: { display: "none" } });
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(u);
      }, 30000);
    },

    fname(url) {
      const clean = url.split("?")[0];
      let n = clean.split("/").pop();
      if (!n || !n.trim() || n === "/") n = `video_${Date.now()}.mp4`;
      return decodeURIComponent(n);
    },

    // 页面标题清洗（下载文件名前缀）
    title() {
      const t = (document.title || "video").replace(/[\\/:*?"<>|]/g, "_").trim();
      return t.length > 80 ? t.slice(0, 80) : t;
    },

    saveName(url, ext) {
      if (!ext) {
        const clean = url.split("?")[0];
        const rawExt = clean.split(".").pop().toLowerCase();
        const skipExts = ["m3u8", "m3u"];
        ext = rawExt && rawExt.length <= 5 && rawExt !== clean && !skipExts.includes(rawExt) ? rawExt : "mp4";
      }
      return $.title() + "." + ext;
    },

    join(base, rel) {
      if (rel.startsWith("http")) return rel;
      if (rel.startsWith("/")) return new URL(base).origin + rel;
      return base.substring(0, base.lastIndexOf("/") + 1) + rel;
    },
  };

  // ── AES 解密 ──
  const AES = {
    hexToBuf(hex) {
      if (!hex) return null;
      hex = hex.replace(/^0x/i, "");
      const b = new Uint8Array(hex.length / 2);
      for (let i = 0; i < hex.length; i += 2) b[i / 2] = parseInt(hex.substring(i, i + 2), 16);
      return b;
    },
    ivForSeq(n) {
      const buf = new ArrayBuffer(16);
      new DataView(buf).setUint32(12, n, false);
      return new Uint8Array(buf);
    },
    async dec(data, key, iv) {
      try {
        const algo = { name: "AES-CBC", iv };
        const ck = await crypto.subtle.importKey("raw", key, algo, false, ["decrypt"]);
        return new Uint8Array(await crypto.subtle.decrypt(algo, ck, data));
      } catch (e) {
        return null;
      }
    },
  };

  // ── 事件总线 ──
  const HUB = {
    _: {},
    _pending: [],
    on(ev, fn) {
      (this._[ev] ||= []).push(fn);
      this._pending = this._pending.filter((p) => {
        if (p.ev === ev) {
          try { fn(p.data); } catch (e) {}
          return false;
        }
        return true;
      });
    },
    send(ev, data) {
      if (this._[ev] && this._[ev].length) {
        this._[ev].forEach((fn) => fn(data));
      } else {
        this._pending.push({ ev, data });
      }
    },
  };

  // ── 媒体类型规则（URL / MIME 共用）──
  const MEDIA_RULES = {
    m3u8: /\.m3u8($|\?)|application\/.*mpegurl/i,
    video: /\.(mp4|mov|m4v|webm|mkv|flv)($|\?)|video\/(mp4|quicktime|webm|x-msvideo|x-flv)/i,
    audio: /\.(mp3|wav|ogg|flac|aac|m4a|wma|opus|weba|oga|mid|midi|aiff|ape|amr)($|\?)|audio\/(mpeg|wav|ogg|flac|aac|x-m4a|webm|x-wav|basic)/i,
  };

  function classify(url) {
    for (const [type, re] of Object.entries(MEDIA_RULES)) {
      if (re.test(url)) return type;
    }
    return null;
  }

  // ── 网络嗅探 + DOM 扫描 ──
  class NetSpy {
    constructor() {
      this.seen = new Set();
    }

    boot() {
      this._wrapFetch();
      this._wrapXHR();
      this._hookPlay();
      this._scanDOM();
      this._watchDOM();
      setInterval(() => this._pollRes(), CFG.scanInterval);
    }

    _ignored(url) {
      if (!url || /^data:|^blob:/i.test(url) || /\.ts($|\?)/i.test(url)) return true;
      // 央视网 h5e/enc2 等加密流下载后会花屏，改用 fetchCctvVideoUrl 获取的未加密地址
      return isCctvBlocked(url);
    }

    check(url, ct) {
      if (!url || url.match(/^data:|^blob:|\.(png|jpg|jpeg|gif|css|js|woff|svg|ico)($|\?)/i)) return;
      if (isCctvBlocked(url)) return;
      const key = url.split("?")[0];
      if (this.seen.has(key)) return;
      ct = ct ? ct.toLowerCase() : "";
      for (const [type, re] of Object.entries(MEDIA_RULES)) {
        if (re.test(url) || re.test(ct)) {
          this.seen.add(key);
          HUB.send("found", { url, type });
          return;
        }
      }
    }

    _scanDOM() {
      const send = (url) => {
        if (!url || this._ignored(url)) return;
        HUB.send("found", { url, type: classify(url) || "audio" });
      };
      const scan = () => {
        document.querySelectorAll("video, audio").forEach((el) => {
          send(el.src);
          el.querySelectorAll("source").forEach((s) => send(s.src));
        });
        document.querySelectorAll("script").forEach((s) => {
          if (!s.textContent) return;
          const m = s.textContent.match(
            /https?:\/\/[^'"\s)]*\.(?:mp4|m3u8|mov|m4v|webm|mkv|flv|mp3|wav|ogg|flac|aac|m4a|wma|opus|weba|oga)[^'"\s)]*/gi
          );
          if (m)
            m.forEach((url) => {
              if (this._ignored(url)) return;
              const type = classify(url);
              if (type) HUB.send("found", { url, type });
            });
        });
      };
      if (document.readyState === "complete") scan();
      else window.addEventListener("load", scan, { once: true });
    }

    _watchDOM() {
      // 使用 Set 去重，避免短时间内重复扫描相同的 URL
      const scanCache = new Set();
      const emit = (url, fallback) => {
        if (!url || scanCache.has(url) || this._ignored(url)) return;
        scanCache.add(url);
        const type = classify(url) || fallback;
        if (type) HUB.send("found", { url, type });
      };
      const observer = new MutationObserver((mutations) => {
        scanCache.clear();
        mutations.forEach((m) => {
          m.addedNodes.forEach((node) => {
            if (node.nodeType !== 1) return;
            if (node.tagName === "SOURCE") {
              emit(node.src);
              return;
            }
            if (node.tagName === "VIDEO" || node.tagName === "AUDIO") emit(node.src, "audio");
            node.querySelectorAll?.("video, audio, source").forEach((el) => {
              emit(el.src, el.tagName === "SOURCE" ? null : "audio");
            });
          });
        });
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }

    _hookPlay() {
      const self = this;
      const hook = (proto) => {
        const orig = proto?.play;
        if (!orig) return;
        proto.play = function () {
          try {
            if (this.src && !self._ignored(this.src)) {
              const type = classify(this.src) || "audio";
              HUB.send("found", { url: this.src, type });
            } else {
              const s = this.querySelector("source");
              if (s && s.src && !self._ignored(s.src)) {
                const type = classify(s.src) || "audio";
                HUB.send("found", { url: s.src, type });
              }
            }
          } catch (e) {}
          return orig.call(this);
        };
        proto.play.toString = orig.toString.bind(orig);
      };
      hook(unsafeWindow.HTMLVideoElement?.prototype);
      hook(unsafeWindow.HTMLAudioElement?.prototype);
    }

    _wrapFetch() {
      const self = this;
      const _origFetch = unsafeWindow.fetch.bind(unsafeWindow);
      unsafeWindow.fetch = async function (...a) {
        const url = a[0] instanceof Request ? a[0].url : a[0];
        const res = await _origFetch(...a);
        try {
          const ct = res.headers.get("content-type");
          if (ct) self.check(url, ct);
        } catch (e) {}
        return res;
      };
    }

    _wrapXHR() {
      const self = this;
      // 不 extend 原生 XMLHttpRequest（有跨 realm 问题），直接用 prototype monkey-patch
      const proto = unsafeWindow.XMLHttpRequest.prototype;
      const _origOpen = proto.open;
      const spyHdl = Symbol("_vspy_hdl");
      const spyUrl = Symbol("_vspy_url");
      proto.open = function (method, url, ...a) {
        this[spyUrl] = url;
        if (typeof url === "string" && !url.startsWith("data:") && !url.startsWith("blob:")) {
          if (this[spyHdl]) {
            this.removeEventListener("readystatechange", this[spyHdl]);
          }
          const handler = function () {
            if (this.readyState !== 4) return;
            try {
              self.check(this.responseURL || this[spyUrl], this.getResponseHeader("content-type"));
            } catch (e) {}
          };
          this[spyHdl] = handler;
          this.addEventListener("readystatechange", handler);
        }
        return _origOpen.apply(this, [method, url, ...a]);
      };
    }

    _pollRes() {
      const entries = performance.getEntriesByType("resource");
      const start = this._lastPollIdx || 0;
      for (let i = start; i < entries.length; i++) {
        this.check(entries[i].name);
      }
      this._lastPollIdx = entries.length;
    }
  }

  // ── 写入器 ──
  class Sink {
    constructor() {
      this.chunks = [];
      this.size = 0;
    }

    async push(data) {
      if (data && data.length) {
        this.chunks.push(data);
        this.size += data.length;
      }
    }

    async done(fname) {
      if (this.size <= 1024) {
        showToast("下载失败：数据过小或内存不足");
        this.chunks = null;
        return;
      }
      const mimeMap = { ts: "video/mp2t", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" };
      const ext = fname.split(".").pop().toLowerCase();
      $.save(new Blob(this.chunks, { type: mimeMap[ext] || "video/mp4" }), fname);
      this.chunks = null;
    }
  }

  // ── HLS 下载 ──
  async function pullHLS(url, onProgress, sink) {
    onProgress(0);
    let text = await $.xhr(url);
    if (/#EXT-X-STREAM-INF/i.test(text)) {
      let best = { bw: 0, url: null };
      const lines = text.split("\n");
      for (let i = 0; i < lines.length - 1; i++) {
        const l = lines[i].trim();
        if (!l.startsWith("#EXT-X-STREAM-INF")) continue;
        const m = l.match(/BANDWIDTH=(\d+)/i);
        const bw = m ? parseInt(m[1]) : 0;
        const next = lines[i + 1]?.trim();
        if (next && !next.startsWith("#") && bw > best.bw) {
          best = { bw, url: $.join(url, next) };
        }
      }
      if (best.url) {
        url = best.url;
        text = await $.xhr(url);
      }
    }
    let keyUrl = null,
      ivHex = null,
      sequence = 0,
      initUrl = null;
    for (const raw of text.split("\n")) {
      const l = raw.trim();
      if (l.startsWith("#EXT-X-KEY")) {
        const method = (l.match(/METHOD=([^,\s]+)/) || [])[1];
        const uri = (l.match(/URI="([^"]+)"/) || [])[1];
        const iv = (l.match(/IV=(0x[\da-f]+)/i) || [])[1];
        if (/AES-?128/i.test(method) && uri) {
          keyUrl = $.join(url, uri);
          ivHex = iv || null;
        } else {
          keyUrl = null;
          ivHex = null;
        }
      } else if (l.startsWith("#EXT-X-MAP")) {
        const uri = (l.match(/URI="([^"]+)"/) || [])[1];
        if (uri) initUrl = $.join(url, uri);
      } else if (l.startsWith("#EXT-X-MEDIA-SEQUENCE")) {
        sequence = parseInt(l.split(":")[1]) || 0;
      }
    }
    const cleaned = text
      .replace(/^#(?!(EXTINF[^\n]*))[^\n]*/gm, "")
      .replace(/\n{2,}/g, "\n")
      .trim();
    const entries = cleaned.split("\n").filter((l) => l.trim());
    const segs = [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i].trim();
      if (/^#EXTINF/i.test(e) && i + 1 < entries.length) {
        const next = entries[i + 1].trim();
        if (next && !next.startsWith("#")) {
          segs.push({ url: $.join(url, next), key: keyUrl, iv: ivHex, seq: sequence++ });
        }
      }
    }
    if (!segs.length) {
      for (const e of entries) {
        const t = e.trim();
        if (t && !t.startsWith("#")) {
          segs.push({ url: $.join(url, t), key: keyUrl, iv: ivHex, seq: sequence++ });
        }
      }
    }
    if (!segs.length) throw Error("没有找到视频片段");
    const keyStore = new Map();
    const uniqKeys = [...new Set(segs.filter((s) => s.key).map((s) => s.key))];
    for (const ku of uniqKeys) {
      keyStore.set(ku, new Uint8Array(await $.xhr(ku, true)));
    }
    // 下载 fMP4 初始化段 (EXT-X-MAP) 并作为第一个 chunk 写入
    let isFmp4 = false;
    if (initUrl) {
      isFmp4 = true;
      const initData = await $.xhr(initUrl, true);
      if (initData) {
        await sink.push(new Uint8Array(initData));
      }
    }
    const N = segs.length;
    const MAX_THREADS = CFG.maxThreads;
    let cursor = 0,
      done = 0;
    const buf = new Map();
    let writeAt = 0;
    async function worker() {
      while (cursor < N) {
        const i = cursor++;
        const s = segs[i];
        let data = null;
        for (let attempt = 0; attempt <= CFG.maxRetries; attempt++) {
          try {
            let raw = await $.xhr(s.url, true);
            if (s.key) {
              const k = keyStore.get(s.key);
              if (k) {
                const ivBuf = s.iv ? AES.hexToBuf(s.iv) : AES.ivForSeq(s.seq);
                const dec = await AES.dec(raw, k, ivBuf);
                if (dec) raw = dec.buffer;
              }
            }
            data = raw;
            break;
          } catch (_) {
            if (attempt < CFG.maxRetries) await $.wait(CFG.retryDelay);
          }
        }
        buf.set(i, data ? new Uint8Array(data) : new Uint8Array(0));
        while (buf.has(writeAt)) {
          const chunk = buf.get(writeAt);
          buf.delete(writeAt);
          if (chunk.length) {
            await sink.push(chunk);
          }
          writeAt++;
        }
        done++;
        onProgress(Math.min(((done / N) * 100) | 0, 100));
      }
    }
    const t = Math.min(MAX_THREADS, N);
    await Promise.all(Array.from({ length: t }, () => worker()));
    return isFmp4;
  }

  // ── MP4 直链下载 ──
  async function pullMP4(url, onProgress, sink) {
    onProgress(0);
    const data = await $.xhr(url, true);
    await sink.push(new Uint8Array(data));
    onProgress(100);
  }

  // ── 预加载 hls.js ──
  let _hlsLoading = null;
  function ensureHls() {
    if (unsafeWindow.Hls && unsafeWindow.Hls.isSupported()) return Promise.resolve();
    if (_hlsLoading) return _hlsLoading;
    _hlsLoading = new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/hls.js@latest";
      s.onload = ok;
      s.onerror = fail;
      document.head.appendChild(s);
    });
    return _hlsLoading;
  }

  // ── 检测高清 ──
  async function checkHDByManifest(url) {
    const testText = (text) => {
      const m = text.match(/RESOLUTION=(\d+)x(\d+)/i);
      return m && Math.max(parseInt(m[1]), parseInt(m[2])) >= 1920;
    };
    try {
      const text = await $.xhr(url, false);
      if (testText(text)) return true;
      if (/#EXTINF/i.test(text) || /#EXT-X-TARGETDURATION/i.test(text)) {
        const base = url.substring(0, url.lastIndexOf("/") + 1);
        for (const name of ["index.m3u8", "master.m3u8", "playlist.m3u8"]) {
          if (url.endsWith("/" + name)) continue;
          try {
            const t = await $.xhr(base + name, false);
            if (testText(t)) return true;
          } catch (_) {}
        }
      }
    } catch (_) {}
    return false;
  }

  function probeVideoResolution(url) {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.playsInline = true;
      v.style.cssText =
        "position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;";
      const done = (isHD) => {
        v.removeAttribute("src");
        v.load();
        v.remove();
        resolve(isHD);
      };
      const timer = setTimeout(() => done(false), 8000);
      v.addEventListener(
        "loadedmetadata",
        () => {
          clearTimeout(timer);
          done(!!v.videoWidth && Math.max(v.videoWidth, v.videoHeight) >= 1920);
        },
        { once: true }
      );
      v.addEventListener(
        "error",
        () => {
          clearTimeout(timer);
          done(false);
        },
        { once: true }
      );
      document.body.appendChild(v);
      v.src = url;
    });
  }

  async function checkHD(url, type) {
    if (type === "m3u8") {
      const manifestResult = await checkHDByManifest(url);
      if (manifestResult) return true;
    }
    return await probeVideoResolution(url);
  }

  // ── 下载调度 ──
  async function startDownload(url, type, btnEl) {
    const origText = btnEl.textContent;
    let fname = $.saveName(url, /\.m3u8/i.test(url) ? "ts" : undefined);
    const sink = new Sink();
    const onProgress = (pct) => {
      btnEl.textContent = pct + "%";
    };
    try {
      if (type === "m3u8") {
        if (await pullHLS(url, onProgress, sink)) fname = fname.replace(/\.ts$/i, ".mp4");
      } else {
        await pullMP4(url, onProgress, sink);
      }
      await sink.done(fname);
      btnEl.textContent = origText;
    } catch (e) {
      console.error(e);
      btnEl.textContent = origText;
      if (e.message && (e.message.includes("403") || e.message.includes("Forbidden"))) {
        showToast("下载受限，在新标签页中打开");
        unsafeWindow.open(url, "_blank");
      } else {
        showToast(e.message || e);
      }
    }
  }

  // ── MSE 流捕获（高级选项，默认关闭）──
  // Hook MediaSource，捕获已传入 SourceBuffer 的二进制数据；关闭时还原原型并清空缓存
  class MSESpy {
    constructor() {
      this._items = new Map(); // mime → { mime, chunks, done }
      this._hooks = []; // { proto, addSB, eos }
      this.enabled = false;
    }

    start(silent) {
      if (this.enabled) return true;
      const protos = this._findProtos();
      if (!protos.length) {
        if (!silent) showToast("当前页面不支持 MSE");
        return false;
      }
      this._items.clear();
      this._hooks = [];
      const self = this;

      for (const proto of protos) {
        try {
          const origAddSB = proto.addSourceBuffer;
          const origEOS = proto.endOfStream;

          // Hook addSourceBuffer —— 拦截每次 appendBuffer 的数据
          proto.addSourceBuffer = function (mime) {
            const sb = origAddSB.call(this, mime);
            if (!self._items.has(mime)) {
              self._items.set(mime, { mime, chunks: [], done: false });
            }
            const track = self._items.get(mime);
            const origAppend = sb.appendBuffer;
            sb.appendBuffer = function (buf) {
              try {
                track.chunks.push(new Uint8Array(buf));
              } catch (e) {}
              return origAppend.call(this, buf);
            };
            return sb;
          };

          // Hook endOfStream —— 流结束时把已捕获的数据添加到面板
          proto.endOfStream = function (...a) {
            for (const [mime, track] of self._items) {
              if (!track.done && track.chunks.length) {
                track.done = true;
                HUB.send("found", { url: null, type: "mse", mseMime: mime });
              }
            }
            return origEOS.apply(this, a);
          };

          this._hooks.push({ proto, addSB: origAddSB, eos: origEOS });
        } catch (e) {}
      }

      this.enabled = this._hooks.length > 0;
      if (!this.enabled && !silent) showToast("当前页面不支持 MSE");
      return this.enabled;
    }

    stop() {
      if (!this.enabled) return;
      for (const { proto, addSB, eos } of this._hooks) {
        try {
          proto.addSourceBuffer = addSB;
          proto.endOfStream = eos;
        } catch (e) {}
      }
      this._hooks = [];
      this._items.clear();
      this.enabled = false;
    }

    _findProtos() {
      const scopes = [];
      try {
        if (unsafeWindow) scopes.push(unsafeWindow);
      } catch (e) {}
      scopes.push(window);
      const result = [];
      const seen = new Set();
      for (const scope of scopes) {
        let keys = [];
        try {
          keys = Object.getOwnPropertyNames(scope);
        } catch (e) {
          continue;
        }
        for (const key of keys) {
          let Ctor;
          try {
            Ctor = scope[key];
          } catch (e) {
            continue;
          }
          if (typeof Ctor !== "function") continue;
          let proto;
          try {
            proto = Ctor.prototype;
          } catch (e) {
            continue;
          }
          if (!proto || seen.has(proto)) continue;
          if (typeof proto.addSourceBuffer !== "function" || typeof proto.endOfStream !== "function") continue;
          // 只 Hook 自身实现了 addSourceBuffer 的原型，避免父子原型重复包装
          if (!Object.prototype.hasOwnProperty.call(proto, "addSourceBuffer")) continue;
          seen.add(proto);
          result.push(proto);
        }
      }
      return result;
    }

    // 获取已捕获的数据，供下载使用
    getData(mime) {
      const track = this._items.get(mime);
      if (!track || !track.chunks.length) return null;
      return new Blob(track.chunks, { type: mime.split(";")[0] });
    }
  }

  // ── 录屏（高级选项，默认关闭）──
  const REC = {
    active: false,
    mr: null,
    buffer: [],
    startTime: null,
    ext: ".mp4",
    codec: null,
    videoEl: null,
    btnEl: null,
    styleInjected: false,
  };
  const REC_CODECS = [
    'video/mp4; codecs="avc1.42E01E, mp4a.40.2"',
    'video/mp4; codecs="avc1.42E01E"',
    "video/mp4",
    "video/webm; codecs=vp8,opus",
    "video/webm; codecs=vp8",
    "video/webm",
  ];

  // 录制时给视频加跑马灯边框
  function ensureRecStyle() {
    if (REC.styleInjected) return;
    REC.styleInjected = true;
    const s = document.createElement("style");
    s.textContent =
      "@keyframes rec-run{0%{outline-color:#ff0000;box-shadow:0 0 8px 2px #ff0000}17%{outline-color:#ff8800;box-shadow:0 0 8px 2px #ff8800}33%{outline-color:#ffdd00;box-shadow:0 0 8px 2px #ffdd00}50%{outline-color:#00cc44;box-shadow:0 0 8px 2px #00cc44}67%{outline-color:#0088ff;box-shadow:0 0 8px 2px #0088ff}83%{outline-color:#8833ff;box-shadow:0 0 8px 2px #8833ff}100%{outline-color:#ff0000;box-shadow:0 0 8px 2px #ff0000}}.rec-border{outline-width:4px!important;outline-style:solid!important;outline-offset:-4px!important;border-radius:2px!important;animation:rec-run 2s linear infinite!important}";
    document.head.appendChild(s);
  }

  function toggleRecording() {
    if (REC.active) return stopRecording();
    startRecording();
  }

  function startRecording() {
    if (REC.active) return;
    const videos = [...document.querySelectorAll("video")];
    const video = videos.find((v) => !v.paused && v.readyState > 2) || videos[0];
    if (!video) {
      showToast("未找到视频元素");
      return;
    }
    const capture = video.captureStream || video.mozCaptureStream;
    if (typeof capture !== "function") {
      showToast("当前浏览器不支持录制该视频");
      return;
    }
    const stream = capture.call(video);
    if (!stream || !stream.getVideoTracks().length) {
      showToast("视频尚未开始播放，无法录制");
      return;
    }

    const mime = REC_CODECS.find((c) => MediaRecorder.isTypeSupported(c)) || "video/webm";
    const ext = mime.startsWith("video/mp4") ? ".mp4" : ".webm";

    ensureRecStyle();
    REC.buffer = [];
    REC.mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4e6, audioBitsPerSecond: 128e3 });
    REC.mr.ondataavailable = (e) => {
      if (e.data.size) REC.buffer.push(e.data);
    };
    REC.mr.onstop = () => {
      if (REC.buffer.length) {
        const dur = Math.floor((Date.now() - REC.startTime) / 1000);
        const durStr = `${String(Math.floor(dur / 3600)).padStart(2, "0")}-${String(Math.floor((dur % 3600) / 60)).padStart(2, "0")}-${String(dur % 60).padStart(2, "0")}`;
        const title = $.title();
        $.save(new Blob(REC.buffer, { type: REC.codec }), `${title}_${durStr}${REC.ext}`);
      }
      REC.buffer = [];
      REC.mr = null;
      REC.active = false;
      if (REC.videoEl) {
        REC.videoEl.classList.remove("rec-border");
        REC.videoEl = null;
      }
      if (REC.btnEl) {
        REC.btnEl.textContent = "录屏";
        REC.btnEl.classList.remove("recording");
      }
    };
    REC.mr.start(1000);
    REC.active = true;
    REC.startTime = Date.now();
    REC.codec = mime;
    REC.ext = ext;
    REC.videoEl = video;
    video.classList.add("rec-border");
    if (REC.btnEl) {
      REC.btnEl.textContent = "■ 停止";
      REC.btnEl.classList.add("recording");
    }
    showToast("录制已开始 " + (ext === ".mp4" ? "MP4" : "WebM"));
  }

  function stopRecording() {
    if (!REC.active) return;
    REC.active = false;
    if (REC.videoEl) {
      REC.videoEl.classList.remove("rec-border");
      REC.videoEl = null;
    }
    if (REC.mr && REC.mr.state !== "inactive") {
      try {
        REC.mr.stop();
      } catch (e) {}
    }
  }

  // 从 video 元素抓取当前帧，生成 JPEG DataURL
  function grabFrame(el) {
    const c = document.createElement("canvas");
    c.width = el.videoWidth || 320;
    c.height = el.videoHeight || 180;
    c.getContext("2d").drawImage(el, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  }

  // ── 面板 ──
  class Panel {
    constructor() {
      this.host = null;
      this.list = null;
      this.visible = false;
      this.listItems = [];
      this.itemMap = new Map();
      this.mseSpy = null;
      this.mseBtn = null;
      this.mseEnabled = readFlag("vmspy-mse");
      // 首次打开面板时恢复 MSE 抓流，需在播放器创建 SourceBuffer 前开启
      if (this.mseEnabled) {
        this.mseSpy = new MSESpy();
        // 恢复失败时静默降级，不清除全局设置，避免在不支持 MSE 的页面误关
        if (!this.mseSpy.start(true)) {
          this.mseEnabled = false;
          this.mseSpy = null;
        }
      }
      HUB.on("found", (d) => this.add(d));
    }

    mount() {
      if (document.getElementById(CFG.uiId)) return;

      this.host = $.el("div", {
        id: CFG.uiId,
        style: { position: "fixed", top: "20%", right: "15%", zIndex: 2147483646, display: "none" },
      });
      const root = this.host.attachShadow({ mode: "open" });

      const css = $.el("style");
      css.textContent = `
                :host { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 14px; color: #333; }
                .card {
                    width: 250px; background: #fff; border-radius: 8px; padding: 4px;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.25);
                    display: flex; flex-direction: column; overflow: hidden; max-height: 70vh;
                }
                .header {
                    display: flex; justify-content: space-between; align-items: center;
                    padding: 4px 10px; border-bottom: 1px solid #eee; margin-bottom: 4px;
                    cursor: move; user-select: none; flex-shrink: 0;
                }
                .header .title { font-size: 14px; color: #333; }
                .header .close {
                    cursor: pointer; color: #999; width: 20px; height: 20px;
                    display: flex; align-items: center; justify-content: center;
                    border-radius: 50%; transition: all 0.2s ease; flex-shrink: 0; font-size: 14px; border: none; background: none;
                }
                .header .close:hover { background: #dadada; }
                .list {
                    flex: 1; overflow-y: auto; padding: 0; min-height: 40px;
                }
                .list::-webkit-scrollbar { width: 4px; }
                .list::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.15); border-radius: 2px; }
                .empty {
                    text-align: center; padding: 20px; color: #999; font-size: 13px; white-space: pre-line;
                }
                .item {
                    cursor: pointer; padding: 0 10px; height: 32px; transition: all 0.2s ease;
                    border-radius: 6px; font-size: 14px; color: #333;
                    display: flex; align-items: center; gap: 6px;
                }
                .item:hover { background: #dadada; }
                .badge {
                    flex-shrink: 0; font-size: 10px; font-weight: 700; padding: 5px 5px;
                    border-radius: 4px; text-transform: uppercase; letter-spacing: 0.5px;
                }
                .badge.m3u8  { background: rgba(191,90,242,0.15);  color: #a343d7; }
                .badge.video { background: rgba(10,132,255,0.15); color: #0a6ed4; }
                .badge.audio { background: rgba(48,209,88,0.15);  color: #2db84d; }
                .badge.mse   { background: rgba(255,159,10,0.15); color: #d48a00; }
                .hd-badge {
                    flex-shrink: 0; font-size: 9px; font-weight: 700; padding: 2px 4px;
                    border-radius: 3px; background: #ff6b6b; color: #fff; line-height: 1.2;
                }
                .fname {
                    flex: 1; font-size: 12px; color: #666; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                }
                .btn-down {
                    flex-shrink: 0; height: 24px; border: none; border-radius: 4px;
                    background: #e8e8e8; color: #333; cursor: pointer; font-size: 12px;
                    padding: 0 8px; display: flex; align-items: center; justify-content: center;
                    transition: background 0.15s; min-width: 40px;
                }
                .btn-down:hover { background: #d1d1d6; }
                .actions {
                    display: flex; flex-wrap: wrap; gap: 8px; padding: 8px 6px 4px 6px;
                    border-top: 1px solid #eee; flex-shrink: 0;
                }
                .actions button {
                    flex: 1; padding: 4px 0; border: none; border-radius: 6px; cursor: pointer;
                    font-size: 13px; color: #333; background: #e8e8ed; transition: background 0.15s;
                }
                .actions button:hover { background: #d1d1d6; }
                .actions button.active { background: #3F7FEA; color: #fff; }
                .actions button.active:hover { background: #356fd0; }
                .actions button.recording { background: #ff6b6b; color: #fff; }
                .actions button.recording:hover { background: #f05555; }
            `;

      this.list = $.el("div", { class: "list" });

      // 高级选项：按钮形式，点击切换，默认关闭
      const mseBtn = $.el("button", { id: "spy-mse" }, "MSE 抓取");
      const recToggleBtn = $.el("button", { id: "spy-rec" }, "录屏");
      if (this.mseEnabled) mseBtn.classList.add("active");
      this.mseBtn = mseBtn;

      const card = $.el("div", { class: "card" }, [
        $.el("div", { class: "header", id: "spy-header" }, [
          $.el("span", { class: "title" }, "\u25BC 媒体资源嗅探"),
          $.el("button", { class: "close", id: "spy-close" }, "\u2715"),
        ]),
        this.list,
        $.el("div", { class: "actions" }, [mseBtn, recToggleBtn]),
      ]);

      root.appendChild(css);
      root.appendChild(card);
      (document.body || document.documentElement).appendChild(this.host);

      // 关闭时同时清空列表
      root.getElementById("spy-close").addEventListener("click", () => {
        this.clearAll();
        this.hide();
      });

      // 高级选项开关（按钮点击切换，active 表示已开启）
      mseBtn.addEventListener("click", () => {
        this.toggleMSE(!this.mseEnabled);
        mseBtn.classList.toggle("active", this.mseEnabled);
      });
      recToggleBtn.addEventListener("click", () => {
        REC.btnEl = recToggleBtn;
        toggleRecording();
      });

      let lastEsc = 0;
      document.addEventListener("keydown", (evt) => {
        if (evt.key !== "Escape") return;
        const now = Date.now();
        if (now - lastEsc <= 300) this.hide();
        lastEsc = now;
      });

      let drag = false,
        sx,
        sy,
        sl,
        st;
      const header = root.getElementById("spy-header");
      const onStart = (e) => {
        if (e.target.id === "spy-close") return;
        drag = true;
        const pt = e.touches ? e.touches[0] : e;
        const rect = this.host.getBoundingClientRect();
        sl = rect.left;
        st = rect.top;
        sx = pt.clientX;
        sy = pt.clientY;
        // 切换为 left 定位，避免 left+right 同时存在导致压缩
        this.host.style.left = sl + "px";
        this.host.style.top = st + "px";
        this.host.style.right = "";
      };
      const onMove = (e) => {
        if (!drag) return;
        e.preventDefault();
        const pt = e.touches ? e.touches[0] : e;
        let x = sl + pt.clientX - sx;
        let y = st + pt.clientY - sy;
        const pw = this.host.offsetWidth || 250;
        const ph = this.host.offsetHeight || 300;
        x = Math.max(0, Math.min(x, window.innerWidth - pw));
        y = Math.max(0, Math.min(y, window.innerHeight - ph));
        this.host.style.left = x + "px";
        this.host.style.top = y + "px";
      };
      const onEnd = () => {
        drag = false;
      };
      header.addEventListener("touchstart", onStart);
      document.addEventListener("touchmove", onMove, { passive: false });
      document.addEventListener("touchend", onEnd);
      header.addEventListener("mousedown", onStart);
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onEnd);

      this.showEmpty();
    }

    show() {
      this.mount();
      this._scanExistingVideos();
      // 央视网：只在用户主动打开面板时才请求接口
      if (isCctvHost()) watchCctvVideos();
      this.host.style.display = "flex";
      this.visible = true;
    }

    // 扫描页面中已有的 video 元素，捕获嗅探启动前就已存在的视频
    _scanExistingVideos() {
      document.querySelectorAll("video").forEach((v) => {
        if (v.dataset.vspyScanned) return;
        v.dataset.vspyScanned = "1";
        const src = v.currentSrc || v.src || "";
        if (!src || /^blob:|^data:/i.test(src)) {
          // 检查 <source> 子元素
          v.querySelectorAll("source").forEach((s) => {
            if (!s.src || /^blob:|^data:/i.test(s.src)) return;
            this.add({ url: s.src, type: classify(s.src) || classify(s.type) || "video" });
          });
          // x.com 上 blob URL 的视频通过 API 获取真实地址
          if (/x\.com|twitter\.com/i.test(location.hostname)) {
            const statusLink = v.closest("article")?.querySelector('a[href*="/status/"]');
            if (statusLink) {
              const statusId = statusLink.href.split("/status/").pop().split(/[\/\?#]/).shift();
              if (statusId) fetchXVideoUrl(statusId).then(sendUrls).catch(() => {});
            }
          }
          return;
        }
        this.add({ url: src, type: classify(src) || "video" });
      });
    }

    hide() {
      if (this.host) this.host.style.display = "none";
      this.visible = false;
    }

    showEmpty() {
      if (!this.list) return;
      if (this.listItems.length === 0) {
        const e = this.list.querySelector(".empty");
        if (!e) {
          const empty = $.el("div", { class: "empty" }, "暂未发现媒体资源\n播放视频或刷新网页后会自动捕获");
          this.list.appendChild(empty);
        }
      }
    }

    add({ url, type, mseMime }) {
      if (type === "mse") {
        // MSE 抓流未开启时忽略
        if (!this.mseEnabled) return;
      } else if (isCctvBlocked(url)) {
        // 只保留接口返回的未加密地址
        return;
      }
      this.mount();

      // MSE 项用 mime 作为唯一标识，普通项用 url
      const key = type === "mse" ? mseMime : url;
      for (let i = 0; i < this.listItems.length; i++) {
        if (this.listItems[i].key === key) return;
      }

      let fname, badgeText;
      if (type === "mse") {
        const cleanMime = mseMime.split(";")[0];
        const ext = cleanMime.split("/")[1] || "mp4";
        fname = `${cleanMime.startsWith("audio") ? "audio" : "video"}_${Date.now()}.${ext}`;
        badgeText = "MSE";
      } else {
        fname = $.fname(url);
        badgeText = type === "m3u8" ? "M3U8" : type.toUpperCase();
      }

      const empty = this.list.querySelector(".empty");
      if (empty) empty.remove();

      const badge = $.el("span", { class: "badge " + type }, badgeText);
      // 鼠标悬停 badge 时预览视频封面（第一帧）
      if (type === "video" || type === "m3u8") {
        badge.addEventListener("mouseenter", () => {
          const prev = document.createElement("div");
          prev.className = "vidspy-preview";
          prev.style.cssText = "position:fixed;z-index:2147483647;border-radius:8px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.3);pointer-events:none;";
          const img = document.createElement("img");
          img.style.cssText = "display:block;max-width:420px;max-height:420px;";
          prev.appendChild(img);
          document.body.appendChild(prev);
          badge._prev = prev;
          const br = badge.getBoundingClientRect();
          prev.style.left = br.left + "px";
          prev.style.top = (br.bottom + 4) + "px";
          if (type === "m3u8") {
            // m3u8：从页面中正在播放的 video 抓取当前帧
            const cleanUrl = url.split("?")[0].split("#")[0];
            const el = [...document.querySelectorAll("video")].find(v => {
              const s = v.currentSrc || v.src || "";
              if (s === url) return true;
              const cleanSrc = s.split("?")[0].split("#")[0];
              if (cleanSrc === cleanUrl) return true;
              if (cleanSrc.includes(cleanUrl) || cleanUrl.includes(cleanSrc)) return true;
              if ([...v.querySelectorAll("source")].some(s2 => {
                const cs = s2.src.split("?")[0].split("#")[0];
                return cs === cleanUrl || cleanSrc.includes(cs) || cs.includes(cleanUrl);
              })) return true;
              return false;
            }) || [...document.querySelectorAll("video")].find(v => v.readyState > 0);
            if (el) img.src = grabFrame(el);
          } else {
            // 普通视频：用隐藏 video 抓取第一帧
            const v = document.createElement("video");
            v.crossOrigin = "anonymous";
            v.preload = "metadata";
            v.muted = true;
            v.src = url;
            v.currentTime = 0.1;
            v.addEventListener("seeked", () => {
              img.src = grabFrame(v);
              v.remove();
            }, { once: true });
            v.addEventListener("error", () => v.remove(), { once: true });
          }
        });
        badge.addEventListener("mouseleave", () => {
          if (badge._prev) {
            badge._prev.remove();
            badge._prev = null;
          }
        });
      }
      const fnameSpan = $.el("span", { class: "fname", title: type === "mse" ? mseMime : url }, fname);
      const downBtn = $.el("button", { class: "btn-down", title: "下载" }, "下载");

      const item = $.el("div", { class: "item" }, [badge, fnameSpan, downBtn]);

      if (type === "mse") {
        // MSE 下载：从 MSESpy 取 Blob 直接保存，无需预览/复制
        downBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const blob = this.mseSpy?.getData(mseMime);
          if (!blob || !blob.size) {
            showToast("未捕获到数据");
            return;
          }
          $.save(blob, fname);
        });
      } else {
        this.itemMap.set(url, item);

        badge.addEventListener("click", (e) => {
          e.stopPropagation();
          this.previewURL(url, type);
        });

        fnameSpan.addEventListener("click", (e) => {
          e.stopPropagation();
          this.copyURL(url);
        });

        downBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          // 点击下载按钮时再检测高清并标记 HD 徽章
          if (!downBtn.dataset.hdChecked && (type === "m3u8" || type === "video")) {
            downBtn.dataset.hdChecked = "1";
            checkHD(url, type).then((isHD) => {
              if (isHD) this.markHD(url);
            });
          }
          startDownload(url, type, downBtn);
        });
      }

      this.listItems.push({ key, type, el: item });
      this.list.appendChild(item);
    }

    // 高级选项：MSE 抓流
    toggleMSE(on) {
      this.mseEnabled = on;
      STORE.set("vmspy-mse", on);
      if (on) {
        if (!this.mseSpy) this.mseSpy = new MSESpy();
        if (this.mseSpy.start()) {
          showToast("MSE 已开启，刷新后生效");
        } else {
          this.mseEnabled = false;
          STORE.set("vmspy-mse", false);
          this.mseBtn?.classList.remove("active");
        }
      } else {
        this.mseSpy?.stop();
        this.removeMseItems();
        showToast("MSE 已关闭");
      }
    }

    removeMseItems() {
      const remain = [];
      for (const it of this.listItems) {
        if (it.type === "mse") {
          it.el?.remove();
        } else {
          remain.push(it);
        }
      }
      this.listItems = remain;
      this.showEmpty();
    }

    // 给条目追加 HD 徽章（已存在则跳过）
    markHD(url) {
      const item = this.itemMap.get(url);
      if (!item || item.querySelector(".hd-badge")) return;
      const fs = item.querySelector(".fname");
      if (fs) fs.after($.el("span", { class: "hd-badge", title: "1080P 高清" }, "HD"));
    }

    async previewURL(url, type) {
      const overlay = document.createElement("div");
      overlay.style.cssText =
        "position:fixed;z-index:2147483647;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.85);display:flex;align-items:center;justify-content:center;";

      const inner = document.createElement("div");
      inner.style.cssText = "position:relative;max-width:95%;max-height:95%;";

      const close = document.createElement("button");
      close.textContent = "\u2715";
      close.style.cssText =
        "position:absolute;top:-36px;right:0;background:none;border:none;font-size:24px;color:#999;cursor:pointer;padding:4px 8px;";
      close.onclick = () => overlay.remove();

      const info = document.createElement("div");
      info.style.cssText =
        "position:absolute;top:-36px;left:0;color:#aaa;font-size:13px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;";

      const video = document.createElement("video");
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;
      video.style.cssText = "max-width:70vw;max-height:70vh;border-radius:8px;";
      video.addEventListener("loadedmetadata", () => {
        if (video.videoWidth && video.videoHeight) {
          info.textContent = video.videoWidth + "\xd7" + video.videoHeight;
          if (Math.max(video.videoWidth, video.videoHeight) >= 1920) this.markHD(url);
        }
      });

      if (type === "m3u8") {
        await ensureHls();
        if (unsafeWindow.Hls && unsafeWindow.Hls.isSupported()) {
          const h = new unsafeWindow.Hls({
            startLevel: 0,
            maxBufferLength: 10,
            startFragPrefetch: true,
            enableWorker: true,
          });
          h.loadSource(url);
          h.attachMedia(video);
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = url;
        }
      } else {
        video.src = url;
      }

      inner.appendChild(close);
      inner.appendChild(info);
      inner.appendChild(video);
      overlay.appendChild(inner);
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) overlay.remove();
      });
      document.body.appendChild(overlay);
    }

    copyURL(url) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => showToast("已复制到剪贴板")).catch(() => this.fallbackCopy(url));
      } else {
        this.fallbackCopy(url);
      }
    }

    fallbackCopy(text) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;left:-9999px;";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      showToast("已复制到剪贴板");
    }

    clearAll() {
      this.listItems = [];
      if (this.list) this.list.innerHTML = "";
      this.showEmpty();
      showToast("已清除");
    }
  }

  // ── x.com 视频下载 ──
  // 通过 x.com 内部 API 获取推文视频的真实播放 URL
  async function fetchXVideoUrl(statusId) {
    const cookies = Object.fromEntries(
      document.cookie.split(';').filter(n => n.includes('=')).map(n => n.split('=').map(s => s.trim()))
    );
    const apiUrl = encodeURI(`https://${location.hostname}/i/api/graphql/2ICDjqPd81tulZcYrtpTuQ/TweetResultByRestId?variables=${JSON.stringify({
      tweetId: statusId,
      with_rux_injections: false,
      includePromotedContent: true,
      withCommunity: true,
      withQuickPromoteEligibilityTweetFields: true,
      withBirdwatchNotes: true,
      withVoice: true,
      withV2Timeline: true
    })}&features=${JSON.stringify({
      "articles_preview_enabled": true,
      "c9s_tweet_anatomy_moderator_badge_enabled": true,
      "premium_content_api_read_enabled": false,
      "profile_label_improvements_pcf_label_in_post_enabled": true,
      "responsive_web_edit_tweet_api_enabled": false,
      "responsive_web_enhance_cards_enabled": false,
      "responsive_web_graphql_exclude_directive_enabled": false,
      "responsive_web_graphql_skip_user_profile_image_extensions_enabled": false,
      "responsive_web_graphql_timeline_navigation_enabled": false,
      "responsive_web_media_download_video_enabled": false,
      "responsive_web_twitter_article_tweet_consumption_enabled": true,
      "rweb_video_screen_enabled": false,
      "standardized_nudges_misinfo": true,
      "tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled": true,
      "tweetypie_unmention_optimization_enabled": false,
      "verified_phone_label_enabled": false,
      "view_counts_everywhere_api_enabled": true
    })}`);
    const headers = {
      authorization: 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA',
      'x-twitter-active-user': 'yes',
    };
    if (cookies.ct0) headers['x-csrf-token'] = cookies.ct0;
    if (cookies.gt) headers['x-guest-token'] = cookies.gt;
    const res = await fetch(apiUrl, { headers });
    if (!res.ok) throw new Error("API Fetch Failed");
    const data = await res.json();
    const tweet = data.data?.tweetResult?.result?.tweet || data.data?.tweetResult?.result;
    if (!tweet?.legacy?.extended_entities?.media) return [];
    const urls = [];
    tweet.legacy.extended_entities.media.forEach(media => {
      if (media.type !== 'video' && media.type !== 'animated_gif') return;
      const mp4Variants = (media.video_info?.variants || []).filter(v => v.content_type === 'video/mp4');
      if (mp4Variants.length > 0) {
        const best = mp4Variants.reduce((a, b) => (a.bitrate || 0) >= (b.bitrate || 0) ? a : b);
        urls.push(best.url);
      }
    });
    return urls;
  }

  // 立即扫描一次，之后定时 + DOM 变化时再扫描
  function repeatScan(scan, interval = 3000) {
    scan();
    setInterval(scan, interval);
    new MutationObserver(() => scan()).observe(document.body, { childList: true, subtree: true });
  }

  function sendUrls(urls) {
    urls.forEach((url) => HUB.send("found", { url, type: /\.m3u8/i.test(url) ? "m3u8" : "video" }));
  }

  function watchXcomVideos() {
    let pending = new Set();
    const scan = () => {
      document.querySelectorAll('article').forEach(article => {
        if (article.dataset.xspy) return;
        if (!article.querySelector('video')) return;
        const statusLink = article.querySelector('a[href*="/status/"]');
        if (!statusLink) return;
        const statusId = statusLink.href.split('/status/').pop().split(/[\/\?#]/).shift();
        if (!statusId || pending.has(statusId)) return;
        article.dataset.xspy = '1';
        pending.add(statusId);
        fetchXVideoUrl(statusId).then(sendUrls).catch(() => {}).finally(() => pending.delete(statusId));
      });
    };
    repeatScan(scan);
  }

  // ── cctv.com 视频下载 ──
  // 央视网播放器实际拉取的是 h5e / enc2 加密流，直接合并下载会花屏；
  // 通过 getHttpVideoInfo.do 接口拿到未加密的 hls_url，再走通用 m3u8 下载
  function isCctvHost() {
    const host = location.hostname;
    return /(^|\.)cctv\.com$/i.test(host) || /(^|\.)cntv\.cn$/i.test(host);
  }

  function isCctvEncrypted(url) {
    return /\/asp\/(?:h5e|enc2?)\//i.test(url);
  }

  // 央视网加密流：下载后会花屏，统一忽略
  function isCctvBlocked(url) {
    return isCctvHost() && isCctvEncrypted(url);
  }

  function getCctvGuid() {
    const isGuid = (v) => typeof v === "string" && /^[a-f0-9]{32}$/i.test(v);
    try {
      for (const k of ["guid", "guid1", "videoCenterId", "guid_Ad_VideoCode"]) {
        if (isGuid(unsafeWindow[k])) return unsafeWindow[k];
      }
    } catch (e) {}
    const text = Array.from(document.querySelectorAll("script:not([src])"))
      .map((s) => s.textContent)
      .join("\n");
    const m = text.match(/\b(?:guid|videoCenterId)\s*=\s*["']([a-f0-9]{32})["']/i);
    if (m) return m[1];
    const q = new URLSearchParams(location.search).get("guid");
    return isGuid(q) ? q : null;
  }

  async function fetchCctvVideoUrl(guid) {
    const apiUrl = `https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?pid=${encodeURIComponent(guid)}`;
    const data = JSON.parse(await $.xhr(apiUrl));
    if (!data || data.ack !== "yes" || !data.hls_url) throw new Error("API Fetch Failed");
    // 只取 hls_url：manifest 里的 hls_h5e_url / hls_enc2_url 均为加密流
    return [data.hls_url];
  }

  // 央视网接口请求延迟到用户点击“下载视频”打开面板时，避免页面加载就触发跨源授权弹窗
  let _cctvWatchStarted = false;
  function watchCctvVideos() {
    if (_cctvWatchStarted) return;
    _cctvWatchStarted = true;
    const handled = new Set();
    const scan = () => {
      const guid = getCctvGuid();
      if (!guid || handled.has(guid)) return;
      // 只在页面确实存在播放器时才请求接口，避免误抓列表页的 guid
      if (!document.querySelector("video")) return;
      handled.add(guid);
      fetchCctvVideoUrl(guid).then(sendUrls).catch(() => {});
    };
    repeatScan(scan);
  }

  const SKIP_HOSTS = ["x.com", "twitter.com"];

  function isSkipHost() {
    const host = location.hostname;
    return SKIP_HOSTS.some((s) => host === s || host.endsWith("." + s));
  }

  function toggleMediaSpy() {
    if (!_mediaSpyPanel || !_mediaSpyPanel.visible) openMediaSpy();
    else _mediaSpyPanel.hide();
  }

  function openMediaSpy() {
    // 检测 Web 媒体嗅探助手.js 是否已运行，避免冲突
    if (_mediaSpyPanel === null && document.getElementById("vidspy-panel")) {
      document.getElementById("vidspy-panel").remove();
    }

    if (_mediaSpyPanel) {
      _mediaSpyPanel.show();
      return;
    }
    if (isSkipHost()) {
      watchXcomVideos();
    } else {
      new NetSpy().boot();
    }
    _mediaSpyPanel = new Panel();
    _mediaSpyPanel.show();
  }

  const init = () => {
    gv.btnFullscreenToggle = tool.createButton("btn-download-toggle", gv.btnText.download, openMediaSpy);
    gv.btnFullscreenToggle.textContent = gv.btnText.download;
    gv.btnHelperToggle = tool.createButton("btn-helper-toggle", gv.btnText.helperTooltip, () => {
      handle.openHelperTools();
    });
    gv.btnHelperToggle.textContent = gv.btnText.helper;
    gv.btnWebFullscreen = tool.createButton("btn-web-fullscreen", `${gv.btnText.webFullscreen} (Esc)`, () => {
      maximize.playerControl();
    });
    gv.btnWebFullscreen.textContent = gv.btnText.webFullscreen;
    gv.leftBtn = tool.createButton("leftFullStackButton", "", () => {
      maximize.playerControl();
    });
    gv.rightBtn = tool.createButton("rightFullStackButton", "", () => {
      maximize.playerControl();
    });

    if (getComputedStyle(gv.btnFullscreenToggle).position != "fixed") {
      tool.addStyle(`
#htmlToothbrush,
#bodyToothbrush {
  scrollbar-width: none;
  opacity: 1 !important;
}
#htmlToothbrush::-webkit-scrollbar,
#bodyToothbrush::-webkit-scrollbar {
  display: none;
}

#htmlToothbrush #bodyToothbrush .parentToothbrush {
  position: fixed !important;
  z-index: 2147483646 !important;
  transform: none !important;
  filter: none !important;
  perspective: none !important;
  backdrop-filter: none !important;
  will-change: auto !important;
  contain: none !important;
  isolation: auto !important;
  -webkit-transform-style: flat !important;
  clip-path: none !important;
  mask: none !important;
  mix-blend-mode: normal !important;
  backface-visibility: visible !important;
  overscroll-behavior: auto !important;
  opacity: 1 !important;
}

#htmlToothbrush #bodyToothbrush .parentToothbrush:before {
  z-index: auto !important;
}

#htmlToothbrush #bodyToothbrush .absoluteToothbrush {
  position: absolute !important;
}

#htmlToothbrush #bodyToothbrush .playerToothbrush {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  max-width: none !important;
  max-height: none !important;
  min-width: 0 !important;
  min-height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  box-sizing: border-box;
  border: none !important;
  background-color: black !important;
  z-index: 2147483647 !important;
  transform: none !important;
  filter: none !important;
  perspective: none !important;
  will-change: auto !important;
  clip-path: none !important;
  mask: none !important;
  mix-blend-mode: normal !important;
  contain: strict;
  isolation: isolate;
  backface-visibility: hidden;
  transition: none !important;
  border-radius: 0 !important;
  cursor: default;
}

#htmlToothbrush #bodyToothbrush .parentToothbrush video {
  object-fit: contain !important;
}

#htmlToothbrush #bodyToothbrush .parentToothbrush .videoToothbrush {
  width: 100vw !important;
  height: 100vh !important;
}

#htmlToothbrush #bodyToothbrush .videoMigratorToothbrush {
  width: 100% !important;
  height: 100% !important;
  object-fit: contain !important;
}

#btn-download-toggle,
#btn-helper-toggle,
#btn-web-fullscreen {
  position: fixed;
  left: -100px;
  z-index: 2147483645;
  width: auto;
  height: 20px;
  margin: 0;
  padding: 0 10px;
  line-height: 20px;
  border-radius: 4px 4px 0px 0px;
  text-align: center;
  font-size: 12px;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  background-color: rgba(39, 169, 216, 0.8);
  color: rgba(255, 255, 255, 0.95);
  text-shadow: none;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
  backdrop-filter: blur(3px);
  cursor: pointer;
  user-select: none;
  visibility: hidden;
  opacity: 0;
  transition: opacity 0.15s ease;
}
#btn-download-toggle:hover,
#btn-helper-toggle:hover,
#btn-web-fullscreen:hover {
  background-color: rgba(39, 116, 216, 0.8);
}
#btn-download-toggle.visible,
#btn-helper-toggle.visible,
#btn-web-fullscreen.visible {
  visibility: visible;
  opacity: 1;
}

#leftFullStackButton,
#rightFullStackButton {
  display: none;
  position: fixed;
  width: 1px;
  height: 100vh;
  top: 0;
  z-index: 2147483647;
  background: #000;
}
#leftFullStackButton {
  left: 0;
}
#rightFullStackButton {
  right: 0;
}

`);

    }

    document.addEventListener("mouseover", tool.debounce(handle.getPlayer), false);
    document.addEventListener("keydown", handle.hotKey, false);

    gv.interceptor = tool.createVideoEventInterceptor();

    // 首次手动打开面板时才启动媒体嗅探。
    // 只在顶层框架注册，避免同一页面出现多条重名菜单项；
    // 子框架内可用 Ctrl/Cmd + Esc 呼出当前框架的嗅探面板。
    if (isTopFrame) {
      GM_registerMenuCommand("显示资源嗅探面板", toggleMediaSpy);
    }

  };

  init();
})();
