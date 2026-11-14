// 畫面上的小工具：建立元素、背景、每一格畫面的迴圈。

/** h('div', { class: 'x', onclick: fn }, '文字', 子元素...) */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

/** 每一格畫面呼叫一次 fn(現在時間秒數)。回傳停止用的函式。 */
export function everyFrame(fn) {
  let stopped = false;
  let id = requestAnimationFrame(function step(ms) {
    if (stopped) return;
    fn(ms / 1000);
    if (!stopped) id = requestAnimationFrame(step);      // fn 裡面可能已經叫了停止
  });
  return () => {
    stopped = true;
    cancelAnimationFrame(id);
  };
}

/**
 * 換背景。src 可以是圖片（jpg / png / webp）或影片（mp4 / webm），放在專案的 assets/images/ 裡，
 * 寫成 "/assets/images/bedroom.jpg" 這樣的網址。沒有指定或檔案載入失敗時，用預設的暗色背景。
 */
export function setBackdrop(src) {
  const box = document.getElementById('backdrop');
  box.replaceChildren();
  if (!src) return;
  const isVideo = /\.(mp4|webm)$/i.test(src);
  const media = isVideo
    ? h('video', { src, autoplay: true, loop: true, muted: true, playsinline: true })
    : h('img', { src, alt: '' });
  media.addEventListener('error', () => media.remove());
  box.append(media);
}

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const ms = (seconds) => `${seconds >= 0 ? '+' : '−'}${Math.abs(Math.round(seconds * 1000))} 毫秒`;
