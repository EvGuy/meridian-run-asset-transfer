/** Gives the race's left page the largest text that still fits it, at any window size. */
export function fitRaceText(root, { min = 11, max = 25 } = {}) {
  const wrap = root.querySelector(".mc-race .mc-card .mc-wrap");
  const main = wrap?.querySelector(".mc-main");
  if (!main || !wrap.clientHeight) return null;
  const fits = (px) => {
    main.style.fontSize = `${px}px`;
    return main.offsetHeight <= wrap.clientHeight && wrap.scrollWidth <= wrap.clientWidth + 1;
  };
  let lo = min, hi = max;
  while (hi - lo > 0.25) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid; else hi = mid;
  }
  fits(lo);
  return lo;
}
