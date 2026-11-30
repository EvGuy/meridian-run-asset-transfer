/**
 * Gives the race's left page the largest text that still fits it, at any window size.
 * If that text would be hard to read, it first tightens the layout (more room for words, a smaller picture).
 */
export function fitRaceText(root, { min = 11, max = 25, readable = 14 } = {}) {
  const wrap = root.querySelector(".mc-race .mc-card .mc-wrap");
  const main = wrap?.querySelector(".mc-main");
  if (!main || !wrap.clientHeight) return null;
  const frame = wrap.closest(".mc-race");
  const fits = (px) => {
    main.style.fontSize = `${px}px`;
    return main.offsetHeight <= wrap.clientHeight && wrap.scrollWidth <= wrap.clientWidth + 1;
  };
  const largest = () => {
    if (fits(max)) return max;
    let lo = min, hi = max;
    while (hi - lo > 0.25) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid; else hi = mid;
    }
    fits(lo);
    return lo;
  };
  frame.classList.remove("mc-compact");
  let size = largest();
  if (size < readable) {
    frame.classList.add("mc-compact");
    size = largest();
  }
  return size;
}
